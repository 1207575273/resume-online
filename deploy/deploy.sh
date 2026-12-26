#!/usr/bin/env bash
# 部署入口：./deploy/deploy.sh local|prod
# local —— HTTP 全栈（开发/内网演示）
# prod  —— 生产（入口和证书由服务器的 edge-gateway 负责，需先装好它）
set -euo pipefail

MODE="${1:-}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ ! -f .env ]]; then
  echo "缺少 .env，先运行 ./script/gen-env.sh 生成" >&2
  exit 1
fi

COMPOSE=(docker compose --env-file .env -f deploy/compose.yaml)

case "$MODE" in
  local)
    COMPOSE+=(-f deploy/compose.local.yaml)
    "${COMPOSE[@]}" up -d --build
    echo "✅ 本地栈已启动: http://localhost"
    ;;
  prod)
    EDGE="${EDGE_HOME:-$HOME/workspace/edge-gateway}/edge"
    if [[ ! -x "$EDGE" ]]; then
      echo "找不到 edge-gateway（${EDGE}），先装好它，或用 EDGE_HOME 指定位置" >&2
      exit 1
    fi
    COMPOSE+=(-f deploy/compose.prod.yaml)
    "${COMPOSE[@]}" up -d --build
    "$EDGE" apply resume deploy/nginx/site
    DOMAIN="$(grep -E '^DOMAIN=' .env | cut -d= -f2)"
    echo "✅ 生产栈已启动: https://${DOMAIN}"
    ;;
  *)
    echo "用法: ./deploy/deploy.sh local|prod" >&2
    exit 1
    ;;
esac

"${COMPOSE[@]}" ps
