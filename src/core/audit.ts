import { appendText, readText } from "./data-home.js";
import { localDate } from "./time.js";

const FILE = "audit.jsonl";

export type AuditLine = {
  id: string;
  time: string;
  actor: string;
  door: string;
  action: string;
  inputs: unknown;
  changes: unknown;
};

export async function loadAudit(): Promise<AuditLine[]> {
  const text = await readText(FILE);
  if (text === null) return [];
  return text
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l) => JSON.parse(l) as AuditLine);
}

export async function appendAudit(line: Omit<AuditLine, "id" | "time" | "actor">, now: Date): Promise<string> {
  const stamp = localDate(now).replaceAll("-", "");
  const sameDay = (await loadAudit()).filter((l) => l.id.startsWith(`a_${stamp}_`)).length;
  const id = `a_${stamp}_${String(sameDay + 1).padStart(4, "0")}`;
  const full: AuditLine = { id, time: now.toISOString(), actor: process.env.AUTOQUEST_ACTOR || "user:local", ...line };
  await appendText(FILE, `${JSON.stringify(full)}\n`);
  return id;
}
