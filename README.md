# dsh-pet-harness

[English](README.en.md) · 当前版本 3.0.0

## 功能简介

把桌宠「大肥鱼」接进 DSH：不 fork 桌宠本体，只走她的 HTTP API 和扩展点，让小鲸能和她说话、看她状态，她也能主动回来找小鲸。

3.0 起这个包独立叫 `dsh-pet-harness`（原 `dsh-pet-link`）：工具从 13 个收成 9 个，名字改成日常说法，说明改成人话；内部按职责拆成小模块；唤醒、提醒、QQ 主动敲门的节奏都没变。

### 9 个工具

**直接和大肥鱼打交道的 8 个**

| 工具 | 做什么 |
|---|---|
| `dafeiyu_say` | 借她的嘴在屏幕上冒个气泡说一句；不过她的模型、不写她的记忆、不花生成额度 |
| `dafeiyu_chat` | 用她的人设、记忆和模型真聊一句；回复她会记得，生成较慢 |
| `dafeiyu_state` | 看她此刻的状态：睡没睡、气泡里说什么、在做什么动作、忙不忙 |
| `dafeiyu_inbox` | 翻她和主人最近的聊天；默认只给上次读过之后的新消息，读完记已读 |
| `dafeiyu_journal` | 读她的日记（事件与长期记忆），或替她补记一条 |
| `dafeiyu_health` | 她的健康提醒：每小时 `:00` 和 `:40` 一句，按半夜/白天/夜间换话，安静时会顺延；只弹气泡，不花额度 |
| `dafeiyu_eye` | 她的眼睛：定时主动看屏默认关；协作时可由小鲸手动看一眼；开会、上课、看视频或锁屏时拒截 |
| `wish_ledger` | 小鲸和大肥鱼共用的「想做」愿望账本：记一条、列未完成、改期或结账，到点由各自的心跳唤醒（原来的 `pet_intent`） |

**管连线自己的 1 个**

`harness_control` 把不常用的零散开关收在一个工具里，用 `action` 区分：

- `status`：排障总览——版本、端口、三人行、事件提醒、钉住的会话、健康与眼睛状态、最近错误
- `trio-smart` / `trio-all` / `trio-off`：她的话怎么传给小鲸——只在她写 `【叫小鲸】` 时叫醒（默认，省额度）／她每说一句都叫（90 秒合并）／都不叫，只记在 `dafeiyu_inbox`
- `notify-on` / `notify-off` / `notify-test`：小鲸跑完一轮、出错、被截断或等主人确认时，要不要自动弹气泡告诉主人（只弹气泡，不花生成额度）
- `pin` / `unpin`：把她的唤醒钉在指定会话，或取消钉住回到最近活动的会话
- `ring`：模拟她点菜单叫小鲸一次，用来验证反向通道

### 后台自动做的事（不需要调工具）

- **反向唤醒与三人行**：轮询她的新回复，按 `smart` / `all` / `off` 转给小鲸；支持钉会话、冷却、防重复、QQ 主动消息防循环。
- **手账、日记与主动敲门**：解析她回复里的待办／笔记／完成标记；自动记她的事件日记；满足条件时带上下文问她要不要在三人 QQ 群开口、这次想叫谁（`【叫小鲸】`／`【叫主人】`／`【叫你们】`／不敲）。群消息里的 `@小鲸`、`@主人` 由 `dsh-bots-chart` 1.2.0+ 转成真的 QQ mention；QQ 不可用时如实记失败，不会悄悄改投 DSH 会话。
- **设置页**：DSH「设置 → 大肥鱼连线」里切换三人行、事件提醒、健康提醒、眼睛、钉住会话，并查看最近状态和错误。界面里的「事件提醒」就是 `harness_control` 的 notify 开关。
- **QQ 登录和收发在独立插件**：[dsh-bots-chart](https://github.com/jia-silence/dsh-bots-chart)（原 `dsh-qq-bots`）管私聊/群收发和 `pet_qq_send`；本包只在主动敲门时可选调用它的群主动消息接口。

### 从 2.x 升上来

- 工具名变了：`pet_say` → `dafeiyu_say`、`pet_chat` → `dafeiyu_chat`、`pet_state` → `dafeiyu_state`、`pet_inbox` → `dafeiyu_inbox`、`pet_journal` → `dafeiyu_journal`、`pet_health` → `dafeiyu_health`、`pet_eye` → `dafeiyu_eye`、`pet_intent` → `wish_ledger`。`pet_trio`、`pet_notify`、`pet_pin`、`pet_ring`、`pet_link_info` 合并进 `harness_control`。
- 状态自动继承：新包第一次读不到自己的 `dsh-pet-harness.state.json` 时，会无缝读取旧的 `dsh-pet-link.state.json`（钉住的会话、通知与健康开关、眼睛、三人行游标都在）；第一次写入起落到新文件，旧文件原样保留。
- 设置页接口改为同源 `/dsh-pet-harness/api/*`，界面已经跟着换，不用手动改配置。

## 如何安装和卸载

**安装**

1. 准备 DSH 桌面端（本版面向 0.3.x）和已安装的 dsh-pet 桌宠插件；看屏功能需要本机有可用的 Python。若要 QQ 群敲门，另装并启用 `dsh-bots-chart` 1.2.0 或更新版本，且大肥鱼已认领三人小群；不装它时其余功能照常。
2. 本插件没有第三方 npm 依赖。把这个目录克隆或复制到本地即可。
3. 在 DSH 的插件管理里把本地目录 `04-插件/plugins/dsh-pet-harness` 作为 bundle 安装并启用（旧的 `dsh-pet-link` 请先移除）；手工方式是在 profile 目录的 `package.json` 的 `dependencies` 里加入 `"dsh-pet-harness": "file:D:/你的路径/dsh-pet-harness"`，并让该 bundle 处于启用状态。
4. 重启 DSH。启动后应能看到 9 个工具（`dafeiyu_*` 8 个 + `harness_control`），设置页「大肥鱼连线」仍可打开。

**卸载**

1. 在 DSH 插件管理里停用并移除 `dsh-pet-harness`（手工安装则从 profile 的 `dependencies` / bundle 列表里去掉），重启 DSH。
2. 删除克隆下来的插件目录。
3. 可选：删除 `<profile>/dsh-pet-harness.state.json` 以清掉运行状态；它含钉住会话、提醒统计等，不含账号密钥。旧文件 `dsh-pet-link.state.json` 可留作备份。
