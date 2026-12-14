import { z } from "zod";
import { readJson, writeJsonAtomic } from "./data-home.js";
import { figureId, type FigureId } from "./character.js";

const FILE = "character.json";
const characterSchema = z.object({ version: z.literal(1), figure: figureId });

/** The owner's choice, or null while none was made. */
export async function loadFigureChoice(): Promise<FigureId | null> {
  const raw = await readJson(FILE);
  return raw === null ? null : characterSchema.parse(raw).figure;
}

export async function saveFigureChoice(figure: FigureId): Promise<void> {
  await writeJsonAtomic(FILE, { version: 1, figure });
}
