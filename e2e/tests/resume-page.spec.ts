import { expect, test } from "@playwright/test";

/**
 * 在线简历验收用例：
 * 1. 首页完整渲染（Hero / 技能 / 经历 / 项目 / 教育 / 页脚）
 * 2. 主题切换（暗 ⇄ 亮）
 * 3. 打印按钮存在（PDF 出口）
 * 4. 截图存档（暗色 + 亮色，全页）
 * 5. SEO 基础（title / meta description / JSON-LD）
 */

test.describe("在线简历首页", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    // 等待入场动画结束，避免截图截到半透明中间态
    await page.waitForTimeout(1200);
  });

  test("渲染简历核心内容", async ({ page }) => {
    await expect(page.getByRole("heading", { level: 1 })).toContainText("杨胜");
    // h1 后紧跟的副标题（headline）
    await expect(page.locator("main h1 + p")).toContainText("AI 应用架构师");

    // 整串锚定匹配:「经历」与「项目经历」是两个并列区块标题,子串正则会同时命中两个
    for (const section of ["技能", "经历", "项目经历", "教育"]) {
      await expect(page.getByRole("heading", { name: new RegExp(`^${section}$`) })).toBeVisible();
    }
    // 经历时间线与项目卡片至少各一条
    await expect(page.locator("article").first()).toBeVisible();
    await expect(page.locator("[data-slot='card']").first()).toBeVisible();
  });

  test("提供打印/下载 PDF 入口（单按钮 + 版本选单）", async ({ page, request }) => {
    // 核心约束:直链常在——服务端渲染的初始 HTML(未经任何 JS)就含两个原生 <a download> 直链,
    // 爬虫/无 JS/不点开选单右键另存都能拿到链接
    const ssr = await request.get("/");
    expect(ssr.status()).toBe(200);
    const html = await ssr.text();
    for (const [href, file] of [
      ["/resume.pdf", "杨胜-AI全栈工程师-简历.pdf"],
      ["/resume-java.pdf", "杨胜-Java方向-简历.pdf"],
    ]) {
      expect(html).toContain(`href="${href}"`);
      expect(html).toContain(`download="${file}"`);
    }

    // 单按钮展开选单;选单项仍是原生 <a href download> 直链(iOS 兼容,JS 只管开合)
    const trigger = page.getByRole("button", { name: "下载简历" });
    await expect(trigger).toBeVisible();
    await expect(trigger).toHaveAttribute("aria-haspopup", "menu");

    await trigger.click();
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");

    for (const [label, href, file] of [
      ["AI 全栈版", "/resume.pdf", "杨胜-AI全栈工程师-简历.pdf"],
      ["Java 方向版", "/resume-java.pdf", "杨胜-Java方向-简历.pdf"],
    ]) {
      const item = page.getByRole("menuitem", { name: new RegExp(label) });
      await expect(item).toHaveAttribute("href", href);
      await expect(item).toHaveAttribute("download", file);
    }

    // 可达性:ESC 收起并把焦点还给主按钮;点选单外收起
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();

    await trigger.click();
    await expect(menu).toBeVisible();
    await page.mouse.click(4, 4);
    await expect(menu).toBeHidden();
  });

  test("SEO 基础标签与结构化数据", async ({ page }) => {
    await expect(page).toHaveTitle(/杨胜|CodeYang/);
    const description = page.locator('meta[name="description"]');
    await expect(description).not.toHaveCount(0);

    const jsonLd = await page.locator('script[type="application/ld+json"]').textContent();
    expect(jsonLd).toContain("Person");
  });

  // 79fa7c0 全站视觉换血后为暖白+柠檬绿单主题(明暗切换已拆掉),截图存档不再分主题
  test("截图存档：全页与视口", async ({ page }) => {
    await page.screenshot({ path: "screenshots/home-full.png", fullPage: true });
    await page.screenshot({ path: "screenshots/home-viewport.png", fullPage: false });
  });
});

test.describe("server API", () => {
  test("健康检查与简历接口可用", async ({ request }) => {
    // web 不代理 /api（nginx 才代理），直连 server 验证
    const serverBase = process.env.E2E_API_BASE ?? "http://localhost:3001";

    const health = await request.get(`${serverBase}/api/v1/health`);
    expect(health.ok()).toBeTruthy();
    expect((await health.json()).status).toBe("ok");

    const resume = await request.get(`${serverBase}/api/v1/resume/codeyang`);
    expect(resume.ok()).toBeTruthy();
    const body = await resume.json();
    expect(body.content.profile.name).toBe("杨胜");
    expect(body.version.status).toBe("published");
  });

  test("写接口拒绝无令牌请求", async ({ request }) => {
    const serverBase = process.env.E2E_API_BASE ?? "http://localhost:3001";
    const response = await request.post(`${serverBase}/api/v1/resume/codeyang/versions`, {
      data: { label: "hack" },
    });
    // 直连 server：401（令牌校验）；经 nginx：403（仅放行 GET）——两层防御都算通过
    expect([401, 403]).toContain(response.status());
  });
});
