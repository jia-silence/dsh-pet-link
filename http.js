import { spawn } from 'node:child_process';
import { ROUTE_PREFIX, DEFAULT_PET, PET_ID_RE } from './core.js';
// ── 基础工具 ────────────────────────────────────────────────────────────────

/** 只接受 http://127.0.0.1|localhost|[::1]:port 形态的地址。 */
export function localOriginOf(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:') return null;
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) return null;
    if (!url.port) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** 从 webServer 服务取本机回环地址（端口每次启动都变，必须运行时取）。 */
export function resolveOrigin(ctx) {
  let ws;
  try {
    ws = ctx.get('webServer');
  } catch {
    return null;
  }
  if (!ws) return null;
  try {
    const local = localOriginOf(ws.origin);
    if (local) return local;
  } catch {
    /* 尚未 listen */
  }
  try {
    if (typeof ws.port === 'number' && ws.port > 0) return `http://127.0.0.1:${ws.port}`;
  } catch {
    /* ignore */
  }
  return null;
}

/**
 * 0.3.0 的 webServer 默认要求认证：`?token=` 只在 `GET /` 上被接受，
 * 其余请求必须带 `dsh-auth-*` cookie。这里先要一个带 launch token 的入口地址。
 */
export function resolveEntryUrl(ctx, origin) {
  try {
    const connection = ctx.get('connection');
    if (connection && typeof connection.authenticatedUrl === 'function') {
      const url = connection.authenticatedUrl(origin);
      if (typeof url === 'string' && url) return url;
    }
  } catch {
    /* 旧版没有这个服务，退回事件 */
  }
  try {
    const ws = ctx.get('webServer');
    if (ws && typeof ctx.emit === 'function') {
      const entries = [];
      ctx.emit(ws, 'webserver/entry-url', origin, entries);
      const open = Array.isArray(entries)
        ? entries.find((entry) => entry && entry.open && typeof entry.url === 'string' && entry.url)
        : undefined;
      if (open) return open.url;
    }
  } catch {
    /* ignore */
  }
  return null;
}

/** origin → { cookie, expiresAt }；换 cookie 的 promise 也缓存，避免并发重复换。 */
export const authCookies = new Map();
export const authCookiePending = new Map();

/**
 * 用 launch token 请求根路径换一张浏览器登录 cookie（303 + Set-Cookie）。
 * 换不到就返回 null，让业务请求自己报 401，别把认证失败藏成别的错。
 */
export async function getAuthCookie(ctx, origin) {
  const cached = authCookies.get(origin);
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.cookie;
  const pending = authCookiePending.get(origin);
  if (pending) return pending;
  const task = (async () => {
    const entry = resolveEntryUrl(ctx, origin);
    if (!entry) return null;
    let token = null;
    try {
      token = new URL(entry).searchParams.get('token');
    } catch {
      return null;
    }
    if (!token) return null;
    const res = await fetch(`${origin}/?token=${encodeURIComponent(token)}`, {
      method: 'GET',
      redirect: 'manual',
      headers: { accept: 'text/html' },
    });
    try {
      await res.arrayBuffer();
    } catch {
      /* 只关心响应头 */
    }
    const list = typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : [res.headers.get('set-cookie')];
    for (const raw of list) {
      if (typeof raw !== 'string') continue;
      const pair = raw.split(';', 1)[0].trim();
      if (pair.startsWith('dsh-auth-') && pair.includes('=')) {
        authCookies.set(origin, { cookie: pair, expiresAt: Date.now() + 12 * 60 * 60 * 1000 });
        return pair;
      }
    }
    return null;
  })().finally(() => {
    authCookiePending.delete(origin);
  });
  authCookiePending.set(origin, task);
  return task;
}

export function petIdOf(raw) {
  const id = raw === undefined || raw === null || raw === '' ? DEFAULT_PET : String(raw).trim();
  if (!PET_ID_RE.test(id)) throw new Error(`pet-harness: 桌宠 id 不合法：${JSON.stringify(raw)}`);
  return id;
}

/**
 * 调一次 pet 的 HTTP 接口。业务失败（ok:false）与协议失败（非 2xx）都抛错，
 * 让模型看到原因，而不是拿到一个假装成功的空结果。
 */
export async function callPet(ctx, { method, path, query, body, timeoutMs = 15_000, signal }) {
  const origin = resolveOrigin(ctx);
  if (!origin) throw new Error('pet-harness: webServer 服务不可用，拿不到本机端口（当前 profile 没有网页端？）');
  const search = query && Object.keys(query).length > 0 ? `?${new URLSearchParams(query)}` : '';
  const url = `${origin}${ROUTE_PREFIX}${path}${search}`;
  const init = { method, signal: combineSignals(timeoutMs, signal), redirect: 'error' };
  const headers = {};
  if (body !== undefined) {
    headers['content-type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  let cookie = null;
  try {
    cookie = await getAuthCookie(ctx, origin);
  } catch {
    /* 换不到就匿名请求，401 会由下面的协议错误带出来 */
  }
  if (cookie) headers.cookie = cookie;
  if (Object.keys(headers).length > 0) init.headers = headers;
  const res = await fetch(url, init);
  const raw = await res.text();
  let data = null;
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error(`pet-harness: 应答不是 JSON（HTTP ${res.status}）：${raw.slice(0, 200)}`);
    }
  }
  if (data && data.ok === false) {
    const reason = typeof data.reason === 'string' ? data.reason : 'error';
    const message = typeof data.message === 'string' ? data.message : '';
    throw new Error(`pet-harness: ${reason}${message ? `：${message}` : ''}`);
  }
  if (!res.ok) throw new Error(`pet-harness: HTTP ${res.status}：${raw.slice(0, 200)}`);
  if (data === null || typeof data !== 'object') {
    throw new Error(`pet-harness: 应答结构异常（HTTP ${res.status}）：${raw.slice(0, 120)}`);
  }
  return data;
}

/**
 * 把大肥鱼的主动敲门交给同进程的 dsh-bots-chart（原 dsh-qq-bots）：用它自己的 QQ 机器人在三人小群里
 * 真 @小鲸。走宿主已认证的本机路由（和设置页同一套 launch-token → cookie），
 * 不经过小鲸的 DSH 会话，也不写两份。QQ 不可用时直接抛错，由 tickKnock 记账，不静默双投。
 */
export async function sendKnockToQqGroup(ctx, text, targets, signal) {
  const origin = resolveOrigin(ctx);
  if (!origin) throw new Error('敲门：webServer 服务不可用，拿不到本机端口');
  const headers = { 'content-type': 'application/json' };
  let cookie = null;
  try {
    cookie = await getAuthCookie(ctx, origin);
  } catch {
    /* 换不到就匿名请求，让 401 显式报出来 */
  }
  if (cookie) headers.cookie = cookie;
  const res = await fetch(`${origin}/dsh-bots-chart/api/group-proactive`, {
    method: 'POST',
    headers,
    // targets 只作她漏写 @ 时的兜底；正文里她自己写的 @小鲸 / @主人 优先。
    body: JSON.stringify(Array.isArray(targets) && targets.length ? { text, targets } : { text }),
    redirect: 'error',
    signal: combineSignals(25_000, signal),
  });
  const raw = await res.text();
  let data = null;
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error(`敲门：QQ 群接口应答不是 JSON（HTTP ${res.status}）：${raw.slice(0, 160)}`);
    }
  }
  if (!res.ok || !data || data.ok !== true) {
    const detail = data && typeof data.error === 'string' ? data.error : raw.slice(0, 200) || `HTTP ${res.status}`;
    throw new Error(`敲门：${detail}`);
  }
  return data;
}

export const textRenderer = (format) => (_args, value) => [{ type: 'text', text: format(value) }];

export const sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('pet-harness: 插件已卸载'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('pet-harness: 插件已卸载'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });

/** 子进程统一登记：卸载时一起收掉，避免热重载后旧进程还活着。 */
export const activeChildren = new Set();
export function spawnTracked(...args) {
  const child = spawn(...args);
  activeChildren.add(child);
  child.on('close', () => activeChildren.delete(child));
  child.on('error', () => activeChildren.delete(child));
  return child;
}

/** 超时 + 插件生命周期，两个信号取并集。 */
export function combineSignals(timeoutMs, extra) {
  const timeout = AbortSignal.timeout(timeoutMs);
  if (!extra) return timeout;
  return typeof AbortSignal.any === 'function' ? AbortSignal.any([timeout, extra]) : timeout;
}
