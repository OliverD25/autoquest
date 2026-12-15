import { z } from "zod";
import { readJson } from "./data-home.js";
import { RuleError } from "./result.js";

const FILE = "telegram.json";
const TIMEOUT_MS = 10_000;

export type TelegramConfig = { botToken: string; chatId: string };
export type FetchLike = (url: string, init: RequestInit) => Promise<Pick<Response, "ok" | "status" | "text">>;

const fileSchema = z.object({ botToken: z.string().optional(), chatId: z.string().optional() });

let fetchOverride: FetchLike | null = null;

/** Tests give a fake here so nothing touches the network. Pass null to restore the real fetch. */
export function setTelegramFetch(fn: FetchLike | null): void {
  fetchOverride = fn;
}

const clean = (v: string | undefined) => (v === undefined || v.trim() === "" ? undefined : v.trim());

/** The two values are read one by one: the environment wins, the private file fills the gap. */
export async function loadTelegramConfig(): Promise<TelegramConfig | null> {
  const raw = await readJson(FILE);
  const file = raw === null ? {} : fileSchema.parse(raw);
  const botToken = clean(process.env.TELEGRAM_BOT_TOKEN) ?? clean(file.botToken);
  const chatId = clean(process.env.TELEGRAM_CHAT_ID) ?? clean(file.chatId);
  return botToken === undefined || chatId === undefined ? null : { botToken, chatId };
}

export function notConfigured(): RuleError {
  return new RuleError(
    "not_configured",
    `Telegram is not set up. Set the environment variables TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID, or put botToken and chatId in ${FILE} in the AutoQuest data home. Nothing was sent.`,
  );
}

/** Removes the token (and anything shaped like one) and the chat id from a text. */
export function scrub(text: string, config: TelegramConfig): string {
  return text
    .split(config.botToken)
    .join("[hidden]")
    .split(config.chatId)
    .join("[hidden]")
    .replace(/\d{6,}:[A-Za-z0-9_-]{20,}/g, "[hidden]");
}

export async function sendTelegram(config: TelegramConfig, text: string): Promise<void> {
  const doFetch: FetchLike = fetchOverride ?? ((url, init) => fetch(url, init));
  let res: Awaited<ReturnType<FetchLike>>;
  try {
    res = await doFetch(`https://api.telegram.org/bot${config.botToken}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: config.chatId, text, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    const why = err instanceof Error && err.name === "TimeoutError" ? "no answer in 10 seconds" : "the request failed";
    throw new RuleError("telegram_error", `Telegram message not sent: ${why}.`);
  }
  if (res.ok) return;
  let description = "";
  try {
    const body = JSON.parse(await res.text()) as { description?: unknown };
    if (typeof body.description === "string") description = body.description;
  } catch {
    // Telegram's answer was not JSON: the status alone is reported.
  }
  const detail = description === "" ? "" : `: ${scrub(description, config)}`;
  throw new RuleError("telegram_error", `Telegram refused the message (HTTP ${res.status})${detail}`);
}
