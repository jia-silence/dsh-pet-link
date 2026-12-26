import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// ── 持久状态（最近事件、在看什么） ──────────────────────────────────────────

/**
 * 状态文件落在 profile 目录（和插件本体同一层），随备份一起走。
 * 环境变量在宿主进程里通常没有（那是给每会话 shell 的），所以优先从模块自身位置推：
 * <profile>/node_modules/dsh-pet-harness/index.js → 上两级即 profile。
 */
let cachedProfileDir = '';

export function profileDir() {
  if (process.env.DSH_PROFILE_DIR) return process.env.DSH_PROFILE_DIR;
  if (cachedProfileDir) return cachedProfileDir;
  try {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const parent = path.dirname(here);
    const candidate = path.resolve(here, '..', '..');
    if (path.basename(parent) === 'node_modules' && path.basename(here) === 'dsh-pet-harness' && fs.existsSync(candidate)) {
      cachedProfileDir = candidate;
      return candidate;
    }
    // 本地目录装进 profile 时 DSH 用的是 link:，Node 解析符号链接后这里指向源码目录，
    // 推不出 profile；反过来从各 profile 的 node_modules 找指回本包的那一个。
    const packageRoot = fs.realpathSync(here);
    const dshHome = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
    const profiles = path.join(dshHome, 'profiles');
    for (const entry of fs.readdirSync(profiles, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const candidateProfile = path.join(profiles, entry.name);
      try {
        if (fs.realpathSync(path.join(candidateProfile, 'node_modules', 'dsh-pet-harness')) === packageRoot) {
          cachedProfileDir = candidateProfile;
          return candidateProfile;
        }
      } catch {
        /* 这个 profile 没装或不是链接，继续找 */
      }
    }
  } catch {
    /* 推不出来就退到临时目录 */
  }
  return path.join(os.tmpdir(), 'dsh-pet-harness-state');
}

export function statePath() {
  return path.join(profileDir(), 'dsh-pet-harness.state.json');
}

/** 旧包 dsh-pet-link 的状态文件（只读回退用；第一次写入会落到新文件）。 */
export function legacyStatePath() {
  return path.join(profileDir(), 'dsh-pet-link.state.json');
}

/** 状态文件读/写失败的原因；非空时「眼睛默认开」这类默认值按关闭处理。 */
export let stateError = '';

export let stateCache = null;
export let stateCacheMtime = 0;
export let stateCacheAt = 0;
let stateCacheSource = '';
export const STATE_CACHE_TTL_MS = 500;

export function loadState() {
  let source = statePath();
  let st;
  try {
    st = fs.statSync(source);
  } catch (err) {
    if (err?.code !== 'ENOENT') {
      stateError = `read:${err?.code ?? 'error'}`;
      return {};
    }
    // 新文件还没有：无缝继承旧包的状态（健康节奏、通知开关、钉住会话、眼睛等）
    const legacy = legacyStatePath();
    try {
      st = fs.statSync(legacy);
      source = legacy;
    } catch (legacyErr) {
      if (legacyErr?.code === 'ENOENT') {
        stateError = '';
        return {};
      }
      stateError = `read:${legacyErr?.code ?? 'error'}`;
      return {};
    }
  }
  if (
    stateCache &&
    stateCacheSource === source &&
    st.mtimeMs === stateCacheMtime &&
    Date.now() - stateCacheAt < STATE_CACHE_TTL_MS
  ) {
    return stateCache;
  }
  let raw;
  try {
    raw = fs.readFileSync(source, 'utf8');
  } catch (err) {
    if (err?.code === 'ENOENT') {
      stateError = '';
      return {};
    }
    stateError = `read:${err?.code ?? 'error'}`;
    return {};
  }
  try {
    const parsed = JSON.parse(raw);
    stateError = '';
    const next = parsed && typeof parsed === 'object' ? parsed : {};
    stateCache = next;
    stateCacheSource = source;
    stateCacheAt = Date.now();
    stateCacheMtime = st.mtimeMs;
    return next;
  } catch {
    stateError = 'parse';
    stateCache = null;
    stateCacheSource = '';
    // 只备份不删除：坏文件留着，下次启动仍解析失败，预算不会被悄悄重置
    try {
      fs.copyFileSync(source, `${source}.corrupt-${Date.now()}`);
    } catch {
      /* 备份不了也不阻塞启动 */
    }
    return {};
  }
}

export function saveState(next) {
  const target = statePath();
  const tmp = `${target}.tmp-${process.pid}`;
  try {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(next, null, 2), 'utf8');
    fs.renameSync(tmp, target);
    stateError = '';
    stateCache = next;
    stateCacheSource = target;
    stateCacheAt = Date.now();
    try {
      stateCacheMtime = fs.statSync(target).mtimeMs;
    } catch {
      stateCacheMtime = 0;
    }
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

export function updateState(mutate) {
  const state = loadState();
  mutate(state);
  // 状态文件损坏/不可读时不落盘：写回空对象会把坏文件覆盖掉、预算被悄悄重置（P1-01）
  if (stateError) return state;
  saveState(state);
  return state;
}
