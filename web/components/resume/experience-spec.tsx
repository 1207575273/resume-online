import { ArrowUpRight } from "lucide-react";
import { formatPeriod } from "@/lib/api";
import { Chip } from "@/components/resume/chip";
import { Reveal } from "@/components/resume/reveal";
import type { ExperienceItem, ExperienceReference } from "@/lib/resume-types";

/** 经历头部的官网链接:与项目区「官网 ↗」同语言;缺省不渲染 */
function CompanyLink({ url }: { url?: string }) {
  if (!url) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer noopener"
      aria-label="打开公司官网"
      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--hairline)] px-3 py-1 text-[12px] font-medium text-[var(--text-dim)] transition-colors duration-200 hover:border-[var(--card-border-hover)] hover:text-[#5a7a00]"
    >
      官网
      <ArrowUpRight className="size-3.5" aria-hidden />
    </a>
  );
}

/** 证明人:电话中间四位掩码(完整号码仅线下背调流程提供) */
const maskPhone = (phone: string) => phone.replace(/(\d{3})\d{4}(\d{4})/, "$1****$2");

function ReferenceLine({ reference }: { reference?: ExperienceReference }) {
  if (!reference) return null;
  return (
    <p className="contact-card mt-3 inline-flex max-w-full flex-wrap items-center gap-x-2 rounded-lg bg-[rgba(208,249,59,0.2)] px-3 py-1.5 text-[12.5px] font-medium text-[#5a7a00] shadow-[inset_0_0_0_1px_rgba(145,230,0,0.45)]">
      <span className="font-bold">证明人</span>
      <span>{reference.name}</span>
      {reference.title && <span>· {reference.title}</span>}
      {reference.phone && <span className="font-semibold">· {maskPhone(reference.phone)}</span>}
    </p>
  );
}

/** 右列小节标题(工作职责/项目经历/主要成果) */
function SubHead({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-1.5 text-[11px] font-bold tracking-[0.16em] text-[var(--text-dim)] uppercase">
      {children}
    </p>
  );
}

/**
 * 经历卡(六段结构):岗位 / 技能标签 / 工作职责 / 项目经历 / 主要成果 / 证明人。
 * 左列:时间·公司·官网·岗位·技能标签·证明人;右列:工作职责 → 项目经历 → 主要成果。
 */
export function ExperienceSpec({ experiences }: { experiences: ExperienceItem[] }) {
  return (
    <section
      id="experience"
      className="tint bg-[var(--surface-2)] py-20 md:py-28"
      aria-labelledby="experience-heading"
    >
      <div className="mx-auto max-w-[1200px] px-5 sm:px-7">
        <h2
          id="experience-heading"
          className="mb-10 text-4xl font-semibold tracking-tight md:mb-14 md:text-[2.6rem]"
        >
          工作经历
        </h2>

        <div className="space-y-12">
          {experiences.map((exp, index) => (
            <Reveal key={`${exp.company}-${exp.start}`} delay={Math.min(index * 60, 180)}>
              <article className="exp-card relative grid gap-x-10 gap-y-6 rounded-3xl border border-[var(--hairline)] bg-[var(--surface)] p-6 md:grid-cols-[300px_1fr] md:p-8">
                {/* ── 左列:时间 / 公司·官网 / 岗位 / 技能标签 / 证明人 ── */}
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <p className="spec-time">{formatPeriod(exp.start, exp.end)}</p>
                    <CompanyLink url={exp.companyUrl} />
                  </div>
                  <h3 className="mt-2 text-lg leading-snug font-bold text-[var(--text)]">
                    {exp.company}
                  </h3>
                  <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[14.5px] text-[var(--text-dim)]">
                    <span className="font-medium text-[var(--text)]">{exp.role}</span>
                    {exp.companyTag && <span className="chip font-normal">{exp.companyTag}</span>}
                  </p>
                  {exp.tech.length > 0 && (
                    <div className="mt-4">
                      <SubHead>技能标签</SubHead>
                      <ul className="flex flex-wrap gap-1.5">
                        {exp.tech.map((item) => (
                          <Chip key={item}>{item}</Chip>
                        ))}
                      </ul>
                    </div>
                  )}
                  <ReferenceLine reference={exp.reference} />
                </div>

                {/* ── 右列:工作职责 → 项目经历 → 主要成果 ── */}
                <div className="min-w-0">
                  {exp.summary && (
                    <div className="mb-6">
                      <SubHead>工作职责</SubHead>
                      <p className="leading-relaxed text-[14.5px] text-[var(--text)]/90">
                        {exp.summary}
                      </p>
                    </div>
                  )}
                  {(() => {
                    // ◆ 前缀条目 = 成果数字(数据装在 highlights 里,规避 server 契约依赖)
                    const items = exp.highlights.map((h) => (h.startsWith("◆") ? h.slice(1).trim() : h));
                    const works = exp.highlights.filter((h) => !h.startsWith("◆"));
                    const marks = exp.outcomes ?? items.filter((_, i) => exp.highlights[i].startsWith("◆"));
                    const showWorks = works.length > 0;
                    const showMarks = marks.length > 0;
                    return (
                      <>
                        {showWorks && (
                          <div className={showMarks ? "mb-6" : ""}>
                            <SubHead>{works.length > 3 ? "主要工作" : "项目经历"}</SubHead>
                            <ul className="space-y-3">
                              {works.map((h) => (
                                <li key={h} className="flex gap-2.5 text-[14.5px] leading-relaxed">
                                  <span
                                    aria-hidden
                                    className="mt-[0.7em] h-px w-3.5 shrink-0 bg-[#91e600]/70"
                                  />
                                  <span className="text-[var(--text)]/85">{h}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {showMarks && (
                          <div>
                            <SubHead>工作成果</SubHead>
                            <ul className="flex flex-wrap gap-2">
                              {marks.map((o) => (
                                <li
                                  key={o}
                                  className="rounded-full bg-[rgba(208,249,59,0.2)] px-3.5 py-1 text-[13px] font-semibold text-[#5a7a00] shadow-[inset_0_0_0_1px_rgba(145,230,0,0.45)]"
                                >
                                  {o}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
