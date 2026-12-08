"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, FileDown } from "lucide-react";

/**
 * 下载简历：单按钮 + 点击展开选版本选单（AI 全栈版 / Java 方向版）。
 * 选单项是原生 <a href download> 直链——iOS Safari 走系统下载管理器直接存「文件」，
 * 不用 fetch→blob→a[download]（线上踩坑 ae02671：手机点后跳 blob UUID 死链）。
 * JS 只负责选单开合，绝不参与下载本身。
 * 直链常在：选单永远渲染进 SSR 初始 HTML，默认 hidden 属性收起、打开只切显隐——
 * 爬虫 / 无 JS / 不点开选单右键另存的场景都能拿到链接（不做成「打开才挂载」）。
 * 桌面与触屏同为点击展开（不做 hover-only，触屏没 hover）；ESC / 点选单外 /
 * 焦点移出选单收起，ESC 收起时把焦点还给主按钮；窄屏选单宽度受 vw 约束不溢出。
 */
const VARIANTS = [
  { label: "AI 全栈版", file: "杨胜-AI全栈工程师-简历.pdf", href: "/resume.pdf" },
  { label: "Java 方向版", file: "杨胜-Java方向-简历.pdf", href: "/resume-java.pdf" },
];

export function PrintButton() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      // 点选单外收起（含触屏）
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="no-print relative"
      onBlur={(e) => {
        // 焦点整个移出组件（含选单项间的移动不算）才收起
        if (!rootRef.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[var(--accent-solid)] px-6 py-2.5 text-[15px] font-semibold text-[#0e0e0e] shadow-[0_10px_30px_-12px_rgba(145,230,0,0.55)] transition-opacity duration-200 hover:opacity-85 sm:border sm:border-[var(--hairline)] sm:bg-transparent sm:px-5 sm:font-normal sm:text-[var(--text-dim)] sm:shadow-none sm:transition-colors sm:duration-200 sm:hover:border-[var(--text-dim)] sm:hover:text-[var(--text)] sm:hover:opacity-100"
      >
        <FileDown className="size-4" aria-hidden />
        下载简历
        <ChevronDown
          className={`size-3.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>

      {/* 永远渲染(SSR 直链常在),默认 hidden 收起,打开只切显隐——JS 不挂载/卸载节点 */}
      <div
        role="menu"
        aria-label="选择简历版本"
        hidden={!open}
        className="absolute left-1/2 top-full z-[80] mt-2 w-max max-w-[min(20rem,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-2xl border border-[rgba(145,230,0,0.35)] bg-white p-1.5 shadow-[0_18px_50px_-18px_rgba(37,44,53,0.4)]"
      >
        {VARIANTS.map((v) => (
          <a
            key={v.href}
            role="menuitem"
            href={v.href}
            download={v.file}
            onClick={() => setOpen(false)}
            className="flex flex-col gap-0.5 rounded-xl px-3.5 py-2.5 transition-colors duration-150 hover:bg-[rgba(244,251,232,0.85)]"
          >
            <span className="text-[13.5px] font-semibold text-[var(--text)]">{v.label}</span>
            <span className="block max-w-full truncate text-[11px] text-[var(--text-dim)]">{v.file}</span>
          </a>
        ))}
      </div>
    </div>
  );
}
