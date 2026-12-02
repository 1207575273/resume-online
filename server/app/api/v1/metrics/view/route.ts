import { handle, ok } from "@/interfaces/http/api";
import { getPrismaClient } from "@/infrastructure/prisma/client";
import { createHash } from "node:crypto";

export const dynamic = "force-dynamic";

/**
 * 页面访问统计(轻量自建,隐私友好):
 * - POST /api/v1/metrics/view:记一次 PV。IP 取 X-Forwarded-For 首段,SHA-256 哈希落库(不可还原);
 *   失败静默(统计不影响页面)。
 * - GET  /api/v1/metrics/view:汇总(今日/累计的 PV 与 UV)。公网只读。
 */

const prisma = getPrismaClient();

const ipHashOf = (request: Request): string => {
  const fwd = request.headers.get("x-forwarded-for") ?? "";
  const ip = fwd.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
  return createHash("sha256").update(ip).digest("hex").slice(0, 32);
};

const today = () => new Date().toISOString().slice(0, 10);

export async function POST(request: Request) {
  return handle(request, async () => {
    try {
      const url = new URL(request.url);
      const path = url.searchParams.get("path") ?? "/";
      await prisma.pageView.create({
        data: { ipHash: ipHashOf(request), path: path.slice(0, 120), day: today() },
      });
    } catch (error) {
      console.warn("page_view 记录失败(忽略)", error);
    }
    return ok({ recorded: true });
  });
}

export async function GET(request: Request) {
  return handle(request, async () => {
    const day = today();
    const [todayPv, todayUv, totalPv, totalUv] = await Promise.all([
      prisma.pageView.count({ where: { day } }),
      prisma.pageView.groupBy({ by: ["ipHash"], where: { day } }).then((r) => r.length),
      prisma.pageView.count(),
      prisma.pageView.groupBy({ by: ["ipHash"] }).then((r) => r.length),
    ]);
    return ok({ day, todayPv, todayUv, totalPv, totalUv });
  });
}
