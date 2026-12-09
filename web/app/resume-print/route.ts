import { readFile } from "node:fs/promises";
import path from "node:path";
import { fetchPublishedResume, formatPeriod } from "@/lib/api";

/**
 * PDF 打印版简历:读 web/public/resume-template.html 实体模板(可直接浏览器打开预览版式),
 * 拉简历 API 实时填充 {{占位符}}。改样式 = 改模板文件,不碰本路由;
 * 下载链路 = 访客浏览器打印(?print=1 自动唤起),服务端零渲染依赖。
 *
 * 2026-12-09 主人定稿方向:页数上限放宽到 4 页(目标 3.5~4,信息密度优先),
 * 恢复历轮「压页/去重」中被砍的真实素材,区块顺序与 Java 版统一:
 * 基本情况 → 技能 → 职业履历 → 项目经历 → 教育/认证。
 */
export const dynamic = "force-dynamic";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** 打印版专属摘要(精炼版):能力面 + 三段战绩,一段读完 */
const PRINT_SUMMARY =
  "AI 应用架构师,大企业 × AI 初创双重经验。" +
  "全栈:Java/TypeScript/Python/Rust 四语言,产品设计→前后端→K8s 独立闭环;" +
  "AI 工程:Agent Harness 二开(自研开源 CCode)、多 Agent 落地(3 人小组交付 50 万级项目)、记忆与上下文工程、MCP/RAG 全链路。" +
  "战绩:蓝凌企业级 Agent 工作台 0→1(140+ 人使用);Lessie 全球首个 People Search Agent 基建(日均 100 亿+ Token);讯飞 4 年大规模系统(营收 2.1 亿→9 亿)。";

const sec = (title: string, no: string) =>
  `<div class="sc-t"><span class="sc-no">${no}</span>${title}<span class="sc-line"></span></div>`;

/** 方向版:ai(默认,AI 应用)/ java(Java 全栈) */
type Track = "ai" | "java";

const PRINT_SUMMARIES: Record<Track, string> = {
  ai: "", // 占位,下方 fallback 到原 PRINT_SUMMARY
  java:
    "Java 全栈工程师,5 年后端深耕 + 全栈闭环能力,大企业 × AI 初创双重经验。" +
    "后端:Spring 生态全线,自研框架推广为公司标准组件;TB 级数据架构(分库分表 2s→500ms);主导单体→Dubbo3→K8s 不停机架构演进。" +
    "全栈:TypeScript/React/Node 独立完成产品设计→前后端→部署闭环(本简历站即个人全栈作品)。" +
    "AI 工程加持:Agent Harness 二开(自研 CCode)/ 多 Agent 落地 / MCP·RAG,推动团队 AI Coding 人效 +40%。",
};

/** 技能板块整合(按方向):板块名 → 技能名列表(从 API 技能池按名匹配,带 proof) */
const TRACK_SKILLS: Record<Track, Array<{ board: string; names: string[]; note?: string }>> = {
  ai: [
    { board: "AI 工程", names: ["Agent Harness 二开", "多 Agent 落地", "记忆系统", "上下文工程", "LangChain/LangGraph", "MCP 协议", "RAG", "Skill-Hub 落地", "DeepAgent 落地", "Agent 评测体系"], note: "自费 Claude Code ¥30,000+ · AI 结对是日常" },
    { board: "工程基建 · CICD", names: ["微服务架构", "不停机迁移", "K8s", "分布式系统", "Kafka+Flink 可观测", "Docker/CI-CD", "Nginx", "Linux Shell"] },
    { board: "后端与前端", names: ["Java", "Spring Boot/Cloud", "JUC 并发", "自研框架", "MySQL 分片", "Redis 集群", "TypeScript/Node", "React/Vue", "Python", "Rust"] },
  ],
  java: [
    { board: "后端", names: ["Java", "Spring Boot/Cloud", "JUC 并发", "MyBatis-Plus", "自研框架", "设计模式"] },
    { board: "数据与中间件", names: ["MySQL 分片", "MongoDB 分片", "Redis 集群", "ElasticSearch", "Sharding-JDBC 分库分表", "Kafka+Flink 可观测"] },
    { board: "前端与全栈", names: ["TypeScript/Node", "React/Vue", "Tailwind CSS", "Python", "Rust"] },
    { board: "CICD 与基建", names: ["微服务架构", "不停机迁移", "K8s", "Docker/CI-CD", "Nginx", "Linux Shell"] },
    { board: "AI 工程（加分）", names: ["Agent Harness 二开", "多 Agent 落地", "MCP 协议", "RAG", "Skill-Hub 落地"], note: "自研开源 CCode · 企业 AI Coding 落地" },
  ],
};

export async function GET(request: Request) {
  const track: Track = new URL(request.url).searchParams.get("track") === "java" ? "java" : "ai";
  const [{ content: d }, template] = await Promise.all([
    fetchPublishedResume(),
    readFile(path.join(process.cwd(), "public", "resume-template.html"), "utf8"),
  ]);

  const p = d.profile;
  const cities = p.location?.split("期望")?.[1]?.trim() ?? p.location ?? "";

  const contact = [
    p.location ? `<div>${esc(p.location)}</div>` : "",
    p.email ? `<div>${esc(p.email)}</div>` : "",
    ...p.links.map((l) => `<div>${l.url ? `<a href="${esc(l.url)}">${esc(l.label)}</a>` : esc(l.label)}</div>`),
  ].join("");

  // 技能按方向整合板块:从技能池按名匹配(找不到的静默跳过)
  const pool = new Map<string, { proof?: string }>();
  for (const g of d.skillGroups) for (const sk of g.skills) if (!pool.has(sk.name)) pool.set(sk.name, sk);
  const boardRows = TRACK_SKILLS[track]
    .map(({ board, names, note }) => {
      const items = names.filter((n) => pool.has(n));
      if (items.length === 0) return "";
      const cells = items
        .map((n) => `<div><b>${esc(n)}</b>${pool.get(n)?.proof ? `<span class="sk-proof"> —— ${esc(pool.get(n)!.proof!)}</span>` : ""}</div>`)
        .join("");
      return `<tr><th>${esc(board)}</th><td>${cells}${note ? `<div class="sk-note">${esc(note)}</div>` : ""}</td></tr>`;
    })
    .join("");
  const skillRows = boardRows || d.skillGroups
    .map((g) => {
      const core = g.skills.filter((s) => s.proof);
      const rest = g.skills.filter((s) => !s.proof);
      const main = core.length
        ? core
            .map(
              (s) =>
                `<div><b>${esc(s.name)}</b>${s.proof ? `<span class="sk-proof"> —— ${esc(s.proof)}</span>` : ""}</div>`,
            )
            .join("")
        : g.skills.map((s) => esc(s.name)).join(" · ");
      return `<tr><th>${esc(g.name)}</th><td>${main}${
        rest.length ? `<div class="sk-note">另有 ${rest.map((s) => esc(s.name)).join(" · ")}</div>` : ""
      }${g.note ? `<div class="sk-note">${esc(g.note)}</div>` : ""}</td></tr>`;
    })
    .join("");

  /**
   * 打印版重点项目精修文案(STAR 结构:背景/规模→动作→量化结果)。
   * 素材只来自三处:线上发布版 API 数据、res/杨胜_v4_*.html 实体素材、git 历史精简前文案——不引入新事实。
   * tech 行为 ATS 关键词覆盖(与线上项目 tech 字段同源),渲染为卡内标签行。
   * 2026-12-09 恢复:OGW 拆回 3 条(e3e2207/105c8cf 精简与并句前的原文);
   * sp-skills 与 skill-hub 拆回两张独立卡(e4a2fce 合并前各自全文);
   * landray-claw(b626596/ae728cd 剔除)与本站(b626596 剔除)以 API 原文回卡。
   */
  const PRINT_OVERRIDES: Array<{
    match: RegExp;
    /** 展示名覆写(合并卡用,如 skill-hub & sp-skills);缺省用 API 项目名 */
    name?: string;
    description: string;
    highlights: string[];
    tech?: string[];
  }> = [
    {
      match: /teamspace/i,
      description:
        "蓝凌公司级变革项目 · 定制版云端 Agent 工作台（Workbody）——业界头部厂商云端 Coding Agent 工作台模式在蓝凌的企业级落地：需求→原型→研发→测试→交付全生命周期在平台内闭环，验证「小团队 × AI Coding」的规模化交付模式。",
      highlights: [
        "全流程主导前中期设计与落地：Claude Code + 钉钉 IM + K8s + OpenSandbox 沙箱隔离深度集成",
        "交付模式革新：1 FDE + 1 设计 + 1 项目经理，三人小组端到端交付 ~50 万级项目并可规模化复制，跑通 7 个交付案例",
        "140+ 人使用、20+ 人深度使用——覆盖二开中心主任、PM、HR 主管等研发之外的多方向人群",
      ],
      tech: ["Claude Code", "钉钉 IM", "K8s", "OpenSandbox"],
    },
    {
      match: /lessie/i,
      description:
        "红杉资本投资 · 全球首个 People Search AI Agent（百度百科收录，Superlinear 出品）：自然语言在全球寻找投资人、网红、企业决策者并自动建立初步联络，整合 LinkedIn/GitHub 等 100+ 平台数据，2025.09 全球上线。Agent 链路覆盖 Prompt 理解→任务规划→工具路由→多源召回→结果治理→评测闭环；任职期间公司融资 $100 万 → $500 万，负责工程基建层与架构演进。",
      highlights: [
        "五层全链路可观测体系（日均 100 亿+ Token）：LLM 成本（FallbackChatModel 拦截多模型 + 异常隔离）→ 工具成本（13 个外部 API 精确到美元）→ 业务指标 → API 成本 → 高级 Trace；5 个 Kafka Topic 分层投递 + Flink 实时聚合，与 LangSmith 生产+调试双轨互补",
        "评测平台 Apex：召回（Recall@K/MRR）· 排序（Precision@K/NDCG）· 业务（首轮命中率）三层度量，Agent 每次迭代可回归，采集数据反哺 RAG 正负向 Case",
        "单体物理机→Dubbo2→Dubbo3→K8s 不停机迁移：group/version 协议隔离共存同一 Nacos，48 小时并行观察 + 一键回滚",
        "多模型分级选型：关键决策 Claude Opus（4 级 Provider 容错）/ 批量 Review 用 Gemini Flash / 辅助任务 Haiku，按复杂度匹配精度与成本",
      ],
      tech: ["Python", "LangChain/LangGraph", "Kafka", "Flink", "K8s", "Nacos", "Dubbo3", "Claude/Gemini"],
    },
    {
      match: /ccode/i,
      description:
        "类 Claude Code 的终端 AI 编程工具（兼容其生态），从 0 到 1 独立构建的开源多模型 Code Agent CLI（npm: ccode-cli）——多家企业一线工程师生产使用（互联网大厂 + A 股上市公司），一人 + CCode 交付前端/后端/全链路多模块需求。",
      highlights: [
        "自研 AgentLoop 引擎（AsyncGenerator 事件流）：适配 Claude/GPT-4o/GLM/DeepSeek 等 6+ 模型厂商；MCP 协议 · SubAgent 并行 · 三层 Skill 生态 · 上下文压缩与会话持久化",
        "RAG 向量记忆系统（embedding 检索）沉淀长期上下文，Web Dashboard 支持会话回放与任务审计；模型分级（主力 + 子代理降本），OpenAI/Anthropic 双协议零改动接入",
        "400+ commit · 453 自动化测试 · 持续迭代 8 个版本；自举验证：SubAgent、Dashboard、记忆系统等核心模块均由 CCode 驱动自身开发完成",
      ],
      tech: ["TypeScript", "Node.js", "Ink 5", "React 18", "MCP", "RAG"],
    },
    {
      match: /open-go-work/i,
      description:
        "自建 Cloud Agent 平台：IM（微信 iLink）+ Web 双通道同一数字员工，说出目的数字员工直达——Claude Code 长驻进程池驱动，FastAPI + React 四层架构。",
      highlights: [
        // 恢复 e3e2207 精简 + 105c8cf 并句前的三条原文(三保险+消息回滚 / 企业内主导验证离职后从零构建)
        "企业级 Agent Runtime 能力：30 分钟+长任务（心跳汇报）· 热审批 MCP（110s 无人应答自动拒绝）· 任务中断恢复（重启三保险 + 消息回滚）三项已上线",
        "技能包生态（技能/指令/专家/连接器四分结构 + 三态路由）+ LiteLLM 多上游模型网关 + token 用量热力图；/plan 方案审批流，过程思考/工具调用/编排进度全事件流上屏",
        "Teamspace 思路的开源独立复刻——企业内主导验证，离职后从零构建完整开源版",
      ],
      tech: ["Claude Code", "FastAPI", "React", "LiteLLM", "SQLite"],
    },
    {
      // skill-hub & sp-skills 合并卡(PDF 版式:5 页预算下省一张卡框;两卡文案本就互引,双名保留不丢项目)
      match: /skill-hub/,
      name: "skill-hub & sp-skills — Agent Skill 生态",
      description:
        "蓝凌企业 SkillHub(100+)实践的开源化延伸:sp-skills 沉淀 Skill 本体(8 个独立可用,一条 npx 命令装进任意工程),skill-hub 负责团队分发——门户网站选 skill → 服务端渲染安装脚本 → 一条命令装进 Claude Code / Codex / WorkBuddy,零安装零依赖。",
      highlights: [
        "集与分发双层架构:从企业内发现 Skill 流通问题,到开源化验证;覆盖数据查询 / 信息采集 / 内容生产 / 研发排查四大类",
        "安全设计:数据 skill 两层只读拦截(应用层门禁 + 引擎强制),凭证 example 模板 + 提交钩子拦截永不入库;PolyForm 双重授权边界清晰",
        "Anthropic Agent Skills 规范包格式,客户端支持收敛为一张适配表;Spring Boot 4.1 + PostgreSQL 17 + React 19(TS strict)monorepo 全栈",
      ],
      tech: ["Spring Boot", "PostgreSQL", "React 19", "TypeScript", "Claude Code Skills", "Docker"],
    },
    {
      // 讯飞渲染引擎:履历区已有「架构升级」主句,本卡补 v4 素材里的工程细节(双引擎/锁/监控),与履历互补不重复
      match: /渲染引擎/,
      description:
        "智学网个性化学习报告生成核心引擎，整个产品线的基础设施——统筹解决高并发渲染、复杂模板、数据一致性、系统可观测四个核心问题；年产 8000万+ 文档、支撑 2500+ 学校、TB 级数据。",
      highlights: [
        "高并发渲染：wkhtmltopdf + Chrome Headless 双引擎架构（MathJax 公式/动态图表/高 DPI 文档生成），渲染质量提升 50%；ZX-Task 消息框架削峰填谷实现峰值 2000TPS，系统稳定性提升 80%（后推广为公司标准组件）",
        "数据一致性：分布式锁方案解决渲染并发冲突（锁粒度设计 + 死锁预防），一致性 99.99%；复杂模板引擎支持动态注入/条件渲染/数据驱动样式，大幅降低新报告开发成本",
        "可观测：SkyWalking 全链路监控 + 数据埋点 + 预警机制，问题平均响应时间从小时级缩短到分钟级（缩短 70%）",
      ],
      tech: ["SpringBoot", "Nacos", "MongoDB", "Redis", "SkyWalking"],
    },
  ];

  /**
   * PDF 项目区白名单(4 页版恢复扩容,Teamspace 提权首卡):
   * - landray-claw 回卡(ae728cd 剔除):智能体中台 0→1,API 原文两条;
   * - sp-skills / skill-hub 拆回两张独立卡(e4a2fce 合并前的各自全文),API 原文;
   * - 本站回卡(b626596 剔除):全栈闭环证据,API 原文。
   * 无 override 的卡直接用 API 全量 highlights(不再 slice/brief 截断)。
   */
  const pick = (re: RegExp) => d.projects.find((x) => re.test(x.name));
  const javaOrder = [
    pick(/渲染引擎/),
    pick(/运营管理平台/),
    pick(/teamspace/i),
    pick(/lessie/i),
    pick(/本站|codeyang-resume/),
    pick(/ccode/i),
  ].filter((x): x is NonNullable<typeof x> => Boolean(x));
  const pdfProjects = track === "java" ? javaOrder : [
    pick(/teamspace/i),
    // landray-claw 不进 AI 版项目区(主人要求弱化;蓝凌经历仍在工作经历区完整呈现)
    pick(/lessie/i),
    pick(/ccode/i),
    pick(/open-go-work/i),
    pick(/skill-hub/), // sp-skills 已并入上卡(PDF 合并版,网站端两卡仍独立)
    pick(/渲染引擎/),
    pick(/本站|codeyang-resume/),
  ].filter((x): x is NonNullable<typeof x> => Boolean(x));

  const projectCards = pdfProjects
    .map((pr) => {
      const override = PRINT_OVERRIDES.find((o) => o.match.test(pr.name));
      const shownName = override?.name ?? pr.name;
      const description = override?.description ?? pr.description;
      const highlights = override ? override.highlights : (pr.highlights ?? []);
      const tech = override?.tech ?? pr.tech ?? [];
      const kindTag =
        pr.kind === "company"
          ? `<span class="os-k company">公司项目</span>`
          : `<span class="os-k personal">个人项目</span>`;
      const link = pr.link
        ? `<a class="os-m" href="${esc(pr.link)}">${pr.kind === "company" ? "官网" : /github/i.test(pr.link) ? "GitHub 源码" : "链接"} ↗</a>`
        : "";
      return `<div class="os">
    <div class="os-h"><span class="os-n">${esc(shownName)}${kindTag}</span>${link}</div>
    <div class="os-d">${esc(description)}</div>
    ${highlights.map((h) => `<li>${esc(h)}</li>`).join("")}
    ${tech.length ? `<div class="os-tg">${tech.map((t) => `<span class="ex-tgi">${esc(t)}</span>`).join("")}</div>` : ""}
  </div>`;
    })
    .join("");

  /**
   * 职业履历(4 页版恢复全量):渲染 API summary 定位句(此前 AI 版不渲染)、
   * highlights 完整呈现(去掉 brief() 截断与 EXP_DEDUP 卡片去重——卡片在项目区,
   * 履历是公司视角的时间线叙事,两者并存不再互相裁剪)、tech 标签行恢复。
   */
  const expBlocks = d.experiences
    .map((e) => {
      return `<div class="ex">
    <div class="ex-h"><span class="ex-co">${esc(e.company.split("（")[0])}${
        e.companyUrl ? ` <a href="${esc(e.companyUrl)}" style="font-size:11px;font-weight:400">官网 ↗</a>` : ""
      }</span><span class="ex-p">${esc(formatPeriod(e.start, e.end))}</span></div>
    <div class="ex-role">${esc(e.role)}${e.companyTag ? `<span class="chip">${esc(e.companyTag)}</span>` : ""}</div>
    ${e.summary ? `<div class="ex-sum">${esc(e.summary)}</div>` : ""}
    ${e.highlights.map((h) => `<li>${esc(h)}</li>`).join("")}
    ${e.tech.length ? `<div class="ex-tg">${e.tech.map((t) => `<span class="ex-tgi">${esc(t)}</span>`).join("")}</div>` : ""}
  </div>`;
    })
    .join("");

  /** 认证行(素材既有,与 Java 版同源:PMP / 高中教师资格证 / 计算机三级数据库) */
  const CERT_LINE = "PMP 项目管理专业认证 · 高中教师资格证（为理解教育业务场景考取） · 计算机三级数据库";

  const eduSection = d.education.length
    ? `<div class="sc edu-compact">
  ${sec("教育背景", "04")}
  ${d.education
    .map(
      (edu) =>
        `<div class="edu-row"><span><b>${esc(edu.school)}</b> · ${esc(edu.major)}${edu.degree ? ` · ${esc(edu.degree)}` : ""}</span><span>${esc(formatPeriod(edu.start, edu.end))}</span></div>`,
    )
    .join("")}
  <div class="cert-row"><b>专业认证</b> · ${esc(CERT_LINE)}</div>
</div>`
    : "";

  const html = template
    .replace("<body>", `<body class="track-${track}">`)
    .replace("{{NAME}}", esc(p.name))
    .replace("{{HEADLINE}}", esc(p.headline))
    .replace("{{CONTACT_LINES}}", contact)
    .replace("{{SUMMARY}}", track === "ai" ? PRINT_SUMMARY : PRINT_SUMMARIES.java)
    .replace("{{TAGS}}", (p.tags ?? []).map((t) => `<span class="tag">${esc(t)}</span>`).join(""))
    .replace("{{SKILL_ROWS}}", skillRows)
    .replace("{{EXP_BLOCKS}}", expBlocks)
    .replace("{{PROJECT_CARDS}}", projectCards)
    .replace("{{EDU_SECTION}}", eduSection)
    .replace("{{TARGET_ROLE}}", esc(p.headline.split("·")[0]?.trim() ?? ""))
    .replace("{{CITIES}}", esc(cities))
    .replace("{{EMAIL}}", esc(p.email ?? ""));

  return new Response(html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}
