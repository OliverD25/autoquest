import type { GameEvent } from "../core/events.js";
import type { Reader } from "./contract.js";
import { readProjectState, saveProjectState } from "./store.js";

const REPO_LINK = /^https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9][A-Za-z0-9-]*)\/([A-Za-z0-9_.-]+?)(?:\.git)?(?:[/?#].*)?$/;

/** "owner/name" from a GitHub repo link, or null. Only safe characters pass, so it can go to `gh` as one argument. */
export function parseRepoLink(link: string | undefined): { owner: string; name: string } | null {
  const m = REPO_LINK.exec((link ?? "").trim());
  return m ? { owner: m[1] as string, name: m[2] as string } : null;
}

type MergedPr = { number: number; title: string; mergedAt: string; url: string };

function parsePrs(stdout: string): MergedPr[] {
  const raw: unknown = JSON.parse(stdout);
  if (!Array.isArray(raw)) throw new Error("gh gave an answer that is not a list");
  const out: MergedPr[] = [];
  for (const item of raw as Array<Record<string, unknown>>) {
    if (typeof item.number !== "number" || typeof item.mergedAt !== "string") continue;
    out.push({ number: item.number, title: String(item.title ?? ""), mergedAt: item.mergedAt, url: String(item.url ?? "") });
  }
  return out;
}

export const githubPrReader: Reader = {
  id: "github-prs",
  title: "Merged pull requests",
  needs: "The GitHub tool gh, installed and signed in (gh auth login), and a repo link on the project.",
  appliesTo: (project) => parseRepoLink(project.links.repo) !== null,
  async available(ctx) {
    try {
      await ctx.run("gh", ["auth", "status"]);
      return { on: true };
    } catch (err) {
      const missing = (err as NodeJS.ErrnoException).code === "ENOENT";
      return { on: false, reason: missing ? "the GitHub tool gh is not installed" : "gh is not signed in (run gh auth login)" };
    }
  },
  async read(project, ctx) {
    const repo = parseRepoLink(project.links.repo);
    if (repo === null) return { events: [], notes: [] };
    const slug = `${repo.owner}/${repo.name}`;
    let stdout: string;
    try {
      ({ stdout } = await ctx.run("gh", ["pr", "list", "--repo", slug, "--state", "merged", "--limit", "100", "--json", "number,title,mergedAt,url"]));
    } catch (err) {
      const text = String((err as { stderr?: unknown }).stderr ?? "");
      // gh answers like this when its login has no access to the repo, which happens with a token limited to some repos.
      const hint = /could not resolve to a repository/i.test(text) ? ": the gh login cannot see this repo (check GH_TOKEN or GITHUB_TOKEN, or run `gh auth status`)" : "";
      throw new Error(`gh could not list the merged pull requests of ${slug}${hint}`, { cause: err });
    }
    const prs = parsePrs(stdout);
    const known = await readProjectState(ctx, "github-prs", project.id);
    const since = typeof known?.since === "string" ? known.since : null;
    // The first run only sets the starting time, so old pull requests give nothing.
    const events: GameEvent[] =
      since === null
        ? []
        : prs
            .filter((pr) => Date.parse(pr.mergedAt) > Date.parse(since))
            .map((pr) => ({
              id: `pr:${slug}:${pr.number}`,
              projectId: project.id,
              kind: "pr_merged" as const,
              at: new Date(pr.mergedAt).toISOString(),
              title: pr.title.slice(0, 120),
              data: { number: pr.number, url: pr.url },
            }));
    return {
      events,
      notes: since === null ? [`${project.id}: pull requests are counted from now on; the older ones give nothing.`] : [],
      apply: since === null ? () => saveProjectState(ctx, "github-prs", project.id, { since: ctx.now.toISOString() }) : undefined,
    };
  },
};
