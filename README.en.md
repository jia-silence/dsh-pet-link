# dsh-pet-harness

[中文](README.md) · Version 3.0.0

## Features

Connects the desktop pet "Da Fei Yu" to DSH without forking her. It uses only her HTTP API and extension points, so XiaoJing can talk to her, read her state, and she can call back to XiaoJing.

As of 3.0 the package is independently named `dsh-pet-harness` (formerly `dsh-pet-link`). The tool surface went from 13 to 9, the names are everyday words, and the descriptions are plain language. Internally it is split into small modules by responsibility. The rhythm of wake-ups, reminders, and QQ check-ins is unchanged.

### The nine tools

**Eight tools that work directly with Da Fei Yu**

| Tool | What it does |
|---|---|
| `dafeiyu_say` | Make her pop a speech bubble with one sentence; this does not call her model, does not write her memory, and spends no generation quota |
| `dafeiyu_chat` | Actually say something to her using her persona, memory, and model; she remembers the reply. Slow, so use it only when her own answer is needed |
| `dafeiyu_state` | See what she is doing right now: asleep or awake, what is in her bubble, her current action, busy or idle |
| `dafeiyu_inbox` | Read her recent conversation with the owner; by default only messages after the last read, then mark them read |
| `dafeiyu_journal` | Read her journal (events and long-term memory), or add an entry on her behalf |
| `dafeiyu_health` | Her health reminders: at `:00` and `:40` every hour, different wording for late night / daytime / evening, postponed while things are quiet. Bubble only, no generation quota |
| `dafeiyu_eye` | Her eyes: scheduled automatic screen-viewing is off by default; XiaoJing can still ask for one manual look while collaborating. Refuses while the owner is in meetings, classes, watching video, or locked |
| `wish_ledger` | The shared "want to do" ledger for XiaoJing and Da Fei Yu: add, list open items, snooze, or close; each one's heartbeat wakes them when due (formerly `pet_intent`) |

**One tool that manages the harness itself**

`harness_control` collects the rarely used switches behind one `action`:

- `status`: troubleshooting overview — version, port, trio mode, event notifications, pinned session, health and eye state, recent errors
- `trio-smart` / `trio-all` / `trio-off`: how her words reach XiaoJing — only when she writes `【叫小鲸】` (default, saves quota) / every reply (merged for 90 seconds) / never wake, just record for `dafeiyu_inbox`
- `notify-on` / `notify-off` / `notify-test`: whether a bubble should tell the owner when XiaoJing finishes a turn, hits an error, gets truncated, or waits for confirmation (bubble only, no generation quota)
- `pin` / `unpin`: pin her wake-ups to a chosen session, or unpin and return to the most recently active session
- `ring`: simulate her ringing XiaoJing from the pet menu, to verify the reverse channel

### What runs by itself in the background

- **Reverse wake-ups and trio mode**: polls her new replies and forwards them to XiaoJing in `smart` / `all` / `off` mode, with session pinning, cooldown, deduplication, and QQ proactive-message loop protection.
- **Notebook, journal, and proactive check-ins**: parses to-do / note / done markers in her replies, keeps an event journal for her, and when conditions are met gives her context to decide whether to speak in the three-person QQ group and whom to address (`【叫小鲸】`, `【叫主人】`, `【叫你们】`, or stay quiet). A leading `@小鲸`, `@主人`, or both are turned into real QQ mentions by `dsh-bots-chart` 1.2.0+. If QQ is unavailable the failure is recorded, without silently falling back to a DSH session.
- **Settings UI**: DSH Settings → 大肥鱼连线 switches trio mode, event notifications, health reminders, eyes, and the pinned session, and shows current state and recent errors. "Event notifications" in the UI is the notify switch of `harness_control`.
- **QQ transport lives in its own plugin**: QQ login, private/group messaging, and `pet_qq_send` live in [dsh-bots-chart](https://github.com/jia-silence/dsh-bots-chart) (formerly `dsh-qq-bots`). This package only optionally calls its proactive group-message endpoint for check-ins.

### Upgrading from 2.x

- Tool names changed: `pet_say` → `dafeiyu_say`, `pet_chat` → `dafeiyu_chat`, `pet_state` → `dafeiyu_state`, `pet_inbox` → `dafeiyu_inbox`, `pet_journal` → `dafeiyu_journal`, `pet_health` → `dafeiyu_health`, `pet_eye` → `dafeiyu_eye`, `pet_intent` → `wish_ledger`. `pet_trio`, `pet_notify`, `pet_pin`, `pet_ring`, and `pet_link_info` are merged into `harness_control`.
- State is inherited automatically: when the new package cannot find its own `dsh-pet-harness.state.json`, it seamlessly reads the old `dsh-pet-link.state.json` (pinned session, notification and health switches, eyes, trio cursor, and the rest). The first write goes to the new file; the old file stays untouched.
- The settings API now lives under same-origin `/dsh-pet-harness/api/*`. The UI moved with it; no manual config change is needed.

## Install and uninstall

**Install**

1. Use DSH Desktop (this release targets 0.3.x) with the dsh-pet plugin installed. Screen viewing requires a working local Python. For QQ group check-ins, also install and enable `dsh-bots-chart` 1.2.0 or newer and have the pet claim the three-person group; everything else works without it.
2. The plugin has no third-party npm dependencies; clone or copy this directory locally.
3. In DSH plugin management, install and enable the local directory `04-插件/plugins/dsh-pet-harness` as a bundle (remove the old `dsh-pet-link` first). Manually, add `"dsh-pet-harness": "file:D:/your/path/dsh-pet-harness"` to `dependencies` in the profile's `package.json` and enable the bundle.
4. Restart DSH. You should see nine tools (`dafeiyu_*` × 8 plus `harness_control`), and the settings page 大肥鱼连线 should still open.

**Uninstall**

1. Disable and remove `dsh-pet-harness` in DSH plugin management (or remove it from the profile `dependencies` / bundle list if installed manually), then restart DSH.
2. Delete the cloned plugin folder.
3. Optional: delete `<profile>/dsh-pet-harness.state.json` to clear saved runtime state (pinned session, reminder statistics, and other counters; it contains no account secrets). The old `dsh-pet-link.state.json` can be kept as a backup.
