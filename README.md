# Claude AI - Gist Sync Todo (userscript)

A small todo list that floats over [claude.ai](https://claude.ai) and syncs to a GitHub Gist.
It stores the list as `claude_todos.json` in the Gist, an array of `{ "text": "...", "completed": false }`.

## Install
1. Install [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/).
2. Open [gist-sync-todo.user.js](https://raw.githubusercontent.com/gigax2/gist-sync-todo-userscript/main/gist-sync-todo.user.js) and confirm the install.
   Later versions arrive through the script manager's normal update check.

## Setup
1. Create a Gist (it can be secret) and copy its URL.
2. Create a GitHub token with the `gist` scope (classic token), or a fine-grained token with Gists read/write.
3. On claude.ai, open the panel's ⚙ settings, paste the token and the Gist URL or ID, and click **SAVE & RELOAD**.

The token is kept in the script manager's storage for this script and is only sent to `api.github.com`.

## Use
- **Add:** type and press Enter (Shift+Enter for a new line). Pasting several `- item` lines adds one todo per line.
- **Complete, edit, delete:** tick the box, edit the text in place (it saves when you click away), or click ×.
- **Copy:** copies the list as Markdown checkboxes.
- **Move / collapse:** drag the black header; ▲/▼ collapses the panel. The position is remembered.

The list refreshes every 5 minutes and when you return to the tab, but not while you are editing a todo or a save is still in progress.
Saves go out one at a time and in order. The header shows SAVING…, SAVED or an error.

## Changelog
- **5.8:** Saves are sent in order and failures are shown (SAVE ERROR, AUTH/GIST ERROR, NETWORK ERROR).
  The list no longer overwrites itself with stale data while a save is pending, and it refreshes when you return to the tab.
  Edits save only when the text changed. Large Gist files are read in full. Both the token and the Gist ID must be set before syncing, and the empty list now says so.
  Adds `@connect` and update URLs.
- **5.7:** Original version.

## License
MIT
