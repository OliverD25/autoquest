export function lines(text: string): string[] {
  return text.replace(/\r\n/g, "\n").split("\n");
}

/** Reads "- Key: value" and "- **Key:** value" bullets. */
export function keyValue(line: string): { key: string; value: string } | null {
  const m = /^-\s+\**([A-Za-z][A-Za-z ]*?)\**:\**\s*(.*)$/.exec(line.trim());
  return m ? { key: (m[1] ?? "").toLowerCase(), value: (m[2] ?? "").trim() } : null;
}
