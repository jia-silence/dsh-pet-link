/**
 * 意图账本：小鲸和桌宠共用的一份「想做清单」。
 *
 * 设计约束（见 文档/意图调度-设计草案.md）：
 * - 纯数据 + 纯函数，不碰宿主、不发请求，方便单测；
 * - 写盘原子替换；读失败**绝不**当成空账本（用 error 标记挡住调度和覆盖）；
 * - 结构严格校验，坏数据隔离 + 标记，等人明确 reset；
 * - 时区固定 America/Toronto，不跟机器本地时区漂。
 *
 * @module dsh-pet-link/intents
 */
import fs from 'node:fs';
import path from 'node:path';

export const INTENT_VERSION = 1;
export const DEFAULT_DAILY_BUDGET = 6;
export const QUIET_START_HOUR = 23;
export const QUIET_END_HOUR = 8;
/** 同一条意图两次唤醒之间至少隔 24 小时。 */
export const WAKE_GAP_MS = 24 * 3600_000;
/** 失败后的退避：10 分钟 / 1 小时 / 6 小时。 */
export const BACKOFF_MS = [10 * 60_000, 3600_000, 6 * 3600_000];
export const DEFAULT_TZ = 'America/Toronto';

const OWNERS = new Set(['xiaojing', 'dafeiyu']);
const ACTIVE = new Set(['pending', 'snoozed']);
const STATUSES = new Set(['pending', 'doing', 'done', 'abandoned', 'snoozed', 'failed']);
const ID_RE = /^it_\d{8}_[a-z0-9]{4}$/;

export function emptyLedger() {
  return { version: INTENT_VERSION, intents: [] };
}

/** 严格校验：结构不对就抛，调用方转成 loadError:'schema'。 */
export function validateLedger(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('ledger: 不是对象');
  if (raw.version !== INTENT_VERSION) throw new Error('ledger: version 不对');
  if (!Array.isArray(raw.intents)) throw new Error('ledger: intents 不是数组');
  for (const it of raw.intents) {
    if (!it || typeof it !== 'object' || Array.isArray(it)) throw new Error('ledger: 条目不是对象');
    if (typeof it.id !== 'string' || !ID_RE.test(it.id)) throw new Error('ledger: id 格式不对');
    if (!OWNERS.has(it.owner)) throw new Error('ledger: owner 不对');
    if (typeof it.title !== 'string' || !it.title.trim()) throw new Error('ledger: title 为空');
    if (!STATUSES.has(it.status)) throw new Error('ledger: status 不对');
    if (!isFiniteDate(it.dueAt)) throw new Error('ledger: dueAt 不是时间');
  }
  return { version: INTENT_VERSION, intents: raw.intents };
}

/** 坏账本标记：存在就禁止调度、禁止覆盖，直到 pet_intent action=reset。 */
export function errorMarkerPath(filePath) {
  return `${filePath}.error`;
}

function markBroken(filePath, kind) {
  try {
    fs.writeFileSync(errorMarkerPath(filePath), `${JSON.stringify({ at: new Date().toISOString(), kind })}\n`, 'utf8');
    return true;
  } catch {
    // 标记写不进去就不许隔离原文件：留着坏文件，下次读还会失败，预算不会被重置
    return false;
  }
}

export function loadIntents(filePath) {
  if (fs.existsSync(errorMarkerPath(filePath))) {
    return { ...emptyLedger(), loadError: 'marked' };
  }
  let raw;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch (err) {
    if (err?.code === 'ENOENT') return emptyLedger();
    return { ...emptyLedger(), loadError: `read:${err?.code ?? 'error'}` };
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // 先打标记成功，再隔离坏文件；标记失败就留着坏文件，重启后依然读失败（预算不重置）
    if (markBroken(filePath, 'parse')) {
      try {
        fs.renameSync(filePath, `${filePath}.corrupt-${Date.now()}`);
      } catch {
        /* ignore */
      }
    }
    return { ...emptyLedger(), loadError: 'parse' };
  }
  try {
    return validateLedger(parsed);
  } catch {
    markBroken(filePath, 'schema');
    return { ...emptyLedger(), loadError: 'schema' };
  }
}

/** 原子写：先写同目录临时文件，再 rename。失败返回 false，不抛；坏账本没恢复前不覆盖。 */
export function saveIntents(filePath, ledger) {
  if (fs.existsSync(errorMarkerPath(filePath))) return false;
  let body;
  try {
    body = `${JSON.stringify(validateLedger(ledger), null, 2)}\n`;
  } catch {
    return false;
  }
  const tmp = `${filePath}.tmp-${process.pid}`;
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(tmp, body, 'utf8');
    fs.renameSync(tmp, filePath);
    return true;
  } catch {
    try {
      fs.rmSync(tmp, { force: true });
    } catch {
      /* ignore */
    }
    return false;
  }
}

/** 人工恢复：先备份现有文件（可能已损坏），再清标记、写空账本；备份失败就不重置。 */
export function resetLedger(filePath) {
  try {
    if (fs.existsSync(filePath)) {
      fs.copyFileSync(filePath, `${filePath}.corrupt-${Date.now()}`);
    }
  } catch {
    return false;
  }
  try {
    fs.rmSync(errorMarkerPath(filePath), { force: true });
  } catch {
    /* ignore */
  }
  return saveIntents(filePath, emptyLedger());
}

export function newIntentId(now = Date.now(), tz = DEFAULT_TZ) {
  return `it_${dayKeyOf(now, tz).replace(/-/g, '')}_${Math.random().toString(36).slice(2, 6)}`;
}

export function isFiniteDate(value) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

/** 墙上时间（指定时区）→ UTC 毫秒；迭代两次消 DST 歧义。 */
function zonedTimeToUtc(y, mo, d, h, mi, s, tz) {
  const target = Date.UTC(y, mo - 1, d, h, mi, s);
  let ts = target;
  for (let i = 0; i < 2; i++) {
    const p = zonedParts(ts, tz);
    ts += target - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  }
  return ts;
}

/** 严格解析：接受 ISO、'YYYY-MM-DD HH:mm'（按 Toronto 墙上时间）、+2h/+30m/+1d。 */
export function parseDueAt(value, now = Date.now(), tz = DEFAULT_TZ) {
  const raw = String(value ?? '').trim();
  if (!raw) return new Date(now).toISOString();
  const rel = /^\+(\d+)\s*(m|h|d)$/i.exec(raw);
  if (rel) {
    const n = Number(rel[1]);
    const unit = rel[2].toLowerCase();
    const ms = unit === 'm' ? 60_000 : unit === 'h' ? 3600_000 : 24 * 3600_000;
    return new Date(now + n * ms).toISOString();
  }
  const local = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(raw);
  if (local) {
    const y = Number(local[1]);
    const mo = Number(local[2]);
    const d = Number(local[3]);
    const h = Number(local[4]);
    const mi = Number(local[5]);
    const s = Number(local[6] || 0);
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) {
      throw new Error(`intent: 日期不存在「${raw}」`);
    }
    const ts = zonedTimeToUtc(y, mo, d, h, mi, s, tz);
    const back = zonedParts(ts, tz);
    if (back.year !== y || back.month !== mo || back.day !== d || back.hour !== h || back.minute !== mi) {
      throw new Error(`intent: 日期不存在「${raw}」`);
    }
    return new Date(ts).toISOString();
  }
  const t = Date.parse(raw);
  if (!Number.isFinite(t)) throw new Error(`intent: 看不懂的时间「${raw}」，用 ISO 或 +2h`);
  return new Date(t).toISOString();
}

export function formatDue(dueAt, tz = DEFAULT_TZ) {
  const t = Date.parse(dueAt);
  if (!Number.isFinite(t)) return String(dueAt ?? '');
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: tz, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date(t));
}

export function addIntent(ledger, input, now = Date.now()) {
  const owner = OWNERS.has(input.owner) ? input.owner : 'xiaojing';
  const title = String(input.title ?? '').trim().slice(0, 120);
  if (!title) throw new Error('intents: title 不能为空');
  const dueAt = input.dueAt ?? new Date(now).toISOString();
  if (!isFiniteDate(dueAt)) throw new Error(`intents: dueAt 不是时间（${dueAt}）`);
  const intent = {
    id: input.id || newIntentId(now),
    owner,
    title,
    why: String(input.why ?? '').slice(0, 300),
    dueAt: new Date(Date.parse(dueAt)).toISOString(),
    status: 'pending',
    createdAt: new Date(now).toISOString(),
    updatedAt: new Date(now).toISOString(),
    source: String(input.source ?? 'self').slice(0, 200),
    retry: 0,
    maxRetry: Number.isFinite(Number(input.maxRetry)) ? Math.max(1, Number(input.maxRetry)) : 3,
    lastWakeAt: 0,
    lastAttemptAt: 0,
    inFlightAt: 0,
    inFlightId: '',
    notes: String(input.notes ?? '').slice(0, 2000),
  };
  ledger.intents.push(intent);
  return intent;
}

export function updateIntent(ledger, id, patch, now = Date.now()) {
  if (typeof id !== 'string' || !id) throw new Error('intents: 需要 id');
  const it = ledger.intents.find((x) => x.id === id);
  if (!it) throw new Error(`intents: 找不到 ${id}`);
  if (patch.status !== undefined && !STATUSES.has(patch.status)) {
    throw new Error(`intents: 未知状态 ${patch.status}`);
  }
  Object.assign(it, patch, { updatedAt: new Date(now).toISOString() });
  return it;
}

/** 处理完写回：done/abandoned/failed 都清掉唤醒节流，不再排队。 */
export function finishIntent(ledger, id, status = 'done', now = Date.now()) {
  if (!['done', 'abandoned', 'failed'].includes(status)) throw new Error(`intents: finish 不接受 ${status}`);
  return updateIntent(ledger, id, { status, inFlightAt: 0, inFlightId: '' }, now);
}

/** 改期：状态回 snoozed，清失败计数；保留 lastWakeAt，避免「改期」被当成绕过 24 小时闸门。 */
export function snoozeIntent(ledger, id, dueAt, now = Date.now()) {
  if (dueAt === undefined || dueAt === null || String(dueAt).trim() === '') {
    throw new Error('intents: snooze 需要新的到期时间');
  }
  const due = Date.parse(dueAt);
  if (!Number.isFinite(due)) throw new Error(`intents: dueAt 不是时间（${dueAt}）`);
  return updateIntent(
    ledger,
    id,
    { status: 'snoozed', dueAt: new Date(due).toISOString(), retry: 0, lastAttemptAt: 0, inFlightAt: 0, inFlightId: '' },
    now,
  );
}

/** 把某一刻拆成指定时区的年月日时分（Intl，不依赖本地时区）。 */
export function zonedParts(now, tz = DEFAULT_TZ) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  const parts = {};
  for (const part of fmt.formatToParts(new Date(now))) if (part.type !== 'literal') parts[part.type] = part.value;
  return { year: +parts.year, month: +parts.month, day: +parts.day, hour: +parts.hour, minute: +parts.minute, second: +parts.second };
}

export function isQuiet(now, startHour = QUIET_START_HOUR, endHour = QUIET_END_HOUR, tz = DEFAULT_TZ) {
  const { hour: h } = zonedParts(now, tz);
  return startHour <= endHour ? h >= startHour && h < endHour : h >= startHour || h < endHour;
}

export function backoffFor(retry) {
  // retry = 第几次失败（从 1 起）：1 → 10 分钟，2 → 1 小时，3+ → 6 小时
  const n = Math.max(1, Number(retry) || 1);
  return BACKOFF_MS[Math.min(n - 1, BACKOFF_MS.length - 1)];
}

/**
 * 现在该唤醒哪些意图（纯函数）。
 * @returns {Array<object>} 按 dueAt 升序，最多 limit 条
 */
export function dueIntents(ledger, opts = {}) {
  const now = Number(opts.now ?? Date.now());
  const quiet = opts.ignoreQuiet ? false : isQuiet(now, opts.quietStart, opts.quietEnd, opts.tz);
  if (quiet) return [];
  if ((Number(opts.wakesToday) || 0) >= (Number(opts.dailyBudget) || DEFAULT_DAILY_BUDGET)) return [];
  const limit = Number(opts.limit) || 3;
  const gap = Number(opts.wakeGapMs) || WAKE_GAP_MS;
  const out = [];
  for (const it of ledger.intents) {
    if (!it || !ACTIVE.has(it.status)) continue;
    const due = Date.parse(it.dueAt);
    if (!Number.isFinite(due) || due > now) continue;
    const lastWake = Number(it.lastWakeAt) || 0;
    if (lastWake && now - lastWake < gap) continue;
    // 投递中（in-flight）不重投：等上一轮结算
    const flight = Number(it.inFlightAt) || 0;
    if (flight && now - flight < 10 * 60_000) continue;
    const retry = Number(it.retry) || 0;
    const lastAttempt = Number(it.lastAttemptAt) || 0;
    if (retry > 0 && lastAttempt && now - lastAttempt < backoffFor(retry)) continue;
    out.push(it);
  }
  out.sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
  return out.slice(0, limit);
}

/** 每次处理都留一行账：谁、哪条、结果。 */
export function appendLog(filePath, entry) {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.appendFileSync(filePath, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`, 'utf8');
    return true;
  } catch {
    return false;
  }
}

/** 心跳槽位判定（纯函数）：整点后 30±10 分钟内、命中 slots 才返回 'HH'（quietEndHour=0 即全天不静默）。 */
export function heartbeatSlotAt(now, slots = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22], quietEndHour = 0, minute = 30, window = 10, tz = DEFAULT_TZ) {
  const p = zonedParts(now, tz);
  if (p.hour < quietEndHour) return null;
  if (!Array.isArray(slots) || !slots.includes(p.hour)) return null;
  if (Math.abs(p.minute - minute) > window) return null;
  return String(p.hour).padStart(2, '0');
}

/** 'YYYY-MM-DD HH'，用于「这一拍叫过了」的幂等键。 */
export function slotKeyOf(now, tz = DEFAULT_TZ) {
  const p = zonedParts(now, tz);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')} ${String(p.hour).padStart(2, '0')}`;
}

/** 'YYYY-MM-DD'（指定时区），每日预算/跨天用。 */
export function dayKeyOf(now, tz = DEFAULT_TZ) {
  const p = zonedParts(now, tz);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}
