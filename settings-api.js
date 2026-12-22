/**
 * dsh-pet-link 设置页的同源 HTTP 接口（v2.0.0）。
 *
 * 只做「路由 + 读请求体 + 回 JSON」这点杂活；真正的状态读写和动作处理留在 index.js，
 * 和 13 个 agent 工具共用同一套函数和同一份 state，不另起一套配置。
 *
 * 路由由宿主 webServer 挂在前缀 SETTINGS_ROUTE 下：
 *   GET  {SETTINGS_ROUTE}/api/state   读一份给界面看的状态快照
 *   POST {SETTINGS_ROUTE}/api/action  执行一个动作（body: { action, ... })
 */

export const SETTINGS_ROUTE = '/dsh-pet-link';
const API_PREFIX = SETTINGS_ROUTE + '/api';
const MAX_BODY_BYTES = 64 * 1024;

function sendJson(res, status, data) {
  if (res.writableEnded) return;
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
    'x-content-type-options': 'nosniff',
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let done = false;
    req.on('data', (chunk) => {
      if (done) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += buf.length;
      if (size > MAX_BODY_BYTES) {
        done = true;
        reject(Object.assign(new Error('请求体过大'), { status: 413 }));
        try {
          req.destroy();
        } catch {
          /* ignore */
        }
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => {
      if (done) return;
      done = true;
      resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', (err) => {
      if (done) return;
      done = true;
      reject(err);
    });
  });
}

/**
 * @param {{ getSnapshot: () => Promise<object> | object, act: (action: string, payload: object) => Promise<any> | any }} deps
 * @returns {(req: any, res: any) => Promise<void>}
 */
export function createSettingsHandler({ getSnapshot, act }) {
  return async function handle(req, res) {
    try {
      const url = new URL(String(req.url ?? '/'), 'http://127.0.0.1');
      // 前缀路由有的宿主会剥掉前缀、有的不会：两种形态都认。
      let pathname = url.pathname;
      if (pathname === SETTINGS_ROUTE) pathname = '/';
      else if (pathname.startsWith(SETTINGS_ROUTE + '/')) pathname = pathname.slice(SETTINGS_ROUTE.length);

      const method = String(req.method ?? 'GET').toUpperCase();

      if (pathname === '/api/state') {
        if (method !== 'GET') return sendJson(res, 405, { ok: false, error: '只支持 GET' });
        const snapshot = await getSnapshot();
        return sendJson(res, 200, { ok: true, snapshot });
      }

      if (pathname === '/api/action') {
        if (method !== 'POST') return sendJson(res, 405, { ok: false, error: '只支持 POST' });
        let payload;
        try {
          const raw = await readBody(req);
          payload = raw ? JSON.parse(raw) : {};
        } catch (err) {
          const status = err?.status === 413 ? 413 : 400;
          return sendJson(res, status, { ok: false, error: status === 413 ? '请求体过大' : '请求不是合法的 JSON' });
        }
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
          return sendJson(res, 400, { ok: false, error: '请求体必须是 JSON 对象' });
        }
        const action = typeof payload.action === 'string' ? payload.action.trim() : '';
        if (!action) return sendJson(res, 400, { ok: false, error: '缺少 action' });
        try {
          const result = await act(action, payload);
          return sendJson(res, 200, { ok: true, ...(result && typeof result === 'object' ? result : {}) });
        } catch (err) {
          return sendJson(res, 400, { ok: false, error: String(err?.message ?? err).slice(0, 400) });
        }
      }

      return sendJson(res, 404, { ok: false, error: 'not found' });
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: String(err?.message ?? err).slice(0, 400) });
    }
  };
}

/** 给宿主用：把 handler 登记到 webServer 前缀下，返回 disposer。 */
export function registerSettingsRoute(webServer, handler) {
  if (!webServer || typeof webServer.register !== 'function') return null;
  return webServer.register({ kind: 'prefix', path: SETTINGS_ROUTE, handler });
}

export { API_PREFIX, MAX_BODY_BYTES };
