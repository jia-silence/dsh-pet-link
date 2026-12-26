import {
  DEFAULT_PET,
  EYE_SCHEDULE_TEXT,
  SURFACES,
  appendJournal,
  callPet,
  clipJournalText,
  ensureJournalAnchor,
  eyeLookNow,
  eyeState,
  healthState,
  intentsLogPath,
  intentsPath,
  loadState,
  nextEyeSlotAt,
  notifyEnabled,
  notifyRuntime,
  petIdOf,
  pluginVersion,
  pushBubble,
  readChatMessages,
  readJournal,
  resolveOrigin,
  saveEye,
  saveHealth,
  saveTrio,
  setNotifyEnabled,
  statePath,
  syncTrioCursor,
  textRenderer,
  tickHealth,
  trioState,
  updateState,
  wakeAgent,
} from './core.js';
import { GRID_TEXT, nextSlot, segmentLabel } from './schedule.js';
import {
  addIntent,
  appendLog,
  finishIntent,
  formatDue,
  loadIntents,
  parseDueAt,
  resetLedger,
  saveIntents,
  snoozeIntent,
} from './intents.js';

export function registerHarnessTools(ctx, runtime = {}) {

  // ── dafeiyu_say：借它的嘴说话（不经过它的模型） ──────────────────────────────
  ctx.tools.register({
    name: 'dafeiyu_say',
    description:
      "让大肥鱼在屏幕上冒个气泡说一句。不经过她的模型，不写她的记忆，也不花生成额度；适合报进度、打招呼、提醒她。她睡着或被别的会话占用时会失败并说明原因。",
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
      if (!text) throw new Error('dafeiyu_say: text 不能为空');
      if (Array.from(text).length > 500) throw new Error('dafeiyu_say: text 最多 500 字');
      let duration = 10_000;
      if (args.durationMs !== undefined) {
        const n = Number(args.durationMs);
        if (!Number.isFinite(n) || n < 0) throw new Error('dafeiyu_say: durationMs 必须是 ≥0 的有限数字');
        duration = n;
      }
      const pet = petIdOf(args.pet);
      const surface = args.surface === undefined ? 'any' : String(args.surface);
      if (!SURFACES.includes(surface)) throw new Error(`dafeiyu_say: surface 只能是 ${SURFACES.join(' / ')}`);
      await callPet(ctx, { method: 'POST', path: '/broadcast', query: { pet, surface }, body: { text, duration } });
      return { ok: true, pet, text };
    },
  });

  // ── dafeiyu_chat：真对话（人设 + 记忆 + 模型） ────────────────────────────────
  ctx.tools.register({
    name: 'dafeiyu_chat',
    description:
      "真正跟大肥鱼聊一句：用她的人设、历史记忆和模型，回复会写进她的 memory.json，她下次还记得（和主人手动聊共用这份记忆）。一次最多 2000 字，生成较慢；只在确实需要她本人回答时用，转达一句话用 dafeiyu_say。",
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
      if (!text) throw new Error('dafeiyu_chat: text 不能为空');
      if (Array.from(text).length > 2000) throw new Error('dafeiyu_chat: text 最多 2000 字');
      const pet = petIdOf(args.pet);
      const surface = args.surface === undefined ? 'any' : String(args.surface);
      if (!SURFACES.includes(surface)) throw new Error(`dafeiyu_chat: surface 只能是 ${SURFACES.join(' / ')}`);
      const data = await callPet(ctx, { method: 'POST', path: '/chat', query: { pet, surface }, body: { text }, timeoutMs: 120_000 });
      const reply = typeof data?.text === 'string' ? data.text : '';
      if (!reply) throw new Error('pet-harness: 对话成功但没拿到回复文本');
      syncTrioCursor(pet);
      return {
        ok: true,
        pet,
        reply,
        image: typeof data?.image === 'string' ? data.image : '',
        action: typeof data?.action === 'string' ? data.action : '',
      };
    },
  });

  // ── dafeiyu_state：它现在在做什么 ────────────────────────────────────────────
  ctx.tools.register({
    name: 'dafeiyu_state',
    description: "看看大肥鱼此刻在干嘛：睡没睡、气泡里正说着什么、在做什么动作、工作状态是空闲还是忙。",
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

  // ── dafeiyu_inbox：翻大肥鱼那边的聊天记录 ──────────────────────────────────
  ctx.tools.register({
    name: 'dafeiyu_inbox',
    description:
      "翻大肥鱼和主人最近的聊天记录，不用等她主动来找。默认只返回上次读过之后的新消息，读完自动记已读；设 sinceTs 可按时间重看，limit 控制条数（默认 20，最多 100）。",
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: { type: 'string', enum: ['read', 'mark'], description: '默认 read。' },
        limit: { type: 'integer', description: '最多返回多少条，默认 20，上限 100。' },
        sinceTs: { type: 'integer', description: '只要 ts 大于这个毫秒时间戳的消息；给了就忽略已读游标。' },
        pet: { type: 'string', description: '桌宠 id，默认 main。' },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          file: { type: 'string' },
          total: { type: 'integer' },
          unread: { type: 'integer' },
          messages: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                role: { type: 'string' },
                text: { type: 'string' },
                ts: { type: 'integer' },
              },
              required: ['role', 'text', 'ts'],
            },
          },
        },
        required: ['ok', 'file', 'total', 'unread', 'messages'],
      },
      render: (_a, v) => {
        const lines = [`大肥鱼的对话：共 ${v.total} 条，未读 ${v.unread} 条`];
        for (const m of v.messages) {
          const when = m.ts ? new Date(m.ts).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
          lines.push(`${m.role === 'assistant' ? '大肥鱼' : '主人'}（${when}）：${m.text}`);
        }
        return [{ type: 'text', text: lines.join('\n') }];
      },
    },
    isConcurrencySafe: () => true,
    async execute(args) {
      const action = String(args.action ?? 'read');
      if (!['read', 'mark'].includes(action)) throw new Error('dafeiyu_inbox: action 只能是 read / mark');
      const pet = petIdOf(args.pet);
      let limit = 20;
      if (args.limit !== undefined) {
        limit = Number(args.limit);
        if (!Number.isFinite(limit) || limit < 1 || limit > 100) throw new Error('dafeiyu_inbox: limit 必须是 1–100');
      }
      const { file, messages } = readChatMessages(pet);
      const trio = trioState();
      const lastTs = Number.isFinite(args.sinceTs) ? Number(args.sinceTs) : trio.inboxTs;
      const rows = messages
        .filter((m) => m && typeof m.content === 'string' && Number(m.ts ?? 0) > lastTs)
        .map((m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          text: String(m.content).slice(0, 1200),
          ts: Number(m.ts ?? 0),
        }));
      const unread = rows.length;
      if (action === 'mark' && messages.length) {
        const newest = messages[messages.length - 1];
        saveTrio({ inboxTs: Number(newest?.ts ?? Date.now()) });
      }
      const shown = rows.slice(-limit);
      if (action === 'read' && shown.length) {
        saveTrio({ inboxTs: Math.max(trio.inboxTs, shown[shown.length - 1].ts) });
      }
      return { ok: true, file, total: messages.length, unread, messages: shown };
    },
  });

  // ── wish_ledger：自主唤醒用的待办账本 ──────────────────────────────────────
  ctx.tools.register({
    name: 'wish_ledger',
    description:
      "我们俩的「想做」愿望账本，小鲸和大肥鱼都可以记；到点由各自的心跳唤醒去做。add 记一条（title 必填，due 可选），list 看未完成，done 或 abandon 结账，snooze 改期；reset 只在账本坏了时人工恢复用。时间支持 +2h / +30m / +1d、YYYY-MM-DD HH:mm 或 ISO。",
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: { type: 'string', enum: ['add', 'list', 'done', 'abandon', 'snooze', 'reset'], description: '默认 list；reset 清坏账本标记（人工恢复用）。' },
        id: { type: 'string', description: 'done/abandon/snooze 必填的意图 id。' },
        title: { type: 'string', description: 'add 的标题，一句话。' },
        why: { type: 'string', description: 'add 的原因/背景（可选）。' },
        due: { type: 'string', description: 'add/snooze 的到期时间；支持 +2h、+30m、+1d、YYYY-MM-DD HH:mm、ISO。默认现在。' },
        owner: { type: 'string', enum: ['xiaojing', 'dafeiyu'], description: 'add 的归属，默认 xiaojing。' },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          intents: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                id: { type: 'string' },
                owner: { type: 'string' },
                title: { type: 'string' },
                dueAt: { type: 'string' },
                status: { type: 'string' },
                retry: { type: 'integer' },
              },
              required: ['id', 'owner', 'title', 'dueAt', 'status', 'retry'],
            },
          },
        },
        required: ['ok', 'intents'],
      },
      render: textRenderer((v) =>
        v.intents.length
          ? v.intents.map((it) => '- [' + it.status + '] ' + it.title + '（' + it.owner + '，' + formatDue(it.dueAt) + '）').join('\n')
          : '账本里没有待办',
      ),
    },
    isConcurrencySafe: () => false,
    async execute(args) {
      const action = String(args.action || 'list');
      const file = intentsPath();
      const ledger = loadIntents(file);
      if (ledger.loadError) {
        if (action === 'reset') {
          if (!resetLedger(file)) throw new Error('wish_ledger: 重置账本失败');
          appendLog(intentsLogPath(), { action: 'reset', previous: ledger.loadError });
          return { ok: true, intents: [] };
        }
        throw new Error('wish_ledger: 账本不可用（' + ledger.loadError + '），先查原因或 action=reset');
      }
      const brief = (it) => ({ id: it.id, owner: it.owner, title: it.title, dueAt: it.dueAt, status: it.status, retry: Number(it.retry) || 0 });
      if (action === 'add') {
        const intent = addIntent(ledger, {
          owner: args.owner === 'dafeiyu' ? 'dafeiyu' : 'xiaojing',
          title: String(args.title ?? '').slice(0, 120),
          why: args.why,
          dueAt: parseDueAt(args.due),
        });
        if (!saveIntents(file, ledger)) throw new Error('wish_ledger: 账本写盘失败');
        appendLog(intentsLogPath(), { action: 'add', id: intent.id, title: intent.title, owner: intent.owner });
        return { ok: true, intents: [brief(intent)] };
      }
      if (action === 'list') {
        return { ok: true, intents: ledger.intents.filter((x) => ['pending', 'snoozed', 'doing'].includes(x.status)).map(brief) };
      }
      const id = String(args.id || '').trim();
      if (!id) throw new Error('wish_ledger: ' + action + ' 需要 id');
      if (action === 'done' || action === 'abandon') {
        finishIntent(ledger, id, action === 'done' ? 'done' : 'abandoned');
        if (!saveIntents(file, ledger)) throw new Error('wish_ledger: 账本写盘失败');
        appendLog(intentsLogPath(), { action, id });
        return { ok: true, intents: [brief(ledger.intents.find((x) => x.id === id))] };
      }
      if (action === 'snooze') {
        if (!args.due) throw new Error('wish_ledger: snooze 需要新的 due');
        snoozeIntent(ledger, id, parseDueAt(args.due));
        if (!saveIntents(file, ledger)) throw new Error('wish_ledger: 账本写盘失败');
        appendLog(intentsLogPath(), { action: 'snooze', id, due: args.due });
        return { ok: true, intents: [brief(ledger.intents.find((x) => x.id === id))] };
      }
      throw new Error('wish_ledger: 未知 action ' + action);
    },
  });

  // ── dafeiyu_health：健康节奏 ────────────────────────────────────────────────
  ctx.tools.register({
    name: 'dafeiyu_health',
    description:
      "大肥鱼的健康提醒：每小时 :00 和 :40 弹一句，按半夜/白天/夜间三段换话；最近 3 小时没会话活动就顺延。status 看下一次，test 立刻试弹一条（不影响真节奏），on/off 开关（on 会顺便解静音），mute 静音 2 小时并连眼睛一起停。只弹气泡，不花生成额度。",
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: { type: 'string', enum: ['status', 'test', 'on', 'off', 'mute'], description: '默认 status。' },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          enabled: { type: 'boolean' },
          nextAtText: { type: 'string' },
          intervalMinutes: { type: 'integer' },
          segmentText: { type: 'string' },
          gridText: { type: 'string' },
          mutedUntilText: { type: 'string' },
          said: { type: 'string' },
        },
        required: ['ok', 'enabled', 'nextAtText', 'intervalMinutes', 'segmentText', 'gridText', 'mutedUntilText', 'said'],
      },
      render: textRenderer((v) => {
        const bits = [
          `健康提醒：${v.enabled ? '开' : '关'}`,
          `下一次 ${v.nextAtText}`,
          `钟点 ${v.gridText}（${v.segmentText}）`,
          `距下一次 ${v.intervalMinutes} 分钟`,
        ];
        if (v.mutedUntilText) bits.push(`静音到 ${v.mutedUntilText}`);
        if (v.said) bits.push(`刚说：「${v.said}」`);
        return bits.join('；');
      }),
    },
    isConcurrencySafe: () => true,
    async execute(args) {
      const action = String(args.action ?? 'status');
      const fmt = (ms) =>
        ms
          ? new Date(ms).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
          : '';
      let said = '';
      if (action === 'on') {
        // on 就是要恢复打扰：顺手解掉静音，下一次交给后台循环重新排
        saveHealth({ enabled: true, mutedUntil: 0, nextAt: 0 });
      } else if (action === 'off') {
        saveHealth({ enabled: false });
      } else if (action === 'mute') {
        const until = Date.now() + 2 * 3600_000;
        saveHealth({ mutedUntil: until, nextAt: nextSlot(until) });
        // 原右键菜单「静音 2 小时」的语义：嘴上安静，眼睛也一起停，不能背地里还在截屏。
        saveEye({ mutedUntil: until });
      } else if (action === 'test') {
        said = (await tickHealth(ctx, { force: true, ephemeral: true })) ?? '';
        if (!said) throw new Error('dafeiyu_health: 没弹出去（可能关着、静音中，或它睡着了）');
      }
      const health = healthState();
      return {
        ok: true,
        enabled: health.enabled,
        nextAtText: fmt(health.nextAt) || '（还没排）',
        intervalMinutes: Math.max(0, Math.round(((health.nextAt || nextSlot(Date.now())) - Date.now()) / 60_000)),
        segmentText: segmentLabel(Date.now()),
        gridText: GRID_TEXT,
        mutedUntilText: health.mutedUntil > Date.now() ? fmt(health.mutedUntil) : '',
        said,
      };
    },
  });

  // ── dafeiyu_eye：它自己的眼睛 ───────────────────────────────────────────────
  ctx.tools.register({
    name: 'dafeiyu_eye',
    description:
      "大肥鱼的眼睛。定时主动看屏默认是关的，主要在协作时由小鲸手动 now 看一眼：截当前屏幕连同你的描述 hint（最多 120 字）一起递给她，让她说说看到了什么。主人在开会、上课、看视频或锁屏时仍会拒截；健康提醒 mute 会连它一起静音 2 小时。status 查状态，on/off 开关，auto-on/auto-off 才去改定时主动看屏（一般别开）。",
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: {
          type: 'string',
          enum: ['status', 'now', 'test', 'on', 'off', 'auto-on', 'auto-off'],
          description: '默认 status。',
        },
        hint: { type: 'string', description: '仅 now/test 用：小鲸要附在截图旁边的描述（不超过 120 字），会原样作为配文发给大肥鱼。' },
        pet: { type: 'string', description: '桌宠 id，默认 main。' },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          enabled: { type: 'boolean' },
          scheduleText: { type: 'string' },
          nextAtText: { type: 'string' },
          fired: { type: 'integer' },
          auto: { type: 'boolean' },
          lastSaid: { type: 'string' },
          lastSkip: { type: 'string' },
          lastError: { type: 'string' },
          lastState: { type: 'string' },
          mutedUntilText: { type: 'string' },
          said: { type: 'string' },
        },
        required: [
          'ok',
          'enabled',
          'scheduleText',
          'nextAtText',
          'fired',
          'auto',
          'lastSaid',
          'lastSkip',
          'lastError',
          'lastState',
          'mutedUntilText',
          'said',
        ],
      },
      render: textRenderer((v) =>
        [
          `眼睛：${v.enabled ? '开' : '关'}｜主动看屏：${v.auto ? '开' : '关（手动 now/test 可用）'}｜${v.scheduleText}｜下一次 ${v.nextAtText}｜累计 ${v.fired} 次`,
          v.mutedUntilText ? `静音到 ${v.mutedUntilText}` : '',
          v.lastSaid ? `上次看到：「${v.lastSaid}」` : '',
          v.lastSkip ? `上次跳过：${v.lastSkip}` : '',
          v.lastError ? `上次错误：${v.lastError}` : '',
          v.said ? `刚看：${v.said}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      ),
    },
    isConcurrencySafe: () => false,
    async execute(args) {
      const action = String(args.action ?? 'status');
      const fmt = (ms) =>
        ms
          ? new Date(ms).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
          : '';
      let said = '';
      if (action === 'on') {
        saveEye({ enabled: true, lastCheckAt: 0, mutedUntil: 0 });
      } else if (action === 'off') {
        saveEye({ enabled: false });
      } else if (action === 'auto-on') {
        saveEye({ auto: true });
      } else if (action === 'auto-off') {
        saveEye({ auto: false });
      } else if (action === 'now' || action === 'test') {
        const hint = String(args.hint ?? '').slice(0, 120);
        const { said: own } = await eyeLookNow(ctx, hint, petIdOf(args.pet));
        said = own;
        if (!said) throw new Error('dafeiyu_eye: 看了，但它没说话');
      }
      const eye = eyeState();
      const muted = eye.mutedUntil > Date.now();
      const nextAt = eye.enabled && eye.auto && !muted
        ? nextEyeSlotAt()
        : 0;
      return {
        ok: true,
        enabled: eye.enabled,
        scheduleText: eye.auto ? EYE_SCHEDULE_TEXT : '主动看屏已关闭（手动 now/test 保留）',
        nextAtText: nextAt ? fmt(nextAt) : muted ? '（静音中）' : !eye.enabled ? '（关着）' : '（主动看屏已关）',
        fired: eye.fired,
        auto: eye.auto,
        lastSaid: eye.lastSaid,
        lastSkip: eye.lastSkip,
        lastError: eye.lastError,
        lastState: eye.lastState,
        mutedUntilText: muted ? fmt(eye.mutedUntil) : '',
        said,
      };
    },
  });

  // ── dafeiyu_journal：翻/记大肥鱼的日记 ──────────────────────────────────────
  ctx.tools.register({
    name: 'dafeiyu_journal',
    description:
      "大肥鱼的日记，也是她的长期记忆：每聊一轮自动记一条，带情绪或事件词的算事件，其余算闲聊；下次对话前她会想起最近几条。read 看最近几条，add 替她记一条（比如被夸了、帮上了忙），path 只看文件位置。",
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: { type: 'string', enum: ['read', 'add', 'path'], description: '默认 read。' },
        text: { type: 'string', description: 'add 时要记的内容，1–200 字。' },
        kind: {
          type: 'string',
          enum: ['event', 'talk', 'anchor'],
          description: 'add 时标成哪类，默认 event（事件）。anchor 是长期定位，不会自动裁掉。',
        },
        limit: { type: 'integer', description: 'read 返回最近几条，默认 15，最多 100。' },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          path: { type: 'string' },
          total: { type: 'integer' },
          entries: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                ts: { type: 'number' },
                kind: { type: 'string' },
                text: { type: 'string' },
              },
              required: ['ts', 'kind', 'text'],
            },
          },
        },
        required: ['ok', 'path', 'total', 'entries'],
      },
      render: (_a, v) => [
        {
          type: 'text',
          text: [
            `日记：${v.path}（共 ${v.total} 条）`,
            ...v.entries.map((e) => `· [${e.kind}] ${e.text}`),
          ].join('\n'),
        },
      ],
    },
    isConcurrencySafe: () => true,
    async execute(args) {
      const action = String(args.action ?? 'read');
      ensureJournalAnchor();
      if (action === 'add') {
        const text = clipJournalText(args.text, 200);
        if (!text) throw new Error('dafeiyu_journal: text 不能为空');
        const kind = ['event', 'talk', 'anchor'].includes(String(args.kind)) ? String(args.kind) : 'event';
        appendJournal({ ts: Date.now(), kind, text });
      } else if (action !== 'read' && action !== 'path') {
        throw new Error('dafeiyu_journal: action 只能是 read / add / path');
      }
      const { file, entries } = readJournal();
      const limit = Math.max(1, Math.min(100, Number(args.limit) || 15));
      return {
        ok: true,
        path: file,
        total: entries.length,
        entries: action === 'path' ? [] : entries.slice(-limit),
      };
    },
  });

  // ── harness_control：连线总控与排障 ─────────────────────────────────────
  // 原先分散的五个不常用工具（三人行、事件提醒、排障、钉会话、手动敲门）
  // 合而为一；直接服务大肥鱼的日常能力仍是独立工具。
  ctx.tools.register({
    name: 'harness_control',
    description:
      '大肥鱼连线（dsh-pet-harness）的总控与排障，把不常用的开关收在一个工具里。\n' +
      '- status：看接线、版本、端口、会话、三人行、事件提醒、钉住会话和最近错误\n' +
      '- trio-smart / trio-all / trio-off：大肥鱼的话怎么传给我——只在她写【叫小鲸】时叫醒（默认，省额度）/ 她每说一句都叫（90 秒合并）/ 都不叫，只记在 dafeiyu_inbox\n' +
      '- notify-on / notify-off / notify-test：我跑完一轮、出错、被截断或等你确认时，要不要自动弹气泡告诉你（只弹气泡，不花生成额度）\n' +
      '- pin / unpin：把大肥鱼的唤醒钉在指定会话（不给 sessionId 就钉最近活动的）或取消\n' +
      '- ring：模拟大肥鱼点菜单叫我一次，可带 text（最多 300 字）；投递后这一轮会真的收到',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: {
          type: 'string',
          enum: [
            'status',
            'trio-smart',
            'trio-all',
            'trio-off',
            'notify-on',
            'notify-off',
            'notify-test',
            'pin',
            'unpin',
            'ring',
          ],
          description: '要做什么；默认 status。',
        },
        sessionId: {
          type: 'string',
          description: '仅 pin 用：要钉住的会话 id；不给就钉最近活动的会话。',
        },
        text: {
          type: 'string',
          description: '仅 ring 用：要让大肥鱼投给我的话，1–300 字。',
        },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          message: { type: 'string' },
        },
        required: ['ok', 'message'],
      },
      render: textRenderer((v) => v.message),
    },
    isConcurrencySafe: () => false,
    async execute(args) {
      const action = String(args.action ?? 'status');
      const fmt = (ms) =>
        ms
          ? new Date(ms).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
          : '';
      const listSessions = async () => {
        const sc = ctx.get('sessionController');
        let items = [];
        if (sc && typeof sc.list === 'function') {
          const listed = await sc.list({}, AbortSignal.timeout(8000));
          items = (Array.isArray(listed?.items) ? listed.items : []).filter((x) => x && x.sessionId);
        }
        return { items, ids: items.map((x) => String(x.sessionId)).slice(0, 10) };
      };

      if (action === 'status') {
        let sessions = [];
        let listNote = '';
        try {
          sessions = (await listSessions()).ids;
        } catch (err) {
          listNote = `（拿会话列表失败：${String(err?.message ?? err)}）`;
        }
        const trio = trioState();
        let total = 0;
        try {
          total = readChatMessages(DEFAULT_PET).messages.length;
        } catch {
          /* 读不到聊天记录不影响排障输出 */
        }
        const health = healthState();
        const eye = eyeState();
        const pinned = String(loadState().pinSessionId || '');
        const lines = [
          `版本：${pluginVersion() || '未知'}｜端口：${resolveOrigin(ctx) || '（拿不到 webServer）'}`,
          `三人行：${trio.mode}${trio.enabled ? '' : '（已停用）'}｜累计叫醒 ${trio.woken} 次｜记忆共 ${total} 条，游标 ${trio.cursorCount}`,
          trio.lastWakeText ? `最近叫醒：${trio.lastWakeText}` : '',
          trio.lastError ? `三人行最近错误：${trio.lastError}` : '',
          `事件提醒：${notifyEnabled() ? '开' : '关'}｜本次启动已弹 ${notifyRuntime.sent} 条${notifyRuntime.lastText ? `｜最近一条：${notifyRuntime.lastText}` : ''}${notifyRuntime.lastError ? `｜最近错误：${notifyRuntime.lastError}` : ''}`,
          pinned ? `钉住会话：${pinned}` : '没有钉住会话：投最近活动的会话',
          `可选会话：${sessions.length ? sessions.join('、') : '（没有可投递的会话）'}${listNote}`,
          `健康提醒：${health.enabled ? '开' : '关'}${health.mutedUntil > Date.now() ? '（静音中）' : ''}，下一次 ${fmt(health.nextAt) || '未排'}；钟点 ${GRID_TEXT}（${segmentLabel(Date.now())}）`,
          `眼睛：${eye.enabled ? '开' : '关'}｜定时主动看屏：${eye.auto ? '开' : '关'}${eye.mutedUntil > Date.now() ? `（静音到 ${fmt(eye.mutedUntil)}）` : ''}`,
          runtime.lastError ? `最近接线错误：${runtime.lastError}` : '',
          runtime.lastNotebook ? `手账：${runtime.lastNotebook}` : '',
          runtime.lastKnock ? `敲门：${runtime.lastKnock}` : '',
          `状态文件：${statePath()}`,
        ].filter(Boolean);
        return { ok: true, message: lines.join('\n') };
      }

      if (action === 'trio-smart' || action === 'trio-all' || action === 'trio-off') {
        const mode = action.slice(5);
        saveTrio({ mode, enabled: mode !== 'off' });
        const trio = trioState();
        return {
          ok: true,
          message: `三人行已设为 ${trio.mode}${trio.enabled ? '' : '（已停用）'}；累计叫醒 ${trio.woken} 次。`,
        };
      }

      if (action === 'notify-on' || action === 'notify-off' || action === 'notify-test') {
        let said = '';
        if (action === 'notify-on') setNotifyEnabled(true);
        else if (action === 'notify-off') setNotifyEnabled(false);
        else {
          const text = '🔔 通知测试：以后我跑完一轮、出错或等你点确认时，就这么提醒你。';
          const ok = await pushBubble(ctx, text, { force: true });
          if (!ok) throw new Error('harness_control: 通知测试没弹出去（可能她睡着了，或 webServer 拿不到端口）');
          said = text;
        }
        return {
          ok: true,
          message: [
            `事件提醒：${notifyEnabled() ? '开' : '关'}｜本次启动已弹 ${notifyRuntime.sent} 条`,
            notifyRuntime.lastText ? `最近一条：${notifyRuntime.lastText}` : '',
            notifyRuntime.lastError ? `最近错误：${notifyRuntime.lastError}` : '',
            said ? `刚弹：${said}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
        };
      }

      if (action === 'pin' || action === 'unpin') {
        if (action === 'pin') {
          const { items, ids } = await listSessions();
          const wanted = String(args.sessionId || '').trim() || (items[0] ? String(items[0].sessionId) : '');
          if (!wanted) throw new Error('harness_control: 没有可选会话，先让 DSH 里有个会话');
          if (args.sessionId && !ids.includes(wanted)) {
            throw new Error(`harness_control: 会话 ${wanted} 不在列表里`);
          }
          updateState((s) => {
            s.pinSessionId = wanted;
          });
        } else {
          updateState((s) => {
            delete s.pinSessionId;
          });
        }
        const { ids } = await listSessions();
        const pinned = String(loadState().pinSessionId || '');
        return {
          ok: true,
          message: [
            pinned
              ? `钉住会话：${pinned}${ids.includes(pinned) ? '（在列表里）' : '（不在列表，回退最近活动）'}`
              : '没有钉住：投最近活动的会话',
            `可选会话：${ids.length ? ids.join('、') : '（无）'}`,
          ].join('\n'),
        };
      }

      if (action === 'ring') {
        const text = String(args.text ?? '〔大肥鱼〕小鲸，试试这一头能不能听见。').trim();
        if (!text) throw new Error('harness_control: text 不能为空');
        if (Array.from(text).length > 300) throw new Error('harness_control: text 最多 300 字');
        const wrapped = text.startsWith('〔大肥鱼〕') ? text : `〔大肥鱼〕${text}`;
        const sessionId = await wakeAgent(ctx, wrapped, undefined, undefined, { bypassLock: true });
        return { ok: true, message: `已把消息投进会话 …${sessionId.slice(-8)}：「${wrapped}」` };
      }

      throw new Error(
        'harness_control: 未知 action ' +
          action +
          '（可用：status / trio-smart / trio-all / trio-off / notify-on / notify-off / notify-test / pin / unpin / ring）',
      );
    },
  });
}
