import { expect, test } from "@playwright/test";

/**
 * 第二简历(Java 方向)验收用例：
 * 1. /resume-java-print 打印页渲染（Java 主线编排 + AI 加分区）
 * 2. PDF 路由 /resume-java.pdf：200 + application/pdf + attachment + RFC 5987 中文文件名无乱码
 * 3. 桌面与手机 UA 各验一遍（下载头不随 UA 变化，防中间层按 UA 改写）
 *
 * PDF 服务地址默认 pdf 容器直连(:3002)；跑 nginx 全链路时用 E2E_PDF_BASE 指向入口，
 * 与 E2E_API_BASE(server :3001) 同一约定。
 */
const PDF_BASE = process.env.E2E_PDF_BASE ?? "http://localhost:3002";
const CN_FILENAME_ENCODED = encodeURIComponent("杨胜-Java方向-简历.pdf");

test.describe("Java 方向打印页", () => {
  test("渲染 Java 主线编排与 AI 加分区", async ({ page }) => {
    await page.goto("/resume-java-print");

    // Java 主线：headline 与核心数字来自线上发布版素材
    await expect(page.locator(".hd-name")).toContainText("杨胜");
    await expect(page.locator(".hd-sub")).toContainText("Java 架构师");
    await expect(page.locator(".hd-desc")).toContainText("2.1亿→9亿");
    await expect(page.locator(".hd-desc")).toContainText("PMP");

    // 分节结构：核心技能 → 职业履历 → 项目 → AI 应用 · 加分项 → 教育与认证
    for (const title of ["核心技能", "职业履历", "项目经历", "AI 应用 · 加分项", "教育与认证"]) {
      await expect(page.locator(".sc-t", { hasText: title })).toBeVisible();
    }

    // AI 四项收进加分区(编号证据行)，技能表带「AI 应用 · 加分」行
    for (const item of ["Agent Harness 二开", "多 Agent 落地", "记忆系统", "上下文工程"]) {
      await expect(page.locator(".bn-row", { hasText: item })).toBeVisible();
    }
    await expect(page.locator(".sk-table th", { hasText: "AI 应用 · 加分" })).toBeVisible();

    // 沿用现有数据：联系方式与在线版一致
    await expect(page.locator(".hd-r")).toContainText("yang1207575273@163.com");
  });
});

test.describe("Java 方向 PDF 路由", () => {
  for (const ua of [
    { label: "桌面 UA", value: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36" },
    {
      label: "手机 UA",
      value: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1",
    },
  ]) {
    test(`${ua.label}：200 + application/pdf + attachment + 中文文件名无乱码`, async ({ request }) => {
      const response = await request.get(`${PDF_BASE}/resume-java.pdf`, {
        headers: { "User-Agent": ua.value },
      });
      expect(response.status()).toBe(200);
      expect(response.headers()["content-type"]).toContain("application/pdf");

      const disposition = response.headers()["content-disposition"];
      expect(disposition).toContain("attachment");
      // RFC 5987：中文文件名以 UTF-8 百分号编码下发，解码后应为「杨胜-Java方向-简历.pdf」
      expect(disposition).toContain(`filename*=UTF-8''${CN_FILENAME_ENCODED}`);
      expect(decodeURIComponent(disposition)).toContain("杨胜-Java方向-简历.pdf");

      // 响应体是合法 PDF(魔术头)，且非空
      const body = await response.body();
      expect(body.length).toBeGreaterThan(1000);
      expect(body.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    });
  }

  test("AI 全栈版 /resume.pdf 行为不受影响", async ({ request }) => {
    const response = await request.get(`${PDF_BASE}/resume.pdf`);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("application/pdf");
    expect(decodeURIComponent(response.headers()["content-disposition"])).toContain("杨胜-AI全栈工程师-简历.pdf");
    expect((await response.body()).subarray(0, 5).toString("latin1")).toBe("%PDF-");
  });

  test("两份 PDF 页数 ≤4(内容恢复后页数上限放宽)", async ({ request }) => {
    // Chromium 生成的 Pages 树带未压缩 /Count N(页面对象计数),取最大值即总页数
    for (const route of ["/resume.pdf", "/resume-java.pdf"]) {
      const response = await request.get(`${PDF_BASE}${route}`);
      expect(response.status()).toBe(200);
      const latin = (await response.body()).toString("latin1");
      const counts = [...latin.matchAll(/\/Count (\d+)/g)].map((m) => Number(m[1]));
      const pages = Math.max(...counts);
      expect(pages).toBeGreaterThan(0);
      expect(pages).toBeLessThanOrEqual(4);
    }
  });

  test("首页下载选单:桌面与手机视口点选项均触发原生下载", async ({ page }) => {
    // 走首页真实访客路径:点主按钮展开选单 → 点选项(原生 <a download> 直链)触发下载;
    // 手机视口同时覆盖窄屏选单不溢出、点击交互可用(非 hover-only)。
    // 4 次真实下载(双视口×双版本)+ 2 次整页加载,放宽用例超时(默认 30s 贴边会翻车)
    test.setTimeout(90_000);
    for (const viewport of [
      { label: "桌面", size: { width: 1440, height: 900 } },
      { label: "手机", size: { width: 375, height: 667 } },
    ]) {
      await page.setViewportSize(viewport.size);
      await page.goto("/");
      for (const [label, fileName] of [
        ["AI 全栈版", "杨胜-AI全栈工程师-简历.pdf"],
        ["Java 方向版", "杨胜-Java方向-简历.pdf"],
      ]) {
        await page.getByRole("button", { name: "下载简历" }).click();
        const [download] = await Promise.all([
          page.waitForEvent("download"),
          page.getByRole("menuitem", { name: new RegExp(label) }).click(),
        ]);
        expect(download.suggestedFilename()).toBe(fileName);
      }
    }
  });
});
