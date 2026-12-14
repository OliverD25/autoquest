import type { GameState } from "../types.js";

export type ViewContext = {
  state: GameState;
  filter: string | null;
  setFilter: (id: string | null) => void;
};
