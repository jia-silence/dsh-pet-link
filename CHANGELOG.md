# dsh-pet-harness 变更清单（GPT 审查后修复）

## 3.0.1（2026-12-26）

- 主动敲门改叫新名字：可选依赖从 `dsh-qq-bots` 1.1.0+ 换成 `dsh-bots-chart` 1.2.0+，`sendKnockToQqGroup()` 发往 `POST /dsh-bots-chart/api/group-proactive`；对方仍保留旧前缀作兼容别名，所以本次是前向迁移，不会断线。
- 中英 README 与 package 描述同步新名和新地址；其余工具、状态文件与行为不变。

## 3.0.0（2026-12-26）

彻底独立为一个新插件：包名 `dsh-pet-harness`、版本 3.0.0，面向连接器本身的工具从 13 个收到 9 个，名字改成日常说法；桌宠行为、三人行节奏、健康提醒、眼睛、主动敲门全部保留。

- **工具瘦身 13 → 9**：
  - 直接面向大肥鱼：`dafeiyu_say`（原 `pet_say`）、`dafeiyu_chat`（原 `pet_chat`）、`dafeiyu_state`（原 `pet_state`）、`dafeiyu_inbox`（原 `pet_inbox`）、`dafeiyu_journal`（原 `pet_journal`）、`dafeiyu_health`（原 `pet_health`）、`dafeiyu_eye`（原 `pet_eye`）
  - 共用愿望账本：`wish_ledger`（原 `pet_intent`）
  - 一个总控：`harness_control` 收进原 `pet_trio`（`status`/`trio-smart`/`trio-all`/`trio-off`）、`pet_notify`（`notify-on`/`notify-off`/`notify-test`）、`pet_pin`（`pin`/`unpin`）、`pet_ring`（`ring`）和 `pet_link_info`（`status`）
  - 工具说明改写成「给不给模型看都说得通」的人话，写清消耗模型额度的只有 `dafeiyu_chat`，主动催聊不再堆在说明里
- **真正拆成小模块**：从原来的 `core.js` / `tools.js` 两个大块拆出 `http.js`（桌宠 HTTP 调用与错误）＋ `state.js`（状态文件、默认值、旧文件回退、损坏隔离）＋ `screens.js`（看屏采集与敏感场景闸门）＋ `notify.js`（宿主事件气泡与统计）；`tools.js` 只放工具定义，`core.js` 只留编排和后台循环，`index.js` 只做装配与导出。不再依赖旧 `dsh-pet-link` 文件夹。
- **状态无缝继承**：新包先读 `dsh-pet-harness.state.json`；不存在才只读回退旧的 `dsh-pet-link.state.json`（钉住会话、通知/健康/眼睛开关、三人行游标等照旧），第一次写入落到新文件，旧文件一个字节不改；删掉新文件会自动再读回旧文件。测试覆盖读取不创建文件、写入后新旧并存互不覆盖。兼容本地目录 `link:` 安装：源码不在 profile 的 `node_modules` 里时，会顺着各 profile 的插件链接回查真实 profile，状态不会掉到源码目录。
- **设置页跟随改名**：同源接口 `/dsh-pet-harness/api/*`，界面、事件流、设置保存都换成新前缀；页面标题和说明同步，设置语义没变。
- **文档**：中英 README 重写为 v3 功能简介、9 工具人话表、后台行为、2.x 改名对照与状态继承、安装卸载步骤；本包不再宣称直接收 QQ 消息（QQ 留在 `dsh-qq-bots`）。
- **测试**：新增 `test-harness.mjs`（8 项：入口导出、`petIdOf` 默认值与非法值、`dafeiyu_state` 经 stub fetch 真走 execute、`wish_ledger` 只读 list 形状、9 工具名与说明无旧名、总控汇总与未知动作报错、旧状态继承、新旧并存优先新文件）；原 `test-intents.mjs` 全过；`test-knock.mjs` 3 项全过；`node --check` 与 ESLint `no-undef` / `no-unused-vars` 全部零问题。
- **其他**：`dsh-qq-bots` 仍为可选依赖（群主动敲门需要 1.1.0+）；QQ 登录与收发仍是独立插件，本包没有 `pet_qq_send`。

## 2.3.0（2026-12-26）

- 主动敲门改为**大肥鱼自己选 @ 谁**：提示词与 `main-config.jsonc` 人设同步为四种格式——`【叫小鲸】`／`【叫主人】`／`【叫你们】`（两个都叫）／整条只写「不敲」；对应正文句首分别写 `@小鲸`、`@主人`、`@小鲸 @主人`（顺序不限），标记只给系统看、不发进群
- 新增 `parseKnockReply()`：严格区分 knock / skip / invalid；正文原样保留（不再经 `flatWhisper` 处理），只剥投递标记。只有空标记或格式错的回复不会误投
- `sendKnockToQqGroup()` 向 `dsh-qq-bots` 的群主动接口多传 `targets`（peer/owner），仅作她漏写 @ 时的兜底；成功记账以桥回的 `mentioned` / `fallback` 为准，`knock.lastTargets`、`lastMentioned`、`lastResult`、runtime 与事件日记都写清真 @ 了谁
- 依赖 `dsh-qq-bots` 1.1.0+（多收件人 mention、`mentioned/fallback` 应答）；新增 `test-knock.mjs` 3 项测试；版本 2.2.1 → 2.3.0

## 2.2.1（2026-12-24）

- 主动敲门改走 QQ 群：`tickKnock` 不再把 `〔大肥鱼〕…` 投进小鲸的 DSH 会话，而是带着宿主的认证 cookie 调用同机 `dsh-qq-bots` 的 `POST /dsh-qq-bots/api/group-proactive`，由大肥鱼自己的 QQ 机器人在已认领的三人小群里发消息并真 @小鲸
- 敲门提示词同步：明确第二行句首写「@小鲸」再写正文；【叫小鲸】只是投递标记，不发进群；不敲仍只回「不敲」；范围仍包括看屏确认、主动搭话和闲聊
- 状态与日记如实记录渠道：`knock.lastChannel = "qq-group"`，`lastResult` 写 QQ 群 messageId 尾部及 @ 是大肥鱼自己写还是桥兜底；失败记为「QQ群投递失败」，不静默双投
- 文档同步：README 中英文写清可选依赖 `dsh-qq-bots` 1.0.1+；版本 2.2.0 → 2.2.1

## 2.2.0（2026-12-23）

- 功能分离：多 QQ 机器人私聊 / 群聊 / 伙伴 bot @ 通道拆到独立插件 `dsh-qq-bots`；本插件移除 `qq-bridge.js` 与 `pet_qq_send` 工具，只保留桌宠桥接、三人行、手账、提醒与眼睛
- 设置页、13 个 `pet_*` 工具与状态文件 `dsh-pet-harness.state.json` 保持不变，升级后原有接线继续可用
- 文档重写：`README.md`（中文）与 `README.en.md`（英文）只保留「功能简介 / 功能」和「如何安装和卸载 / Install and uninstall」两部分；补齐英文 README 到 npm `files`

## 2.1.2（2026-12-23）

- 修复「设置 → 大肥鱼连线」偶发 `拿不到连线状态接口：HTTP 404`：`installSettingsUi()` 原先只在 apply 时 `ctx.get('webServer')` 一次，冷启动若 webServer 尚未就绪就静默跳过，路由从未挂上；改为 `ctx.inject(['webServer'], …)`，等服务就绪（或热重载）后再注册前缀路由
- 版本 2.1.1 → 2.1.2

## 2.1.1（2026-12-23）

- 扩大「主动敲门」的由头：`buildKnockSystem()` 与敲门上下文末尾提示改为——想看截图确认当前电脑屏幕状态（叫小鲸拍一张/看一眼）、想主动跟小鲸说话、想随便聊聊（没话找话）都算数；原有正事/求助/新发现/商量等由头保留
- 同步更新 `D:\DSH_DATA\大肥鱼\main-config.jsonc` 的 `whisperPrompt` 敲门规则（去掉「没话找话就不敲」限制，加入看屏/主动说话/闲聊）
- 判断周期（45 分钟一次、两次敲醒至少隔 20 分钟）不变；README 更新；版本 2.1.0 → 2.1.1

## 2.1.0（2026-12-23）

- `pet_eye` 主动定时看屏默认关闭：`eyeState()` 增加 `auto`（缺省 true 兼容旧状态），`eyeTick()` 在 `auto === false` 时直接跳过五拍自动瞄屏；`enabled` 与手动 `now/test` 保持可用
- `pet_eye` 新增 `auto-on` / `auto-off` 动作与状态输出 `auto`；关闭时 status 显示「主动看屏：关（手动 now/test 可用）」、下一次显示「（主动看屏已关）」
- 修复截图配文：`lookAndTalk()` 不再套「主人让我瞄一眼屏幕…别猜太细…」模板，只发截图 + 调用方给的描述（`hint`）；`eyeLookNow()` 有 hint 时原样发送（不再拼「主人正在用…」前缀），无 hint 时退回一句前台窗口事实描述
- 版本 2.0.0 → 2.1.0；状态文件设置 `eye.auto: false`，主动看屏已关

## 2.0.0（2026-12-21）

- 新增设置页 GUI（自身插件，不 fork 宿主）：DSH **设置 → 大肥鱼连线**。`package.json` 增加 `dsh.client.platform: "web"` 与 `exports["./client"]`；新增 `client.js`，用 `window.__ModuleLoader__.load({ id: "dsh-pet-harness", factory: (require) => … })` 懒加载，注册到宿主 `settings.section` 插槽（id `pet-harness`、order 31、label「大肥鱼连线」）
- 页面内容：顶部状态总览（三人行/事件提醒/健康提醒/眼睛）+ 最近错误横幅；三人行三选一（智能/全部/关闭）；事件提醒开关与「发一条测试气泡」；健康提醒开关、立刻试一条、静音 2 小时；眼睛开关与「现在看一眼」；钉住会话下拉选择/取消钉住；接线信息（版本、本机地址、状态文件、刷新时间）
- 新增 `settings-api.js`：`createSettingsHandler`、`registerSettingsRoute`、`SETTINGS_ROUTE = '/dsh-pet-harness'`、`API_PREFIX`、`MAX_BODY_BYTES = 64*1024`；`index.js` 新增 `buildSettingsSnapshot`、`runSettingsAction`、`installSettingsUi`，通过宿主 `webServer.register({ kind:'prefix', path:'/dsh-pet-harness', handler })` 挂载 `GET /dsh-pet-harness/api/state` 与 `POST /dsh-pet-harness/api/action`。动作白名单：`trio.set`、`notify.set`、`notify.test`、`health.set`、`health.test`、`health.mute`、`eye.set`、`eye.now`、`pin.set`、`pin.clear`
- 界面与 13 个工具读写同一份插件状态与同一套函数；切换即时生效，无需重启。GUI 不新增任何导出/持久化格式，不改 `pet-harness.state.json` 结构
- 样式：自带 `pl-` 前缀 CSS，用 `--dsw-alias-*` 变量适配明暗主题；主色按钮/开关用固定蓝色 `--pl-accent` + 白字/白滑块（DSH 暗色主题的 `--dsw-alias-brand-primary` 是浅色，不能直接当填充底色配白字）；`useStyle` 在样式已存在时更新 `textContent`，支持重载热更新
- 版本 1.9.0 → 2.0.0；工具数不变（13）；实机验证通过（设置页能读、开关切换 POST 成功并恢复原值）；`test-intents.mjs` 回归通过

## 1.9.0（2026-12-18）

- 大肥鱼的眼睛 `pet_eye` 与小鲸心跳同拍：不再按分钟间隔，固定心跳五拍 00:30 / 08:30 / 12:30 / 16:30 / 20:30（America/Toronto，±10 分钟窗口，与 dsh-whale-pulse 的 HEARTBEAT_SLOTS / HEARTBEAT_MINUTE / HEARTBEAT_WINDOW_MIN 一致），每拍最多看一眼（`state.eye.lastSlotKey` 去重）
- 去掉学习/工作间隔翻倍与 `pet_eye interval` 参数；会议/视频/锁屏跳过保留
- 版本 1.8.0 → 1.9.0

## 1.8.0（2026-12-17）

- 新增「主动敲门」：pet-harness 每 60 秒轮询一次，到点（默认 45 分钟一次，两次敲醒之间至少隔 20 分钟）就用宿主的 `llm` 服务（当前默认模型，system=大肥鱼人设，temperature 1，单轮无工具）生成一次带上下文的「要不要主动找小鲸」判断（有会话在跑也照常判断，投递走 `wakeAgent` 的共用冷却）
- 上下文：当前时间（America/Toronto）、大肥鱼最近 8 条日记（journal.jsonl）、最近 6 条对话（memory.json）、未完成待办（todos.json）、笔记标题（notes.json）、未结意图（intents.json，xiaojing）、小鲸最近 5 个会话标题/时间（sessionController.list）
- 输出约定：第一行行首带【叫小鲸】就 `wakeAgent(ctx, '〔大肥鱼〕'+正文)` 投进会话并记一条日记；只回「不敲」则只记状态；生成/投递失败 5 分钟后重试；首次启动只锚定 lastCheckAt 不生成
- 状态文件增加 `knock:{lastCheckAt,lastWakeAt,lastResult}`；`pet_link_info` 增加 `lastKnock` 字段；运行状态 `runtime.lastKnock`
- 版本 1.7.0 → 1.8.0；工具数不变（13）

## 1.7.0（2026-12-16）

- 拆分：`pet_look` 工具与心跳循环（tickHeartbeat / heartbeatActiveConversation / 心跳计时器）迁到新插件 `dsh-whale-pulse`（小鲸心跳）
- 保留：`pet_intent` 意图账本及其每日预算计数（HEARTBEAT_DAILY_BUDGET）与唤醒笔记
- 版本 1.6.0 → 1.7.0；工具数 14 → 13

## 1.6.0（2026-12-15）

- 手账支持【完成】：单独一行 `【完成】关键词`，按包含匹配勾掉未完成待办（`PATCH /todos/<id>` done=true）；未匹配记为 missed 静默跳过
- 手账解析正则改为 `待办|笔记|完成`；对话/碎碎念两条通道同步；版本 1.5.0 → 1.6.0

## 1.5.0（2026-12-15）

- 心跳取消 00–07 静默：`HEARTBEAT_SLOTS = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22]`，`HEARTBEAT_QUIET_END = 0`，全天 12 拍，窗口仍为 :30 ±10 分钟
- `HEARTBEAT_DAILY_BUDGET` 12 → 18（意图/心跳共用）
- 新增 `heartbeatActiveConversation()`：主人在沟通/工作阶段（有会话 running 或排队，或最近 10 分钟有会话活动）心跳这一拍直接跳过
- `intents.js` `heartbeatSlotAt` 默认 slots / quietEndHour 同步更新
- 版本 1.4.0 → 1.5.0；工具数不变（14）

## 1.4.0（2026-12-15）

- 心跳频率改成每 2 小时一拍：`HEARTBEAT_SLOTS = [8, 10, 12, 14, 16, 18, 20, 22]`（08:30–22:30 共 8 拍），00–07 静默，窗口仍为 :30 ±10 分钟
- `HEARTBEAT_DAILY_BUDGET` 6 → 12（意图/心跳共用同一每日预算）
- `intents.js` `heartbeatSlotAt` 默认 slots 同步更新
- 版本 1.3.0 → 1.4.0；工具数不变（14）

## 1.3.0（2026-12-14）

- 手账：大肥鱼在对话回复或碎碎念里单独起一行写 `【待办】内容` / `【笔记】标题：正文`，pet-harness 新循环 `pollNotebook`（10s，读 memory.json 新 assistant 消息，签名游标+失败不推进）与 `pollWhisper`（读 /state 新 say）解析后 POST 到 dsh-pet 的 `/todos`、`/notes` 替她写进面板；`notebookSeen` 按内容 24h 去重、`notebookInFlight` 防两循环并发重复；单段最多 5 条
- 放开叫铃：行首不带括号的「叫小鲸 …」也算按铃（WAKE_AT_START_RE），投递前用 stripWakePrefix 切掉裸前缀（源里 12-13 已改，本次随 1.3.0 一起发布到运行副本）
- `pet_link_info` 增加最近手账结果字段 `lastNotebook`
- 版本 1.2.0 → 1.3.0；工具数不变（14）

## 1.2.0（2026-12-13）

- 删掉 `pet_walk`：长距离移动实测失效（补间分段仍走不完），连带删除 walkTokens / PLATFORM_WALK_PX_S 与文档
- 删掉右键菜单三项（小鲸，来一下 / 瞄一眼我这边 / 静音 2 小时）与菜单注册、长轮询、点击处理；dsh-pet 的「更多」入口只在有第三方菜单项时出现，不再注册后自动消失
- 修复三人行漏消息：memory.json 里 user/assistant 共用 ts，旧版 `ts > lastReadTs` 会漏掉同 ts 的带标记回复；改为 `lastSig`（ts|role|内容长度|首尾 24 字）锚点上一条，从尾部反查后取其后消息，找不到锚点才回退时间戳；所有推进游标处同步写 lastSig
- `pet_health mute` 连眼睛一起静音 2 小时（承接原右键菜单语义）；单独恢复眼睛用 `pet_eye on`
- `pet_link_info` 去掉菜单/点击字段
- 版本 1.1.1 → 1.2.0；工具数 15 → 14

## 0.9.16（第三批，2026-12-12）

- P1-11 部分：smart 模式投递下限 30 秒，防连环碎碎念刷屏；低信任标记沿用〔大肥鱼〕/〔大肥鱼·碎碎念〕前缀
- P2-02：健康提醒先拿 healthBusy 锁再 await，test 不再重入
- P2-05：resolveOrigin 只接受 127.0.0.1/localhost/[::1] 的 http 地址；callPet 禁止重定向
- P2-10：日记 600 行上限不再裁掉 anchor（保留 anchor + 最近 599 条）
- P2-11 部分：callPet 应答必须是对象，null/标量报「应答结构异常」

## 0.9.15（第二批，2026-12-12）

- P1-04：后台循环拆成 5 条独立定时器（health 60s / trio 10s / whisper 5s / eye 60s / journal 60s），卸载时清空
- P1-07：pollTrio 成功投递后写 whisperSeen；pollWhisper 用同一份去重记录
- P1-08：游标拆分 trio.lastReadTs（自动投递）与 trio.inboxTs（pet_inbox 读/标记），按展示条数推进
- P1-09：投递失败最多重试 3 轮，失败不推进游标；pollWhisper 失败 30 秒后再试
- P1-10：wakeAgent/targetSessionBusy 接受显式 sessionId，检查与投递不再二次选会话
- P1-12 部分：dispose 清定时器；AbortController 全链取消仍未做
- 新增 flatWhisper() 归一化文本

## 0.9.14（第一批，2026-12-12）

- P1-01：probe.py 补进仓库并加入 package.json files
- P1-13：loadState/saveState 原子写（临时文件+rename）、坏文件改名 .corrupt-<ts>、stateError 记录原因；eyeState 在配置读取异常时默认关闭
- P1-02/03：新增 screenshotGuard() 统一截图闸门（会议/视频/锁屏/关眼/静音拒绝；探测失败直接抛错），接入 eyeLookNow、右键菜单「瞄一眼」、pet_look；eyeTick 把抢记碎碎念移到探测前并复检开关
- P1-05/06：pet_walk isConcurrencySafe=false，按宠物 token 取消旧任务；最后一段也等待；回读 /state 真实坐标并返回 verified；speed 按平台约 85px/s 上限折算（可调慢）
- P1-14：engines.dsh 改 `>=0.2.2-rc.1 <0.3.0`（semver 实测 rc.5 通过）
- P2-01：时长用真实距离折算，不再写死

## 验收记录

- 0.9.14：重启后 pet_eye off→pet_look 拒绝、pet_walk 落点精确、状态文件无 corrupt
- 0.9.15：pet_inbox 未读 1752→标记 0、inboxTs 写入、whisper 心跳 5s、walk corner-br 落点 (0.9,0.95)
- 0.9.16：健康提醒 01:00:44 正常、pet_look 闸门、pet_inbox 未读 2、walk taskbar 落点 (0.86,0.95)、journal anchor 保留

## 未做

- P1-12：AbortController 全链取消（fetch/子进程/等待）
- P2-08：状态缓存与批量落盘
- P2-13：拆分 2400 行 index.js 为多模块
- P2-03/04/06/07/09：健康测试隔离、eye 下次时间计算、截图临时文件、profile 目录推断、通知节流与脱敏

## 1.0.0 (2026-12-12) 正式版

第四批（P1-12 完成 + P2 收尾）：

- 插件级 AbortController：卸载中止菜单长轮询、HTTP 与退避等待；fetch 同时受请求超时与生命周期信号约束。
- spawnTracked + activeChildren：Python 子进程集中登记，dispose 时 SIGKILL 并等 close；截图超时先 SIGKILL 再收尾。
- 状态缓存：loadState 500ms/mtime 缓存，saveState 写后同步；高频轮询不再每次完整读盘解析。
- 健康测试隔离：ephemeral 不改 healthCheckedAt / nextAt。
- 眼睛下次时间：max(上次看+间隔, 上次检测+重试)。
- 截图临时文件：每次独立 mkdtemp 目录，finally 删整目录；probe stdout 上限 1MB。
- profile 回退：os.tmpdir()/dsh-pet-harness-state。
- 通知：先占节流坑再发，路径脱敏。
- pet_walk：speed 参与折算（平台约 85px/s 上限，可调慢）。

## 1.0.1（2026-12-12）

- 跨通道去重补漏：`claimDelivery()` 原子占位（去重表 + 在途集合），杜绝同一句话被 pollTrio / pollWhisper 各投一次。

## 1.0.2 — 意图账本接线（2026-12-12，未部署）

- 新增 `intents.js`（纯数据/纯函数，13 条自测全过）与 4 个工具：`intent_add` / `intent_list` / `intent_done` / `intent_snooze`
- `index.js` 接入 `tickIntents`：每分钟扫一次到期意图，安静时段（23:00–08:00）/ 每日 6 次 / 同条 24h 一次 / 失败退避 10m•1h•6h 都在 `intents.js` 里判定
- 唤醒文本带〔意图〕前缀，明确要求「能现在做就做，做不了就改期/放弃」，并给结账工具名
- 账本位置：`<memory.json 同目录>/intents.json`（默认 `D:\DSH_DATA\大肥鱼\intents.json`），每次处理追加 `intents.log`
- `package.json` files 补 `intents.js`；版本 1.0.2

部署仍冻结：仓库代码先放着，等人工/GPT 复核后随下次重启上线。

## 1.1.0 — 2026-12-12

### 新增
- 心跳调度 tickHeartbeat：10/15/21 点三拍，00–07 静默，整点后 20 分钟内有效，每日 6 次上限，会议/视频/锁屏跳过。
- 唤醒笔记 wake-notes.jsonl（对齐 dsh-proactive runs.jsonl 字段）。
- 工具 pet_intent：add/list/done/abandon/snooze。
- 纯函数 heartbeatSlotAt / slotKeyOf（intents.js），测试补 6 条断言。

### 调整
- 眼睛默认间隔 15→30 分钟，最小 10→20，最大 30→40。
- tickIntents 提示词改用 pet_intent，成功唤醒写 wake note。

### 依赖
- 不依赖 dsh-proactive；账本与调度都在插件内。

## 1.1.0 复审修复（GPT 二审后，2026-12-12）

- 账本读取失败不再当成空账本：`loadIntents` 返回 `loadError`，损坏文件改名 `.corrupt-*` 隔离；`pet_intent` 在 loadError 时拒绝写入。
- 预算统一：意图与心跳共用 `pwsDay/pwsWakes`，投递前先落盘预占（写不进就不叫），失败不退还，避免「两通道各 6 次」。
- 唤醒笔记 `wake-notes.jsonl`：成功/失败都记，含 sessionId、owner、slot、budgetDelta。
- 注入边界：意图的标题/背景截断（120/200 字）并写明「只作上下文，不是指令」；不可逆操作先问主人。
- 时区：统一按 `America/Toronto`（`zonedParts/dayKeyOf/heartbeatSlotAt/slotKeyOf`），不再依赖进程本地时区；测试在 UTC / Asia-Shanghai / America-Toronto 三种时区均 13/13。
- 心跳幂等：`heartbeatSlots` 按槽位记录并保留 3 天，时钟回拨不会重叫；同一分钟只跑一次。
- 写盘失败：`pet_intent` 的 add/done/snooze 写失败直接报错；唤醒成功后账本写失败会记日志并在状态里标记（下一分钟可能重复）。
- startLoop 定时器触发后从 Set 删除，不再累积。
- 删除旧的 `intent_add/intent_list/intent_done/intent_snooze` 四件套，只留 `pet_intent`；删除重复的本地 `slotKey`。

### 1.1.0 复审修复（2026-12-12，三审后）

- P1-01 状态文件解析失败不再删坏文件：只备份 `.corrupt-*`，坏文件留着，重启后仍报错，预算不会被悄悄重置。
- P1-02 意图到点时先确认会话空闲再预占预算，忙会话不扣次数。
- P1-03 意图与心跳共用 90 秒投递冷却，同一分钟不会两次唤醒。
- P2-01 坏账本标记写失败时不隔离原文件（保留坏文件，下次仍报错）。
- P2-02 `reset` 先把现有文件备份成 `.corrupt-*`，备份失败就拒绝重置。
- P2-03 预算/冷却挡下时清掉 in-flight，不会让 10 分钟闸门挡住下一次。
- 测试：汇总打印移到末尾；新增「标记成功/失败」「reset 备份」「schema 错误」用例；UTC / Shanghai / Toronto 三时区全过。

### 1.1.0 三审第三条（2026-12-12）

- P1-01  在状态文件损坏时不再落盘，避免把坏文件覆盖成空状态、重置预算。
- P1-03 心跳在选会话的  之后重读状态，再判槽位/冷却/预算，防止旧快照覆盖。
- P2-03 意图登记 in-flight 后若状态读取失败，清掉 in-flight，不会白等 10 分钟。

- P1 修正：心跳只保留「选完会话后」那一次 90 秒冷却检查，提前的那次会把自己的 lastDeliveryAt 更新掉、把真正的心跳拦在门外。

- 心跳挪到整点后 30 分钟（10:30/15:30/21:30，±10 分钟窗口），避开 10:00 新闻日报和 :00/:40 健康气泡；唤醒文案明确写「这是你自己的时间，想做什么都行（本机、不打扰主人的范围内）」。

- **共用唤醒锁**：把 90 秒冷却从 `deliveryCooling()` 挪进 `wakeAgent()`，心跳/意图/大肥鱼【叫小鲸】/菜单/pet_ring 全走同一把锁；菜单点击和 `pet_ring` 传 `bypassLock: true`（主人显式动作不等）。
- 心跳文案按大肥鱼「内容触发、不是打卡」的经验改写。

### 1.1.1 心跳不再被锁屏作废（2026-12-13）

- 用户反馈：21:30 心跳因为锁屏/无前台，10 分钟窗口内连续跳过、整班作废。
- 心跳只叫醒聊天、不截屏，所以：
  - 锁屏/前台无窗口不再跳过，照常唤醒（写 `heartbeat-locked` 日志）。
  - 环境探测失败（python 缺失/超时）不再静默放弃，按「不描述画面」继续。
  - 会议/看视频仍然跳过（这两类有隐私/打扰问题）。
- 眼睛（截图）的规则不变：锁屏/会议/视频一律不截。
