/**
 * dsh-pet-harness 3.0 自测：工具面、总控、旧状态继承。
 * 不依赖宿主、不碰真实 profile 状态；跑完即删临时目录。
 * 用法：node test-harness.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import * as entry from './index.js';
import { petIdOf } from './http.js';
import { loadState, updateState, statePath, legacyStatePath, STATE_CACHE_TTL_MS } from './state.js';
import { registerHarnessTools } from './tools.js';

const EXPECTED_TOOLS = [
  'dafeiyu_chat',
  'dafeiyu_eye',
  'dafeiyu_health',
  'dafeiyu_inbox',
  'dafeiyu_journal',
  'dafeiyu_say',
  'dafeiyu_state',
  'harness_control',
  'wish_ledger',
];

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-pet-harness-test-'));
  const prev = process.env.DSH_PROFILE_DIR;
  process.env.DSH_PROFILE_DIR = dir;
  t.after(() => {
    if (prev === undefined) delete process.env.DSH_PROFILE_DIR;
    else process.env.DSH_PROFILE_DIR = prev;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}

test('入口导出：index.js 只做公共出口，核心函数仍可取到', () => {
  for (const key of ['apply', 'name', 'inject', 'registerHarnessTools', 'KNOCK_TARGETS', 'parseKnockReply', 'buildKnockSystem']) {
    assert.ok(key in entry, `缺少导出 ${key}`);
  }
  assert.equal(entry.name, 'pet-harness');
});

test('HTTP 基础：petIdOf 默认 main，非法桌宠 id 明确拒绝', () => {
  assert.equal(petIdOf(undefined), 'main');
  assert.equal(petIdOf(' main '), 'main');
  assert.throws(() => petIdOf('../evil'), /桌宠 id 不合法/);
});

test('dafeiyu_state：真实 execute 经 fetch 调到 /state，读出气泡和动作', async (t) => {
  tempDir(t);
  let def;
  registerHarnessTools({
    tools: { register(d) { if (d.name === 'dafeiyu_state') def = d; } },
    get(key) { return key === 'webServer' ? { origin: 'http://127.0.0.1:65467' } : undefined; },
  });
  const realFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = realFetch; });
  globalThis.fetch = async (url) => {
    assert.match(String(url), /\/dsh-pet-7340\/state\?pet=main$/);
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        ok: true,
        pets: { main: { sleep: { data: false }, say: { data: { text: '嘿嘿，再多摸两下嘛。' } }, anim: { data: { name: '用鲸鱼尾巴拍打地面' } } } },
        sections: { workStatus: { data: { state: 'working', task: '测试' } } },
      }),
    };
  };
  const res = await def.execute({});
  assert.equal(res.pet, 'main');
  assert.equal(res.sleeping, false);
  assert.equal(res.saying, '嘿嘿，再多摸两下嘛。');
  assert.equal(res.animation, '用鲸鱼尾巴拍打地面');
  assert.equal(res.workState, 'working');
});

test('wish_ledger：list 走通，返回条目形状正确（只读，不碰真实账本）', async () => {
  let ledgerTool;
  registerHarnessTools({
    tools: { register(d) { if (d.name === 'wish_ledger') ledgerTool = d; } },
    get() { return undefined; },
  });
  const listed = await ledgerTool.execute({ action: 'list' });
  assert.equal(listed.ok, true);
  assert.ok(Array.isArray(listed.intents));
  for (const it of listed.intents) {
    for (const key of ['id', 'owner', 'title', 'dueAt', 'status', 'retry']) assert.ok(key in it, `条目缺少 ${key}`);
  }
});

test('工具面：13 → 9，全部是日常名字，说明里不再出现旧 pet_* 名', () => {
  const registered = {};
  registerHarnessTools({
    tools: { register(def) { registered[def.name] = def; } },
    get() { return undefined; },
  });
  assert.deepEqual(Object.keys(registered).sort(), EXPECTED_TOOLS);
  for (const [name, def] of Object.entries(registered)) {
    assert.equal(typeof def.execute, 'function', `${name} 缺 execute`);
    assert.ok(def.description && def.description.length >= 12, `${name} 说明太短`);
    assert.doesNotMatch(def.description, /\bpet_(say|chat|state|ring|inbox|trio|intent|health|eye|notify|link_info|pin|journal)\b/, `${name} 说明还留着旧名`);
  }
  const control = registered.harness_control;
  assert.deepEqual(control.parameters.properties.action.enum, [
    'status', 'trio-smart', 'trio-all', 'trio-off',
    'notify-on', 'notify-off', 'notify-test',
    'pin', 'unpin', 'ring',
  ]);
  assert.deepEqual(registered.wish_ledger.parameters.properties.action.enum, ['add', 'list', 'done', 'abandon', 'snooze', 'reset']);
});

test('harness_control：status 能汇总接线，未知动作明确报错', async (t) => {
  tempDir(t);
  let control;
  registerHarnessTools({
    tools: { register(def) { if (def.name === 'harness_control') control = def; } },
    get() { return undefined; },
  });
  const res = await control.execute({ action: 'status' });
  assert.equal(res.ok, true);
  for (const needle of ['版本：', '三人行：', '事件提醒：', '钉住会话', '可选会话', '健康提醒：', '眼睛：', '状态文件：']) {
    assert.ok(res.message.includes(needle), `status 缺少 ${needle}`);
  }
  await assert.rejects(() => control.execute({ action: 'nope' }), /未知 action nope/);
});

test('状态继承：新文件不存在时读旧 dsh-pet-link.state.json，首次写入落到新文件且旧文件不动', (t) => {
  const dir = tempDir(t);
  const legacy = legacyStatePath();
  const fresh = statePath();
  assert.equal(path.basename(fresh), 'dsh-pet-harness.state.json');
  assert.equal(path.basename(legacy), 'dsh-pet-link.state.json');
  const original = {
    health: { enabled: true, mutedUntil: 0, nextAt: 123, lastAt: 100, lastText: '喝口水' },
    trio: { mode: 'smart', enabled: true, woken: 7, lastReadTs: 99 },
    notify: { enabled: false },
    pinSessionId: 'session-old-1234',
    eye: { enabled: true, auto: false, lastEyeAt: 50 },
    knock: { lastChannel: 'qq-group', lastAt: 88 },
  };
  const rawOld = JSON.stringify(original, null, 2);
  fs.writeFileSync(legacy, rawOld, 'utf8');

  // 1) 新文件还不存在：完整读到旧状态
  const first = loadState();
  assert.deepEqual(first, original);
  assert.equal(fs.existsSync(fresh), false, '只读不应急着创建新文件');

  // 2) 第一次写入：新文件出现，旧文件一个字节都不改
  updateState((s) => { s.health.lastText = '新的一步'; s.newField = 1; });
  assert.equal(fs.readFileSync(legacy, 'utf8'), rawOld);
  assert.ok(fs.existsSync(fresh));
  const migrated = JSON.parse(fs.readFileSync(fresh, 'utf8'));
  assert.equal(migrated.pinSessionId, 'session-old-1234');
  assert.equal(migrated.trio.woken, 7);
  assert.equal(migrated.health.lastText, '新的一步');
  assert.equal(migrated.newField, 1);

  // 3) 缓存窗口过后读到的是新文件；此时删掉新文件会再次回退旧文件
  const realNow = Date.now;
  try {
    Date.now = () => realNow() + STATE_CACHE_TTL_MS + 1000;
    fs.rmSync(fresh);
    const fallbackAgain = loadState();
    assert.equal(fallbackAgain.health.lastText, '喝口水');
    assert.equal(fallbackAgain.pinSessionId, 'session-old-1234');
  } finally {
    Date.now = realNow;
  }
});

test('状态继承：新旧文件并存时新文件优先', (t) => {
  const dir = tempDir(t);
  fs.writeFileSync(legacyStatePath(), JSON.stringify({ pinSessionId: 'old', trio: { woken: 1 } }), 'utf8');
  fs.writeFileSync(statePath(), JSON.stringify({ pinSessionId: 'new', trio: { woken: 2 } }), 'utf8');
  const st = loadState();
  assert.equal(st.pinSessionId, 'new');
  assert.equal(st.trio.woken, 2);
});
