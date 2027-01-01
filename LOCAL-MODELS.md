# Run a bot with a model on your own PC

This sets up a bot that is played by an AI model running on your computer. There is no subscription,
no API key and no account for the model. You pay only for electricity.

New to this? Start with the [animated introduction](https://radford.engineer/local-models/). Its source is [how-it-works.html](how-it-works.html).

> **Status:** the game side is in daily use on Windows. The model steps follow the official docs and
> OpenCode 2.7.0's source, but nobody has run this guide with a real model from start to finish yet. If a step fails,
> please open an issue and say which one.

**What you are installing**

| Piece | Job |
|---|---|
| A model from [Hugging Face](https://huggingface.co) | Decides what to do and writes the code |
| [Ollama](https://ollama.com) | Runs the model on your PC |
| [OpenCode](https://opencode.ai) | Where you type. Passes the model's code to the bot |
| This repo | The bot, its tools and, if you want, the game server |

## 1. Pick a model that fits

Look up your graphics card's memory (VRAM). On Windows: Task Manager, Performance, GPU, "Dedicated GPU
memory". On a Mac with an M-series chip, the model shares your ordinary memory, so pick a row well below
your total.

| Graphics memory | Model name to use in step 2 | Download | Expect |
|---|---|---|---|
| 8 GB | `hf.co/unsloth/Qwen3.5-4B-GGUF:Q4_K_M` | 2.7 GB | Simple tasks, one step at a time |
| 12 GB | `hf.co/unsloth/Qwen3.5-9B-GGUF:Q4_K_M` | 5.7 GB | Basic scripts |
| 16 GB | `hf.co/unsloth/gemma-4-12b-it-GGUF:Q4_K_M` | 7.1 GB | Better scripts |
| 24 GB or more | `hf.co/unsloth/Qwen3.8-27B-GGUF:UD-Q4_K_M` | 16.6 GB | Best of these for longer jobs |

These are starting points, not test results. The download is smaller than your graphics memory on purpose:
the model also needs room for its working memory. Some downloads include an extra file of up to 1 GB for
reading images.

With less than 8 GB, or no graphics card, a model will run slowly or not at all. You can still run scripts
that someone else has written (step 6), or use a model on another PC (step 7).

## 2. Install the tools and the model

You need [git](https://git-scm.com/downloads) and about 30 GB of free disk space, or more for the
largest model.

**Get this repo and create a bot.** Names are up to 12 letters and numbers.

```powershell
# Windows (PowerShell)
git clone --recurse-submodules https://github.com/RadfordPublic/Rs-harness.git
cd Rs-harness
.\setup.ps1 mybot
```

```sh
# Mac / Linux
git clone --recurse-submodules https://github.com/RadfordPublic/Rs-harness.git
cd Rs-harness
./setup.sh mybot
```

Setup also installs [Bun](https://bun.sh), which runs everything here. It will mention that Claude Code is
missing. That's fine, you don't need it. If PowerShell blocks the script, run
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once. This bot plays on your own server; for a
friend's server or the demo, see step 3 before you run setup.

**Install Ollama** from [ollama.com/download](https://ollama.com/download).

**Install OpenCode.** Open a new terminal, so that it can find Bun:

```sh
bun install -g --trust @opencode/cli
```

**Download your model** and save it as `rs-local` with a 64k working memory. Ollama can default to 4k, which
is too small even for the bot's instructions. Put your model from step 1 in the first line.

```powershell
# Windows (PowerShell)
$model = 'hf.co/unsloth/Qwen3.5-9B-GGUF:Q4_K_M'
ollama pull $model
"FROM $model`nPARAMETER num_ctx 65536" | Set-Content Modelfile -Encoding ascii
ollama create rs-local -f Modelfile
```

```sh
# Mac / Linux
model=hf.co/unsloth/Qwen3.5-9B-GGUF:Q4_K_M
ollama pull $model
printf 'FROM %s\nPARAMETER num_ctx 65536\n' "$model" > Modelfile
ollama create rs-local -f Modelfile
```

**Check that it fits:**

```sh
ollama run rs-local "Say hello"
ollama ps
```

`PROCESSOR` should say `100% GPU`, and `CONTEXT` should say `65536`. If part of it is on the CPU, it will be
slow: see [Fixes](#fixes). To try another model later, repeat this part with a new first line.

## 3. Choose a game server

A bot exists on one server only. Choose one:

- **Host your own (recommended).** Private, and nothing else to sign up for. Leave this running in its own
  terminal, and wait for `World ready`. The first start takes a few minutes.

  ```powershell
  .\server.ps1
  ```

  On Mac or Linux, use `./server.sh`. To let friends join, see
  [Letting friends connect](README.md#letting-friends-connect-tailscale).

- **Join a friend's.** Ask for their address, install [Tailscale](https://tailscale.com) if they use it, and
  create your bot with the address:

  ```powershell
  .\setup.ps1 mybot --server=theirpc.tail1234.ts.net
  ```

- **Use the public demo.** Good for a quick try. Other people play there, and accounts may be wiped.

  ```powershell
  .\setup.ps1 mybot --demo
  ```

On Mac or Linux, use `./setup.sh` with the same options.

## 4. Play

```powershell
.\play.ps1 -Local "On mybot: skip the tutorial, then chop one tree. Do one small step at a time and check the result of each."
```

On Mac or Linux, use `./play.sh --local "..."`.

OpenCode opens and the model starts writing code for the bot. **OpenCode asks before it runs each piece of
code.** The first time it runs, a browser tab opens with the game. Leave it open.

Getting good results from a small model:

- Ask for one thing at a time, and name the bot.
- When it gets stuck, paste in the error and ask it to try one change.
- Start a new session for each new job, so old messages don't fill its memory.

## 5. Keep what works

Once the bot has done a job, ask:

> Save that as a script in bots/mybot/chop.ts that repeats until the inventory is full.

Your bots are copied from `rs-sdk/bots/` into this repo's `bots/` folder when you close OpenCode.

## 6. Run scripts without the model

A saved script doesn't need the model, so it uses little of your PC and can run for hours. This is the best
way to play on a small graphics card: use the model to write, then close it.

```powershell
.\client.ps1 mybot                 # terminal 1: leave running
cd rs-sdk; bun bots/mybot/chop.ts  # terminal 2
```

Close the bot's browser tab first. Only one script should control a bot at a time.

## 7. Optional: use a model on a stronger PC

Do step 2's Ollama and model parts on the stronger PC, and everything else on yours. Then make a private
link between them with SSH, and leave it open:

```sh
ssh -N -L 11434:localhost:11434 you@stronger-pc
```

Your PC now uses the other one's model as if it were local, and nothing else needs changing. Close Ollama on
your own PC first, because both use the same port. The stronger PC needs an SSH server switched on
(Windows: Settings, Optional features, OpenSSH Server). Away from home, connect both with Tailscale.

## Stay safe

- **Read code before you approve it.** It runs on your PC with your permissions, not only inside the game.
  If you choose "always allow", you stop getting asked.
- **Never open Ollama to the internet.** It has no password. It listens only to your own PC by default, so
  don't set `OLLAMA_HOST=0.0.0.0` or forward port 11434.
- **Keep `bot.env` private and backed up.** It holds your bot's password. It's left out of git on purpose.
- **Bug reports:** `bot.env` has `TELEMETRY=true`, which sends SDK bug reports to the rs-sdk project. Set it
  to `false` to stop that.
- **Use private servers only.** These tools are for rs-sdk servers, not the real game.

`opencode.json` in this repo blocks every online model provider, so OpenCode can't switch to one by mistake.

## Fixes

| Problem | Try |
|---|---|
| `ollama ps` shows some CPU, or replies are very slow | Use the next smaller model. Or halve the working memory: change `65536` to `32768` in the `Modelfile` **and** in `opencode.json`, then run `ollama create` again. |
| It still doesn't quite fit | Set the environment variable `OLLAMA_KV_CACHE_TYPE=q8_0` and restart Ollama. This roughly halves the working memory's size, with a very small loss in precision. |
| Ollama doesn't use your graphics card | Update its driver. NVIDIA cards need version 550 or newer, and older cards need 570. |
| OpenCode says the model is unavailable | Check that Ollama is running and that `ollama list` shows `rs-local:latest`. |
| The model describes code but never runs it | Say "use the execute_code tool". If that keeps happening, try another model from step 1. |
| It forgets what it was doing | Start a new session and give it one smaller job. |
| The bot can't connect | Check that the server is running, and that `SERVER=` in `rs-sdk/bots/mybot/bot.env` is the right one. |
| `opencode` or `bun` is not found | Close the terminal and open a new one. |
| You would rather use LM Studio | In `opencode.json`, change `ollama` to `lmstudio` in the policies, and set `model` and the model's name to match. |

## Sources

[Ollama with Hugging Face](https://huggingface.co/docs/hub/ollama),
[Ollama context length](https://docs.ollama.com/context-length),
[Ollama FAQ](https://docs.ollama.com/faq),
[Ollama graphics cards](https://docs.ollama.com/gpu),
[OpenCode install](https://opencode.ai/docs/),
[OpenCode providers](https://opencode.ai/docs/providers),
[OpenCode permissions](https://opencode.ai/docs/permissions).
Checked on 1 January 2027.
