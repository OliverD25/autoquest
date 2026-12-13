# AutoQuest

A game layer over the owner's real projects: progress becomes XP, quests and
boss fights, shown on a themeable screen.

Agent-first: yes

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
