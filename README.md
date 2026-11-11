# OpenCode GUI GitHub

A small, desktop-only OpenCode plugin that adds a clickable **#1222** pill to the session header.

| PR status | Colour |
| --- | --- |
| Open | Blue |
| Draft | Grey |
| Merged | Purple |
| Closed without merging | Red |

Click the pill to open the PR in your browser. Hover or focus it for the PR title and status. No PR means no pill.

## Requirements

- OpenCode Desktop with the experimental `@opencode/plugin` **2.2.7** GUI API.
- [GitHub CLI](https://cli.github.com/) installed and available on the desktop app's `PATH`.
- Run `gh auth login` first, or use your existing GitHub CLI login.

## Install from source

```sh
git clone https://github.com/nhibberd/opencode-gui-github.git
cd opencode-gui-github
npm ci
npm run build
```

Add the absolute directory to `plugins` in your global `~/.config/opencode/opencode.json` (or `.jsonc`), preserving existing entries:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["/absolute/path/to/opencode-gui-github"]
}
```

OpenCode reloads plugins when configuration changes. For local development, `npm run dev` rebuilds and reloads the GUI after edits.

## Behaviour and limits

- Looks up the current branch's PR using `gh pr view` in the session's workspace, including worktrees. PR selection follows GitHub CLI behaviour.
- Refreshes when a session becomes active or its directory changes, then every 30 seconds. Branch switches and GitHub status changes appear at the next refresh.
- Only the active session polls; requests stop when it is hidden or the plugin unloads. Requests time out after 15 seconds.
- Local desktop sessions only. Remote server directories are not read on your computer.
- No server plugin, TUI extension, extra token storage, or changes to your repositories.
- Lookup failures hide the pill and log a warning in the desktop developer console. Check `gh auth status` and the desktop app's `PATH` if it does not appear.
- The GUI API is experimental; OpenCode updates may require a compatible plugin update.

## Checks

```sh
npm test
npm run typecheck
npm run build
```
