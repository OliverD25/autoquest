import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { ActionFailure } from "../core/result.js";

const MAX_OUTPUT = 4 * 1024 * 1024;

export const RULES = `You are the judge of AutoQuest, a game layer over the owner's real projects.
You read the events of one finished day and decide four things, and you rate the owner's waiting tasks.
Rules:
- Base XP of every event is fixed. You never change it.
- The bonus is a whole number from 0 up to maxBonus (25% of the day's rule XP). Give 0 when nothing stood out.
- Mark an event as farming only when it is a commit that is tiny or empty and looks like padding. Never mark merges or milestones.
- The packet may hold "notes". A note is something the owner says was done on a code project with no record (no link). Reward a note only when the day's records (the commits, merges and stage points of that project) make it believable. A reward is a whole number from 0 up to the note's maxXp, and the bonus and all note rewards together stay within maxBonus. Give 0 when the records do not support the note.
- The recap is 2 to 4 plain sentences about what really moved that day.
- Quest names are short (up to 80 characters) and playful. Name only events that deserve one.
- "unratedBounties" lists tasks that wait for the owner, rated only by a rule. Give each a value from 1 (small) to 5 (it unblocks a release or a stage), the minutes it takes and a one-line reason, in "bountyRatings". Rate only listed tasks; never invent one.
You see only the packet below. You have no tools and no files.`;

export function buildPrompt(packet: { answerFormat: string } & Record<string, unknown>): string {
  const { answerFormat, ...data } = packet;
  return [
    RULES,
    "",
    "Packet:",
    JSON.stringify(data, null, 2),
    "",
    answerFormat,
    "",
    "Answer with one JSON object and nothing else.",
  ].join("\n");
}

/** No chat, one answer as plain text, no tools, nothing saved by Claude Code. */
export function claudeArgs(model: string): string[] {
  return ["-p", "--model", model, "--output-format", "text", "--no-session-persistence", "--tools", ""];
}

export function claudeBin(): string {
  return process.env.AUTOQUEST_CLAUDE_BIN || "claude";
}

function command(bin: string, args: string[]): { file: string; args: string[] } {
  if (/\.(mjs|cjs|js)$/i.test(bin)) return { file: process.execPath, args: [bin, ...args] };
  if (process.platform === "win32" && /\.(cmd|bat)$/i.test(bin)) {
    return { file: process.env.ComSpec || "cmd.exe", args: ["/d", "/s", "/c", bin, ...args] };
  }
  return { file: bin, args };
}

/** Starts the program with an argument list (never a shell string), sends the prompt on stdin and returns stdout. */
export function runJudgeProgram(options: { prompt: string; model: string; timeoutSeconds: number }): Promise<string> {
  const bin = claudeBin();
  const cmd = command(bin, claudeArgs(options.model));
  return new Promise((resolve, reject) => {
    // The judge works from a neutral folder and sees only the prompt, never a tracked project.
    const child = spawn(cmd.file, cmd.args, { cwd: tmpdir(), stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    let out = "";
    let err = "";
    let settled = false;
    const done = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn();
    };
    const timer = setTimeout(() => {
      child.kill();
      done(() => reject(new ActionFailure("judge_timeout", `The judge program did not finish in ${options.timeoutSeconds} seconds and was stopped.`)));
    }, options.timeoutSeconds * 1000);
    child.stdout.on("data", (d: Buffer) => {
      if (out.length < MAX_OUTPUT) out += d.toString("utf8");
    });
    child.stderr.on("data", (d: Buffer) => {
      if (err.length < 8192) err += d.toString("utf8");
    });
    child.on("error", (e: NodeJS.ErrnoException) => {
      const missing = e.code === "ENOENT";
      done(() =>
        reject(
          new ActionFailure(
            missing ? "judge_program_missing" : "judge_program_failed",
            missing ? `The judge program "${bin}" was not found. Install Claude Code or set AUTOQUEST_CLAUDE_BIN.` : `The judge program could not start: ${e.message}`,
          ),
        ),
      );
    });
    child.on("close", (code) => {
      done(() => {
        if (code !== 0) {
          reject(new ActionFailure("judge_program_failed", `The judge program exited with code ${code}. ${err.trim().slice(0, 500)}`.trim()));
        } else resolve(out);
      });
    });
    child.stdin.on("error", () => undefined);
    child.stdin.end(options.prompt);
  });
}

/** The first JSON object in the text, also when it sits in a code fence or between sentences. */
export function extractJsonObject(text: string): Record<string, unknown> | null {
  for (let start = text.indexOf("{"); start !== -1; start = text.indexOf("{", start + 1)) {
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === '"') inString = false;
      } else if (ch === '"') inString = true;
      else if (ch === "{") depth++;
      else if (ch === "}" && --depth === 0) {
        try {
          const value: unknown = JSON.parse(text.slice(start, i + 1));
          if (value !== null && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
        } catch {
          // not JSON: try the next opening brace
        }
        break;
      }
    }
  }
  return null;
}
