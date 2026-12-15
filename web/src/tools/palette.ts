import { hashSeed } from "../world/things/seed.js";

/** The first four are the colours of the approved board; the rest read on both the dark and the light theme. */
export const TOOL_COLOURS: readonly string[] = ["#4fe3b0", "#5fd4ff", "#ffc857", "#ff6fae", "#b48cff", "#ff9a3c", "#8fe36a", "#ff6b6b", "#3ec9c9", "#7c8cff"];

/** The colour of a tool: the same id always gets the same colour, on every page and in every theme. */
export const toolColour = (id: string): string => TOOL_COLOURS[hashSeed(id) % TOOL_COLOURS.length]!;
