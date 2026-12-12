# dsh-pet-link 变更清单（GPT 审查后修复）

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
- profile 回退：os.tmpdir()/dsh-pet-link-state。
- 通知：先占节流坑再发，路径脱敏。
- pet_walk：speed 参与折算（平台约 85px/s 上限，可调慢）。
