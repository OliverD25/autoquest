# Contributing

Thank you for helping. AutoQuest is small on purpose. Read [docs/constitution.md](docs/constitution.md) before you change a rule of the game.

## Run the six checks

Run them from a terminal in the repo folder. Each one must end with exit code 0 before you open a pull request:

```
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm demo
pnpm check:personal
```

- `lint` and `typecheck` check the code style and the types.
- `test` runs all the tests.
- `build` builds the engine and the web screen.
- `demo` runs the made-up example end to end.
- `check:personal` looks for personal data in the files. Set `AUTOQUEST_HOME` to your own data folder first, so it can also check for your project names. Add `--history` to check every old commit and `--bundle` to check the built screen: `pnpm check:personal --history --bundle`.

## This repo is public

Never commit personal data: real project names, real paths, tokens, Notion ids, e-mail addresses, or your own game state. Use made-up names in examples and tests. Your data lives in your data folder, outside the repo. If `check:personal` reports a false positive, add the exact string and the reason to `scripts/personal-data-allow.txt`. Never add real data there.

## Guides

- [Write a theme](docs/guides/write-a-theme.md): a new look for the screen, in one CSS file.
- [Write a reader](docs/guides/write-a-reader.md): a new source of facts for the sync.
- [Agent guide](docs/agent-guide.md): how an agent uses the tools.
- [examples/README.md](examples/README.md): what the made-up example folders are.

## Rules for a change

- Every action has a CLI command and an MCP tool, with `--json`, `--dry-run`, an audit line and a risk level. Follow the pattern in `src/core/actions/`.
- A change a user can see updates `docs/ui-map.md` in the same commit.
- The later looks of the character stay sealed in `packs/looks.pack`. Do not add a readable look to the repo.
