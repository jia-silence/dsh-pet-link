# dsh-pet-link

把桌宠「大肥鱼」（[dsh-pet](https://github.com/wqty123/dsh-pet)）接进 DSH：
主 agent 能指挥它，它也能反向叫醒主 agent。

不 fork dsh-pet，只用它的公开 HTTP API 和 `petApi7340` 扩展点。

## 工具（14 个）

| 工具 | 用途 |
|---|---|
| `pet_say` | 在屏幕上说一句（气泡，不走它的模型） |
| `pet_chat` | 真正聊一句（走它的模型和记忆） |
| `pet_state` | 看它醒着/睡着、气泡说什么、在做什么动作 |
| `pet_look` | 截屏发给它，让它说画面上在干什么 |
| `pet_health` | 健康提醒（每小时 :00/:40，三段池） |
| `pet_notify` | 宿主事件（回合结束/权限确认/出错）弹气泡 |
| `pet_inbox` | 看它那边最近的对话 |
| `pet_journal` | 读/写它的日记 |
| `pet_trio` | 三人行模式（smart / all / off） |
| `pet_eye` | 眼睛：隔 10–30 分钟看一眼屏幕（默认 15），会议/视频时不看 |
| `pet_pin` | 钉住投递目标会话 |
| `pet_ring` | 模拟菜单点击，验证反向通道 |
| `pet_intent` | 自主待办账本（add / list / done / abandon / snooze） |
| `pet_link_info` | 排障：版本、端口、会话、健康提醒 |

## 反向通道

- 它在回复或碎碎念里写 `【叫小鲸】`，消息投到你钉住的会话
- 三人行：`smart` 只在带标记时叫醒，`all` 每句都叫，`off` 都不叫
- 投递走 `wakeAgent()` 的 90 秒共用锁，心跳/意图/标记共用；`pet_ring` 可绕过验证通道

## 碎碎念

它自己的模型隔一段时间冒一句闲话（默认 5 分钟），带 `【叫小鲸】` 的会投给主 agent。

## 日记

存在 `$DSH_HOME/dsh-pet/journal.jsonl`（一行一条 JSON）：
- 首行是 anchor（它的自我定位）
- `kind`：`event`（有情绪/事件词）、`talk`（闲聊）、`anchor`
- 每次对话前注入最近的 12 条事件 + 4 条闲聊
- 每轮对话后自动记一行

要让它用上，`main-config.jsonc` 里加：

```jsonc
"memory": { "provider": "pet-link-journal" }
```

## 配置（`$DSH_HOME/dsh-pet/main-config.jsonc`）

- `pets[0].position`：住在哪（`corner` + `margin`）
- `pets[0].whisperPrompt`：它的人设和规矩（碎碎念、看屏、分工）
- `voiceEnabled` / `voiceName`：语音播报（`edge/zh-CN-XiaoyiNeural` 免 key）

## 常见问题

**改了插件不生效** → 重启 DSH（插件代码只加载一次）。

**消息投错会话** → 用 `pet_pin` 重新钉；`pet_link_info` 能看到当前钉的是谁。

**大肥鱼写了【叫小鲸】但没收到** → 先看 `pet_trio` 是否 off、钉住的会话是否还在；1.2.0 之前的版本在 user/assistant 共用时间戳时会漏消息，升级到 1.2.0 后按「上一条消息签名」判断新增，不再漏。

## 版本

- 0.1：单向工具（说话、状态）
- 0.2：反向通道（右键菜单 → 叫醒 agent）
- 0.7：健康提醒改钟点制
- 0.8：三人行
- 0.9：眼睛、日记、pet_pin、pet_walk
- 0.9.10：三人行游标改时间戳
- 0.9.11：日记 provider 注册名修复
- 0.9.12：碎碎念轮询 30s→5s
- 0.9.13：眼睛/菜单开口前抢记气泡碎碎念
- 1.2.0：删 pet_walk 与右键菜单三项（连同「更多」入口）；三人行游标改消息签名

## License

MIT

## 0.9.14 硬修（2026-12-12）

按源码审查的 P1 清单做了第一批修复：

- `probe.py` 补进仓库与 `files` 清单（此前安装包缺它，重装后眼睛会坏）
- 状态文件改原子写（写 tmp 再 rename）；解析失败把坏文件改名 `.corrupt-<ts>` 备份，并在配置异常时让「眼睛默认开」失效
- 所有截图入口统一走 `screenshotGuard()`：探测失败、会议/视频、锁屏、眼睛关闭/静音一律拒绝；`eyeLookNow` 不再「探测失败硬截」；`eyeTick` 把碎碎念抢记挪到探测前，并复检开关
- `pet_walk`：并发安全改 false；按宠物加移动 token（新任务取消旧任务）；最后一段也等待补间；回读 `/state` 真实坐标（读不到标 `verified:false`）；`speed` 按平台约 85px/s 上限折算
- `engines.dsh` 改为 `>=0.2.2-rc.1 <0.3.0`（标准 semver 实测匹配 0.2.2-rc.5）

仍未做：后台任务拆分（P1-04）、Trio/Whisper 去重与游标（P1-07/08/09）、会话选择竞态（P1-10）、信任边界（P1-11）、卸载取消（P1-12）、状态缓存与日志（P2）。

## 0.9.15 第二批（2026-12-12）

按 GPT 源码审查报告的 P1 清单补第二轮，重点是「消息不丢、不重复、后台不互相堵」：

- **后台循环拆分**（P1-04）：健康提醒 60s、三人行 10s、碎碎念 5s、眼睛 60s、日记注册 60s 各走独立定时器；菜单长轮询不再被 /chat 的 150 秒超时拖住。卸载时统一 clearTimeout。
- **游标拆分**（P1-08）：trio.lastReadTs 只做自动投递游标；trio.inboxTs 只给 pet_inbox 读/标记已读。翻收件箱不再吞掉没展示的消息，也不会跨宠物共用游标。
- **投递失败不吞消息**（P1-09）：三人行投递失败最多重试 3 轮再跳过；碎碎念失败不推进 counter，30 秒后重试。成功后才记去重表。
- **跨通道去重**（P1-07）：pollTrio 投递成功也写 whisperSeen，同一句话不会再被 pollWhisper 投第二遍；去重 key 统一用去掉唤醒标记后的正文。
- **会话只选一次**（P1-10）：先 pick 出 sessionId，再判断忙碌、再投递（wakeAgent 接受显式 sessionId），检查与投递之间不会再换会话。
- **卸载清定时器**（P1-12 部分）：dispose 时清掉所有 startLoop 定时器，不再留幽灵循环。

未做：P1-11（桌宠消息低信任标记/循环限频）、P1-12 的 AbortController 全链取消、P2 系列。

## 0.9.16 第三批（2026-12-12）

收尾剩下的 P1-11 与 P2 里能安全落地的几条：

- **P1-11（部分）**：smart 模式加 30 秒投递下限，避免桌宠连环碎碎念刷屏；低信任标记沿用〔大肥鱼〕/〔大肥鱼·碎碎念〕前缀。
- **P2-02**：健康提醒先拿 healthBusy 锁再 await，test 不会重入。
- **P2-05**：resolveOrigin 只接受 127.0.0.1/localhost/[::1] 的 http 地址，callPet 禁止重定向，防止 Origin 被换掉。
- **P2-10**：日记 600 行上限不再裁掉 anchor（自我定位），保留 anchor + 最近 599 条。
- **P2-11（部分）**：callPet 应答必须是对象，null/标量直接报「应答结构异常」，不再假成功。

未做：P1-12 的 AbortController 全链取消、P2-13 拆分 index.js、P2-08 状态缓存重构。

## 1.0.0 正式版（2026-12-12）

按 GPT 源码审查报告把剩余的 P1/P2 收完，作为第一个正式版本：

- **全链取消（P1-12 完成）**：插件级 `AbortController`。卸载时中止菜单长轮询、HTTP 请求和退避等待；`spawnTracked()` 集中登记 Python 子进程，`dispose` 时 SIGKILL 并等 `close`；活跃子进程集合清空。fetch 同时受「请求超时」和「插件生命周期」两个信号约束（`AbortSignal.any`）。
- **状态缓存（P2-08 部分）**：`loadState` 加 500ms/mtime 缓存，`saveState` 写后同步缓存；高频轮询不再每跳都完整读盘解析。
- **健康测试隔离（P2-03）**：`ephemeral`（test）不再改 `healthCheckedAt`，失败时也不改 `nextAt`，只弹一句、不扰动正式节奏。
- **眼睛下次时间（P2-04）**：显示改为 `max(上次看 + 间隔, 上次检测 + 5 分钟重试)`，不再把「跳过检测」算成「下次一定能看」；首次未跑过时显示当前时间而不是 1970。
- **截图临时文件（P2-06）**：每次截图建独立临时目录（`mkdtempSync`）并在 finally 删整目录；Python 超时先 SIGKILL 再等 `close` 收尾；`probe.py` 的 stdout 上限 1MB。
- **Profile 目录（P2-07 部分）**：推不出 profile 时退到 `os.tmpdir()/dsh-pet-link-state`，不再和别的插件共用裸 tmp。
- **通知节流与脱敏（P2-09）**：先占节流坑再发，并发事件不会同时穿透；通知文本里的 `C:\...`、`/Users/...` 路径替换成 `…`。
- **pet_walk 速度**：`speed` 真正参与折算（平台上限约 85px/s，可调慢）。

仍未做：P2-13 拆分 2400 行 index.js（纯重构，行为不变；为 1.0 稳定性先保持单文件），P2-08 的「碎碎念检查时间少写盘」只做了读取缓存。

## 架构说明

单文件插件（index.js，约 2900 行），按注释分段：基础工具/HTTP 客户端、持久状态、三人行消息、健康、眼睛与截图、日记、通知、会话投递、工具注册。外部依赖只有 dsh-pet 的 HTTP API 与 `petApi7340` 扩展点，不 fork 宿主。

## 1.0.1（2026-12-12）

- **跨通道去重补漏**：`pollTrio` 与 `pollWhisper` 是两条独立循环，同一条「带【叫小鲸】的对话回复」可能两条都投（实机复现：同一句 02:40 先以碎碎念、再以三人行各到一次）。加同步占位 `claimDelivery()`（检查 10 分钟去重表 + 进程内在途集合，在第一个 await 前占位），投递成功或失败都在 finally 释放。`pollTrio` 投递前也会查去重表了。

## 1.0.2 意图账本（2026-12-12，仓库未部署）

- 新增 `intents.js` + 4 个工具（`intent_add` / `intent_list` / `intent_done` / `intent_snooze`）
- 每分钟扫到期意图，安静时段/每日预算/24h 节流/退避规则都在 `intents.js` 里
- 账本默认落在 `D:\DSH_DATA\大肥鱼\intents.json`，处理日志 `intents.log`
- 设计草案见 `D:\DSH_DATA\文档\意图调度-设计草案.md`

部署节奏：先仓库、后复核、再随重启上线。

## 1.1.0 自主唤醒（2026-12-12）

主题：给自己和大肥鱼加「分时段心跳」和「待办意图账本」，替掉不兼容的 dsh-proactive。

- **心跳**：v1.5.0 起全天每 2 小时一拍（00:30 / 02:30 / … / 22:30，共 12 拍，夜里不再静默）；只认 :30 后 ±10 分钟；意图/心跳共用每日预算 18 次；主人在会议/看视频时这一拍跳过（锁屏照常叫）；**正在沟通/工作阶段跳过**（有会话在跑/排队，或最近 10 分钟有会话活动）。唤醒走 `wakeAgent`，并在 `大肥鱼\wake-notes.jsonl` 记一条笔记（字段对齐 dsh-proactive 的 runs.jsonl：kind/id/slot/sessionId/result/budgetDelta）。
- **意图账本**：`大肥鱼\intents.json`（临时文件 + rename 原子写）。新工具 `pet_intent`：add / list / done / abandon / snooze；时间支持 ISO、`YYYY-MM-DD HH:mm`、`+2h` / `+30m` / `+1d`。`tickIntents` 每 60 秒扫到期：同一条 24 小时只叫一次，失败退避 10m/1h/6h，每日最多 6 次，23:00–08:00 静默。
- **眼睛**：按大肥鱼的意见「留着但改」——默认 30 分钟、范围 20–40；锁屏/游戏/开会不截；手动「瞄一眼」保留。
- **共用一把锁**：所有唤醒都经过 `wakeAgent()` 的 90 秒锁——心跳、意图、大肥鱼【叫小鲸】共用；菜单点击和 `pet_ring` 是你显式操作，允许绕过。
- **测试**：`node test-intents.mjs` → all pass（UTC / Asia-Shanghai / America-Toronto）。

### 1.1.0 复审修复

- 账本读取失败 → `loadError` + `.corrupt-*` 隔离，不再静默覆盖
- 意图/心跳共用每日预算，投递前预占、写不进就不叫
- 唤醒笔记成功失败都记（`wake-notes.jsonl`）
- 意图文本按「不可信上下文」处理并截断；不可逆操作先问主人
- 时区固定 `America/Toronto`，测试覆盖 UTC / Asia-Shanghai / America-Toronto
- 心跳槽位幂等（保留 3 天）、定时器不累积、只留 `pet_intent` 一个工具

## 1.2.0（2026-12-13）

- **删掉 `pet_walk`**：长距离移动实测失效（平台补间上限导致走不完），不再保留这个工具与相关常量。
- **删掉右键菜单三项**（小鲸，来一下 / 瞄一眼我这边 / 静音 2 小时）与菜单注册、长轮询、点击处理；dsh-pet 的「更多」入口只挂第三方菜单项，插件不再注册后它会自动消失，不用改宿主。
- **三人行游标修 bug**：memory.json 里同一次问答的 user/assistant 常共用同一个 ts，旧版按 `ts > lastReadTs` 找新消息会漏掉同 ts 的带标记回复。改为记「上一条消息签名」（ts|role|长度|首尾片段），从尾部反查锚点取其后消息；所有推进游标处同步写 `lastSig`，升级后首次轮询只锚定不补投。
- **健康静音连眼睛**：原「静音 2 小时」的语义移到 `pet_health mute`，同时静音健康提醒与眼睛；单独恢复眼睛用 `pet_eye on`。
- `pet_link_info` 去掉菜单/点击字段，只留版本、端口、错误、会话、健康状态。
- `package.json` 版本 1.2.0；工具数 14。

## 1.3.0（2026-12-14）

- 手账：大肥鱼在对话回复或碎碎念里单独起一行写 `【待办】内容` / `【笔记】标题：正文`，pet-link 的 `pollNotebook` / `pollWhisper` 循环解析后 POST 到 dsh-pet 的 `/todos`、`/notes` 写进面板；`notebookSeen` 24h 去重、`notebookInFlight` 防并发重复；单段最多 5 条
- 放开叫铃：行首不带括号的「叫小鲸 …」也算按铃（`WAKE_AT_START_RE`），投递前用 `stripWakePrefix` 切掉裸前缀
- `pet_link_info` 增加 `lastNotebook` 字段

## 1.4.0（2026-12-15）

- 心跳改成每 2 小时一拍：`HEARTBEAT_SLOTS = [8, 10, 12, 14, 16, 18, 20, 22]`，00–07 静默；`HEARTBEAT_DAILY_BUDGET` 6 → 12（意图/心跳共用）
- `intents.js` 的 `heartbeatSlotAt` 默认 slots 同步改为 8 个
- 心跳笔记在 `D:\DSH_DATA\大肥鱼\wake-notes.jsonl`（每拍一行，成功/跳过/失败都记）

## 1.5.0（2026-12-15）

- 取消 00–07 静默：`HEARTBEAT_SLOTS = [0,2,4,6,8,10,12,14,16,18,20,22]`、`HEARTBEAT_QUIET_END = 0`，全天 12 拍；`HEARTBEAT_DAILY_BUDGET` 12 → 18
- 新增 `heartbeatActiveConversation`：有会话在跑/排队或最近 10 分钟有会话活动时，心跳这一拍跳过（wake-notes 记 skipped / 正在沟通/工作），不喧宾夺主
- 待答题超时：`ask_user_question` 在 profile 层已配 `mode: timed, timeout: 1800`（30 分钟无回应返回 pending，视为跳过）

## 1.6.0（2026-12-15）

- 手账加【完成】：她单独起一行写 `【完成】待办里的几个字`，按包含匹配找到那条未完成待办，用 `PATCH /todos/<id> {"done":true}` 勾上；没匹配到记入 missed 并照常推进游标，不卡循环
- 待办/笔记/完成同一套去重（`notebookSeen`，24h）与并发占位；`notebookSeen` 键：`todo:内容` / `done:内容` / `note:标题:正文`
- `parseNotebookCommands` / `applyNotebookCommands` 同步覆盖碎碎念与对话两条通道
