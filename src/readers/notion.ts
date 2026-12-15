import type { GameEvent } from "../core/events.js";
import type { Reader, ReaderContext } from "./contract.js";
import { readProjectState, saveProjectState } from "./store.js";

const MAX_CARDS = 500;
const TOKEN_VAR = "NOTION_TOKEN";

/** The database id (32 hex characters, dashes allowed) in a Notion database link, or null. */
export function parseDatabaseId(link: string | undefined): string | null {
  let path = (link ?? "").trim();
  try {
    path = new URL(path).pathname;
  } catch {
    path = path.split(/[?#]/)[0] ?? "";
  }
  const ids = path.replace(/-/g, "").match(/[0-9a-fA-F]{32}/g);
  return ids ? (ids[ids.length - 1] as string).toLowerCase() : null;
}

/** Done means a status name with "done" in it. Rejected and archived never count. Emoji and case do not matter. */
export function isDoneName(name: string): boolean {
  const n = name.toLowerCase();
  return n.includes("done") && !n.includes("reject") && !n.includes("archiv");
}

type Card = { id: string; title: string; url: string; editedAt: string };

type Property = { type?: string; status?: { name?: string } | null; title?: Array<{ plain_text?: string }> };
type Page = { id?: string; url?: string; archived?: boolean; in_trash?: boolean; last_edited_time?: string; properties?: Record<string, Property> };

function doneCard(page: Page): Card | null {
  if (typeof page.id !== "string" || page.archived === true || page.in_trash === true) return null;
  const props = Object.values(page.properties ?? {});
  const status = props.find((p) => p.type === "status")?.status?.name;
  if (typeof status !== "string" || !isDoneName(status)) return null;
  const title = props.find((p) => p.type === "title")?.title?.map((t) => t.plain_text ?? "").join("") ?? "";
  return {
    id: page.id,
    title: title.slice(0, 120),
    url: page.url ?? "",
    editedAt: new Date(page.last_edited_time ?? 0).toISOString(),
  };
}

async function fetchDoneCards(databaseId: string, token: string, ctx: ReaderContext): Promise<Card[]> {
  const done: Card[] = [];
  let seen = 0;
  let cursor: string | undefined;
  do {
    let res: Response;
    try {
      res = await ctx.fetch(`https://api.notion.com/v1/databases/${databaseId}/query`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Notion-Version": "2022-06-28", "Content-Type": "application/json" },
        body: JSON.stringify({ page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) }),
      });
    } catch {
      throw new Error("Notion could not be reached");
    }
    if (res.status === 401 || res.status === 403 || res.status === 404) {
      throw new Error(`Notion answered ${res.status}: the token cannot see this desk`);
    }
    if (!res.ok) throw new Error(`Notion answered ${res.status}`);
    const body = (await res.json()) as { results?: Page[]; has_more?: boolean; next_cursor?: string | null };
    for (const page of body.results ?? []) {
      if (seen++ >= MAX_CARDS) break;
      const card = doneCard(page);
      if (card) done.push(card);
    }
    cursor = body.has_more && body.next_cursor && seen < MAX_CARDS ? body.next_cursor : undefined;
  } while (cursor);
  return done;
}

export const notionReader: Reader = {
  id: "notion",
  title: "Notion desk cards",
  needs: `The ${TOKEN_VAR} environment variable (a Notion integration token that can see the desk), and a Notion desk link on the project.`,
  appliesTo: (project) => parseDatabaseId(project.links.notionDesk) !== null,
  async available(ctx) {
    return ctx.env[TOKEN_VAR] ? { on: true } : { on: false, reason: `${TOKEN_VAR} is not set` };
  },
  async read(project, ctx) {
    const token = ctx.env[TOKEN_VAR];
    const databaseId = parseDatabaseId(project.links.notionDesk);
    if (!token || databaseId === null) return { events: [], notes: [] };
    const cards = await fetchDoneCards(databaseId, token, ctx);
    const saved = await readProjectState(ctx, "notion", project.id);
    const known = Array.isArray(saved?.knownDone) ? new Set((saved.knownDone as unknown[]).map(String)) : null;
    // The first run only remembers what is already done, so an old desk gives nothing.
    const fresh = known === null ? [] : cards.filter((c) => !known.has(c.id));
    const events: GameEvent[] = fresh.map((c) => ({
      id: `card:${databaseId}:${c.id}`,
      projectId: project.id,
      kind: "card_done",
      at: c.editedAt,
      title: c.title,
      data: { url: c.url },
    }));
    const everDone = new Set([...(known ?? []), ...cards.map((c) => c.id)]);
    return {
      events,
      notes: known === null ? [`${project.id}: Notion cards that are done now are remembered and give nothing. New ones count.`] : [],
      apply: fresh.length > 0 || known === null ? () => saveProjectState(ctx, "notion", project.id, { knownDone: [...everDone].sort() }) : undefined,
    };
  },
};
