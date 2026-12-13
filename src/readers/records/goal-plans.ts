import { listTrackedDir, readTrackedFile, resolveTracked } from "../../core/path-guard.js";
import { lines } from "./markdown.js";

export type GoalPlanStatus = "active" | "waiting" | "paused" | "finished" | "closed" | "dropped" | "unknown";

export type GoalPlan = {
  id: string;
  name: string;
  status: GoalPlanStatus;
  goal: string;
  points: Array<{ text: string; met: boolean }>;
  tasksDone: number;
  tasksTotal: number;
};

const STATUS_WORDS: Array<[RegExp, GoalPlanStatus]> = [
  [/\bactive\b/i, "active"],
  [/\bwaiting\b/i, "waiting"],
  [/\bpaused\b/i, "paused"],
  [/\bfinished\b/i, "finished"],
  [/\bclosed\b/i, "closed"],
  [/\bpartly\b/i, "closed"],
  [/\bdropped\b/i, "dropped"],
];

function parseStatus(quoteLine: string): GoalPlanStatus {
  const head = quoteLine.replace(/\*/g, "").split("·")[0] ?? "";
  return STATUS_WORDS.find(([re]) => re.test(head))?.[1] ?? "unknown";
}

function cells(row: string): string[] {
  return row
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((c) => c.trim());
}

const isSeparator = (row: string) => cells(row).every((c) => /^:?-+:?$/.test(c));

export function parseGoalPlan(text: string): GoalPlan {
  const plan: GoalPlan = { id: "", name: "", status: "unknown", goal: "", points: [], tasksDone: 0, tasksTotal: 0 };
  let section: "points" | "tasks" | null = null;
  let counted = false;
  let quotedDone: number | null = null;
  let quotedTotal: number | null = null;
  let sawStatus = false;

  for (const line of lines(text)) {
    const heading = /^# Goal plan (\S+)\s*['"‘“]?(.*?)['"’”]?\s*$/.exec(line);
    if (heading) {
      plan.id = heading[1] ?? "";
      plan.name = (heading[2] ?? "").trim();
      continue;
    }
    if (line.startsWith("## ")) {
      section = /^## Done when/i.test(line) ? "points" : /^## Tasks/i.test(line) ? "tasks" : null;
      continue;
    }
    if (line.startsWith(">")) {
      if (!sawStatus) {
        sawStatus = true;
        plan.status = parseStatus(line);
        const m = /(\d+) of (\d+) tasks? done/i.exec(line);
        if (m) {
          quotedDone = Number(m[1]);
          quotedTotal = Number(m[2]);
        }
      }
      const goal = /^>\s*\**Goal:\**\s*(.*)$/.exec(line);
      if (goal) plan.goal = (goal[1] ?? "").trim();
      continue;
    }
    if (!section || !line.trim().startsWith("|") || isSeparator(line)) continue;
    const [mark = "", second = ""] = cells(line);
    if (/^(point|task)$/i.test(second.replace(/\*/g, ""))) continue;
    const met = mark.includes("✅");
    if (section === "points") plan.points.push({ text: second, met });
    else {
      counted = true;
      plan.tasksTotal++;
      if (met) plan.tasksDone++;
    }
  }
  if (!counted && quotedTotal !== null) {
    plan.tasksTotal = quotedTotal;
    plan.tasksDone = quotedDone ?? 0;
  }
  return plan;
}

/** Null when the project has no docs/goal-plans folder. A path refusal is not swallowed. */
export async function readGoalPlans(projectId: string): Promise<GoalPlan[] | null> {
  const folder = "docs/goal-plans";
  if ((await resolveTracked(projectId, folder)) === null) return null;
  const names = (await listTrackedDir(projectId, folder)).filter((n) => n.endsWith(".md")).sort();
  const plans: GoalPlan[] = [];
  for (const name of names) {
    const text = await readTrackedFile(projectId, `${folder}/${name}`);
    if (text === null) continue;
    const plan = parseGoalPlan(text);
    if (plan.id) plans.push(plan);
  }
  return plans;
}
