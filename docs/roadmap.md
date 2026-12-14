# Roadmap: AutoQuest

Project: AutoQuest
Current stage: 3: Judge and MCP tools
Notion card: https://app.notion.com/p/NOTION_ID_REMOVED
Board: https://claude.ai/artifact/ARTIFACT_ID_REMOVED
Updated: 2026-12-14

Stages are rough drafts: no tasks, no cards. A stage is planned in detail only
when the user says "plan stage N". See the projects-roadmap skill.

History: [roadmap-history.md](roadmap-history.md)

## Goal plans

None. `/roadmap-plan-next-goal` makes one.

## Stage 3: Judge and MCP tools

Status: current
Size: M
Goal: The owner runs the whole game from the Claude Code chat: asks what to do next, tracks a project, logs a win.
Scope:
- The judge: Claude Code scores new events and writes quest names and recaps, on the owner's subscription
- An MCP tool for every CLI command, on one shared core
- Rules that keep XP fair over months (no reward for many tiny commits)
- An audit log of every change to the game state
- Live sessions: the agent adds, changes and closes tasks while the owner talks
Done when:
- ✅ "What should I do for the next 45 minutes?" in the chat returns real quests from the tracked projects (met 2026-12-14: `quest next --minutes 45` run from the owner's AutoQuest chat on the real data returned three quests; PR #6)
- ✅ "Track this repo" and "stop tracking" work from the chat (met 2026-12-14: a test folder tracked and untracked through the MCP tools on the real data, 4 to 5 to 4 projects; PR #5)
- A headless `claude -p` run scores a day of events without a person
Links: plan in _io/stage-plans/3-judge-and-mcp.md (approved by the owner 2026-12-14); stories US-004, US-005, US-006 (active); queue tasks Q14, Q16 to Q23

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

## Stage 4: Web screen

Status: done, 2026-12-14
Delivered: `autoquest serve` shows the game in the browser: the views Main, World and Session, a live 3D world with a plate per group and a growing thing per project (tower, tree, rocket, castle, ship), updates by itself when XP arrives, two themes (Cyberpunk, Minimal), phone width. Pull requests #8 to #12.
Done when:
- ✅ The screen shows the real state of the four tracked projects (met 2026-12-14: the built screen on the real data folder shows the four projects, their levels, stages, next steps and links)
- ✅ New XP changes the picture: a project's building grows with its level, and the map shows every group and project in one view (met 2026-12-14: live test, an open page went from a level 0 foundation to a level 3 tower with no reload; height tests in `tests/web-fit.test.ts`)
- ✅ Switching the theme needs no engine change (met 2026-12-14: the Minimal theme commit changes no file under `src/`; `tests/web-theme.test.ts`)
- ✅ The screen works at phone width (met 2026-12-14: Main, World and Session at 375 px, page width equals screen width)

## Stage 2: Engine core

Status: done, 2026-12-13
Delivered: `autoquest sync` reads the tracked projects (git on all branches, roadmap, task queue, my-tasks, goal plans) through a path guard and writes a game state file with a published schema. Also: groups, the owner's own tasks, fixed scoring rules, bosses from goal plans, `describe`, an audit log, a demo and a personal data check. All 4 done-when points met (PRs #1 to #4; the real sync on the four tracked projects).
Left for later stages: a file lock for two writers at once (queue task Q14), every current stage of a project in the state (Q15), the stat "Plan" has no source yet.
Links: stories US-001, US-002, US-003 (active); plan in _io/stage-plans/2-engine-core.md

## Stage 1: Design

Status: done, 2026-12-13
Delivered: the Cyberpunk terminal look as the main one, with two approved screens in the design artifact (the main screen and the live session), each project with jump links. The owner approved the design in the chat on 2026-12-13.
Not drawn, left for stage 4: the one-project screen, the weekly recap and the phone layout. The other three looks stay in the artifact as candidates for theme packs.
Links: design artifact https://claude.ai/artifact/ARTIFACT_ID_REMOVED
