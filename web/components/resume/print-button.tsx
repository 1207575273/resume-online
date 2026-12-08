import { FileDown } from "lucide-react";

/**
 * 下载 PDF 简历:原生直链导航(/resume.pdf → pdf 容器渲染 /resume-print 打印模板)。
 * 服务端 Content-Disposition: attachment(+RFC 5987 文件名)→ 各端浏览器原生下载,
 * iOS Safari 走系统下载管理器直接存「文件」。
 * 不用 fetch→blob→a[download]:iOS 会把 blob: 链接当当前页导航而非下载,且同步
 * revokeObjectURL 会掐断加载——线上踩坑:手机点击后跳到 blob UUID 死链(404 页)。
 *
 * 双简历直链并排:AI 全栈版(/resume.pdf,原按钮不动)+ Java 方向版(/resume-java.pdf,
 * pdf 容器同服务双路由渲染 /resume-java-print 模板);不引入 JS 菜单/浮层,窄屏 flex-wrap 换行堆叠。
 */
const LINK_CLASS =
  "no-print inline-flex cursor-pointer items-center gap-2 rounded-full border border-[var(--hairline)] px-5 py-2.5 text-[15px] text-[var(--text-dim)] transition-colors duration-200 hover:border-[var(--text-dim)] hover:text-[var(--text)]";

export function PrintButton() {
  return (
    <span className="flex flex-wrap items-center justify-center gap-3">
      <a href="/resume.pdf" download="杨胜-AI全栈工程师-简历.pdf" className={LINK_CLASS}>
        <FileDown className="size-4" aria-hidden />
        下载 PDF 简历
      </a>
      <a href="/resume-java.pdf" download="杨胜-Java方向-简历.pdf" className={LINK_CLASS}>
        <FileDown className="size-4" aria-hidden />
        下载 Java 版简历
      </a>
    </span>
  );
}
