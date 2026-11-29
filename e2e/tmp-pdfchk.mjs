import { chromium } from "@playwright/test";
const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });
await page.emulateMedia({ media: "print" });
await page.goto("https://resume.nodetime.top/resume-print", { waitUntil: "networkidle" });
const r = await page.evaluate(() => {
  const d = document.querySelector('.hd-desc')?.textContent ?? "";
  const skills = document.querySelector('.sk-table')?.textContent ?? "";
  return {
    摘要_全栈: d.includes("全栈能力") && d.includes("四语言全线"),
    摘要_AI工程: d.includes("AI 工程") && d.includes("Harness 二开"),
    摘要_多Agent: d.includes("多 Agent 落地") && d.includes("50 万级"),
    技能表_四新项: ["Harness 二开","多 Agent 落地","记忆系统","上下文工程"].every(k => skills.includes(k)),
  };
});
console.log(JSON.stringify(r));
await browser.close();
