import type { GameState } from "./types.js";

export const PLAY_EVERY_MS = 4000;

function bumped(state: GameState, projectId: string, change: (project: GameState["projects"][number]) => void, xp: number): GameState {
  const next = structuredClone(state);
  const project = next.projects.find((p) => p.id === projectId);
  if (project) change(project);
  next.player.xp += xp;
  next.player.xpIntoLevel = Math.min(next.player.xpForNext - 1, next.player.xpIntoLevel + xp);
  if (next.player.xpToday !== undefined) next.player.xpToday += xp;
  if (next.player.xp7d !== undefined) next.player.xp7d += xp;
  const today = next.xpByDay?.at(-1);
  if (today) today.xp += xp;
  if (project?.xp7d !== undefined) project.xp7d += xp;
  return next;
}

/** The scripted demo: XP on one project, a level up on another, a stage point, then back to the start. */
export function scriptedStates(base: GameState): GameState[] {
  const gain = bumped(base, "demo-shop", (p) => (p.xp += 40), 40);
  const level = bumped(gain, "night-bot", (p) => {
    p.level += 1;
    p.xp += 150;
  }, 150);
  const point = structuredClone(level);
  const stage = point.projects.find((p) => p.id === "demo-shop")?.currentStages.find((s) => s.pointsMet < s.pointsTotal);
  if (stage) stage.pointsMet += 1;
  return [gain, level, point, base];
}

/** Plays the script in a loop on top of the loaded state. Returns the function that stops it. */
export function startDemoPlay(base: GameState, onState: (state: GameState) => void, everyMs = PLAY_EVERY_MS): () => void {
  const steps = scriptedStates(base);
  let index = 0;
  const timer = window.setInterval(() => {
    onState(steps[index % steps.length] ?? base);
    index += 1;
  }, everyMs);
  return () => window.clearInterval(timer);
}
