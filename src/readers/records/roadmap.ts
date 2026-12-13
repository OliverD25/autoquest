import { readTrackedFile } from "../../core/path-guard.js";
import { lines } from "./markdown.js";

export type StageStatus = "draft" | "planned" | "current" | "done" | "dropped" | "unknown";

export type RoadmapPoint = { text: string; met: boolean; metDate: string | null };

export type RoadmapStage = {
  id: string;
  name: string;
  status: StageStatus;
  /** The date written after "done, " when there is one. */
  doneDate: string | null;
  goal: string;
  points: RoadmapPoint[];
  finished: boolean;
};

export type Roadmap = { project: string; currentStageIds: string[]; stages: RoadmapStage[] };

// Older roadmaps write a stage as "#### C12: name"; both forms are read.
const STAGE_HEADING = /^#{2,4} (?:Stage )?([A-Za-z]{0,2}\d+):\s*(.*)$/;
const HEADING = /^#{2,4} /;
const FIELD = /^(Status|Size|Goal|Scope|Done when|Links):\s*(.*)$/;

function parseStatus(value: string): { status: StageStatus; doneDate: string | null } {
  const word = value.replace(/\*/g, "").trim().toLowerCase().split(/[\s,]/)[0] ?? "";
  const known: StageStatus[] = ["draft", "planned", "current", "done", "dropped"];
  const status = known.find((k) => k === word) ?? "unknown";
  return { status, doneDate: /(\d{4}-\d{2}-\d{2})/.exec(value)?.[1] ?? null };
}

export function parsePoint(raw: string): RoadmapPoint {
  const met = raw.startsWith("✅");
  const metDate = /\(met (\d{4}-\d{2}-\d{2})/.exec(raw)?.[1] ?? null;
  const text = raw
    .replace(/^✅\s*/, "")
    .replace(/\s*\(met\b.*\)\s*$/, "")
    .trim();
  return { text, met, metDate };
}

function parseCurrent(value: string): string[] {
  if (/^none\b/i.test(value.trim())) return [];
  return value
    .split(",")
    .map((part) => /^\s*([A-Za-z]?\d+)\b/.exec(part)?.[1])
    .filter((id): id is string => id !== undefined);
}

export function parseRoadmap(text: string): Roadmap {
  const roadmap: Roadmap = { project: "", currentStageIds: [], stages: [] };
  let inFinished = false;
  let stage: RoadmapStage | null = null;
  let section: string | null = null;

  for (const line of lines(text)) {
    if (HEADING.test(line)) {
      const heading = STAGE_HEADING.exec(line);
      if (heading) {
        stage = {
          id: heading[1] ?? "",
          name: (heading[2] ?? "").trim(),
          status: "unknown",
          doneDate: null,
          goal: "",
          points: [],
          finished: inFinished,
        };
        roadmap.stages.push(stage);
      } else {
        stage = null;
        if (line.startsWith("## ")) inFinished = /^## Finished stages/i.test(line);
      }
      section = null;
      continue;
    }
    if (!stage) {
      const top = /^(Project|Current stage):\s*(.*)$/.exec(line);
      if (top?.[1] === "Project") roadmap.project = (top[2] ?? "").trim();
      if (top?.[1] === "Current stage") roadmap.currentStageIds = parseCurrent(top[2] ?? "");
      continue;
    }
    const field = FIELD.exec(line);
    if (field) {
      section = field[1] ?? null;
      const value = (field[2] ?? "").trim();
      if (section === "Status") Object.assign(stage, parseStatus(value));
      if (section === "Goal") stage.goal = value;
      continue;
    }
    if (section === "Done when") {
      if (line.startsWith("- ")) stage.points.push(parsePoint(line.slice(2).trim()));
      else if (/^\s+\S/.test(line) && stage.points.length > 0) {
        const last = stage.points[stage.points.length - 1];
        if (last) stage.points[stage.points.length - 1] = parsePoint(`${last.met ? "✅ " : ""}${last.text} ${line.trim()}`);
      }
    }
  }
  const known = roadmap.currentStageIds.some((id) => roadmap.stages.some((st) => st.id === id));
  const byStatus = roadmap.stages.filter((st) => st.status === "current" && !st.finished).map((st) => st.id);
  if (!known && byStatus.length > 0) roadmap.currentStageIds = byStatus;
  return roadmap;
}

export async function readRoadmap(projectId: string): Promise<Roadmap | null> {
  const text = await readTrackedFile(projectId, "docs/roadmap.md");
  return text === null ? null : parseRoadmap(text);
}
