const DEFAULT_THEME = "cyberpunk";
const STORAGE_KEY = "autoquest.theme";

const themeFiles = import.meta.glob("./themes/*.css", { eager: true });

export function availableThemes(): string[] {
  return Object.keys(themeFiles).map((path) => path.replace(/^.*\/(.+)\.css$/, "$1"));
}

function readStored(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function pickTheme(search = location.search): string {
  const known = availableThemes();
  const asked = new URLSearchParams(search).get("theme");
  const stored = readStored();
  for (const id of [asked, stored]) if (id && known.includes(id)) return id;
  return DEFAULT_THEME;
}

const THEME_LABELS: Record<string, string> = { cyberpunk: "Cyberpunk", minimal: "Minimal", dashboard: "Dashboard" };

export function themeLabel(id: string): string {
  return THEME_LABELS[id] ?? id;
}

/** How Main is laid out: cards with the world on top, or tables of numbers. */
export type ThemeLayout = "cards" | "table";

const THEME_LAYOUTS: Record<string, ThemeLayout> = { dashboard: "table" };

export function themeLayout(id: string): ThemeLayout {
  return THEME_LAYOUTS[id] ?? "cards";
}

/** Saves the choice and reloads: the 3D scene reads its colours once, so a reload is the simplest way to repaint it. */
export function chooseTheme(id: string): void {
  if (!availableThemes().includes(id)) return;
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    /* storage may be blocked; the choice then lasts only until the next visit */
  }
  const url = new URL(location.href);
  url.searchParams.set("theme", id);
  location.replace(url.toString());
}

export function applyTheme(): string {
  const id = pickTheme();
  document.documentElement.dataset.theme = id;
  if (new URLSearchParams(location.search).get("theme") === id) {
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      /* storage may be blocked; the theme still applies for this visit */
    }
  }
  return id;
}

export function themeColor(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
