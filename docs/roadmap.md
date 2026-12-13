# Roadmap: AutoQuest

Project: AutoQuest
Current stage: 2: Engine core
Notion card: https://app.notion.com/p/NOTION_ID_REMOVED
Board: none
Updated: 2026-12-13

Stages are rough drafts: no tasks, no cards. A stage is planned in detail only
when the user says "plan stage N". See the projects-roadmap skill.

History: [roadmap-history.md](roadmap-history.md)

## Goal plans

None. `/roadmap-plan-next-goal` makes one.

## Stage 2: Engine core

Status: current
Size: M
Goal: One command reads the tracked projects and writes a game state file with real XP, levels and quests.
Scope:
- The tracked projects list, kept outside the repo; nothing else is ever read
- Readers for git history and for project records (roadmap, goal plans, task queue, my-tasks)
- The game state file and its fixed shape, which themes rely on
- The CLI with JSON output and a dry run
- Catching up after the PC was off
- Tasks the owner gives in the chat (life tasks too), stored in the private data
- Groups (areas of life, for example Software, Health, Life): every project and task belongs to one group; a group may hold projects without code
Done when:
- ✅ `autoquest sync` on the four tracked projects writes a valid game state file (met 2026-12-13: PR #3; real sync on 4 projects, 3231 events, state passes the schema)
- ✅ A project that is not on the tracked list is never opened (a test proves it) (met 2026-12-13: PR #1, tests/path-guard.test.ts)
- ✅ A second sync with no new events changes nothing (met 2026-12-13: PR #3, tests/sync.test.ts; real second sync: 0 events, file identical)
- ✅ A task added and closed through the command line shows in the game state with its XP (met 2026-12-13: PR #3, tests/sync.test.ts; checked by hand through the CLI)
Links: plan in _io/stage-plans/2-engine-core.md (outside the public repo); stories US-001, US-002, US-003 (active); queue tasks Q1 to Q11 in _io/agents-tasks-queue.md

## Stage 3: Judge and MCP tools

Status: draft
Size: M
Goal: The owner runs the whole game from the Claude Code chat: asks what to do next, tracks a project, logs a win.
Scope:
- The judge: Claude Code scores new events and writes quest names and recaps, on the owner's subscription
- An MCP tool for every CLI command, on one shared core
- Rules that keep XP fair over months (no reward for many tiny commits)
- An audit log of every change to the game state
- Live sessions: the agent adds, changes and closes tasks while the owner talks
Done when:
- "What should I do for the next 45 minutes?" in the chat returns real quests from the tracked projects
- "Track this repo" and "stop tracking" work from the chat
- A headless `claude -p` run scores a day of events without a person
Links:

## Stage 4: Web screen

Status: draft
Size: M
Goal: The owner works in the chat and sees the changes on a themed screen in the browser.
Scope:
- The approved screens, reading only the game state file
- The approved themes as swappable packs
- Projects and tasks shown by group, with the neglected group visible
- Links from each quest that open the work (Claude Code, the repo, the Notion card)
Done when:
- The screen shows the real state of the four tracked projects
- Switching the theme needs no engine change
- The screen works at phone width
Links:

## Stage 5: More sources and nudges

Status: draft
Size: M
Goal: The game sees Notion desks and GitHub pull requests and reminds the owner about idle projects.
Scope:
- Readers for Notion desks and GitHub pull requests
- Telegram messages with one short quest for an idle project
- The reader contract, so others can add sources
Done when:
- A closed Notion card and a merged pull request each give XP
- An idle tracked project produces one Telegram message with a quest
Links:

## Stage 6: Public release

Status: draft
Size: M
Goal: A stranger clones the repo and sees their own character sheet in 5 minutes.
Scope:
- Setup with one local folder and no keys
- An example with made-up data
- Guides for writing a theme and a reader
Done when:
- A clean machine goes from clone to a working screen in 5 minutes, by the README only
- The repo holds no personal data of the owner (a check proves it)
Links:

## Later, not planned

- Health and sport sources: Garmin, Strava (needs the core game to hold attention for a month)
- A hosted screen behind a login, for the phone away from home (needs a domain named by the owner)
- Quick capture of offline wins from the phone
- An optional judge on a local model or an API key, for users without Claude Code

## Finished stages

## Stage 1: Design

Status: done, 2026-12-13
Delivered: the Cyberpunk terminal look as the main one, with two approved screens in the design artifact (the main screen and the live session), each project with jump links. The owner approved the design in the chat on 2026-12-13.
Not drawn, left for stage 4: the one-project screen, the weekly recap and the phone layout. The other three looks stay in the artifact as candidates for theme packs.
Links: design artifact https://claude.ai/artifact/ARTIFACT_ID_REMOVED
