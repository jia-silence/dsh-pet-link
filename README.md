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
| `pet_walk` | 让它走去屏幕上的指定位置（preset 或 0~1 坐标） |
| `pet_health` | 健康提醒（每小时 :00/:40，三段池） |
| `pet_notify` | 宿主事件（回合结束/权限确认/出错）弹气泡 |
| `pet_inbox` | 看它那边最近的对话 |
| `pet_journal` | 读/写它的日记 |
| `pet_trio` | 三人行模式（smart / all / off） |
| `pet_eye` | 眼睛：隔 10–30 分钟看一眼屏幕，会议/视频时不看 |
| `pet_pin` | 钉住投递目标会话 |
| `pet_ring` | 模拟菜单点击，验证反向通道 |
| `pet_link_info` | 排障：版本、端口、菜单、会话 |

## 反向通道

- 右键菜单三项：小鲸，来一下 / 瞄一眼我这边 / 静音 2 小时
- 它在回复或碎碎念里写 `【叫小鲸】`，消息投到你钉住的会话
- 三人行：`smart` 只在带标记时叫醒，`all` 每句都叫，`off` 都不叫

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

**右键菜单没反应** → 宿主重启后插件可能先于服务启动，等一轮或重启一次。

**消息投错会话** → 用 `pet_pin` 重新钉；`pet_link_info` 能看到当前钉的是谁。

**大肥鱼写了【叫小鲸】但没收到** → 检查 `pet_trio` 是否 off、钉住的会话是否还在、插件版本是否 ≥0.9.10。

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

单文件插件（index.js，约 2500 行），按注释分段：基础工具/HTTP 客户端、持久状态、三人行消息、健康、眼睛与截图、日记、通知、会话投递、工具注册。外部依赖只有 dsh-pet 的 HTTP API 与 `petApi7340` 扩展点，不 fork 宿主。
