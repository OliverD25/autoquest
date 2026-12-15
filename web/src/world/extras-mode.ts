export type ExtrasMode = { kind: "off" } | { kind: "normal" };

/** Demo mode shows no extras. */
export function parseExtrasMode(search: string): ExtrasMode {
  return new URLSearchParams(search).get("demo") === "1" ? { kind: "off" } : { kind: "normal" };
}

let current: ExtrasMode | null = null;

export function extrasMode(): ExtrasMode {
  current ??= parseExtrasMode(location.search);
  return current;
}

export function isDemo(): boolean {
  return new URLSearchParams(location.search).get("demo") === "1";
}
