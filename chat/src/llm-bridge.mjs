// LiteLLM 会话桥(与 pty-bridge 同接口的 drop-in 替换,详见 docs/ai-chat-plan.md)
//
// 动机:claude CLI 每会话冷启动数秒(唤醒慢)+ 常驻子进程吃内存;
// 本桥改为 HTTP 流式直调 LiteLLM 网关(OpenAI 兼容 /v1/chat/completions):
//   - 会话 = 进程内 messages 数组(system 简历上下文 + 多轮 user/assistant)
//   - 首 token < 1s,无常驻子进程,kill() 即 AbortController
//   - 回调协议与 pty-bridge 完全一致(onDelta/onResult/onExit),ws-gateway 零改动
//
// 依赖:仅 node 原生 fetch(零 SDK、零新依赖)。

const DEFAULT_BASE = "http://ogw-litellm:4000";

/**
 * 创建一个 LiteLLM HTTP 会话(接口对齐 pty-bridge.createClaudeSession)。
 * @param {{
 *   sessionId: string,
 *   systemPrompt?: string,
 *   model?: string,                 // LiteLLM alias(如 glm-5.3 / glm-5.3-flash)
 *   env?: object,                   // 读 CHAT_LITELLM_BASE_URL / CHAT_LITELLM_API_KEY
 *   onDelta?: (netText: string) => void,
 *   onResult?: (fullText: string) => void,
 *   onExit?: (code: number|null, reason: 'exit'|'killed'|'error') => void,
 * }} opts
 * @returns {{sendUserMessage(text: string): boolean, kill(): void, pid: number|null}}
 */
export function createClaudeSession({
  sessionId,
  systemPrompt = "",
  model = "glm-5.3",
  env = process.env,
  onDelta,
  onResult,
  onExit,
}) {
  const log = (...args) => console.error(`[llm-bridge ${sessionId}]`, ...args);
  const baseUrl = (env.CHAT_LITELLM_BASE_URL || DEFAULT_BASE).replace(/\/+$/, "");
  const apiKey = env.CHAT_LITELLM_API_KEY || "sk-resume-chat";
  // 优先级:调用方显式传入(gateway 的 set_model/默认配置) > env > 兜底
  const llmModel = model || env.CHAT_LITELLM_MODEL || "glm-5.3";

  /** 会话历史(不含 system;每次请求前置 system) */
  const history = [];
  let controller = null; // 当前请求的 AbortController(kill 用)
  let killedByUs = false;
  let finished = false;

  const finish = (code, reason) => {
    if (finished) return;
    finished = true;
    try {
      onExit?.(code, reason);
    } catch (err) {
      log("onExit 回调异常(已吞):", err?.message ?? err);
    }
  };

  async function round(text) {
    history.push({ role: "user", content: text });
    controller = new AbortController();
    let full = "";
    try {
      const res = await fetch(`${baseUrl}/v1/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: llmModel,
          stream: true,
          messages: [
            ...(systemPrompt ? [{ role: "system", content: systemPrompt }] : []),
            ...history,
          ],
        }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const errText = await res.text().catch(() => "");
        log("HTTP", res.status, errText.slice(0, 200));
        finish(-1, "error");
        return;
      }

      // SSE 流解析:data: {...} → choices[0].delta.content
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const payload = trimmed.slice(5).trim();
          if (payload === "[DONE]") continue;
          try {
            const j = JSON.parse(payload);
            const delta = j.choices?.[0]?.delta?.content;
            if (delta) {
              full += delta;
              onDelta?.(delta);
            }
          } catch {
            /* 非 JSON 行(心跳/注释)忽略 */
          }
        }
      }
      history.push({ role: "assistant", content: full });
      try {
        onResult?.(full);
      } catch (err) {
        log("onResult 回调异常(已吞):", err?.message ?? err);
      }
      // 会话不因单轮结束而退出(与 claude CLI 常驻语义一致);仅在 kill/错误时 onExit
    } catch (err) {
      if (killedByUs || err?.name === "AbortError") {
        finish(null, "killed");
      } else {
        log("请求失败:", err?.message ?? err);
        finish(-1, "error");
      }
    } finally {
      controller = null;
    }
  }

  return {
    sendUserMessage(text) {
      if (finished) return false;
      round(text).catch((err) => log("round 未捕获异常(已吞):", err?.message ?? err));
      return true;
    },
    kill() {
      if (killedByUs) return;
      killedByUs = true;
      controller?.abort();
      if (!controller) finish(null, "killed"); // 空闲时直接收口
    },
    pid: null,
  };
}
