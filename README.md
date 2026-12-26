# dsh-pet-link

[English](README.en.md) · 当前版本 2.3.0

## 功能简介

把桌宠「大肥鱼」接进 DSH：不 fork 桌宠本体，只通过它的 HTTP API 和扩展点，让主 agent 能指挥它，它也能主动回来找主 agent。

- **13 个 agent 工具**：`pet_say`（弹气泡）、`pet_chat`（走人设与记忆的对话）、`pet_state`、`pet_inbox`、`pet_journal`、`pet_trio`（三人行模式）、`pet_pin`（钉住目标会话）、`pet_ring`（验证反向投递）、`pet_intent`（心愿账本）、`pet_health`（健康提醒）、`pet_eye`（看屏）、`pet_notify`（宿主事件气泡）、`pet_link_info`（排障）。
- **反向唤醒与三人行**：读取桌宠的新回复，按 `smart`（只投 `【叫小鲸】`）/ `all` / `off` 投递给主 agent；支持钉会话、冷却与防重复。
- **手账、日记与主动敲门**：解析桌宠回复里的待办 / 笔记 / 完成指令；维护它的事件日记；在满足条件时带上下文问它要不要在三人 QQ 群开口、这次想叫谁。它可选 `【叫小鲸】`／`【叫主人】`／`【叫你们】`（两个都叫）或「不敲」；正文句首写 `@小鲸`、`@主人` 或两个都写，由 `dsh-qq-bots` 1.1.0+ 转成真的 QQ mention。QQ 不可用时如实记失败，不会悄悄改投 DSH 会话。
- **设置页 GUI**：DSH「设置 → 大肥鱼连线」里可以切换三人行、事件提醒、健康提醒、眼睛、钉住会话，并查看最近错误。
- **QQ 通道交给独立插件**：QQ 登录、私聊/群收发和 `pet_qq_send` 都在 [dsh-qq-bots](https://github.com/jia-silence/dsh-qq-bots)，本插件不再内置机器人；只可选调用它的群主动消息接口来敲门。

## 如何安装和卸载

**安装**

1. 准备 DSH 桌面端（本版面向 0.3.x）和已安装的 dsh-pet 桌宠插件；看屏功能需要本机有可用的 Python。若要 QQ 群敲门，另装并启用 `dsh-qq-bots` 1.1.0 或更新版本，且大肥鱼已认领三人小群；不装它时其余功能照常。
2. 克隆到本地并安装依赖（本插件无第三方 npm 依赖，克隆即可）：

   ```powershell
   git clone https://github.com/jia-silence/dsh-pet-link.git
   ```

3. 在 DSH 的插件管理里把这个本地目录作为 bundle 安装并启用；手工方式是在 profile 目录的 `package.json` 的 `dependencies` 里加入
   `"dsh-pet-link": "file:D:/你的路径/dsh-pet-link"`，并让该 bundle 处于启用状态。
4. 重启 DSH。启动后应能看到 13 个 `pet_*` 工具和设置页「大肥鱼连线」。

**卸载**

1. 在 DSH 插件管理里停用并移除 `dsh-pet-link`（手工安装则从 profile 的 `dependencies` / bundle 列表里去掉），重启 DSH。
2. 删除克隆下来的插件目录。
3. 可选：删除 `<profile>/dsh-pet-link.state.json` 以清掉本插件的运行状态；该文件含钉住会话、提醒统计等，不含账号密钥。
