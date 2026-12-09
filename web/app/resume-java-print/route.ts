import { readFile } from "node:fs/promises";
import path from "node:path";
import { fetchPublishedResume, formatPeriod } from "@/lib/api";

/**
 * Java 方向 PDF 打印版简历(第二简历):与 /resume-print 同机制——读实体模板
 * public/resume-java-template.html,拉简历 API 实时填充 {{占位符}}。
 * 差异只在内容编排:Java/后端/大规模系统经历提主线,AI 应用四项收敛进「加分项」区。
 * 只重构线上发布版与 res/ v4 素材里的既有事实,不引入新经历;联系方式沿用 API 数据。
 * 注意:本路由不共享 /resume-print 的代码——第二简历独立演进,互不影响线上 AI 版。
 */
export const dynamic = "force-dynamic";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const sec = (title: string, no: string) =>
  `<div class="sc-t"><span class="sc-no">${no}</span>${title}<span class="sc-line"></span></div>`;

/** Java 版头部副标题(res v4 Java 版口径 + 线上「5 年 Java 背景」) */
const JAVA_HEADLINE = "Java 架构师 · 微服务专家 · 5 年 Java 后端";

/** Java 版专属摘要:Java/大规模系统主线,AI 一句话带过(数字全部来自线上素材) */
const JAVA_SUMMARY =
  "Java 架构师,5 年 Java 后端 + 3 次单体→微服务架构升级," +
  "物理机→Dubbo2→Dubbo3→K8s 全链路演进实战,技术决策风格:不停机、可回滚、最小改动。" +
  "讯飞 4 年大规模系统:年产 8000万+ 文档渲染引擎、TB 级数据处理平台、支撑 2500+ 学校," +
  "业务营收 2.1亿→9亿;带 7 人技术组、协调 30+ 项目,PMP 认证。" +
  "近两年将工程能力延伸到 AI 应用层(Agent 系统基建与企业 Agent 工作台)," +
  "Java/Python/TypeScript/Rust 按场景选型。";

/** Java 版定位标签(素材既有口径) */
const JAVA_TAGS = ["微服务架构", "Dubbo 2→3", "分布式系统", "TB 级数据", "K8s 生产迁移", "PMP 认证"];

/** 技能组主线排序:Java/架构/数据在前;「AI / Agent」压缩为末行加分,「AI 工作台」并入加分注脚 */
const GROUP_ORDER = ["Java 后端", "架构设计", "数据架构", "多语言", "前端 / 基础设施"];

/** AI/Agent 组里有生产证据的技能(名称 → 展示名),无证据项并入注释行 */
const AI_BONUS_PROOF_NAMES = [
  "Agent Harness 二开",
  "多 Agent 落地",
  "记忆系统",
  "上下文工程",
  "LangChain/LangGraph",
];

/** 职业履历的 Java 版精修文案:重排取舍(架构/规模数字在前),事实与数字不超出线上素材 */
const JAVA_EXP_OVERRIDES: Array<{ match: RegExp; summary?: string; highlights?: string[] }> = [
  {
    match: /蓝凌/,
    summary:
      "以 AI 全栈方向入职,定岗 AI 应用架构师,牵头智能体中台组;主导公司级变革项目 Teamspace 并从零设计企业级智能体中台。",
    highlights: [
      "Teamspace 公司级变革项目(企业版云端 Agent 工作台):1 FDE + 1 设计 + 1 项目经理三人小组端到端交付 ~50 万级项目并规模化复制,140+ 人日常使用,落地 7 个交付案例",
      "沉淀 AI 友好型工程方法论与企业 SkillHub(100+ Skill),开放 20+ 技能供非研发使用,推动研发组织拥抱 AI,研发人效 +40%",
      "基座 AI 化:参与蓝凌 15 年+ Java 自研基座的技术梳理,把存量企业架构转化为 AI 可理解的知识与 Skill,编写 Skill 加速一线研发",
      "landray-claw 超级个人助理:基于 LangChain4j + 蓝凌 Java PaaS 基座构建 AI 时代低代码平台,配置化产出企业级可配置、可运行、可解释的智能体应用",
      "◆ 关键数字:140+ 人日常使用 · 40%+ 研发人效提升 · 3-4 个 50 万级项目闭环 · 100+ Skill 沉淀 · 20+ 技能开放非研发",
    ],
  },
  {
    match: /指数引力|Lessie/,
    summary:
      "全球首个 People Search AI Agent(红杉投资,2025.09 全球上线,任职期间公司融资 $100 万 → $500 万)。负责工程基建层,并主导 Java 服务架构从单体物理机经 Dubbo2 演进到 Dubbo3+K8s。",
    highlights: [
      "单体物理机→Dubbo2→Dubbo3→K8s 不停机迁移:group/version 协议隔离让物理机与 K8s 共存同一 Nacos;独立 prod-k8s Profile 规避 Spring Cloud Nacos 配置加载时序问题;完整方案文档 + 48 小时并行观察 + 一键回滚",
      "五层全链路可观测体系(日均 100亿+ Token):LLM/工具/API/业务/Trace 分层采集,5 个 Kafka Topic + Flink 实时聚合,与 LangSmith 形成生产+调试双轨互补",
      "Agent 评测平台 Apex:召回(Recall@K/MRR)/ 排序(Precision@K/NDCG)/ 业务(首轮命中率)三层度量,Agent 每次迭代可回归",
      "多模型分级选型:关键决策 Claude Opus(4 级 Provider 容错)/ 批量 Review 用 Gemini Flash / 辅助任务 Haiku,按复杂度匹配精度与成本",
    ],
  },
  {
    match: /讯飞/,
    summary:
      "4 年 Java 深耕,所有技术能力的工程基石。支撑业务营收 2.1亿→9亿,主导 3 次系统架构升级(单体→微服务);管理 7 人技术组、协调 30+ 项目,为深入理解教育场景考取高中教师资格证。",
    highlights: [
      "智学网核心渲染引擎——年产 8000万+ 文档、支撑 2500+ 学校:主导 Spring+Quartz 单体 → SpringBoot+Nacos 微服务异地多活,可用性提升至 99.9%;wkhtmltopdf + Chrome Headless 双引擎渲染;ZX-Task 消息框架削峰填谷实现峰值 2000TPS(后推广为公司标准组件);分布式锁保障一致性 99.99%",
      "数据处理与运营管理平台——TB 级数据、30+ 业务模块、100+ Dubbo 服务:自研 PipeLineValve 责任链框架(处理逻辑模块化可插拔);Sharding-JDBC 水平分片查询 2s+ → 500ms;集成企业微信、银联等 15+ 外部系统;运营效率提升 200%",
      "AI 能力商业化落地:对接星火/DeepSeek 大模型,设计稳健调用框架与兜底策略,教育场景案例成为行业标杆",
      "团队与工程文化:敏捷开发流程 + Code Review(项目按时交付率 98%);周分享 + 月复盘 + 项目带教,带教 3 名初级工程师",
    ],
  },
];

/** 项目区的 Java 版白名单与精修文案(公司两大系统已在履历区详写,此处选工程广度证据);tech 为 ATS 关键词行 */
const JAVA_PROJECT_CARDS: Array<{
  match: RegExp;
  description: string;
  highlights: string[];
  tech: string[];
}> = [
  {
    // 公司项目(主人指定顺序):蓝凌 Teamspace → Lessie → 讯飞双雄;个人项目随后;本站不进 Java 版
    match: /teamspace/i,
    description:
      "蓝凌公司级变革项目 · 定制版云端 Agent 工作台(Workbody)——业界头部厂商云端 Coding Agent 工作台模式的企业级落地:需求→原型→研发→测试→交付全生命周期平台内闭环,验证「小团队 × AI Coding」规模化交付。",
    highlights: [
      "3 人小组(1 FDE + 1 设计 + 1 项目经理)端到端交付 ~50 万级项目并规模化复制,落地 7 个交付案例,140+ 人日常使用",
      "基于 K8s 的完全自主可控云端 Agent 平台(OpenSandbox 沙箱 + 钉钉 IM 集成),二开中心/咨询顾问在平台跑通闭环",
    ],
    tech: ["K8s", "Claude Code", "钉钉", "OpenSandbox"],
  },
  {
    match: /lessie/i,
    description:
      "全球首个 People Search AI Agent(红杉投资,2025.09 全球上线,任职期间融资 $100 万 → $500 万)——负责 Java 服务架构与 LLM 系统基建双主线。",
    highlights: [
      "Java 架构主线:单体物理机→Dubbo2→Dubbo3→K8s 不停机迁移,group/version 协议隔离共存同一 Nacos,完整方案文档 + 48 小时并行观察 + 一键回滚",
      "LLM 系统基建:多模型池化高可用 + 日均 100亿+ Token 五层可观测(LLM/工具/API/业务/Trace 分层采集,Kafka + Flink 实时聚合)",
    ],
    tech: ["Dubbo 3", "K8s", "Nacos", "Kafka", "Flink"],
  },
  {
    // 讯飞双雄之一:渲染引擎(履历区写架构升级主线,本卡补工程细节)
    match: /渲染引擎/,
    description:
      "智学网个性化学习报告生成核心引擎,整个产品线的基础设施——统筹解决高并发渲染、复杂模板、数据一致性、系统可观测四个核心问题;年产 8000万+ 文档、支撑 2500+ 学校、TB 级数据。",
    highlights: [
      "高并发渲染:wkhtmltopdf + Chrome Headless 双引擎架构(MathJax 公式/动态图表/高 DPI 文档生成),渲染质量提升 50%;ZX-Task 消息框架削峰填谷实现峰值 2000TPS,系统稳定性提升 80%(后推广为公司标准组件)",
      "数据一致性:分布式锁方案解决渲染并发冲突(锁粒度设计 + 死锁预防),一致性 99.99%;复杂模板引擎支持动态注入/条件渲染/数据驱动样式,大幅降低新报告开发成本",
      "可观测:SkyWalking 全链路监控 + 数据埋点 + 预警机制,问题平均响应时间从小时级缩短到分钟级(缩短 70%)",
    ],
    tech: ["SpringBoot", "Nacos", "MongoDB", "Redis", "SkyWalking"],
  },
  {
    // 讯飞双雄之二:数据处理与运营管理平台
    match: /运营管理平台/,
    description:
      "TB 级数据处理与运营管理平台:30+ 业务模块、100+ Dubbo 服务支撑智学网全域运营——从数据采集、清洗、分片到运营报表的全链路基础设施,运营效率提升 200%。",
    highlights: [
      "自研 PipeLineValve 责任链框架:处理逻辑模块化可插拔,新业务接入从周级降到天级;Sharding-JDBC 水平分片让亿级数据查询 2s+ → 500ms",
      "集成企业微信、银联等 15+ 外部系统,统一网关 + 熔断降级 + 幂等重试保障稳定;Dubbo 3 + K8s 弹性伸缩扛住开学季峰值流量",
    ],
    tech: ["Dubbo 3", "Sharding-JDBC", "MySQL", "Redis", "K8s"],
  },
  {
    match: /skill-hub/,
    description:
      "蓝凌企业 SkillHub(100+)实践的开源化延伸:团队级 Agent Skill 分发平台——门户选 skill → 一条命令装进 Claude Code / Codex,零安装零依赖。Spring Boot 4.1 + PostgreSQL 17 + React 19(TS strict)monorepo 全栈,Docker Compose 一键交付。",
    highlights: [
      "集(sp-skills,8 个 skill 四大类)与分发(skill-hub)双层架构;Anthropic Agent Skills 规范包格式,新增客户端只加一行适配",
      "安全设计:数据 skill 两层只读拦截(应用层门禁+引擎强制);凭证 example 模板 + 提交钩子拦截永不入库",
      "门户网站选 skill → 服务端渲染安装脚本 → 一条命令装进 Claude Code / Codex / WorkBuddy,零安装零依赖",
    ],
    tech: ["Spring Boot", "PostgreSQL", "React 19", "TypeScript", "Docker"],
  },
  {
    match: /^CCode/,
    description:
      "纯手撸构建的 Code Agent CLI(npm: ccode-cli):6+ 模型厂商适配,SubAgent 子代理 + RAG 向量记忆 + Web Dashboard 会话回放;453 自动化测试、持续迭代 8 个版本,多家企业一线工程师生产使用(互联网大厂 + A 股上市公司)。",
    highlights: [
      "多家企业一线工程师生产使用(互联网大厂 + A 股上市公司):一人 + CCode 交付前端/后端/全链路多模块需求",
      "SubAgent 子代理系统支持模型分级(主力 glm-5 + 子代理 glm-4.7 降本),OpenAI / Anthropic 双协议零改动接入;RAG 向量记忆系统(embedding 检索)沉淀长期上下文,Web Dashboard 支持会话回放与任务审计",
      "自举验证:SubAgent、Dashboard、记忆系统等核心模块均由 CCode 驱动自身开发完成",
    ],
    tech: ["TypeScript", "Node.js", "MCP", "RAG", "Ink 5"],
  },
  {
    match: /sip-cc/,
    description:
      "发现 Snipaste 无 GIF 录制的市场空白,用 Rust 造了一个:Win/Mac/Linux 三端,MIT 开源,CI/CD 自动构建发布三端安装包(Tauri v2)。",
    highlights: [
      "xcap 屏幕捕获 + gif crate 流式编码 + rdev 全局快捷键 + arboard 剪贴板 + 系统托盘集成",
      "CI/CD 自动构建发布 Win/Mac/Linux 三端安装包(Tauri v2),MIT 开源",
    ],
    tech: ["Rust", "Tauri v2", "TypeScript"],
  },
];

/** AI 应用 · 加分项:四项能力(编号行)+ 企业战绩注脚,全部来自线上技能证据与项目素材 */
const AI_BONUS_ROWS = [
  {
    name: "Agent Harness 二开",
    proof: "自研 CCode AgentLoop——类 Claude Code 的 harness 架构,6+ 模型厂商适配,企业工程师生产使用",
  },
  {
    name: "多 Agent 落地",
    proof: "SubAgent 并行编排;蓝凌 Teamspace 多角色 Agent 协同,3 人小组端到端交付 50 万级项目 ×7 案例",
  },
  {
    name: "记忆系统",
    proof: "Agent 会话持久化与长短期记忆设计(CCode RAG 向量记忆 / 本站 AI 问答实践)",
  },
  {
    name: "上下文工程",
    proof: "上下文压缩与分层管理——长会话不丢关键信息",
  },
  {
    name: "Agent 框架双栈",
    proof: "Java 侧 LangChain4j(蓝凌低代码平台)+ Python 侧 LangGraph(Lessie 全链路核心开发),按生态选型不站队",
  },
  {
    name: "DeepAgent 落地",
    proof: "通用推理 Agent 框架研究与企业场景落地实践",
  },
];
const AI_BONUS_FOOT =
  "企业战绩:蓝凌 Teamspace 140+ 人使用 · 企业 SkillHub 100+ Skill · Lessie 日均 100亿+ Token Agent 系统基建;Claude Code 深度用户(自费 ¥30,000+)";

/** 工程风格:履历既有事实的提炼收束(不停机/数据驱动/最小改动/团队协作),不引入新事实 */
const ENGINEERING_STYLE_ROWS = [
  "不停机演进:物理机→Dubbo2→Dubbo3→K8s 每一步 48 小时并行观察 + 一键回滚,在 15 年存量系统上只做增量升级",
  "数据驱动:一切优化有度量——峰值 2000TPS、查询 2s+ → 500ms、一致性 99.99%、可用性 99.9%、交付率 98%",
  "最小改动:优先在存量架构内自研增强(PipeLineValve / ZX-Task 均如此),能复用就不引入新依赖",
  "团队协作:PMP 项目管理方法论落地,7 人技术组管理 + 30+ 项目协调;Code Review + 带教 3 名初级工程师",
];

/** 认证行(素材既有:PMP / 高中教师资格证 / 计算机三级数据库) */
const CERT_LINE = "PMP 项目管理专业认证 · 高中教师资格证(为理解教育业务场景考取) · 计算机三级数据库";

export async function GET() {
  const [{ content: d }, template] = await Promise.all([
    fetchPublishedResume(),
    readFile(path.join(process.cwd(), "public", "resume-java-template.html"), "utf8"),
  ]);

  const p = d.profile;
  const cities = p.location?.split("期望")?.[1]?.trim() ?? p.location ?? "";

  const contact = [
    p.location ? `<div>${esc(p.location)}</div>` : "",
    p.email ? `<div>${esc(p.email)}</div>` : "",
    ...p.links.map((l) => `<div>${l.url ? `<a href="${esc(l.url)}">${esc(l.label)}</a>` : esc(l.label)}</div>`),
  ].join("");

  // ---- 技能表:Java 主线分组在前,AI/Agent 压缩为「AI 应用 · 加分」末行 ----
  const byName = new Map(d.skillGroups.map((g) => [g.name, g]));
  const mainGroups = GROUP_ORDER.map((n) => byName.get(n)).filter((g): g is NonNullable<typeof g> => Boolean(g));
  const aiGroup = byName.get("AI / Agent");

  const skillRows = [
    ...mainGroups.map((g) => {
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
    }),
    ...(aiGroup
      ? [
          (() => {
            const proofs = AI_BONUS_PROOF_NAMES.flatMap((n) => aiGroup.skills.filter((s) => s.name === n && s.proof));
            const rest = aiGroup.skills.filter((s) => !s.proof || !AI_BONUS_PROOF_NAMES.includes(s.name));
            const main = proofs
              .map(
                (s) =>
                  `<div><b>${esc(s.name)}</b><span class="sk-proof"> —— ${esc(s.proof!)}</span></div>`,
              )
              .join("");
            return `<tr><th>AI 应用 · 加分</th><td>${main}${
              rest.length ? `<div class="sk-note">${rest.map((s) => esc(s.name)).join(" · ")}</div>` : ""
            }</td></tr>`;
          })(),
        ]
      : []),
  ].join("");

  // ---- 职业履历:命中走 Java 版精修稿,未命中回退 API 原文(前 4 条) ----
  const brief = (h: string) => {
    const head = h.split(/[;；。]/)[0].trim();
    return head.length >= 16 ? head : h;
  };
  const expBlocks = d.experiences
    .map((e) => {
      const override = JAVA_EXP_OVERRIDES.find((o) => o.match.test(e.company));
      const summary = override?.summary ?? e.summary ?? "";
      const highlights = override?.highlights ?? e.highlights.slice(0, 4).map(brief);
      return `<div class="ex">
    <div class="ex-h"><span class="ex-co">${esc(e.company.split("（")[0])}${
        e.companyUrl ? ` <a href="${esc(e.companyUrl)}" style="font-size:11px;font-weight:400">官网 ↗</a>` : ""
      }</span><span class="ex-p">${esc(formatPeriod(e.start, e.end))}</span></div>
    <div class="ex-role">${esc(e.role)}${e.companyTag ? `<span class="chip">${esc(e.companyTag)}</span>` : ""}</div>
    ${summary ? `<div class="ex-sum">${esc(summary)}</div>` : ""}
    ${highlights.map((h) => `<li>${esc(h)}</li>`).join("")}
    ${e.tech.length ? `<div class="ex-tg">${e.tech.map((t) => `<span class="ex-tgi">${esc(t)}</span>`).join("")}</div>` : ""}
  </div>`;
    })
    .join("");

  // ---- 项目:Java 版白名单(未命中的既有项目留在在线版,不进本打印版) ----
  const javaProjects = JAVA_PROJECT_CARDS.map((card) => ({
    project: d.projects.find((x) => card.match.test(x.name)),
    card,
  })).filter((x): x is { project: NonNullable<typeof x.project>; card: typeof x.card } => Boolean(x.project));

  const projectCards = javaProjects
    .map(({ project: pr, card }) => {
      const kindTag =
        pr.kind === "company"
          ? `<span class="os-k company">公司项目</span>`
          : `<span class="os-k personal">个人项目</span>`;
      const link = pr.link
        ? `<a class="os-m" href="${esc(pr.link)}">${pr.kind === "company" ? "官网" : /github/i.test(pr.link) ? "GitHub 源码" : "链接"} ↗</a>`
        : "";
      return `<div class="os">
    <div class="os-h"><span class="os-n">${esc(pr.name)}${kindTag}</span>${link}</div>
    <div class="os-d">${esc(card.description)}</div>
    ${card.highlights.map((h) => `<li>${esc(h)}</li>`).join("")}
    ${card.tech.length ? `<div class="os-tg">${card.tech.map((t) => `<span class="ex-tgi">${esc(t)}</span>`).join("")}</div>` : ""}
  </div>`;
    })
    .join("");

  // ---- AI 应用 · 加分项(编号证据行) ----
  const aiBonus = `<div class="bn">
    ${AI_BONUS_ROWS.map(
      (r, i) => `<div class="bn-row"><span class="bn-no">0${i + 1}</span><span><b>${esc(r.name)}</b> —— ${esc(r.proof)}</span></div>`,
    ).join("\n    ")}
    <div class="bn-foot">${esc(AI_BONUS_FOOT)}</div>
  </div>`;

  // ---- 工程风格(05) ----
  const styleSection = `<div class="sc">
  ${sec("工程风格", "05")}
  <div class="bn">
    ${ENGINEERING_STYLE_ROWS.map(
      (r, i) => `<div class="bn-row"><span class="bn-no">0${i + 1}</span><span>${esc(r)}</span></div>`,
    ).join("\n    ")}
  </div>
</div>`;

  // ---- 教育与认证(06) ----
  const eduSection = `<div class="sc">
  ${sec("教育与认证", "06")}
  ${d.education
    .map(
      (edu) =>
        `<div class="edu-row"><span><b>${esc(edu.school)}</b> · ${esc(edu.major)}${edu.degree ? ` · ${esc(edu.degree)}` : ""}</span><span>${esc(formatPeriod(edu.start, edu.end))}</span></div>`,
    )
    .join("\n  ")}
  <div class="cert-row"><b>专业认证</b> · ${esc(CERT_LINE)}</div>
</div>`;

  const html = template
    .replace("{{NAME}}", esc(p.name))
    .replace("{{HEADLINE}}", esc(JAVA_HEADLINE))
    .replace("{{CONTACT_LINES}}", contact)
    .replace("{{SUMMARY}}", esc(JAVA_SUMMARY))
    .replace("{{TAGS}}", JAVA_TAGS.map((t) => `<span class="tag">${esc(t)}</span>`).join(""))
    .replace("{{SKILL_ROWS}}", skillRows)
    .replace("{{EXP_BLOCKS}}", expBlocks)
    .replace("{{PROJECT_CARDS}}", projectCards)
    .replace("{{AI_BONUS}}", aiBonus)
    .replace("{{STYLE_SECTION}}", styleSection)
    .replace("{{EDU_SECTION}}", eduSection)
    .replace("{{TARGET_ROLE}}", esc("Java 架构师 / 后端技术 Leader"))
    .replace("{{CITIES}}", esc(cities))
    .replace("{{EMAIL}}", esc(p.email ?? ""));

  return new Response(html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}
