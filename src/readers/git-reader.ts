import { readGitEvents } from "./git.js";
import type { Reader } from "./contract.js";

export const gitReader: Reader = {
  id: "git",
  title: "Git history",
  needs: "A tracked project folder that is a git repository. Always on.",
  core: true,
  available: async () => ({ on: true }),
  async read(project, ctx) {
    return { events: await readGitEvents(project.id, ctx.since, ctx.now), notes: [] };
  },
};
