import { ArrowUpRight } from "lucide-react";
import { ContactTrigger } from "@/components/resume/contact-trigger";
import { HeroName } from "@/components/resume/hero-name";
import { HeroParallax } from "@/components/resume/hero-parallax";
import { ParticleField } from "@/components/resume/particle-field";
import { PrintButton } from "@/components/resume/print-button";
import type { ResumeProfile } from "@/lib/resume-types";

interface HeroProps {
  profile: ResumeProfile;
}

/** 简介按分号拆为要点行:前 3 段(时间线)编号展示,「公司:」前缀加粗;其余作尾注 */
function summaryPoints(summary: string): { points: Array<[lead: string, rest: string]>; tail: string } {
  return summary
    .split(/[;；]/)
    .map((x) => x.trim())
    .filter(Boolean)
    .reduce<{ points: Array<[string, string]>; tail: string }>(
      (acc, part) => {
        const m = part.match(/^(20\d{2}[^:：]+[:：])(.*)$/);
        if (m) acc.points.push([m[1], m[2]]);
        else acc.tail += (acc.tail ? "；" : "") + part;
        return acc;
      },
      { points: [], tail: "" },
    );
}

export function Hero({ profile }: HeroProps) {
  return (
    <header className="hero-shell" id="top">
      <HeroParallax>
        <ParticleField />

        {/* 手机端(max-sm)按 order 重排:标签/定位行之后直接按钮组(上移首屏),简介退到其后;
            桌面端 order 全部失效,维持原有 DOM 顺序(简介在按钮组之前) */}
        <div className="hero-content relative z-10 mx-auto flex max-w-[880px] flex-col px-6 text-center">
        <h1
          className="animate-in fade-in slide-in-from-bottom-6 duration-1000 fill-mode-both max-sm:order-1 mt-5 text-[clamp(3.4rem,9vw,5.6rem)] leading-none font-bold tracking-normal"
          style={{ animationDelay: "160ms" }}
        >
          <HeroName>{profile.name}</HeroName>
        </h1>

        <p
          className="animate-in fade-in slide-in-from-bottom-6 duration-1000 fill-mode-both max-sm:order-2 mt-6 text-xl font-medium text-[var(--text)] md:text-2xl"
          style={{ animationDelay: "280ms" }}
        >
          {profile.headline}
        </p>

        {profile.tags && profile.tags.length > 0 && (
          <div
            className="animate-in fade-in slide-in-from-bottom-4 duration-1000 fill-mode-both max-sm:order-3 mt-5 flex flex-wrap items-center justify-center gap-2"
            style={{ animationDelay: "360ms" }}
          >
            {profile.tags.map((tag) => (
              <span key={tag} className={`hero-tag ${/¥/.test(tag) ? "hero-tag-hot" : ""}`}>
                {tag}
              </span>
            ))}
          </div>
        )}

        {profile.location && (
          <p
            className="animate-in fade-in duration-1000 fill-mode-both max-sm:order-4 mt-4 text-[14px] text-[var(--text-dim)]"
            style={{ animationDelay: "400ms" }}
          >
            {profile.location}
          </p>
        )}

        <div
          className="animate-in fade-in duration-1000 fill-mode-both max-sm:order-6 mx-auto mt-7 max-w-[880px] px-2 text-left"
          style={{ animationDelay: "400ms" }}
        >
          {(() => {
            const { points, tail } = summaryPoints(profile.summary);
            return (
              <>
                <ol className="space-y-1.5">
                  {points.map(([lead, rest], index) => (
                    <li key={lead} className="hero-point">
                      <span className="hero-point-idx" aria-hidden>{index + 1}</span>
                      <span className="text-[13.5px] leading-relaxed">
                        <b className="font-semibold text-[var(--text)]">{lead}</b>
                        <span className="text-[var(--text-dim)]">{rest}</span>
                      </span>
                    </li>
                  ))}
                </ol>
                {tail && (
                  <p className="mt-3 pl-[1.5rem] text-[13px] leading-relaxed text-[var(--text-dim)] opacity-85">
                    {tail}
                  </p>
                )}
              </>
            );
          })()}
        </div>

        {/* 手机端:下载主按钮(绿色,独占一行)在前,联系方式+GitHub 降为描边次按钮同行随后;
            桌面端恢复原行式布局与原顺序(联系方式绿色主按钮 → GitHub → 下载)。
            z-20:flex 子项可用无定位 z-index——本容器的 animate-in(fill-mode both 残留
            transform)形成层叠上下文会把选单 z-80 困住,简介区(order 靠后绘制)就会盖住
            弹出选单;抬高层级后选单可正常压过简介/提示区 */}
        <div
          className="animate-in fade-in duration-1000 fill-mode-both max-sm:order-5 z-20 mt-10 flex flex-col items-center gap-3 sm:flex-row sm:flex-wrap sm:justify-center"
          style={{ animationDelay: "520ms" }}
        >
          <div className="flex w-full justify-center sm:order-3 sm:w-auto">
            <PrintButton />
          </div>
          <div className="flex items-center justify-center gap-3 sm:order-1">
            <ContactTrigger className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--hairline)] px-5 py-2.5 text-[15px] text-[var(--text-dim)] transition-colors duration-200 hover:border-[var(--text-dim)] hover:text-[var(--text)] sm:border-transparent sm:bg-[var(--accent-solid)] sm:px-6 sm:font-semibold sm:text-[#0e0e0e] sm:hover:border-transparent sm:hover:text-[#0e0e0e] sm:hover:opacity-85 sm:transition-opacity">
              联系方式
            </ContactTrigger>
            {profile.links
              .filter((link) => /github/i.test(link.url))
              .map((link) => (
                <a
                  key={link.url}
                  href={link.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--hairline)] px-5 py-2.5 text-[15px] text-[var(--text-dim)] transition-colors duration-200 hover:border-[var(--text-dim)] hover:text-[var(--text)]"
                >
                  {link.label.split(" ")[0]}
                  <ArrowUpRight className="size-3.5" aria-hidden />
                </a>
              ))}
          </div>
        </div>

        <p
          className="animate-in fade-in duration-1000 fill-mode-both max-sm:order-7 mt-14 text-[13px] text-[var(--text-dim)]"
          style={{ animationDelay: "680ms" }}
        >
          向下滚动查看经历与项目
          <span className="ml-2 inline-block" aria-hidden>↓</span>
        </p>
        </div>
      </HeroParallax>
    </header>
  );
}
