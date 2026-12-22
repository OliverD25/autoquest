<img src="docs/logo.svg" alt="AutoQuest logo" width="96" height="96">

# AutoQuest

A game layer over your real projects. AutoQuest reads the records your
projects already keep (git history, pull requests, roadmap stages, task
lists, Notion boards), turns real progress into XP, quests and boss fights,
and shows it on a themeable screen. You talk to it through an AI agent
(Claude Code) or its command line. You never fill in forms.

Status: the engine, the CLI, the MCP tools and the web screen work. The first run takes one command (see "Quick start").

## Principles

- **Only what you name.** AutoQuest reads the projects on your tracked list
  and nothing else. It never scans your disk or your accounts.
- **Agent-first.** Every action has a CLI command and an MCP tool. The web
  screen shows the state; you change things by talking to your agent.
- **Your data stays out of this repo.** The tracked list and your game state
  live in a private data folder. This repo holds the engine, the themes and
  an example.
- **Themes are skins.** All themes read one game state file, so anyone can
  add a look without touching the engine.

## Quick start

You need three programs: Node.js 22 or newer, pnpm and git. You need no key, no account and no paid service. Plan about 5 minutes.

1. Get the code and build it:

```
git clone https://github.com/OliverD25/autoquest.git
cd autoquest
pnpm install
pnpm build
```

2. Make your game from one of your own git folders. Change `../my-app` to the path of a folder that is a git repository (a relative path is fine, or a full path such as `C:\code\my-app`):

```
pnpm autoquest init --project ../my-app
```

This works the same in PowerShell, cmd and bash. It makes the data home (your private game folder, `.autoquest` in your home folder), tracks your folder, reads its last 30 days of git history and prints your level. Then it tells you the next step. Run it again any time: it is safe, and it only adds new progress. A new or quiet project starts at level 0. Levels come from real work, so they grow as you commit.

3. Show the game on a web screen:

```
pnpm autoquest serve
```

Open `http://127.0.0.1:8090` in a browser. If that port is busy, the command prints the address it uses. Press Ctrl+C to stop.

Every command can also run as `node dist/doors/cli.js <command>` after `pnpm build`.

To keep your data somewhere else, set `AUTOQUEST_HOME` before you run the commands. In bash: `export AUTOQUEST_HOME=~/autoquest-data`. In PowerShell: `$env:AUTOQUEST_HOME = "$HOME\autoquest-data"`.
### Try the demo first

The demo uses made-up data and never touches your folders or your data home.

```
pnpm demo
```

It prints a summary of a made-up game: groups, projects with stages and next steps, a boss, your own tasks, the character, shared tools and the readers. For the screen, run step 3 and open `http://127.0.0.1:8090/?demo=1`. The examples are explained in [examples/README.md](examples/README.md).

### What is optional

The steps above need nothing else. These extras are optional, and each one is off until you set it up:

- **Claude Code** runs the daily judge (`judge run`) and lets you talk to the game in a chat through the MCP tools (see "Chat tools").
- **`gh`** (the GitHub tool, signed in) adds merged pull requests as a source.
- **A Notion token** adds Notion desk cards as a source.
- **Telegram** sends the one-message reminder (see "Reminders").

A source that is off is normal. The sync adds one calm line to its notes and goes on. See "Sources".

Your data stays in the data home: the tracked list, your tasks, the event log, the audit log and `state.json`. The shape of `state.json` is in `schema/state.schema.json`.

## Commands

Every command accepts `--json`. Every command that changes data accepts `--dry-run`, which shows the result and saves nothing. Exit codes: 0 done, 1 failed, 2 refused by a rule.

- `init --project <git folder> [--name <name>]`: the first run in one command. It makes the data home, tracks the folder, syncs and says what to run next.
- `project track`, `project untrack`, `project list`, `project update`: the projects on your tracked list.
- `project priority --id <id> --on true|false`: mark a project as current priority, or remove the mark. At most 3 at a time; new events of a marked project give 25% more XP.
- `group add`, `group list`, `group rename`, `group remove`: areas of life, such as Software, Health and Life. `group update` chooses what a group grows on the screen.
- `world list`: the library of growing things (tower, tree, rocket, castle, ship) and what every group and project grows. A group without a choice grows a tower; a project follows its group until `project update --grows <thing>` gives it its own (`--grows default` goes back to the group).
- `character list`, `character show`, `character choose --figure <id>`: the owner's character. `list` shows the four figures (engineer, netrunner, explorer, robot; the engineer is the default), `show` gives the figure, the level and the habit lines, `choose` picks the figure. Choosing changes nothing else. The `character` block of `state.json` is updated by the next `sync`.
- `tool add --id <slug> --name <name> --home <project id> (--rule-file <glob> | --rule-text <text> [--rule-in <glob>])`, `tool list`, `tool show --id`, `tool update --id`, `tool remove --id`, `tool use --id --project <project id> | --name <free text> [--remove true]`: shared tools, built once in a home project and used by others. A use gives the home project 50 XP, once, when the next `sync` finds the proof rule matching inside the using project's folder. A use by a project that is not tracked is never checked and gives nothing.
- `task add`, `task list`, `task update`, `task done`, `task drop`: your own tasks.
- `reader list`: the sources the sync reads, what each needs, and whether it is on.
- `sync` (same as `sync run`): read the tracked projects, score new progress, write `state.json`.
- `state show`: print the current game state.
- `audit list`: the newest audit lines, with `--limit`.
- `bounty list [--project] [--state open|waiting|claimed|all] [--max-minutes]`: the tasks that wait for you in the tracked projects' `docs/my-tasks.md`, as bounties with value, XP and minutes, the best reward first.
- `bounty show --project <id> --number <n>`: one bounty with its full steps.
- `bounty rate --project <id> --number <n> --value 1-5 [--minutes] [--reason] [--unlocks] [--key true|false] [--by judge|owner]`: rate a bounty. A task pays its bounty once, when it leaves the open list and is in `docs/my-tasks-done.md`.
- `bounty today [--swap quick|value|old]`: today's three bounties (one quick, one high value, one old), fixed for the day, with one swap.
- `quest next`: pick the best next quests for the minutes you have (`--minutes`, `--group`, `--limit`).
- `win log`: write down something you already did, as a finished task. See "Wins: a link or a note" below.
- `judge run`: run the judge for a day with your own Claude Code.
- `judge prepare`, `judge apply`, `judge list`: the data side of the daily judge. `prepare` gives one finished day as a packet. `apply` stores the judge's answer (recap, quest names, a bonus of at most 25% of the day's rule XP, farming marks, and rewards for notes). `list` shows the judged days.
- `serve`: show the game on a web screen (see below). It is not a data command and is not an MCP tool.
- `describe`: the list of commands. `describe "project track"` shows one command in detail.

## Wins: a link or a note

Code projects earn XP from records only (the constitution, rule 2). Life tasks may be reported by your word.

- `autoquest win log --title "Fixed the login bug" --project demo-app --link https://example.com/pull/12`: a win on a code project **with a link** earns XP on the next sync, like any win. `--link` takes one http or https address; anything else is refused (exit 2).
- The same win **without a link** is saved as a **note**: it shows on the screen with the mark "by word" and scores 0 XP. The command says so and names the two ways out: log it with `--link`, or let the judge reward it. A note is not an active day and does not end a project's idleness.
- A win for a group only, or for a plain project (no code), needs no link. Your word is enough, as before.
- The daily judge reads the day's notes in a separate section of its packet. It may reward a note only when the day's records make it believable, at most what a normal win gives, and the bonus and all note rewards together stay within the day's bonus limit. The reward counts for the note's project. Judging the day again replaces the old rewards.
- Wins logged before this rule have no proof mark and keep their XP.

## The screen

```
autoquest serve
```

Then open `http://127.0.0.1:8090`. The screen only shows the game and changes nothing: every route is read-only, and it updates by itself when `state.json` changes (run `autoquest sync run` to refresh the data).

- `--port <number>`: without it the screen uses 8090, or the next free port up to 8099 when 8090 is busy or not allowed, and prints the address it uses. With `--port` it fails with a message when that port is busy. Port 8080 is never used.
- `--host <address>`: default `127.0.0.1`, which only this computer can reach. Any other address makes your game data reachable from the network, and the command warns you.
- `--web <dir>`: the folder with the built screen. Default: `dist/web` next to the CLI. When it does not exist, a small placeholder page shows your level and XP.

Press Ctrl+C to stop it.

The screen has three views, chosen in the top bar (the address after `#` picks the view):

- **Main** (`#/`): a 3D world panel, then your level, groups, project cards, bosses, tasks and the log.
- **World** (`#/world`): the 3D world full size. Each group is a district, each project is a tower that grows a floor per level. Click a district or a tower to zoom in, press Esc to go back, drag to turn, use the wheel to zoom.
- **Session** (`#/session`): tasks (Now, Next, Done today) and the next step of each project, for use while you talk with your agent.

Add `?demo=1` to the address to see made-up demo data instead of your game. It is handy for screenshots and for trying the screen before you track anything. Add `&play=1` (`?demo=1&play=1`) to replay a short scripted sequence every few seconds: XP gained, a level up, a stage point. It shows the animation and the corner toast without a server.

The look is a theme: one CSS file in `web/src/themes`. `?theme=<id>` picks one and the browser remembers it. The screen has three: Cyberpunk (the default), Minimal, and Dashboard, which shows Main as tables and numbers (XP per day, trends, what waits on you).

Later upgrades are a surprise: their looks sit in `packs/looks.pack`, one compressed and encrypted record per look, and the screen gets a look from `GET /api/looks` only once the game state has earned it. The key is in the engine's source (`src/core/looks-pack.ts`), so the pack stops a look from being read by accident or by browsing the repo, but not someone who sets out to open it.

To work on the screen itself, run `autoquest serve` in one terminal and `pnpm web:dev` in another, then open `http://127.0.0.1:8091`. The dev server reloads on every edit and forwards `/api` to port 8090. `pnpm build` builds the engine and the screen into `dist`.

## Chat tools (MCP)

`autoquest-mcp` is a stdio MCP server. Every command of the CLI is one tool: the command id with the dot
replaced by an underscore (`project.list` becomes `project_list`). Tools that change data take an optional
`dry_run` flag. Each tool returns the same JSON result as the CLI.

Copy `.mcp.json.example` to `.mcp.json` and fill in the placeholders:

```json
{
  "mcpServers": {
    "autoquest": {
      "command": "npx",
      "args": ["tsx", "<path to autoquest>/src/doors/mcp.ts"],
      "env": { "AUTOQUEST_HOME": "<your data folder>" }
    }
  }
}
```

After `pnpm build`, `node <path to autoquest>/dist/doors/mcp.js` runs the same server.

## Sources

The sync always reads git and the plan files of each tracked project. Two more sources are optional. A source that is off or fails adds one line to the `notes` of the sync and never stops it. `autoquest reader list` shows which ones are on.

- **Merged pull requests** need the GitHub tool `gh`, installed and signed in (`gh auth login`), and a `repo` link such as `https://github.com/<owner>/<name>` on the project. Each pull request merged after the first sync gives a bonus of 20 XP and 2 Ship points. Older pull requests give nothing.
- **Notion desk cards** need the `NOTION_TOKEN` environment variable (a Notion integration token that can see the desk) and a `notionDesk` link to the database. A card whose status name has "done" in it gives 30 XP and 2 Ship points the first time it is seen done. Cards already done at the first sync give nothing. At most 10 cards per project and day are scored. The token is only read from the environment and is never saved or printed.

What each source remembers lives in `readers.json` in the data home, written only by a real sync.

## The judge

The judge is an AI that reads one finished day and adds a little colour: a short recap, playful quest names, a bonus
and marks for farming (tiny or empty commits that only pad the XP). Base XP stays fixed. The bonus can never be more
than 25% of the day's rule XP, counted after farming events are set to 0.

`autoquest judge run` builds a packet for the day, starts your own Claude Code (`claude -p`, no tools, no project
files) and stores its answer through the same checks as `judge apply`. It runs only when you ask for it. It uses your
Claude Code subscription, so no extra API key is needed. `--dry-run` shows the size of the prompt and starts nothing.
Set `AUTOQUEST_CLAUDE_BIN` to use another program. In a chat you can also do it by hand: `judge prepare`, write the
answer yourself, then `judge apply`.

<!-- nudge -->
## Reminders

`autoquest nudge run` sends one Telegram message about the project that has been quiet the longest and has something to do. The message names the project, the days of quiet and one quest of 30 minutes. At most one message is sent per day (`--force true` sends anyway).

Give it the bot token and chat id in one of two ways. The environment variables `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` win. Otherwise it reads `telegram.json` in the data home: `{ "botToken": "...", "chatId": "..." }`. Without them nothing is sent and the command exits with code 2.

Try it first with `autoquest nudge run --dry-run`: it shows the message and the project and sends nothing. Options: `--days <1-60>` (default 3), `--minutes <n>` (default 30). Run it from a daily schedule if you want a real reminder.
<!-- end nudge -->
## Guides

- [Write a theme](docs/guides/write-a-theme.md) and [write a reader](docs/guides/write-a-reader.md).
- [Contributing](CONTRIBUTING.md): the six checks and the public repo rule.
- [Agent guide](docs/agent-guide.md): how an agent uses the tools.

## License

MIT
