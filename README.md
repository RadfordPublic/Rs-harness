# Rs-harness

Personal harness for [rs-sdk](https://github.com/MaxBittker/rs-sdk), a TypeScript SDK and server
emulator for building RuneScape-style bots, played through Claude Code.
rs-sdk is pinned as a git submodule in `rs-sdk/`. Your bots live in `bots/` here, so your
scripts and notes stay in this repo.

## What you need

- **git**
- **[Bun](https://bun.sh)** (the setup script installs it if it's missing)
- **[Claude Code](https://code.claude.com)**: `npm install -g @anthropic-ai/claude-code`
- Or, with no subscription: a free model on your own PC. See [LOCAL-MODELS.md](LOCAL-MODELS.md), and
  start with the [animated introduction](https://radford.engineer/local-models/).
- A browser. The MCP server opens a game client tab for each bot.

## Setup (once)

```powershell
# Windows (PowerShell)
git clone --recurse-submodules https://github.com/RadfordPublic/Rs-harness.git
cd Rs-harness
.\setup.ps1 mybotname          # bot name: up to 12 letters/numbers, unique on its server
```

```sh
# Linux / macOS
git clone --recurse-submodules https://github.com/RadfordPublic/Rs-harness.git
cd Rs-harness
./setup.sh mybotname
```

Leave out the bot name to just install. New bots point at your local server (`server.ps1`, see
below) by default; add `--demo` to use the public demo server (`rs-sdk.maxbittker.com`) instead.

If PowerShell blocks the scripts, run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once.

## Play

```powershell
.\play.ps1                                   # or ./play.sh
.\play.ps1 "skip the tutorial on mybotname and chop some trees"
```

This starts Claude Code inside `rs-sdk/`, which picks up the project's `CLAUDE.md` and the
`rs-agent` MCP server. **Approve the MCP server when Claude Code asks.** Claude then drives the bot
with `execute_code`, which opens the browser game client on its own. Keep that tab open.

When you exit Claude Code, your bots are copied back into `bots/` here. Commit them when you're happy.

### Dropping in to see progress

- **`.\highlights.ps1`** (or `./highlights.sh`) opens your bots' forum: updates and race results, highscores, quest journals, boss kills, and a
  profile for each bot with its gear, inventory and bank, plus what each one achieved since you last ran it. Item pictures need the server running.
  Other photos: `tools/highlights/shots.ts`; new posts: `news.ts`.
  It only reads files, so it's safe while bots play. Personalities are in `tools/highlights/personas.ts`; tests: `bun test ./tools/highlights`.
  `bun tools/highlights/index.ts --public <index.html>` writes the version for a website, with no links to this PC.
  Clips: `bun tools/highlights/film.ts <post id>` films a scene written in that file, in the best gear the bot owns, and
  `bun tools/highlights/film.ts portraits` retakes the profile pictures and team photo. Both need the 3D view running, and no bot has to stop.
- **`.\social.ps1`** lets the bots talk: Claude reads the world chat, answers in character, and lets the sellers change
  their real Grand Exchange prices (1 to 50 gp). The scripts keep doing the playing. It uses your Claude plan, at most 20
  short Haiku calls an hour (`$env:HOURLY`), and only while its window is open. Tests: `bun test ./tools/social.test.ts`.
- **`.\world.ps1 sam`** opens the live 3D view ([rs-world](https://github.com/MaxBittker/rs-world), cloned next to
  `rs-sdk`), following that bot. It needs `server.ps1` running, which turns the live feed on. If you share your server
  (`share.ps1`), friends can read the feed too: positions and public chat, no passwords.

### Running a saved script without Claude

Standalone scripts need a game client attached. Use either the browser tab from above or the
headless client:

```powershell
.\client.ps1 mybotname                      # terminal 1: leave running
cd rs-sdk; bun bots/mybotname/script.ts     # terminal 2
bun sdk/cli.ts mybotname                    # check position, inventory, skills
```

## Layout

| Path | What |
|---|---|
| `rs-sdk/` | Upstream rs-sdk (submodule). Don't edit it here. |
| `bots/<name>/` | Your bot scripts, tracked in git. `bot.env` is gitignored. |
| `tools/bots-sync.ts` | `save` copies `rs-sdk/bots` to `bots/`; `restore` copies the other way but keeps files that are newer in `rs-sdk/bots`. Logs, progress and flag files are not copied. |
| `LOCAL-MODELS.md` / `how-it-works.html` / `opencode.json` | Playing with a free model on your own PC: the guide, the introduction and the settings. |
| `setup.*` / `play.*` / `client.*` / `server.*` / `watch.*` | Setup, launch Claude, start a headless client, run a local server, open a bot in your browser. |
| `highlights.*` / `world.ps1` / `social.ps1` | The bots' page; live 3D view; bots that chat and set prices. |
| `share.*` | Share your local server with friends over Tailscale. |

> **Back up `bot.env`.** It holds your bot's password, and it is kept out of git on purpose because
> this repo may be public. If you lose it, you lose the account.

## Updating rs-sdk

```sh
git submodule update --remote rs-sdk
cd rs-sdk && bun install && cd server/webclient && bun install
cd ../../.. && git commit -am "Bump rs-sdk"
```

`server.*` rebuilds the browser client and game content after an update. Stop the server first, and back up
`rs-sdk/server/engine/data/` (player saves and the Grand Exchange).

Update when a script fails with "Client out of date" or the lite client exits with code 3. That
means the server moved to a newer game revision.

## Running your own server (optional)

You can run the whole game on your PC. It's private, keeps no data on anyone else's server, and can
run faster than the demo server.

```powershell
.\server.ps1                    # or ./server.sh. Leave it running.
.\setup.ps1 mybot               # in another terminal: bots point at localhost by default
.\play.ps1                      # play as normal
```

The first start builds the browser client and packs the game data, which takes a few minutes. Wait
for `World ready: Visit http://localhost:8888/rs2.cgi`. The gateway (`ws://localhost:7780`) runs in a
second window on Windows, or in the background on Linux/macOS.

- **Faster game:** set `NODE_TICKRATE=200` (or as low as `30`) in `rs-sdk/server/engine/.env`, or
  type `::speed 100` in-game. The default is 400 ms per tick.
- **Bots are per server.** A local bot doesn't exist on the demo server and vice versa. Create a
  separate one with `--demo` for the demo server, or edit `SERVER=` in its `bot.env`.
- Local accounts and saves are kept in `rs-sdk/server/engine/data/`.

### Letting friends connect (Tailscale)

[Tailscale](https://tailscale.com) gives your server a private HTTPS address without opening router
ports. The free plan covers a handful of friends.

```powershell
winget install Tailscale.Tailscale   # once, then sign in: tailscale up
.\share.ps1                          # or ./share.sh, while server.ps1 is running
```

It prints your address, e.g. `https://mypc.tail1234.ts.net`. Invite friends to your tailnet from the
Tailscale admin console (or share just this machine). They install Tailscale, then:

- **Play in a browser:** `https://mypc.tail1234.ts.net/rs2.cgi`
- **Run bots:** `.\setup.ps1 theirbot --server=mypc.tail1234.ts.net`

`.\share.ps1 -Public` uses Tailscale Funnel instead, so anyone with the link can connect without
installing Tailscale. `.\share.ps1 -Stop` stops sharing. Sharing only works while your PC and
`server.ps1` are running. The first run may ask you to enable HTTPS certificates for your tailnet.
