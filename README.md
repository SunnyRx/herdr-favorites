# Favorites for Herdr

Bookmark the coding conversations you want to return to. Opening a bookmark focuses a live pane first. If the process has exited, Favorites can reopen the native session on its original machine and in its original directory.

[Simplified Chinese guide](mods/favorites/README.md) · [Chinese preview](preview.zh-CN.png) · [How it works](RECIPE.md) · [MIT License](LICENSE)

![Favorites showing recoverable and live-only bookmarks above active conversations, using sample data](preview.png)

## Install

1. Use [Herdr Desktop](https://herdr.dev/) with `herdr-app`, `hc` and Node.js 22.15+ on PATH. Some native lookups need Python 3 on the machine running the agent. Tested on Windows with Herdr App 0.1.21 and Node 24. No npm install step is needed.
2. Read the code and copy only [`mods/favorites`](mods/favorites) into the app's `mods` directory. Keep the folder name. The default destination is `~/.config/herdr-app/mods/favorites`. Use `HERDR_APP_HOME` if you customized the app home. Check for an existing installation first.
3. Search for **Favorites** in the command palette (`Ctrl+Shift+P` or `Cmd+Shift+P`) and choose **Open tab** or **Quick access**. No layout or key changes are required.

English is the default. Use the language button next to **Refresh** to switch between English and Simplified Chinese. Herdr remembers the choice across AutoTidy, Favorites and History. Command palette titles stay in English and accept search terms in either language.

## What a bookmark saves

Click **Star** beside an agent to save the conversation. Click **Open** to return to it. **Unstar** removes only the bookmark. Favorites has no persistent worker and never closes terminals.

| Label | What to expect |
| --- | --- |
| Resumable | Favorites has a native identifier. Reopening after exit requires the CLI, the original machine and a verifiable transcript. |
| Live only | The bookmark works while the original process can still be identified. Use **Retry detection** while the agent is still running. |

The mod has adapters for OpenCode, Claude Code, Codex, Pi and Antigravity. Coverage varies by CLI version and history format. When Pi reports a UUID, Favorites can locate a unique session file in the original directory and check its header ID. A file inferred by timing or an Antigravity title match may be uncertain. Keep important sessions open until you have verified recovery. Bookmarks do not contain a transcript or a copy of the process.

## Permissions and data

Local Node helpers inspect Core and the Herdr layout. They may run Python 3 or an agent CLI via `hc exec` on the original machine, read native session databases and files, and open tabs or workspaces. `data/attic/archive.json` in the app home contains titles, directories, machine and session identifiers, and resume metadata. Treat these as private. The mod has no external analytics service.

Optional [AutoTidy](https://github.com/SunnyRx/herdr-auto-tidy) protects favorites by default and can return a parked agent to its workspace. [History](https://github.com/SunnyRx/herdr-history) and Favorites prevent duplicate launches for 60 seconds using a digest and timestamp in `data/session-launches.sqlite`. A live match can still be focused immediately.

To remove the mod, close its views and remove the installed folder. Keep `data/attic` if you want your bookmarks or also use AutoTidy.

## Verify a checkout

```sh
node --test
herdr-app check mods/favorites
```

The tests use temporary data and Python 3. When editing the runtime, regenerate the installation checksums with `node tools/refresh-manifest.mjs` and rerun the tests. Add new runtime files to both `favoritesFiles` in `companion.js` and `.gitignore`. Checksums detect incomplete copies and mixed versions. Review code before installing it.
