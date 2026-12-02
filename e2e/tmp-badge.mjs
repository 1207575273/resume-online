import { chromium } from "@playwright/test";
const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto("https://resume.nodetime.top", { waitUntil: "networkidle" });
await page.waitForTimeout(800);
const r = await page.evaluate(() => {
  const badge = document.querySelector('[aria-label^="今日访问"]');
  if (!badge) return { 渲染: false };
  const rect = badge.getBoundingClientRect();
  return {
    渲染: true,
    位置: `left:${Math.round(rect.left)} bottom:${Math.round(window.innerHeight - rect.bottom)}`,
    文本: badge.textContent?.replace(/\s+/g, " ").trim().slice(0, 50),
  };
});
console.log(JSON.stringify(r));
await browser.close();
