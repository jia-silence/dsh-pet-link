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
