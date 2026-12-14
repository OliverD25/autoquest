# AutoQuest

A game layer over the owner's real projects: progress becomes XP, quests and
boss fights, shown on a themeable screen.

Agent-first: yes

Constitution: [docs/constitution.md](docs/constitution.md). Read it before a
decision the plan does not cover. Only the owner changes it.

## Rules of this repo

- **This repo is public.** Never commit personal data: the tracked projects
  list, game state, names of private repos, Notion ids, tokens. They live in
  `../_io/` (decided 2026-12-13). The repo holds only the engine, themes and
  an example with made-up data.
- **Track only what the owner names** (decided 2026-12-13). The engine reads
  the projects on the tracked list and nothing else. No scanning of folders
  or accounts to find projects.
- **The AI judge runs through Claude Code** on the owner's subscription
  (decided 2026-12-13): in the chat, or as a headless `claude -p` run. No
  separate paid API key in the default setup.
- **Stack:** TypeScript for the engine, CLI, MCP server and web screen
  (default chosen 2026-12-13).
- **Design first** (decided 2026-12-13): the design artifact is approved
  before engine work starts. Themes shown: Retro 16-bit JRPG, Cyberpunk
  terminal, Dark fantasy, Clean minimal.
- **Main look: Cyberpunk terminal** (the owner's choice, 2026-12-13). The
  other three looks stay in the design artifact as candidates for later
  theme packs.
- **Live sessions are the main way of use** (the owner's words, 2026-12-13):
  the owner talks through current life and project tasks with the agent in
  the chat, the agent writes the tasks into AutoQuest, and the screen shows
  them with the next step for each tracked project. Life tasks live in
  AutoQuest's own private data, never in the repo.
- **Every tracked project carries jump links** (the owner's words,
  2026-12-13): its roadmap board, Notion desk, Claude Code session chat and
  repo. The owner gives them when a project is tracked; the screen shows
  them on every project card so one click lands on the right place.
- **Groups** (decided 2026-12-13): a group is one area of the owner's life.
  The first three are Software, Health and Life; the owner adds, renames
  and removes groups in the chat. Every tracked project and every task
  belongs to exactly one group. A group may hold projects without code
  (only tasks, a goal and a deadline; no folder is read). Each group has
  its own level and momentum. The stats Build, Ship, Plan and Tend belong
  to code projects only.
