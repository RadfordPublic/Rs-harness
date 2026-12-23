# Rs-harness

This repo wraps [rs-sdk](https://github.com/MaxBittker/rs-sdk) (git submodule at `rs-sdk/`).

- Gameplay work (creating bots, writing bot scripts, `execute_code`) happens **inside `rs-sdk/`**:
  its `CLAUDE.md`, `.mcp.json` (rs-agent MCP server) and every SDK path assume that directory as cwd.
  Launch with `./play.sh` / `.\play.ps1` rather than running `claude` here.
- `bots/` in this repo is the git-tracked copy of `rs-sdk/bots/<name>/`. Sync with
  `bun tools/bots-sync.ts save|restore`. Never commit `bot.env` (gitignored; holds the account password).
- Only one script may drive a bot at a time. Every loop sources `bots/shared/busy.sh`, which wraps `bun`
  so `bun --env-file=bots/<bot>/bot.env ...` waits until no other script uses that bot (Git Bash `ps`
  can't see native bun.exe). Source it before running one-off bot scripts too: `. bots/shared/busy.sh`.
- Don't commit changes inside `rs-sdk/`; update it by bumping the submodule.
