export type Focus =
  | { level: "life" }
  | { level: "group"; groupId: string }
  | { level: "project"; groupId: string; projectId: string };

export const LIFE: Focus = { level: "life" };

export function focusUp(focus: Focus): Focus {
  if (focus.level === "project") return { level: "group", groupId: focus.groupId };
  return LIFE;
}

export function sameFocus(a: Focus, b: Focus): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export type Crumb = { label: string; focus: Focus };

export const LIFE_LABEL = "Life map";

export function crumbs(focus: Focus, groupName: string, projectName: string): Crumb[] {
  const list: Crumb[] = [{ label: LIFE_LABEL, focus: LIFE }];
  if (focus.level !== "life") list.push({ label: groupName, focus: { level: "group", groupId: focus.groupId } });
  if (focus.level === "project") list.push({ label: projectName, focus });
  return list;
}

/**
 * Camera zoom that frames a box of this half width and half height (in view units at zoom 1 the view is
 * frustumHeight high), with a margin of 8%, whatever the window shape.
 */
export function fitExtents(halfWidth: number, halfHeight: number, aspect: number, frustumHeight: number, margin = 1.08): number {
  const x = (frustumHeight / 2) * Math.max(aspect, 0.2) / (Math.max(halfWidth, 0.1) * margin);
  const y = frustumHeight / 2 / (Math.max(halfHeight, 0.1) * margin);
  return Math.min(x, y);
}

export function easeInOut(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}
