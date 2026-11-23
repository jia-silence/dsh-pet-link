/**
 * dsh-pet-link — 把桌宠 dsh-pet 的 HTTP 接口桥接成 agent 工具。
 *
 * dsh-pet 的宿主服务只暴露余额/语音/记忆插槽，没有对话、气泡、待办的口子；
 * 那些能力都挂在网页端口的 `/dsh-pet-7340` 前缀下。本插件因此不 import dsh-pet，
 * 只通过宿主同一进程的 webServer 拿到端口，再按官方 HTTP 契约调用：
 *   POST /broadcast  借它的嘴说一句（不生成、不记忆）
 *   POST /chat       真对话（人设 + 记忆 + 模型，写入 memory.json）
 *   GET/POST /todos  共享待办板
 *   GET /state       它当前在做什么
 *
 * 工具注册走根 ctx（与 dsh-soul-md 同风格），对每个 agent 可见。
 */

const ROUTE_PREFIX = '/dsh-pet-7340';
const DEFAULT_PET = 'main';
const PET_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
/** broadcast 的 surface 门禁：any 不看 display，其余三值要求 display 覆盖该端。 */
const SURFACES = ['any', 'web', 'desktop', 'both'];

export const name = 'pet-link';
export const inject = ['tools'];

/** 从 webServer 服务取本机回环地址。 */
function resolveOrigin(ctx) {
  let ws;
  try {
    ws = ctx.get('webServer');
  } catch {
    return null;
  }
  if (!ws) return null;
  try {
    if (typeof ws.origin === 'string' && ws.origin) return ws.origin;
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

function petIdOf(raw) {
  const id = raw === undefined || raw === null || raw === '' ? DEFAULT_PET : String(raw).trim();
  if (!PET_ID_RE.test(id)) throw new Error(`pet-link: 桌宠 id 不合法：${JSON.stringify(raw)}`);
  return id;
}

/**
 * 调一次 pet 的 HTTP 接口。业务失败（ok:false）与协议失败（非 2xx）都抛错，
 * 让模型看到原因，而不是拿到一个假装成功的空结果。
 */
async function callPet(ctx, { method, path, query, body, timeoutMs = 15_000 }) {
  const origin = resolveOrigin(ctx);
  if (!origin) throw new Error('pet-link: webServer 服务不可用，拿不到本机端口（当前 profile 没有网页端？）');
  const search = query && Object.keys(query).length > 0 ? `?${new URLSearchParams(query)}` : '';
  const url = `${origin}${ROUTE_PREFIX}${path}${search}`;
  const init = { method, signal: AbortSignal.timeout(timeoutMs) };
  if (body !== undefined) {
    init.headers = { 'content-type': 'application/json' };
    init.body = JSON.stringify(body);
  }
  const res = await fetch(url, init);
  const raw = await res.text();
  let data = null;
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error(`pet-link: 应答不是 JSON（HTTP ${res.status}）：${raw.slice(0, 200)}`);
    }
  }
  if (data && data.ok === false) {
    const reason = typeof data.reason === 'string' ? data.reason : 'error';
    const message = typeof data.message === 'string' ? data.message : '';
    throw new Error(`pet-link: ${reason}${message ? `：${message}` : ''}`);
  }
  if (!res.ok) throw new Error(`pet-link: HTTP ${res.status}：${raw.slice(0, 200)}`);
  return data;
}

const textRenderer = (format) => (_args, value) => [{ type: 'text', text: format(value) }];

export function apply(ctx) {
  // ── pet_say：借它的嘴说话（不经过它的模型） ──────────────────────────────
  ctx.tools.register({
    name: 'pet_say',
    description:
      '让桌宠「大肥鱼」在屏幕上说一句话。只弹气泡：不经过它的模型、不写它的对话记忆、不消耗生成额度。适合汇报进度、提醒、打招呼。它睡着或被别的会话锁住时会失败并返回原因；surface 说明希望它出现在哪一端，默认 any（不看显示模式）。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        text: { type: 'string', description: '要它说的那句话，1–500 字。' },
        pet: { type: 'string', description: '桌宠 id，默认 main（大肥鱼）。' },
        durationMs: { type: 'integer', description: '气泡停留毫秒数，默认 10000；0 表示立即收起。' },
        surface: {
          type: 'string',
          enum: ['any', 'web', 'desktop', 'both'],
          description: '期望显示在哪一端：any 不看 display；web/desktop/both 要求该宠物确实显示在对应端，否则拒绝。默认 any。',
        },
      },
      required: ['text'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          pet: { type: 'string' },
          text: { type: 'string' },
        },
        required: ['ok', 'pet', 'text'],
      },
      render: textRenderer((v) => `已让 ${v.pet} 说：「${v.text}」`),
    },
    isConcurrencySafe: () => true,
    async execute(args) {
      const text = String(args.text ?? '').trim();
      if (!text) throw new Error('pet_say: text 不能为空');
      if (Array.from(text).length > 500) throw new Error('pet_say: text 最多 500 字');
      let duration = 10_000;
      if (args.durationMs !== undefined) {
        const n = Number(args.durationMs);
        if (!Number.isFinite(n) || n < 0) throw new Error('pet_say: durationMs 必须是 ≥0 的有限数字');
        duration = n;
      }
      const pet = petIdOf(args.pet);
      const surface = args.surface === undefined ? 'any' : String(args.surface);
      if (!SURFACES.includes(surface)) throw new Error(`pet_say: surface 只能是 ${SURFACES.join(' / ')}`);
      await callPet(ctx, { method: 'POST', path: '/broadcast', query: { pet, surface }, body: { text, duration } });
      return { ok: true, pet, text };
    },
  });

  // ── pet_chat：真对话（人设 + 记忆 + 模型） ────────────────────────────────
  ctx.tools.register({
    name: 'pet_chat',
    description:
      '和桌宠「大肥鱼」真正聊一句：走它自己的系统提示、历史记忆和模型，回答会写进它的 memory.json，下一轮它能记得。注意这会和用户手动聊天共用同一份记忆；一次最多 2000 字，生成可能较慢。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        text: { type: 'string', description: '对她说的话，1–2000 字。' },
        pet: { type: 'string', description: '桌宠 id，默认 main（大肥鱼）。' },
        surface: {
          type: 'string',
          enum: ['any', 'web', 'desktop', 'both'],
          description: '期望回复显示在哪一端：any 不看 display；web/desktop/both 要求该宠物确实显示在对应端。默认 any。',
        },
      },
      required: ['text'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          pet: { type: 'string' },
          reply: { type: 'string' },
          image: { type: 'string' },
          action: { type: 'string' },
        },
        required: ['ok', 'pet', 'reply'],
      },
      render: textRenderer((v) => `${v.pet} 回：${v.reply}${v.image ? `\n[配图：${v.image}]` : ''}${v.action ? `\n[动作：${v.action}]` : ''}`),
    },
    isConcurrencySafe: () => false,
    async execute(args) {
      const text = String(args.text ?? '').trim();
      if (!text) throw new Error('pet_chat: text 不能为空');
      if (Array.from(text).length > 2000) throw new Error('pet_chat: text 最多 2000 字');
      const pet = petIdOf(args.pet);
      const surface = args.surface === undefined ? 'any' : String(args.surface);
      if (!SURFACES.includes(surface)) throw new Error(`pet_chat: surface 只能是 ${SURFACES.join(' / ')}`);
      const data = await callPet(ctx, { method: 'POST', path: '/chat', query: { pet, surface }, body: { text }, timeoutMs: 120_000 });
      const reply = typeof data?.text === 'string' ? data.text : '';
      if (!reply) throw new Error('pet-link: 对话成功但没拿到回复文本');
      return {
        ok: true,
        pet,
        reply,
        image: typeof data?.image === 'string' ? data.image : '',
        action: typeof data?.action === 'string' ? data.action : '',
      };
    },
  });

  // ── pet_todo_add：往它的待办板加一条 ─────────────────────────────────────
  ctx.tools.register({
    name: 'pet_todo_add',
    description:
      '往桌宠「大肥鱼」的待办板加一条待办：它会显示在宠物面板里，到期时它会弹气泡提醒用户。适合把用户交代的事登记进去，让我和它都看得见。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        text: { type: 'string', description: '待办正文，1–200 字。' },
        dueAt: { type: 'integer', description: '到期时刻（epoch 毫秒）。省略或 0 表示不设期限、永不提醒。' },
        pet: { type: 'string', description: '桌宠 id，默认 main（大肥鱼）。' },
      },
      required: ['text'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          pet: { type: 'string' },
          id: { type: 'string' },
          text: { type: 'string' },
          dueAt: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
        },
        required: ['ok', 'pet', 'id', 'text', 'dueAt'],
      },
      render: textRenderer((v) => `已加入待办 #${v.id}：${v.text}${v.dueAt === null ? '' : `（到期 ${new Date(v.dueAt).toLocaleString('zh-CN', { timeZone: 'America/Toronto' })}）`}`),
    },
    isConcurrencySafe: () => true,
    async execute(args) {
      const text = String(args.text ?? '').trim();
      if (!text) throw new Error('pet_todo_add: text 不能为空');
      if (Array.from(text).length > 200) throw new Error('pet_todo_add: text 最多 200 字');
      let dueAt = null;
      if (args.dueAt !== undefined && args.dueAt !== null) {
        const n = Number(args.dueAt);
        if (!Number.isInteger(n) || n < 0) throw new Error('pet_todo_add: dueAt 必须是非负整数毫秒时间戳或省略');
        dueAt = n === 0 ? null : n;
      }
      const pet = petIdOf(args.pet);
      const data = await callPet(ctx, { method: 'POST', path: '/todos', query: { pet }, body: { text, dueAt } });
      const todo = data?.todo ?? {};
      return { ok: true, pet, id: String(todo.id ?? ''), text: String(todo.text ?? text), dueAt: typeof todo.dueAt === 'number' ? todo.dueAt : null };
    },
  });

  // ── pet_todo_list：读它的待办板 ──────────────────────────────────────────
  ctx.tools.register({
    name: 'pet_todo_list',
    description: '读桌宠「大肥鱼」的待办板，返回全部待办（含是否完成、到期时刻）。用它确认用户交代过什么、哪些还没做。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        pet: { type: 'string', description: '桌宠 id，默认 main（大肥鱼）。' },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          pet: { type: 'string' },
          todos: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                id: { type: 'string' },
                text: { type: 'string' },
                done: { type: 'boolean' },
                dueAt: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
              },
              required: ['id', 'text', 'done', 'dueAt'],
            },
          },
        },
        required: ['ok', 'pet', 'todos'],
      },
      render: (_a, v) => {
        if (v.todos.length === 0) return [{ type: 'text', text: `${v.pet} 的待办板是空的。` }];
        const lines = v.todos.map((t) => `${t.done ? '✓' : '○'} ${t.text} (#${t.id}${t.dueAt === null ? '' : `，${new Date(t.dueAt).toLocaleString('zh-CN', { timeZone: 'America/Toronto' })} 到期`})`);
        return [{ type: 'text', text: `${v.pet} 的待办（${v.todos.length} 条）：\n${lines.join('\n')}` }];
      },
    },
    isConcurrencySafe: () => true,
    async execute(args) {
      const pet = petIdOf(args.pet);
      const data = await callPet(ctx, { method: 'GET', path: '/todos', query: { pet } });
      const list = Array.isArray(data?.todos) ? data.todos : [];
      return {
        ok: true,
        pet,
        todos: list.map((t) => ({
          id: String(t.id ?? ''),
          text: String(t.text ?? ''),
          done: t.done === true,
          dueAt: typeof t.dueAt === 'number' ? t.dueAt : null,
        })),
      };
    },
  });

  // ── pet_state：它现在在做什么 ────────────────────────────────────────────
  ctx.tools.register({
    name: 'pet_state',
    description: '查看桌宠「大肥鱼」此刻的状态：是否在睡觉、气泡里正说着什么、正在做哪个动作、工作状态是空闲还是忙碌。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        pet: { type: 'string', description: '桌宠 id，默认 main（大肥鱼）。' },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          pet: { type: 'string' },
          sleeping: { type: 'boolean' },
          saying: { type: 'string' },
          animation: { type: 'string' },
          workState: { type: 'string' },
          workTask: { type: 'string' },
        },
        required: ['ok', 'pet', 'sleeping', 'saying', 'animation', 'workState', 'workTask'],
      },
      render: (_a, v) => {
        const bits = [v.sleeping ? '正在睡觉' : '醒着'];
        if (v.saying) bits.push(`气泡：「${v.saying}」`);
        if (v.animation) bits.push(`动作：${v.animation}`);
        bits.push(v.workTask ? `工作：${v.workState}（${v.workTask}）` : `工作：${v.workState || '空闲'}`);
        return [{ type: 'text', text: `${v.pet}：${bits.join('；')}` }];
      },
    },
    isConcurrencySafe: () => true,
    async execute(args) {
      const pet = petIdOf(args.pet);
      const state = await callPet(ctx, { method: 'GET', path: '/state', query: { pet } });
      const slot = state?.pets?.[pet] ?? {};
      const work = state?.sections?.workStatus?.data ?? null;
      return {
        ok: true,
        pet,
        sleeping: Boolean(slot?.sleep?.data),
        saying: typeof slot?.say?.data?.text === 'string' ? slot.say.data.text : '',
        animation: typeof slot?.anim?.data?.name === 'string' ? slot.anim.data.name : '',
        workState: typeof work?.state === 'string' ? work.state : '',
        workTask: typeof work?.task === 'string' ? work.task : '',
      };
    },
  });
}
