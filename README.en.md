# dsh-pet-link

[中文](README.md) · Version 2.3.0

## Features

Connects the desktop pet "Da Fei Yu" to DSH without forking the pet. It uses only the pet's HTTP API and extension points, so the main agent can direct the pet and the pet can call back to the main agent.

- **13 agent tools**: `pet_say`, `pet_chat` (uses the pet's persona and memory), `pet_state`, `pet_inbox`, `pet_journal`, `pet_trio` (trio mode), `pet_pin`, `pet_ring`, `pet_intent`, `pet_health`, `pet_eye`, `pet_notify`, and `pet_link_info`.
- **Reverse wake-ups and trio mode**: reads new pet replies and forwards them to the main agent using `smart` (only messages starting with `【叫小鲸】`), `all`, or `off`, with session pinning, cooldowns, and deduplication.
- **Notes, journal, and proactive check-ins**: turns pet replies into to-do / note / done actions, keeps an event journal for the pet, and lets the pet start a context-aware conversation with the main agent when conditions are met. It asks the pet whether to speak in the three-person QQ group and whom to address: `【叫小鲸】` (peer only), `【叫主人】` (owner only), `【叫你们】` (both), or `不敲` (stay quiet). A leading `@小鲸`, `@主人`, or both in her message are turned into real QQ mentions by `dsh-qq-bots` 1.1.0+. If QQ is unavailable the failure is recorded, without silently falling back to a DSH session.
- **Settings UI**: DSH Settings → 大肥鱼连线 controls trio mode, event notifications, health reminders, the pet's eyes, and pinned sessions, and shows recent errors.
- **QQ transport lives in its own plugin**: QQ login, private/group messaging, and `pet_qq_send` all live in [dsh-qq-bots](https://github.com/jia-silence/dsh-qq-bots). This plugin no longer embeds a bot; it only optionally calls that plugin's proactive group-message endpoint for check-ins.

## Install and uninstall

**Install**

1. Use DSH Desktop (this release targets 0.3.x) with the dsh-pet plugin installed. Screen viewing requires a working local Python. For QQ group check-ins, also install and enable `dsh-qq-bots` 1.1.0 or newer and have the pet claim the three-person group; everything else works without it.
2. Clone the repository (the plugin has no third-party npm dependencies):

   ```powershell
   git clone https://github.com/jia-silence/dsh-pet-link.git
   ```

3. In DSH plugin management, install this local folder as a bundle and enable it. Manually, add `"dsh-pet-link": "file:D:/your/path/dsh-pet-link"` to `dependencies` in the profile's `package.json` and enable the bundle.
4. Restart DSH. You should see 13 `pet_*` tools and the settings page 大肥鱼连线.

**Uninstall**

1. Disable and remove `dsh-pet-link` in DSH plugin management (or remove it from the profile `dependencies` / bundle list if installed manually), then restart DSH.
2. Delete the cloned plugin folder.
3. Optional: delete `<profile>/dsh-pet-link.state.json` to clear saved runtime state (pinned session, reminder statistics, and other counters; it contains no account secrets).
