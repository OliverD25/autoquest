# Roadmap: AutoQuest

Project: AutoQuest
Current stage: 5: More sources and nudges
Notion card: kept out of this public repo (see the private data folder)
Board: kept out of this public repo (see the private data folder)
Updated: 2026-12-15

Stages are rough drafts: no tasks, no cards. A stage is planned in detail only
when the user says "plan stage N". See the projects-roadmap skill.

History: [roadmap-history.md](roadmap-history.md)

## Goal plans

None. `/roadmap-plan-next-goal` makes one.

## Stage 5: More sources and nudges

Status: current
Size: M
Goal: The game sees Notion desks and GitHub pull requests and reminds the owner about idle projects.
Scope:
- Readers for Notion desks and GitHub pull requests
- Telegram messages with one short quest for an idle project
- The reader contract, so others can add sources
Done when:
- A closed Notion card and a merged pull request each give XP
- ✅ An idle tracked project produces one Telegram message with a quest (met 2026-12-15: PR #25; on the real data `nudge run` sent one message about the most idle project with a quest, Telegram accepted it, and a second run on the same day sent nothing)
Links: stories US-015, US-016 (active); plan in _io/stage-plans/5-more-sources-and-nudges.md; queue tasks Q48 to Q53

## Later, not planned

- Health and sport sources: Garmin, Strava (needs the core game to hold attention for a month)
- A hosted screen behind a login, for the phone away from home (needs a domain named by the owner)
- Quick capture of offline wins from the phone
- An optional judge on a local model or an API key, for users without Claude Code

## Finished stages

## Stage 6: Public release

Status: done, 2026-12-15
Delivered: `autoquest init` in one command, a fuller demo, guides for a theme and a reader, a 5 minute README, a personal data check over the whole history, a new clean public repo, release 1.0.0.
Size: M
Goal: A stranger clones the repo and sees their own character sheet in 5 minutes.
Scope:
- Setup with one local folder and no keys
- An example with made-up data
- Guides for writing a theme and a reader
Done when:
- ✅ A clean machine goes from clone to a working screen in 5 minutes, by the README only (met 2026-12-15: PR #27; on a second machine with no AutoQuest data a fresh clone, `pnpm install`, `pnpm build`, `init` and `serve` from the README took 8 seconds with the packages already downloaded there, and the screen and its data answered)
- ✅ The repo holds no personal data of the owner (a check proves it) (met 2026-12-15: the public repo was created again with a cleaned history; `pnpm check:personal --history --bundle` finds nothing in any file version; the old pull request pages are gone)
Links: story US-017 (active); plan in _io/stage-plans/6-public-release.md; queue tasks Q54 to Q59

## Stage 9: Bounties and priorities

Status: done, 2026-12-15
Delivered: every task that waits for the owner in a tracked project is a rated bounty on the new "Bounties" screen, with "Today's three", an age bonus, a combo, key tasks and a clean desk flag. Up to 3 projects carry a current priority mark: shown first, a badge, a beacon, 25% more XP. PR #29 (engine), PR #30 (screen). Stories US-018, US-019.
Done when:
- ✅ The open tasks of all tracked projects show as bounty cards with value, XP and steps (met 2026-12-15: the real screen shows 12 cards, all rated, 0 console errors)
- ✅ A finished task pays its bounty once, and a dropped one pays nothing (met 2026-12-15: on the real data one closed task was paid once and the next sync gave 0; the dropped case is covered by tests)
- ✅ A priority project is shown first with its badge and pays the bonus, and removing the mark ends both (met 2026-12-15: on the real data three marked projects are listed first, their bounties show 25% more, and a fourth mark was refused; removing was checked on a copy of the data and by tests)

## Stage 8: Shared tools

Status: done, 2026-12-15
Delivered: shared tools: a register kept through the chat (`tool add`, `tool list`, `tool show`, `tool update`, `tool remove`, `tool use`), a proof rule per tool that the sync checks inside the using project's folder, XP for the home project once per proven use, each tool as a module on the character's plate with its own level, a "Shared tools" list on the Character view, and lines in the world. The hidden looks are sealed: one packed file in the repo, the readable files in a private place, and the screen gets only the looks already earned. Pull requests #21 to #23.
Closed 2026-12-15: the public repo was created again with a cleaned history, so the old commits and pull request pages with the readable looks are gone (Q61).
Done when:
- ✅ Three of the owner's real shared tools show as items and as lines in the world (met 2026-12-15: PR #23; on the real data three tools have a proven use, and a copy of the real data in a hidden browser showed them in the "Shared tools" list and as lines in the world)
- ✅ A new use of a tool gives its item a level and its home project XP, once (met 2026-12-15: PR #21; on the real data a newly registered use gave the home project its XP in one sync and 0 in the next, and the item went to level 1)
- ✅ A use that has no proof in the records gives no XP (met 2026-12-15: PR #21; on a copy of the real data a named use without proof gave 0 XP over two syncs and the list says "no proof, no XP")
Links: stories US-013, US-014 (active); plan in _io/stage-plans/8-shared-tools.md

## Stage 7: Character

Status: done, 2026-12-14
Delivered: the owner's character: four figures to choose from in the chat (`character list`, `character show`, `character choose`), a Character view with the figure in 3D, hidden upgrades for levels 4 to 40 that are revealed one by one, hidden items from how the owner works, hidden extras for the growing things in the world, and a small figure on Main. Pull requests #16 to #20.
Done when:
- ✅ The Character view shows the owner's real level and a figure chosen from the library (met 2026-12-14: PR #16 and PR #17; the running screen shows the chosen figure with the owner's real level)
- ✅ A level up reveals an upgrade that was hidden before, and the next one shows only as "???" (met 2026-12-14: PR #19; on a copy of the real data the view played the earned levels, a step from level 24 to 25 revealed one more, and the next slot stayed "???")
- ✅ The owner changes the figure in the chat and loses nothing (met 2026-12-14: PR #16 and #20; on a copy of the real data `character choose` changed the figure, the open view showed the new figure with no reload, and the level, the revealed upgrades and the items stayed the same)
Links: stories US-010, US-011, US-012 (active); plan in _io/stage-plans/7-character.md

## Stage 3: Judge and MCP tools

Status: done, 2026-12-14
Delivered: the game runs from the Claude Code chat through 25 MCP tools on the same core as the CLI: a quest picker, win logging, tracking, fair XP rules, a data lock, and a judge that scores a day through Claude Code. Pull requests #5 to #7.
Done when:
- ✅ "What should I do for the next 45 minutes?" in the chat returns real quests from the tracked projects (met 2026-12-14: `quest next --minutes 45` run from the owner's AutoQuest chat on the real data returned three quests; PR #6)
- ✅ "Track this repo" and "stop tracking" work from the chat (met 2026-12-14: a test folder tracked and untracked through the MCP tools on the real data, 4 to 5 to 4 projects; PR #5)
- ✅ A headless `claude -p` run scores a day of events without a person (met 2026-12-14: the owner ran `judge run` for 2026-12-13 from a plain terminal; exit code 0, a recap, 6 quest names, a bonus of 60 XP inside the limit of 68)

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
