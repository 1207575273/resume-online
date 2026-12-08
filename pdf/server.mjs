/**
 * PDF 导出服务(容器版,带版本指纹缓存,双简历变体):
 * - 指纹 = 简历发布版本号:同一版只渲染一次,后续请求直接返回缓存文件(<50ms);
 *   发布新版自动 miss → 重新渲染并缓存(内存 LRU,保留最近 5 版 × 每路由)。
 * - 浏览器协商缓存:ETag = "v{版本号}",If-None-Match 命中回 304(零传输)。
 * - 变体:/resume.pdf(AI 全栈版)与 /resume-java.pdf(Java 方向版)各渲各的页面、
 *   各带各的中文下载名,互不影响;新增简历 = 在 VARIANTS 加一条 + nginx 加 location。
 * 渲染目标:web 的独立打印路由 /resume-print、/resume-java-print(数据实时来自简历 API)。
 * 系统 chromium(alpine apk),非 Playwright 捆绑版。
 */
import http from "node:http";
import { chromium } from "playwright-core";

const PORT = Number(process.env.PORT ?? 3002);

/** 路由 → 渲染变体:页面地址 + RFC 5987 中文下载名(现代浏览器优先采用,老浏览器回退 ASCII) */
const VARIANTS = {
  "/resume.pdf": {
    pageUrl: process.env.PDF_PAGE_URL ?? "http://web:3000/resume-print",
    filenameCn: "杨胜-AI全栈工程师-简历.pdf",
    filenameAscii: "CodeYang-Resume.pdf",
  },
  "/resume-java.pdf": {
    pageUrl: process.env.PDF_PAGE_URL_JAVA ?? "http://web:3000/resume-java-print",
    filenameCn: "杨胜-Java方向-简历.pdf",
    filenameAscii: "CodeYang-Resume-Java.pdf",
  },
};

const PAGE_URL_LOG = Object.entries(VARIANTS)
  .map(([route, v]) => `${route}→${v.pageUrl}`)
  .join(" · ");
const VERSION_URL = process.env.RESUME_VERSION_URL ?? "http://server:3001/api/v1/resume/codeyang";
const MAX_CACHE = 5;

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium-browser",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
console.log(`[pdf] chromium ready · ${PAGE_URL_LOG}`);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pdfCache = new Map(); // `${route}|${version}` → Buffer
let queue = Promise.resolve(); // 渲染串行(单浏览器复用)

async function fetchVersion() {
  const res = await fetch(VERSION_URL, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`version api ${res.status}`);
  const j = await res.json();
  return Number(j.version?.number ?? 0);
}

async function renderPdf(pageUrl) {
  const context = await browser.newContext({ viewport: { width: 900, height: 1200 } });
  try {
    const page = await context.newPage();
    await page.emulateMedia({ media: "print" });
    await page.goto(pageUrl, { waitUntil: "networkidle", timeout: 30000 });
    await sleep(400); // 字体收尾
    return await page.pdf({
      format: "A4",
      printBackground: true,
      scale: 1,
      margin: { top: "0mm", bottom: "0mm", left: "0mm", right: "0mm" }, // 模板 @page 自带边距
    });
  } finally {
    await context.close();
  }
}

/** 版本指纹取 PDF:命中缓存直返,miss 时串行渲染并写入(LRU 淘汰,按路由各留最近 5 版) */
async function getPdfForVersion(route, version) {
  const key = `${route}|${version}`;
  const hit = pdfCache.get(key);
  if (hit) {
    pdfCache.delete(key);
    pdfCache.set(key, hit); // LRU 触底提升
    return { buf: hit, cached: true };
  }
  const job = queue.then(() => renderPdf(VARIANTS[route].pageUrl));
  queue = job.catch(() => {}); // 队列吞错,不阻塞后续
  const buf = await job;
  pdfCache.set(key, buf);
  const keysForRoute = [...pdfCache.keys()].filter((k) => k.startsWith(`${route}|`));
  while (keysForRoute.length > MAX_CACHE) pdfCache.delete(keysForRoute.shift());
  return { buf, cached: false };
}

http
  .createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    const variant = VARIANTS[url.pathname];
    if (req.method !== "GET" || !variant) return res.writeHead(404).end();
    const route = url.pathname;

    (async () => {
      const version = await fetchVersion();
      const etag = `"v${version}"`;

      // 浏览器协商缓存:版本没变直接 304,零传输
      if (req.headers["if-none-match"] === etag) {
        res.writeHead(304, { ETag: etag, "cache-control": "no-cache" });
        return res.end();
      }

      const { buf, cached } = await getPdfForVersion(route, version);
      res.writeHead(200, {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="${variant.filenameAscii}"; filename*=UTF-8''${encodeURIComponent(variant.filenameCn)}`,
        "cache-control": "no-cache", // 每次带 If-None-Match 校验,版本变即重下
        etag,
        "x-pdf-cached": cached ? "hit" : "render",
      });
      res.end(buf);
      console.log(`[pdf] served ${route} v${version} ${buf.length}B ${cached ? "(cache hit)" : "(rendered)"}`);
    })().catch((e) => {
      console.error(`[pdf] failed (${route}):`, e.message);
      res.writeHead(502).end("PDF 生成失败,请稍后重试");
    });
  })
  .listen(PORT, "0.0.0.0");
