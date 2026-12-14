import { themeColor } from "../theme.js";

export function groupColour(index: number): string {
  const colours: string[] = [];
  for (let i = 1; ; i++) {
    const value = themeColor(`--group-${i}`);
    if (!value) break;
    colours.push(value);
  }
  return colours[index % Math.max(1, colours.length)] ?? themeColor("--accent");
}
