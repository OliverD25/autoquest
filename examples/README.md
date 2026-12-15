# Examples

Everything here is made up. No real project, person or path is used.

- `demo-home/` is a data home (the private folder where AutoQuest keeps your game). It holds three groups, two plain projects without code, and eight own tasks. `pnpm demo` copies it to a temporary folder, so the repo never changes.
- `demo-project/` is a made-up shop project with a roadmap, a task queue, an owner task list and a goal plan (the boss). The demo tracks it as "Demo Shop".
- `demo-blog/` is a second made-up project. Its file `kit/index.js` is the proof that it uses the shared tool "Pocket kit". Its `docs/my-tasks.md` and `docs/my-tasks-done.md` give two more bounties and a done list.

- `reader-example/` is a small example reader (a TypeScript file) and is explained in [docs/guides/write-a-reader.md](docs/guides/write-a-reader.md). Its test is `tests/reader-example.test.ts`.

Run the demo with `pnpm demo`. It prints groups, projects with stages and next steps, the boss, your own tasks, the character with its habit lines, shared tools at level 0 and 1, the bounties (the owner tasks of both made-up projects, one waiting, one key task, today's three), and the list of readers (the sources a sync reads).

The web screen has its own made-up state: add `?demo=1` to the address of `autoquest serve`. It comes from `web/fixtures/demo-state.json`.
