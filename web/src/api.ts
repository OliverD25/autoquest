import type { GameState } from "./types.js";

export type FeedStatus = "connecting" | "live" | "reconnecting" | "missing" | "demo";

export type Feed = { stop: () => void };

type Handlers = { onState: (state: GameState) => void; onStatus: (status: FeedStatus) => void };

function looksLikeState(value: unknown): value is GameState {
  return typeof value === "object" && value !== null && (value as { schemaVersion?: unknown }).schemaVersion === 1;
}

async function fetchState(): Promise<GameState | "missing"> {
  const res = await fetch("/api/state", { cache: "no-store" });
  if (res.status === 404) return "missing";
  if (!res.ok) throw new Error(`state request failed: ${res.status}`);
  const body: unknown = await res.json();
  if (!looksLikeState(body)) throw new Error("the state has an unknown shape");
  return body;
}

export function startDemoFeed(handlers: Handlers, play = false): Feed {
  let stopped = false;
  let stopPlay: (() => void) | null = null;
  void import("../fixtures/demo-state.json").then(async (module) => {
    if (stopped) return;
    const base = module.default as GameState;
    handlers.onStatus("demo");
    handlers.onState(base);
    if (play) {
      const { startDemoPlay } = await import("./demo-play.js");
      if (!stopped) stopPlay = startDemoPlay(base, handlers.onState);
    }
  });
  return {
    stop: () => {
      stopped = true;
      stopPlay?.();
    },
  };
}

export function startLiveFeed(handlers: Handlers): Feed {
  let source: EventSource | null = null;
  let stopped = false;

  const load = async () => {
    try {
      const result = await fetchState();
      if (stopped) return;
      if (result === "missing") handlers.onStatus("missing");
      else handlers.onState(result);
    } catch {
      if (!stopped) handlers.onStatus("reconnecting");
    }
  };

  const open = () => {
    source = new EventSource("/api/events");
    source.addEventListener("open", () => {
      handlers.onStatus("live");
      void load();
    });
    source.addEventListener("state", (event) => {
      try {
        const body: unknown = JSON.parse((event as MessageEvent<string>).data);
        if (looksLikeState(body)) {
          handlers.onStatus("live");
          handlers.onState(body);
        }
      } catch {
        handlers.onStatus("reconnecting");
      }
    });
    source.addEventListener("error", () => handlers.onStatus("reconnecting"));
  };

  void load().then(() => {
    if (!stopped) open();
  });
  return {
    stop: () => {
      stopped = true;
      source?.close();
    },
  };
}
