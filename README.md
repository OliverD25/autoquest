# AutoQuest

A game layer over your real projects. AutoQuest reads the records your
projects already keep (git history, pull requests, roadmap stages, task
lists, Notion boards), turns real progress into XP, quests and boss fights,
and shows it on a themeable screen. You talk to it through an AI agent
(Claude Code) or its command line. You never fill in forms.

Status: early planning. Nothing runs yet.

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

## License

MIT
