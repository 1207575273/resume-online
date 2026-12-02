"use client";

import { Eye } from "lucide-react";
import { useEffect, useState } from "react";

interface VisitStats {
  todayPv: number;
  todayUv: number;
  totalPv: number;
  totalUv: number;
}

/**
 * 访问统计徽章(页面左下角):
 * 挂载时上报本次访问(POST,IP 在服务端哈希,不可还原),再拉汇总展示
 * 「今日 N 次 · M 人 / 累计」。统计链路失败则整个徽章静默不渲染,不影响页面。
 */
export function VisitBadge() {
  const [stats, setStats] = useState<VisitStats | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        // 上报本次访问(fire-and-forget,keepalive 提高送达率)
        fetch(`/api/v1/metrics/view?path=${encodeURIComponent(location.pathname)}`, {
          method: "POST",
          keepalive: true,
        }).catch(() => {});
        // 拉汇总(略等上报落库,数字含本次)
        await new Promise((r) => setTimeout(r, 350));
        const res = await fetch("/api/v1/metrics/view");
        if (!res.ok) return;
        const j = await res.json();
        if (alive) setStats(j);
      } catch {
        /* 静默 */
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (!stats) return null;

  return (
    <div
      className="no-print fixed bottom-4 left-4 z-40 select-none"
      aria-label={`今日访问 ${stats.todayPv} 次、${stats.todayUv} 人;累计 ${stats.totalPv} 次、${stats.totalUv} 人`}
      title={`今日 ${stats.todayPv} 次 · ${stats.todayUv} 人\n累计 ${stats.totalPv} 次 · ${stats.totalUv} 人`}
    >
      <div className="flex items-center gap-2 rounded-full border border-[var(--hairline)] bg-[rgba(255,255,255,0.82)] px-3.5 py-1.5 text-[11.5px] text-[var(--text-dim)] shadow-[0_4px_18px_-8px_rgba(37,44,53,0.35)] backdrop-blur-sm dark:bg-[rgba(13,13,17,0.78)]">
        <Eye className="size-3.5 text-[#91e600]" aria-hidden />
        <span className="tabular-nums">
          今日 <b className="font-semibold text-[var(--text)]">{stats.todayPv}</b> 次 ·{" "}
          <b className="font-semibold text-[var(--text)]">{stats.todayUv}</b> 人
        </span>
        <span className="opacity-40">|</span>
        <span className="tabular-nums">
          累计 <b className="font-semibold text-[var(--text)]">{stats.totalPv}</b> 次 ·{" "}
          <b className="font-semibold text-[var(--text)]">{stats.totalUv}</b> 人
        </span>
      </div>
    </div>
  );
}
