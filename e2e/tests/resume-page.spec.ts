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

  test("手机视口：下载按钮组上移首屏、层级与顺序正确", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("/");

    const dl = page.getByRole("button", { name: "下载简历" });
    const contact = page.getByRole("button", { name: "联系方式" });
    const github = page.getByRole("link", { name: /github/i }).first();
    const firstPoint = page.locator(".hero-point").first();

    const dlBox = await dl.boundingBox();
    const contactBox = await contact.boundingBox();
    const githubBox = await github.boundingBox();
    const pointBox = await firstPoint.boundingBox();

    // 上移首屏:下载按钮在标签/定位行之后、简介要点之前(移动端顺序)
    expect(dlBox).toBeTruthy();
    expect(dlBox.y).toBeLessThan(pointBox.y);
    // 下载按钮独占一行:联系方式+GitHub 在其下一行且同行
    expect(contactBox.y).toBeGreaterThan(dlBox.y + dlBox.height - 1);
    expect(Math.abs(contactBox.y - githubBox.y)).toBeLessThan(4);

    // sticky 头部不截断:导航链接无横向裁切(自适应收窄/省略号兜底)
    const clipped = await page.evaluate(() =>
      Array.from(document.querySelectorAll(".site-nav .nav-link")).map(
        (a) => a.scrollWidth - a.clientWidth,
      ),
    );
    for (const d of clipped) expect(d).toBeLessThanOrEqual(1);
  });

  test("手机视口：统计芯片两列完整展示不裁切", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("/");

    const chips = page.locator(
      '.stat-marquee ul:not([aria-hidden="true"]) > li > div[aria-label]',
    );
    await expect(chips).toHaveCount(12, { timeout: 5000 });
    const boxes: Array<{ x: number; y: number; width: number; height: number }> = [];
    for (let i = 0; i < 12; i++) boxes.push(await chips.nth(i).boundingBox());

    // 每片都在视口内(完整两列,右缘不裁)
    for (const b of boxes) {
      expect(b.x).toBeGreaterThanOrEqual(-0.5);
      expect(b.x + b.width).toBeLessThanOrEqual(375.5);
    }
    // 两列排布:前两片同行,第三片换行
    expect(Math.abs(boxes[0].y - boxes[1].y)).toBeLessThan(4);
    expect(boxes[2].y).toBeGreaterThan(boxes[0].y + boxes[0].height - 1);
  });

  test("浏览统计在页脚展示且不与问 AI 悬浮按钮重叠", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("/");

    const badge = page.getByLabel(/今日访问 \d+ 次/);
    await expect(badge).toBeVisible({ timeout: 8000 });
    // 已退出左下悬浮,挂在页脚内
    expect(await badge.evaluate((el) => Boolean(el.closest("footer")))).toBe(true);

    await page.locator("footer").scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    const b = await badge.boundingBox();
    const ai = await page.getByRole("button", { name: /问 AI/ }).boundingBox();
    expect(b).toBeTruthy();
    expect(ai).toBeTruthy();
    const overlap =
      b.x < ai.x + ai.width &&
      ai.x < b.x + b.width &&
      b.y < ai.y + ai.height &&
      ai.y < b.y + b.height;
    expect(overlap).toBe(false);
  });

  test("桌面回归：按钮组行式布局与顺序不变", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");

    const contactBox = await page.getByRole("button", { name: "联系方式" }).boundingBox();
    const githubBox = await page.getByRole("link", { name: /github/i }).first().boundingBox();
    const dlBox = await page.getByRole("button", { name: "下载简历" }).boundingBox();
    const pointBox = await page.locator(".hero-point").first().boundingBox();

    // 同一行,顺序:联系方式 → GitHub → 下载简历
    expect(Math.abs(contactBox.y - dlBox.y)).toBeLessThan(4);
    expect(contactBox.x).toBeLessThan(githubBox.x);
    expect(githubBox.x).toBeLessThan(dlBox.x);
    // 简介要点仍在按钮组上方(桌面顺序未回归)
    expect(pointBox.y).toBeLessThan(contactBox.y);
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

test.describe("AI 版打印页(/resume-print)", () => {
  test("区块顺序统一且恢复内容在场:技能→职业履历→项目经历→教育", async ({ page }) => {
    await page.goto("/resume-print");

    // 统一区块顺序:基本情况(头部) → 技能 → 职业履历 → 项目经历 → 教育/认证收尾。
    // 编号与标题一一对应地断言(01 技能/02 履历/03 项目/04 教育),
    // 防「只换编号不换区块」或「顺序对但编号错位」两类回归。
    const titles = (await page.locator(".sc-t").allTextContents()).map((t) =>
      t.replace(/\s+/g, ""),
    );
    expect(titles).toEqual([
      "01专业技能",
      "02职业履历",
      "03项目经历",
      "04教育背景",
    ]);

    // 恢复检查:履历区带回 summary 定位行,Lessie 四条亮点未被去重删条
    await expect(page.locator(".ex-sum").first()).toBeVisible();
    await expect(
      page.locator(".ex", { hasText: "指数引力" }).locator("li"),
    ).toHaveCount(4, { timeout: 5000 });

    // 恢复检查:landray-claw/本站 回卡,sp-skills/skill-hub 拆回两张独立卡
    for (const name of ["landray-claw", "skill-hub", "sp-skills", "codeyang-resume"]) {
      await expect(page.locator(".os-n", { hasText: name }).first()).toBeVisible();
    }
  });
});
