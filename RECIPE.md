# Favorites

Keep selected agent conversations within reach. The upper list holds bookmarks and tells you which ones depend on a running process. The lower list lets you star conversations on this computer or a connected machine.

![Favorites](preview.png)

## What you see

In a tab or 640 × 560 dialog, use a 52 px header with the title in 16 px semibold, a language button and a right-aligned **Refresh** action. Put **Starred** above **Available conversations** in a scrolling column. Each 38 px heading shows a count. Rows are 54 px tall, with a 13 px title over 11 px details for machine, space, agent and status. Use the theme's raised background on hover, accent for the primary action and dim text for removing a star. The screenshot uses sample data.

## How it behaves

- The newest bookmark appears first. Click a saved title or **Open** to locate a live pane. If parked, reconnect the original process where possible. Otherwise verify the native history and relaunch on the original machine. If the old workspace is gone, create a new one there. A successful focus or resume dismisses an overlay.
- Click an available conversation or **Star** to bookmark it. Show working, blocked, done, idle and error in the selected language without changing the agent. Hide an already saved, resumable match from the lower list. Offer **Retry detection** for a live-only match. **Unstar** removes only the bookmark. Keep actions busy until the helper returns and refresh on store changes.
- **Resumable** indicates a native ID was found. **Live only** means reopening requires the original process. Show a warning for a disconnected or replaced machine, missing history or conflicting live evidence. Leave key bindings to the user.

## Built from

Use `shared` and `setShared` with `herdr.sessionMods.language` for the shared English and Simplified Chinese preference. Default to English. Translate status and helper messages, preserving the original titles, paths and machine names.

Install `mods/favorites/`. Register `tab.new` and `mod.open` in `mod.json`. `main.js` extends the GPUI view in `panel.js`. A layout block with `content.mod` set to `favorites` and `content.props.bare` set to `true` gets a 32 px header, 78 px rows and hover tooltips. Use `agents()`, `terminals()`, `theme()`, `nextCommand()`, `readTextFile()` and `watchFolder()`. Skip process actions in `checking()`. Use `exec` to invoke `action.mjs` on demand.

Read Core through `hc connect` and window facts through `herdr-app ls`. Use `pane.focus`, `tab.new`, `space.new` and, for parking, `hc get` and `hc label`. Run Python 3 or `agy` with `hc exec` on the target machine for native lookups. Rebuild allowed commands for OpenCode, Claude Code, Codex, Pi and Antigravity. Use the native ID and Core identity as bookmark keys, with a process-based fallback. Save `data/attic/archive.json` atomically under a SQLite write lock. Use the same launch reservation database as History. No background worker is required.

## Watch out

Use Node 22.15+ and Herdr Desktop with `hc`. A bookmark stores metadata. Recovery depends on the original CLI and its own history. Reject ambiguous IDs and unconfirmed fork parents. Check the Pi file header ID. Recheck live identity after slow lookups. Never replay arbitrary stored commands. Reserve a launch for 60 seconds before dispatch, including a timeout. Share only an identity digest and timestamp in `data/session-launches.sqlite`. Regenerate the companion file stamps when changing runtime files so AutoTidy can recognize a complete installation.

Use isolated Python with `-I -S` for lookups. Check the mod with `node --test` and `herdr-app check mods/favorites`.

## Done when

In a disposable workspace, star a conversation, reopen it while live, then close it and verify a known message after native resume. Check that missing history prevents launch and an offline remote never falls back to this computer. Removing a star must preserve the native conversation.
