import { z } from "zod";

export const FIGURES = [
  { id: "engineer", name: "Engineer", description: "Builds things that work." },
  { id: "netrunner", name: "Netrunner", description: "Lives in the terminal." },
  { id: "explorer", name: "Explorer", description: "Goes where there is no map yet." },
  { id: "robot", name: "Robot", description: "A machine that learns." },
] as const;

export type Figure = (typeof FIGURES)[number];

export const FIGURE_IDS = FIGURES.map((f) => f.id) as [Figure["id"], ...Array<Figure["id"]>];
export const figureId = z.enum(FIGURE_IDS);
export type FigureId = z.infer<typeof figureId>;

export const DEFAULT_FIGURE: FigureId = "engineer";
