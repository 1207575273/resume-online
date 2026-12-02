-- 页面访问明细表(隐私:只存 IP 哈希)
CREATE TABLE "page_views" (
    "id" SERIAL NOT NULL,
    "ip_hash" TEXT NOT NULL,
    "path" TEXT NOT NULL DEFAULT '/',
    "day" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "page_views_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "page_views_day_idx" ON "page_views"("day");
CREATE INDEX "page_views_day_ip_hash_idx" ON "page_views"("day", "ip_hash");
