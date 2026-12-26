#!/usr/bin/env bash
# 签发 Let's Encrypt 证书 + 渲染本站的生产 nginx 配置
#
# 服务器上的 nginx 是几个站点共用的(work / hub 等也挂在 deploy/nginx/runtime/default.conf 里)。
# 本脚本只更新下面两行标记之间的本站段落,其余内容原样保留;找不到标记就停下,不猜、不覆盖。
#
# 前置：
#   1. .env 中 DOMAIN / ACME_EMAIL 已配置
#   2. 域名 DNS A 记录已指向本机公网 IP
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

TEMPLATE=deploy/nginx/nginx.prod.conf
RUNTIME=deploy/nginx/runtime/default.conf
BEGIN_MARK="# >>> resume-online:由 script/setup-https.sh 生成,勿手改 >>>"
END_MARK="# <<< resume-online <<<"

fail() { echo "[FAIL] $*" >&2; exit 1; }

[[ -f .env ]] || fail "缺少 .env（./script/gen-env.sh）"
# shellcheck disable=SC1091
source .env

[[ -n "${DOMAIN:-}" && "${DOMAIN}" != "resume.example.com" ]] || fail "请在 .env 设置真实 DOMAIN"
[[ -n "${ACME_EMAIL:-}" && "${ACME_EMAIL}" != "you@example.com" ]] || fail "请在 .env 设置 ACME_EMAIL"

COMPOSE=(docker compose --env-file .env -f deploy/compose.yaml)
CERTBOT=(docker run --rm -v codeyang-resume_certbot-conf:/etc/letsencrypt)
CERT_ARGS=(-d "${DOMAIN}" --email "${ACME_EMAIL}" --agree-tos --no-eff-email --non-interactive --keep-until-expiring)

mark_line() { grep -nxF -- "$1" "$RUNTIME" | cut -d: -f1; }

# 先确认能安全更新,再去签证书、动配置
if [[ -s "$RUNTIME" ]]; then
  begin="$(mark_line "$BEGIN_MARK" || true)"
  end="$(mark_line "$END_MARK" || true)"
  [[ "$begin" =~ ^[0-9]+$ && "$end" =~ ^[0-9]+$ && "$begin" -lt "$end" ]] \
    || fail "$RUNTIME 里没有唯一成对的本站标记,已停止,什么都没改。请把本站段落用这两行包起来再重跑：
$BEGIN_MARK
$END_MARK"
fi

nginx_id="$("${COMPOSE[@]}" ps -q --status running nginx)"

if [[ -s "$RUNTIME" && -n "$nginx_id" ]]; then
  # nginx 正在给几个站点服务,不停机:经它的 80 端口完成验证
  echo "==> 签发证书(不停 nginx)：${DOMAIN}"
  "${CERTBOT[@]}" -v codeyang-resume_certbot-www:/var/www/certbot certbot/certbot:latest \
    certonly --webroot -w /var/www/certbot "${CERT_ARGS[@]}"
else
  # 首次安装:还没有生产配置,只可能有本项目的本地档 nginx 占着 80
  [[ -z "$nginx_id" ]] || "${COMPOSE[@]}" stop nginx
  echo "==> 独立模式签发证书：${DOMAIN}"
  "${CERTBOT[@]}" -p 80:80 certbot/certbot:latest certonly --standalone "${CERT_ARGS[@]}"
fi

echo "==> 更新本站的 nginx 段落…"
mkdir -p "$(dirname "$RUNTIME")"
new_conf="$(mktemp)"
trap 'rm -f "$new_conf"' EXIT
{
  [[ ! -s "$RUNTIME" ]] || head -n "$((begin - 1))" "$RUNTIME"
  echo "$BEGIN_MARK"
  sed "s/__DOMAIN__/${DOMAIN}/g" "$TEMPLATE"
  echo "$END_MARK"
  [[ ! -s "$RUNTIME" ]] || tail -n "+$((end + 1))" "$RUNTIME"
} > "$new_conf"

if [[ ! -s "$RUNTIME" ]]; then
  cat "$new_conf" > "$RUNTIME"
  echo "==> 完成。现在可以部署生产栈：./deploy/deploy.sh prod"
  exit 0
fi

backup="$RUNTIME.bak-$(date +%Y%m%d-%H%M%S)"
cp -p "$RUNTIME" "$backup"
# 单文件挂载进容器,只能原地写;换成新文件容器里看不到
cat "$new_conf" > "$RUNTIME"
if [[ -z "$nginx_id" ]]; then
  echo "==> 完成(备份 $backup)。nginx 没在运行,用 ./deploy/deploy.sh prod 启动"
  exit 0
fi
if ! docker exec "$nginx_id" nginx -t; then
  cat "$backup" > "$RUNTIME"
  fail "新配置没通过检查,已还原,线上不受影响"
fi
docker exec "$nginx_id" nginx -s reload
echo "==> 完成,已重载 nginx(备份 $backup)"
