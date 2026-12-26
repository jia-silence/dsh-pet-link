import { DEFAULT_PET, callPet, loadState, updateState } from './core.js';
// ── 事件通知：宿主事件 → 大肥鱼的气泡 ────────────────────────────────────────
//
// 只弹气泡：走 /broadcast（surface=any），不经过它的模型、不写它的记忆、不花额度。
// 事件源与 dsh-pet 自己的通知同源：session/event 的 approval/asked、turn/end、
// ask_user_question 的 tool/call，以及 agent/error。子代理/委派会话一律不提醒——
// 你等的是主对话，不是某一路子代理跑完。

export const NOTIFY_TEXT_MAX = 140;
/** 两条气泡之间至少隔 4 秒，避免一波事件把屏幕刷满。 */
export const NOTIFY_GAP_MS = 4_000;
/** 同一句话 60 秒内不重复弹。 */
export const NOTIFY_REPEAT_MS = 60_000;

export const notifyRuntime = { sent: 0, lastText: '', lastAt: 0, lastError: '' };

export function notifyEnabled() {
  const state = loadState();
  return state.notify?.enabled !== false;
}

export function setNotifyEnabled(enabled) {
  updateState((state) => {
    state.notify = { ...(state.notify ?? {}), enabled };
  });
}

export function clipNotify(text) {
  const flat = String(text).replace(/\s+/g, ' ').trim();
  return flat.length > NOTIFY_TEXT_MAX ? `${flat.slice(0, NOTIFY_TEXT_MAX - 1)}…` : flat;
}

export function isSubagentSession(session) {
  const header = session?.header;
  if (!header || typeof header !== 'object') return false;
  if (header.origin === 'subagent') return true;
  return typeof header.delegationDepth === 'number' && header.delegationDepth > 0;
}

/** 弹一条气泡；失败只记 lastError，绝不把事件监听搞崩。force=true 绕过开关（只给 test 用）。 */
export async function pushBubble(ctx, text, { force = false } = {}) {
  if (!force && !notifyEnabled()) return false;
  const now = Date.now();
  if (now - notifyRuntime.lastAt < NOTIFY_GAP_MS) return false;
  if (text === notifyRuntime.lastText && now - notifyRuntime.lastAt < NOTIFY_REPEAT_MS) return false;
  // 先占坑再发：并发事件不会同时通过节流（P2-09）
  notifyRuntime.lastAt = now;
  notifyRuntime.lastText = text;
  const safe = redactSensitive(text);
  try {
    await callPet(ctx, {
      method: 'POST',
      path: '/broadcast',
      query: { pet: DEFAULT_PET, surface: 'any' },
      body: { text: clipNotify(safe), duration: 9_000 },
      timeoutMs: 5_000,
    });
    notifyRuntime.sent += 1;
    notifyRuntime.lastError = '';
    return true;
  } catch (err) {
    notifyRuntime.lastError = String(err?.message ?? err);
    return false;
  }
}

/** 通知里别带本机路径（P2-09）。 */
export const redactSensitive = (text) =>
  String(text ?? '')
    .replace(/[A-Za-z]:\\[^\s"'，。；）)]+/g, '…')
    .replace(/\/(?:Users|home)\/[^\s"'，。；）)]+/g, '…');

export function notifyTextOf(event) {
  const type = event?.type;
  const data = event?.data ?? {};
  if (type === 'approval/asked') {
    const tool = String(data.toolName ?? data.tool ?? data.name ?? '').trim();
    const reason = String(data.reason ?? '').trim();
    return `⚠️ 有个权限确认要点一下${tool ? `：${tool}` : ''}${reason ? `（${reason}）` : ''}`;
  }
  if (type === 'tool/call' && String(data.name ?? '') === 'ask_user_question') {
    return '❓ 我在等你回答一个问题';
  }
  if (type === 'turn/end') {
    const kind = data.reason?.kind;
    if (kind === 'completed') return '✅ 这一轮跑完啦';
    if (kind === 'error') {
      const message = String(data.reason?.error?.message ?? '').trim();
      return `❌ 这一轮出错了${message ? `：${message}` : ''}`;
    }
    if (kind === 'max-tokens') return '⚠️ 输出被截断了';
    return null;
  }
  return null;
}

/** 挂上事件监听；ctx.effect 卸载时会替我们调返回的清理函数。 */
export function installNotifyWatcher(ctx) {
  return ctx.effect(() => {
    const offSession = ctx.on('session/event', (session, event) => {
      if (isSubagentSession(session)) return;
      const text = notifyTextOf(event);
      if (text) void pushBubble(ctx, text);
    });
    const offError = ctx.on('agent/error', (payload) => {
      const message = String(payload?.error?.message ?? '').trim();
      void pushBubble(ctx, `❌ 生成失败${message ? `：${message}` : ''}`);
    });
    return () => {
      try {
        offSession?.();
      } catch {
        /* 卸载阶段的失败不该再抛 */
      }
      try {
        offError?.();
      } catch {
        /* ignore */
      }
    };
  }, 'pet-harness: 事件通知');
}
