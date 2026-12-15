import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { basename, resolve } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { defineAction } from "../action.js";
import { dataHome } from "../data-home.js";
import { RuleError } from "../result.js";
import { STATE_FILE, planSync } from "../sync.js";
import { isDirectory, loadTracked, realOrSelf } from "../tracked.js";
import { projectTrack } from "./project-track.js";

const run = promisify(execFile);

/** The address `autoquest serve` tries first. It moves up to 8099 when the port is busy and then says so itself. */
const SERVE_ADDRESS = "http://127.0.0.1:8090";

async function isGitFolder(folder: string): Promise<boolean> {
  try {
    await run("git", ["rev-parse", "--git-dir"], { cwd: folder, windowsHide: true });
    return true;
  } catch {
    return false;
  }
}

export const appInit = defineAction({
  name: "app.init",
  cliPath: "init",
  description: "First run: make the data home, track one git folder as a code project, sync, and say what to run next",
  input: z.object({
    project: z.string().min(1).describe("path of a git folder of yours (the project to track)"),
    name: z.string().min(1).optional().describe("project name (default: the folder name)"),
  }),
  risk: "low",
  changesData: true,
  auditSummary: (result) => {
    const d = result.data as { project: { id: string }; alreadyTracked: boolean; xpGained: number };
    return { project: d.project.id, alreadyTracked: d.alreadyTracked, xpGained: d.xpGained };
  },
  human: (result) => {
    const d = result.data as { dataHome: string; project: { name: string }; player: { level: number; xp: number } | null; next: string[] };
    return [
      `Data home: ${d.dataHome}`,
      `Tracking ${d.project.name} (level ${d.player?.level ?? 0}, ${d.player?.xp ?? 0} XP)`,
      `Next: ${d.next[0]}`,
      `Then open ${d.next[1]}`,
    ].join("\n");
  },
  async handler(input, ctx) {
    const folder = resolve(input.project);
    if (!isDirectory(folder)) throw new RuleError("path_not_a_directory", `The folder "${folder}" does not exist.`);
    if (!(await isGitFolder(folder))) {
      throw new RuleError("not_a_git_repo", `The folder "${folder}" is not a git repository. Run \`git init\` in it, or pick another folder.`);
    }
    const name = input.name ?? (basename(folder) || "project");
    const real = realOrSelf(folder);
    const existing = (await loadTracked()).projects.find((p) => p.path !== undefined && realOrSelf(p.path) === real);
    const track = existing === undefined ? await projectTrack.handler({ name, path: folder }, ctx) : null;
    const project = existing ?? (track?.data as { project: NonNullable<typeof existing> }).project;

    const data = {
      dataHome: dataHome(),
      project: { id: project.id, name: project.name, path: project.path ?? folder, group: project.group },
      alreadyTracked: existing !== undefined,
      player: null as { level: number; xp: number } | null,
      newEvents: 0,
      xpGained: 0,
      notes: [] as string[],
      next: ["autoquest serve", SERVE_ADDRESS],
    };
    const changes = [...(track?.changes ?? [])];
    if (!existsSync(data.dataHome)) changes.unshift({ entity: "data-home", id: data.dataHome, field: "exists", from: false, to: true });
    if (ctx.dryRun) {
      // A dry run has no saved project to read, so it cannot sync. It only says what would be made.
      return { changes, data };
    }
    return {
      changes,
      data,
      commit: async () => {
        await track?.commit?.();
        const plan = await planSync(ctx.now);
        await plan.apply();
        data.player = { level: plan.state.player.level, xp: plan.state.player.xp };
        data.newEvents = plan.newEvents.length;
        data.xpGained = plan.xpGained;
        data.notes = plan.notes;
        for (const e of plan.newEvents) changes.push({ entity: "event", id: e.id, field: "logged", from: false, to: true });
        if (plan.stateChanged) changes.push({ entity: "state", id: STATE_FILE, field: "content", from: plan.stateExisted, to: true });
      },
    };
  },
});
