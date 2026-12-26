import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SLOT_MINUTES, nextSlot, poolFor } from './schedule.js';
import { DEFAULT_PET, callPet, spawnTracked, pollWhisper, loadState, updateState, stateError } from './core.js';
// ── 瞄一眼屏幕：截图 → 它自己的模型 ─────────────────────────────────────────

/** /chat 的图片上限是 900_000 个 base64 字符，留点余量给 text 与 JSON 结构。 */
export const CAPTURE_MAX_BASE64 = 880_000;

/**
 * 解释器候选：DSH_PYTHON → 各 runtime 自带的 python → PATH 里的 python。
 * 用 python 而不是 PowerShell：截屏脚本会被 AMSI 当成恶意行为直接拦掉。
 */
export function pythonCandidates() {
  const list = [];
  if (process.env.DSH_PYTHON) list.push(process.env.DSH_PYTHON);
  const runtimes = path.join(os.homedir(), '.dsh', 'dsh-runtimes');
  try {
    for (const name of fs.readdirSync(runtimes)) {
      list.push(path.join(runtimes, name, 'dependencies', 'python', 'python.exe'));
    }
  } catch {
    /* 没装 runtime 就只剩 PATH */
  }
  list.push('python');
  return [...new Set(list.filter((item) => item === 'python' || fs.existsSync(item)))];
}

export function runPython(python, script, out, width, quality) {
  return new Promise((resolve, reject) => {
    const child = spawnTracked(python, [script, out, String(width), String(quality)], { windowsHide: true });
    let stderr = '';
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, 25_000);
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (timedOut) reject(new Error('pet-harness: 截屏超时'));
      else if (code === 0) resolve();
      else reject(new Error(`pet-harness: 截屏失败（${python} exit ${code}）${stderr.trim().slice(0, 160)}`));
    });
  });
}

/** 截当前屏幕（缩放成 JPEG），返回可直接塞进 /chat 的 attachment。 */
export async function captureScreen() {
  const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'capture.py');
  if (!fs.existsSync(script)) throw new Error('pet-harness: 缺少 capture.py，插件包不完整');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'petlink-shot-'));
  const out = path.join(tmpDir, 'shot.jpg');
  let lastError = null;
  try {
    for (const [width, quality] of [[1280, 72], [960, 55]]) {
      for (const python of pythonCandidates()) {
        try {
          await runPython(python, script, out, width, quality);
        } catch (err) {
          lastError = err;
          continue;
        }
        const bytes = fs.readFileSync(out);
        const data = bytes.toString('base64');
        if (data.length <= CAPTURE_MAX_BASE64) return { mediaType: 'image/jpeg', data, bytes: bytes.length };
        lastError = new Error(`pet-harness: 截图压到 ${Math.round(data.length / 1024)}KB 仍超上限`);
      }
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
  throw lastError ?? new Error('pet-harness: 截屏失败');
}

/** 截一张屏发给它的模型，让它用自己的嘴描述看到了什么。 */
export async function lookAndTalk(ctx, petId, description = '') {
  const shot = await captureScreen();
  // 只发截图 + 调用方（小鲸）给的描述，不再套固定模板，避免大肥鱼把模板当成主人的指令。
  const text = String(description ?? '').trim() || '看看这张屏幕截图。';
  const data = await callPet(ctx, {
    method: 'POST',
    path: '/chat',
    query: { pet: petId, surface: 'any' },
    body: { text, attachment: shot },
    timeoutMs: 150_000,
  });
  const said = typeof data?.text === 'string' ? data.text.trim() : '';
  return { said, imageBytes: shot.bytes };
}

// ── 健康节奏：它自己看表，该歇了就吱一声 ────────────────────────────────────

/**
 * 一天里它会说什么。白天催活动，夜里催收工，半夜劝睡。
 * 按 schedule.js 的钟点网格分段轮换，段与段之间各走各的计数器。
 */
export const HEALTH_POOL = {
  day: [
    '喝口温水吧，别干着。',
    '站起来走两步，腰比屏幕重要。',
    '眼睛看远处 20 秒，就 20 秒。',
    '伸个懒腰，肩胛骨往后收一下。',
    '眨几下眼，盯屏幕太久了。',
    '脖子左右各转三下，慢一点。',
    '站起接杯水，顺便把窗户开条缝。',
    '十指张开再握紧，来回五下。',
    '走到窗边看两眼远处的楼。',
    '靠着椅背深呼吸三次，肩膀放下来。',
    '坐着把腿伸直、脚尖勾一勾。',
    '手里这行收个尾，起身再回来。',
  ],
  night: [
    '已经挺晚了，手上这点收个尾就停吧。',
    '该收工了。明天早上脑子清楚，比今晚多熬一小时值。',
    '眼睛酸了吧？关灯躺着比坐着强。',
    '知道你还想多做点，今天到这儿已经够了。',
    '累了就是累了，别硬撑；卡住了也先放着。',
    '关屏幕之前先喝口水，别空着睡。',
    '睡前别再刷手机了，让眼睛真的歇一会儿。',
    '明天的事明天再说，它跑不掉。',
    '我在这儿，但不催你——收工就好。',
  ],
  late: [
    '这个点，是真的该睡了。',
    '别撑了，明天补不回来的。',
    '关电脑，去洗脸，该休息了。',
    '你现在做的这件事，明天做只会更快。',
    '再熬下去就不是努力了，是拿身体换。去睡觉。',
  ],
};

export function healthState() {
  const raw = loadState().health;
  const saved = raw && typeof raw === 'object' ? raw : {};
  // v0.7 起每个池各走各的序号；旧状态里的单值 index 当作三个池的起点，迁移无感。
  const legacyIndex = Number.isFinite(saved.index) ? saved.index : 0;
  const rawIndexes = saved.indexByPool && typeof saved.indexByPool === 'object' ? saved.indexByPool : {};
  const pick = (key) => (Number.isFinite(rawIndexes[key]) ? rawIndexes[key] : legacyIndex);
  return {
    enabled: saved.enabled !== false,
    nextAt: Number.isFinite(saved.nextAt) ? saved.nextAt : 0,
    indexByPool: { day: pick('day'), night: pick('night'), late: pick('late') },
    mutedUntil: Number.isFinite(saved.mutedUntil) ? saved.mutedUntil : 0,
    lastAt: Number.isFinite(saved.lastAt) ? saved.lastAt : 0,
    lastText: typeof saved.lastText === 'string' ? saved.lastText : '',
  };
}

export function saveHealth(patch) {
  updateState((state) => {
    const prev = healthState();
    const next = { ...prev, ...patch };
    if (patch.indexByPool) next.indexByPool = { ...prev.indexByPool, ...patch.indexByPool };
    state.health = next;
  });
}

/** 三小时没跟 DSH 打过交道，就当人不在；这时候不弹，免得对着空屋子说话。 */
export async function someoneAround(ctx) {
  try {
    const sc = ctx.get('sessionController');
    if (!sc || typeof sc.list !== 'function') return true;
    const listed = await sc.list({}, AbortSignal.timeout(8000));
    const items = Array.isArray(listed?.items) ? listed.items : [];
    let newest = 0;
    for (const item of items) {
      const at = Number(item?.updatedAt);
      if (Number.isFinite(at) && at > newest) newest = at;
    }
    return newest === 0 || Date.now() - newest < 180 * 60_000;
  } catch {
    return true;
  }
}

export let healthBusy = false;
export let healthCheckedAt = 0;

/** 后台循环每轮问一次（60 秒节流）：到点了弹一句，再排下一次。 */
export async function tickHealth(ctx, { force = false, ephemeral = false } = {}) {
  const now = Date.now();
  if (healthBusy || (!force && now - healthCheckedAt < 60_000)) return null;
  if (!ephemeral) healthCheckedAt = now;
  const health = healthState();
  if (!health.enabled) return null;
  if (health.mutedUntil > now) return null;
  // 旧版可能留下 22:30、09:00 这种非钟点时间：先对齐到下一个 :00 / :40
  if (health.nextAt && !SLOT_MINUTES.includes(new Date(health.nextAt).getMinutes())) {
    health.nextAt = nextSlot(now);
    saveHealth({ nextAt: health.nextAt });
  }

  if (!health.nextAt) {
    saveHealth({ nextAt: nextSlot(now) });
    // 还没排过表就顺手排上；强行试一句（test）时要继续往下弹，不能在这里空手回去
    if (!force) return null;
  }
  if (!force && health.nextAt > now) return null;
  // 先拿锁再 await：否则 test 可能在等待 someoneAround 期间重入（P2-02）
  healthBusy = true;
  try {
    if (!force && !(await someoneAround(ctx))) {
      // 人不在：不打扰，也不把这一格算成已弹，直接挂到下一个钟点
      saveHealth({ nextAt: nextSlot(now) });
      return null;
    }
    const poolName = poolFor(now);
    const pool = HEALTH_POOL[poolName];
    const index = health.indexByPool[poolName] ?? 0;
    const text = pool[index % pool.length];
    await callPet(ctx, {
      method: 'POST',
      path: '/broadcast',
      query: { pet: DEFAULT_PET, surface: 'any' },
      body: { text, duration: 11_000 },
    });
    if (ephemeral) {
      // 试一句不该扰动真节奏：只记下说了什么，不动 nextAt 和轮换序号
      saveHealth({ lastText: text });
    } else {
      saveHealth({
        indexByPool: { [poolName]: index + 1 },
        nextAt: nextSlot(now),
        lastAt: now,
        lastText: text,
      });
    }
    return text;
  } catch {
    // 它睡着或被锁：下一个钟点再来，不占提醒序号；test 不改真节奏
    if (!ephemeral) saveHealth({ nextAt: nextSlot(now) });
    return null;
  } finally {
    healthBusy = false;
  }
}

// ── 眼睛：和小鲸心跳同拍，每拍瞄一眼主人 ────────────────────────────────────
//
// 分工：看（截图）归宿主侧——它没有腿；说什么归它。节奏一分钟一轮的循环里顺带判断，
// 但真正探测/截图只在「到点 + 前台不是会议/视频」时发生，平时几乎零开销。
// 问一下再截：probe.py 只读 GetLastInputInfo / 前台窗口，不碰画面。

// 与 dsh-whale-pulse 的 HEARTBEAT_SLOTS / HEARTBEAT_MINUTE / HEARTBEAT_WINDOW_MIN
// / DEFAULT_TZ 保持一致。大肥鱼的眼睛不再按分钟间隔跑，而是只在心跳这五拍
// （00:30 / 08:30 / 12:30 / 16:30 / 20:30，±10 分钟）各看一次，每拍最多一眼。
export const EYE_SLOT_HOURS = [0, 8, 12, 16, 20];
export const EYE_SLOT_MINUTE = 30;
export const EYE_SLOT_WINDOW_MIN = 10;
export const EYE_SLOT_TZ = 'America/Toronto';
export const EYE_SCHEDULE_TEXT = '与心跳同拍（00:30 / 08:30 / 12:30 / 16:30 / 20:30，±10 分钟）';
/** 到点但主人正在动手 / 在开会，隔这么久再判断一次（不然每 9 秒探一回）。 */
export const EYE_RETRY_MS = 5 * 60_000;
/** 同一状态十分钟内只说一回（第四条规矩）。 */
export const EYE_MIN_GAP_MS = 10 * 60_000;
/** 会议 / 网课 / 共享屏幕一律不看也不说话：屏幕上可能是别人的脸和别人的文档。 */
export const EYE_MEETING_EXE =
  /^(zoom|teams|ms-teams|webex|webexmta|meet|skype|wemeet|wemeetapp|tencentmeeting|discord|classin|dingtalk)/i;
export const EYE_MEETING_TITLE =
  /(Google Meet|Zoom 会议|Zoom Meeting|腾讯会议|Teams 会议|Webex|ClassIn|雨课堂|钉钉|正在共享|共享屏幕|屏幕共享)/i;
/** 学习 / 工作：写东西、看文献、写代码 —— 说话降到低频。 */
export const EYE_STUDY_EXE =
  /^(code|code-insiders|cursor|winword|excel|powerpnt|acrord32|acrobat|sumatrapdf|notepad|notepad\+\+|obsidian|typora|sublime_text|pycharm64|idea64|webstorm64|goland64|clion64|matlab|rstudio|zotero|mstsc|onedrive|onenote)/i;
export const EYE_STUDY_TITLE =
  /(Google Docs|Google Sheets|Google Slides|Overleaf|LaTeX|\.tex\b|PDF|Coursera|Canvas|D2L|Brightspace|笔记|作业|论文|讲义|习题)/i;
/** 看视频：算「别打扰」，不看不吭声（主人 2026-11-25 的新规矩）。 */
export const EYE_VIDEO_TITLE =
  /(YouTube|哔哩哔哩|bilibili|Netflix|腾讯视频|爱奇艺|优酷|芒果TV|Twitch|Prime Video|Disney\+|VLC|PotPlayer|MPC-HC|播放器|正在播放)/i;
/** 打游戏：正常频率，随便说。 */
export const EYE_PLAY_TITLE = /(Steam|Minecraft|英雄联盟|League of Legends|原神|Genshin|CS2|Counter-Strike|VALORANT)/i;

export function eyeZonedParts(now) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: EYE_SLOT_TZ,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const parts = {};
  for (const p of fmt.formatToParts(new Date(now))) if (p.type !== 'literal') parts[p.type] = p.value;
  return {
    year: +parts.year, month: +parts.month, day: +parts.day,
    hour: +parts.hour, minute: +parts.minute,
  };
}

/** 当前时刻属于哪个心跳槽位（00/08/12/16/20 点的 :30 ±10 分钟），不在槽位返回 null。 */
export function eyeSlotAt(now) {
  const p = eyeZonedParts(now);
  if (!EYE_SLOT_HOURS.includes(p.hour)) return null;
  if (Math.abs(p.minute - EYE_SLOT_MINUTE) > EYE_SLOT_WINDOW_MIN) return null;
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')} ${String(p.hour).padStart(2, '0')}`;
}

/** 下一次与心跳同拍的钟点（America/Toronto 的 :30）。 */
export function nextEyeSlotAt(now = Date.now()) {
  for (let i = 1; i <= 7 * 24 * 60; i++) {
    const t = now + i * 60_000;
    const p = eyeZonedParts(t);
    if (EYE_SLOT_HOURS.includes(p.hour) && p.minute === EYE_SLOT_MINUTE) return t;
  }
  return null;
}

export function eyeState() {
  const raw = loadState().eye;
  const eye = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: eye.enabled !== false && stateError === '',
    lastEyeAt: Number(eye.lastEyeAt) || 0,
    lastCheckAt: Number(eye.lastCheckAt) || 0,
    lastSlotKey: typeof eye.lastSlotKey === 'string' ? eye.lastSlotKey : '',
    lastSaid: typeof eye.lastSaid === 'string' ? eye.lastSaid : '',
    lastSkip: typeof eye.lastSkip === 'string' ? eye.lastSkip : '',
    lastError: typeof eye.lastError === 'string' ? eye.lastError : '',
    lastState: typeof eye.lastState === 'string' ? eye.lastState : '',
    mutedUntil: Number(eye.mutedUntil) || 0,
    fired: Number(eye.fired) || 0,
    auto: eye.auto !== false,
  };
}

export function saveEye(patch) {
  const state = updateState((s) => {
    const cur = s.eye && typeof s.eye === 'object' ? s.eye : {};
    s.eye = { ...cur, ...patch };
  });
  return state.eye;
}

/** 跑 probe.py 拿 {idleSeconds, foreground:{title,exe,pid}}。 */
export function runProbe(python, signal) {
  return new Promise((resolve, reject) => {
    const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'probe.py');
    const child = spawnTracked(python, [script], { windowsHide: true });
    const out = [];
    let outLen = 0;
    let err = '';
    let settled = false;
    const settle = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      fn(value);
    };
    const onAbort = () => {
      try {
        child.kill('SIGKILL');
      } catch {
        /* ignore */
      }
      settle(reject, Object.assign(new Error('pet-harness: 插件已卸载'), { code: 'cancelled' }));
    };
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        /* ignore */
      }
      settle(reject, new Error('pet-harness: 环境探测超时'));
    }, 8_000);
    signal?.addEventListener('abort', onAbort, { once: true });
    child.stdout.on('data', (chunk) => {
      if (outLen < 1_048_576) {
        out.push(chunk);
        outLen += chunk.length;
      }
    });
    child.stderr.on('data', (chunk) => {
      err += chunk.toString();
    });
    child.on('error', (e) => {
      settle(reject, e);
    });
    child.on('close', (code) => {
      if (code !== 0) {
        settle(reject, new Error(`pet-harness: 环境探测失败（${python} exit ${code}）${err.trim().slice(0, 160)}`));
        return;
      }
      try {
        settle(resolve, JSON.parse(Buffer.concat(out).toString('utf8')));
      } catch {
        settle(reject, new Error('pet-harness: 环境探测输出不是 JSON'));
      }
    });
  });
}

export async function probeDesktop(signal) {
  let lastError = null;
  for (const python of pythonCandidates()) {
    if (signal?.aborted) throw Object.assign(new Error('pet-harness: 插件已卸载'), { code: 'cancelled' });
    try {
      return await runProbe(python, signal);
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError ?? new Error('pet-harness: 找不到可用的 python');
}

/** 前台属于哪一类：meeting（开会/网课）/ study（学习工作）/ play（游戏视频）/ other / none。 */
export function classifyDesktop(probe) {
  const title = String(probe?.foreground?.title ?? '').trim();
  const exeName = String(probe?.foreground?.exe ?? '').split(/[\\/]/).pop().replace(/\.exe$/i, '');
  if (!title) return { state: 'none', reason: '前台没有窗口（锁屏或刚切换）' };
  if (EYE_MEETING_EXE.test(exeName) || EYE_MEETING_TITLE.test(title)) {
    return { state: 'meeting', reason: '主人在开会/上网课' };
  }
  if (EYE_VIDEO_TITLE.test(title)) return { state: 'video', reason: '主人在看视频' };
  if (EYE_PLAY_TITLE.test(title)) return { state: 'play', reason: '' };
  if (EYE_STUDY_EXE.test(exeName) || EYE_STUDY_TITLE.test(title)) return { state: 'study', reason: '' };
  return { state: 'other', reason: '' };
}

export const EYE_STATE_TEXT = {
  study: '主人在学习/干活',
  play: '主人在打游戏',
  video: '主人在看视频',
  other: '主人在用电脑',
};

/** 所有截图入口的统一闸门：探测失败、会议/视频、锁屏、眼睛关闭或静音一律拒绝。 */
export async function screenshotGuard({ allowVideo = false } = {}) {
  const probe = await probeDesktop();
  const kind = classifyDesktop(probe);
  if (kind.state === 'meeting') throw new Error(`pet-harness: ${kind.reason}，这次不截屏`);
  if (!allowVideo && kind.state === 'video') throw new Error(`pet-harness: ${kind.reason}，这次不截屏`);
  if (kind.state === 'none') throw new Error('pet-harness: 桌面不活跃（锁屏/黑屏），这次不截屏');
  const eye = eyeState();
  if (!eye.enabled) throw new Error('pet-harness: 眼睛已关闭，这次不截屏');
  if (eye.mutedUntil > Date.now()) throw new Error('pet-harness: 眼睛静音中，这次不截屏');
  return { probe, kind };
}

/** 到点了才探：先问环境，过了闸门才截图+生成。平时几乎零开销。 */
export async function eyeTick(ctx, runtime) {
  const eye = eyeState();
  if (!eye.enabled || !eye.auto) return false;
  const now = Date.now();
  if (eye.mutedUntil > now) return false;
  const slotKey = eyeSlotAt(now);
  if (!slotKey) return false;
  if (eye.lastSlotKey === slotKey) return false;
  if (now - eye.lastCheckAt < EYE_RETRY_MS) return false;
  if (now - eye.lastEyeAt < EYE_MIN_GAP_MS) return false;
  // 先把气泡里还没收的碎碎念抢记下来，免得被这次对话顶掉；放在探测前，缩短「探测→截图」之间的等待
  if (runtime) await pollWhisper(ctx, runtime, true).catch(() => {});
  // 等待期间可能被关了/静音了：重新读一次再决定
  const eyeNow = eyeState();
  if (!eyeNow.enabled || !eyeNow.auto || eyeNow.mutedUntil > Date.now()) return false;
  saveEye({ lastCheckAt: now });

  let probe;
  try {
    probe = await probeDesktop();
  } catch (err) {
    const message = String(err?.message ?? err);
    saveEye({ lastError: message });
    if (runtime) runtime.lastEye = `环境探测失败：${message.slice(0, 60)}`;
    return false;
  }

  const kind = classifyDesktop(probe);
  if (kind.state === 'meeting' || kind.state === 'video' || kind.state === 'none') {
    saveEye({ lastSkip: kind.reason, lastError: '', lastState: kind.state, lastSlotKey: slotKey });
    if (runtime) runtime.lastEye = `到点了，但${kind.reason}，先不看`;
    return false;
  }
  const title = String(probe.foreground.title).replace(/\s+/g, ' ').trim().slice(0, 50);
  const where = EYE_STATE_TEXT[kind.state] ?? '主人在用电脑';
  try {
    const description = `${where}，前台窗口「${title}」。`;
    const { said, imageBytes } = await lookAndTalk(ctx, DEFAULT_PET, description);
    saveEye({
      lastEyeAt: Date.now(),
      lastSlotKey: slotKey,
      lastSaid: said,
      lastSkip: '',
      lastError: '',
      lastState: kind.state,
      fired: eyeState().fired + 1,
    });
    if (runtime) runtime.lastEye = `瞄了一眼「${title}」（${Math.round(imageBytes / 1024)}KB）→ ${said.slice(0, 40)}`;
    return true;
  } catch (err) {
    const message = String(err?.message ?? err);
    // 失败也把 lastEyeAt 推到现在：按「推不了就不推」不重试
    saveEye({ lastEyeAt: Date.now(), lastSlotKey: slotKey, lastError: message });
    if (runtime) runtime.lastEye = `瞄一眼失败：${message.slice(0, 60)}`;
    return false;
  }
}

/** 主人点名要看：跳过时间闸门，但仍避开会议/网课。 */
export async function eyeLookNow(ctx, hint = '', petId = DEFAULT_PET) {
  // 点名要看也走统一闸门：探测失败不再「硬截」，会议/视频/静音/关闭一律拒绝
  const { probe } = await screenshotGuard();
  const title = String(probe.foreground.title).replace(/\s+/g, ' ').trim().slice(0, 50);
  // hint 是小鲸自己的描述，原样发给大肥鱼；没给 hint 时才退回到前台窗口这一句事实描述。
  const description = hint.trim() || (title ? `屏幕上当前前台窗口是「${title}」。` : '');
  const { said, imageBytes } = await lookAndTalk(ctx, petId, description);
  saveEye({ lastEyeAt: Date.now(), lastSaid: said, lastSkip: '', lastError: '', fired: eyeState().fired + 1 });
  return { said, imageBytes };
}
