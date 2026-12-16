/**
 * intents.js 自测：不依赖宿主，跑完即删临时目录。
 * 用法：node test-intents.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  addIntent,
  appendLog,
  backoffFor,
  formatDue,
  parseDueAt,
  resetLedger,
  heartbeatSlotAt,
  slotKeyOf,
  dueIntents,
  emptyLedger,
  errorMarkerPath,
  finishIntent,
  isQuiet,
  loadIntents,
  saveIntents,
  snoozeIntent,
  updateIntent,
} from './intents.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'intents-test-'));
const file = path.join(dir, 'intents.json');
const log = path.join(dir, 'intents.log');
const at = (iso) => Date.parse(iso);
const noon = at('2026-12-18T12:00:00-05:00');

// 1. 空账本 + 写入读回
let ledger = emptyLedger();
assert.deepEqual(ledger.intents, []);

// 2. 新增：默认状态、id、时间
const a = addIntent(ledger, { owner: 'xiaojing', title: '写意图调度', dueAt: '2026-12-18T09:00:00-05:00', source: 'm09940' }, noon);
assert.equal(a.status, 'pending');
assert.match(a.id, /^it_\d{8}_/);
assert.equal(a.owner, 'xiaojing');
assert.throws(() => addIntent(ledger, { title: '' }), /title/);
assert.throws(() => addIntent(ledger, { title: 'x', dueAt: '不是时间' }), /dueAt/);

// 3. 原子写 + 读回
assert.equal(saveIntents(file, ledger), true);
const back = loadIntents(file);
assert.equal(back.intents.length, 1);
assert.equal(loadIntents(path.join(dir, 'missing.json')).intents.length, 0);

// 4. 到期判定：未到点不due
assert.equal(dueIntents(ledger, { now: at('2026-12-18T08:00:00-05:00') }).length, 0);

// 5. 到点且白天 → due
const due = dueIntents(ledger, { now: noon });
assert.equal(due.length, 1);
assert.equal(due[0].id, a.id);

// 6. 安静时段（23:00-08:00）→ 空
assert.equal(dueIntents(ledger, { now: at('2026-12-18T23:30:00-05:00') }).length, 0);
assert.equal(dueIntents(ledger, { now: at('2026-12-18T07:00:00-05:00') }).length, 0);
assert.equal(isQuiet(at('2026-12-18T23:30:00-05:00')), true);
assert.equal(isQuiet(noon), false);

// 7. 预算用满 → 空
assert.equal(dueIntents(ledger, { now: noon, wakesToday: 6 }).length, 0);
assert.equal(dueIntents(ledger, { now: noon, wakesToday: 5 }).length, 1);

// 8. 24 小时闸门：刚叫过就不再叫
const woken = updateIntent(ledger, a.id, { lastWakeAt: noon });
assert.equal(dueIntents(ledger, { now: noon + 3600_000 }).length, 0);
assert.equal(dueIntents(ledger, { now: noon + 25 * 3600_000 }).length, 1, '过了 24 小时应重新到期');

// 9. 失败退避：retry=1 时 10 分钟内不重试
const failing = addIntent(ledger, { owner: 'dafeiyu', title: '提醒主人喝水', dueAt: '2026-12-18T09:00:00-05:00' }, noon);
updateIntent(ledger, failing.id, { retry: 1, lastAttemptAt: noon });
assert.equal(dueIntents(ledger, { now: noon + 5 * 60_000 }).length, 0);
assert.equal(dueIntents(ledger, { now: noon + 11 * 60_000 }).some((x) => x.id === failing.id), true);
assert.equal(backoffFor(1), 10 * 60_000);
assert.equal(backoffFor(2), 3600_000);
assert.equal(backoffFor(3), 6 * 3600_000);
assert.equal(backoffFor(99), 6 * 3600_000);

// 10. 改期：清 lastWakeAt，新时间到点才 due
snoozeIntent(ledger, a.id, '2026-12-19T09:00:00-05:00', noon);
assert.equal(dueIntents(ledger, { now: noon }).length, 0);
// 改期保留 lastWakeAt：noon 是 12-18 12:00，12-19 10:00 才 22h，不叫
assert.equal(dueIntents(ledger, { now: at('2026-12-19T10:00:00-05:00') }).some((x) => x.id === a.id), false);
assert.equal(dueIntents(ledger, { now: at('2026-12-19T10:00:00-05:00') }).length, 1);
// 过了 24h：改期那条 + failing 都在期 → 2
assert.equal(dueIntents(ledger, { now: at('2026-12-19T13:00:00-05:00') }).length, 2);

// 11. 完成/放弃后不再 due
finishIntent(ledger, failing.id, 'done', noon);
assert.equal(dueIntents(ledger, { now: at('2026-12-19T13:00:00-05:00') }).length, 1, '只剩改期那条');
finishIntent(ledger, a.id, 'abandoned', noon);
assert.equal(dueIntents(ledger, { now: at('2026-12-19T10:00:00-05:00') }).length, 0);

// 12. 日志
assert.equal(appendLog(log, { id: a.id, action: 'due' }), true);
assert.equal(fs.readFileSync(log, 'utf8').trim().split('\n').length, 1);

// 13. 坏文件 → 空账本
fs.writeFileSync(file, '{坏 json', 'utf8');
assert.equal(loadIntents(file).intents.length, 0);

fs.rmSync(dir, { recursive: true, force: true });

// 心跳槽位
{
  const TZ = 'America/Toronto';
  const atTz = (h, m) => Date.parse('2026-12-12T' + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':00-05:00');
  assert.equal(heartbeatSlotAt(atTz(10, 5), undefined, 7, 30, 10, TZ), null);
  assert.equal(heartbeatSlotAt(atTz(10, 30), undefined, 7, 30, 10, TZ), '10');
  assert.equal(heartbeatSlotAt(atTz(10, 45), undefined, 7, 30, 10, TZ), null);
  assert.equal(heartbeatSlotAt(atTz(7, 30), undefined, 7, 30, 10, TZ), null);
  assert.equal(heartbeatSlotAt(atTz(9, 0), undefined, 7, 30, 10, TZ), null);
  assert.equal(heartbeatSlotAt(atTz(21, 35), undefined, 7, 30, 10, TZ), '21');
  assert.equal(slotKeyOf(atTz(15, 0), TZ), '2026-12-12 15');
}

const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'intents-test2-'));

// 严格 schema / 标记 / 重置
{
  const file = path.join(dir2, 'strict.json');
  fs.writeFileSync(file, JSON.stringify({ version: 1, intents: [{ id: 'it_x', owner: 'xiaojing', title: 't', status: 'pending', dueAt: '2026-01-01T00:00:00.000Z' }] }));
  const bad = loadIntents(file);
  assert.equal(bad.loadError, 'schema');
  const again = loadIntents(file);
  assert.equal(again.loadError, 'marked');
  assert.ok(fs.existsSync(file + '.error'));
  assert.ok(resetLedger(file));
  const fresh = loadIntents(file);
  assert.ok(!fresh.loadError);
  assert.equal(fresh.intents.length, 0);
}

// parseDueAt：Toronto 墙上时间、相对时间、非法日期
{
  const base = new Date('2026-12-12T15:00:00.000Z').getTime();
  assert.equal(parseDueAt('2026-12-12 10:00', base), '2026-12-12T15:00:00.000Z');
  assert.equal(parseDueAt('+2h', base), new Date(base + 2 * 3600_000).toISOString());
  assert.equal(parseDueAt('+30m', base), new Date(base + 30 * 60_000).toISOString());
  assert.equal(parseDueAt('+1d', base), new Date(base + 24 * 3600_000).toISOString());
  assert.throws(() => parseDueAt('2026-02-30 10:00', base));
  assert.throws(() => parseDueAt('banana', base));
  assert.equal(formatDue('2026-12-12T15:00:00.000Z').includes('10:00'), true);
}

// snooze 必须给到期时间
{
  const file = path.join(dir2, 'snooze.json');
  const l = emptyLedger();
  const it = addIntent(l, { title: 'sn', dueAt: new Date(Date.now() - 1000).toISOString() });
  saveIntents(file, l);
  const l2 = loadIntents(file);
  assert.throws(() => snoozeIntent(l2, it.id));
}

// in-flight 闸门
{
  const l = emptyLedger();
  const it = addIntent(l, { title: 'inflight', dueAt: new Date(Date.now() - 60_000).toISOString() });
  it.inFlightAt = Date.now();
  it.inFlightId = 'abcd1234';
  assert.equal(dueIntents(l, { now: Date.now(), wakesToday: 0, dailyBudget: 6 }).length, 0);
}

// 标题裁剪
{
  const l = emptyLedger();
  const it = addIntent(l, { title: 'x'.repeat(300) });
  assert.equal(it.title.length, 120);
}
console.log('intents self-test: all pass');
