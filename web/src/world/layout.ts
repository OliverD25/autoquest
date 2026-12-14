/** Footprint of one thing, as drawn after the scene has fitted it to its slot. */
export const FOOTPRINT = 3.3;
/** The slot pitch is twice the footprint: between neighbours there is a clear gap of one footprint. */
export const SLOT = FOOTPRINT * 2;
export const DISTRICT_PADDING = 0.5;
export const EMPTY_SIZE = SLOT;
export const DISTRICT_GAP = 6;

export type LayoutGroup = { id: string; name: string; level: number };
export type LayoutProject = { id: string; group: string; level?: number };

export type District = {
  id: string;
  name: string;
  level: number;
  /** Position of the group in the state: picks its colour, so it never changes when the layout does. */
  colorIndex: number;
  x: number;
  z: number;
  width: number;
  depth: number;
  projectIds: string[];
  empty: boolean;
};

export type Slot = { projectId: string; groupId: string; x: number; z: number };
export type Point = { x: number; z: number };
export type Road = { from: string; to: string; points: [Point, Point] };

export type WorldLayout = {
  districts: District[];
  slots: Slot[];
  roads: Road[];
  center: Point;
  /** Half of the longest side of the box around every district. */
  radius: number;
};

const byId = <T extends { id: string }>(a: T, b: T) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Grid cells in a square spiral from the middle: (0,0), (1,0), (1,1), (0,1), (-1,1), ... */
export function spiralCells(count: number): Array<[number, number]> {
  const dirs: Array<[number, number]> = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const cells: Array<[number, number]> = [];
  let [x, z, dir, length, walked, segments] = [0, 0, 0, 1, 0, 0];
  while (cells.length < count) {
    cells.push([x, z]);
    const [dx, dz] = dirs[dir] ?? [1, 0];
    x += dx;
    z += dz;
    walked += 1;
    if (walked === length) {
      walked = 0;
      dir = (dir + 1) % 4;
      segments += 1;
      if (segments % 2 === 0) length += 1;
    }
  }
  return cells;
}

/** Odd rows move half a slot sideways, so things do not line up along the view diagonal and hide each other. */
export const STAGGER = SLOT / 2;

function districtSize(projectCount: number): { cols: number; width: number; depth: number } {
  if (projectCount === 0) return { cols: 1, width: EMPTY_SIZE, depth: EMPTY_SIZE };
  const cols = Math.max(1, Math.ceil(Math.sqrt(projectCount)));
  const rows = Math.max(1, Math.ceil(projectCount / cols));
  return { cols, width: cols * SLOT + (rows > 1 ? STAGGER : 0) + DISTRICT_PADDING * 2, depth: rows * SLOT + DISTRICT_PADDING * 2 };
}

export function computeLayout(groups: LayoutGroup[], projects: LayoutProject[]): WorldLayout {
  const known = new Set(groups.map((g) => g.id));
  const colorOf = new Map(groups.map((g, i) => [g.id, i]));
  const ordered = [...groups].sort(byId);
  const members = new Map<string, string[]>();
  for (const g of ordered) members.set(g.id, []);
  // Taller towers first: they take the back of the view (the low x and z corner), so they do not hide short ones.
  const taller = (a: LayoutProject, b: LayoutProject) => (b.level ?? 0) - (a.level ?? 0) || byId(a, b);
  for (const p of [...projects].sort(taller)) if (known.has(p.group)) members.get(p.group)?.push(p.id);

  const sizes = ordered.map((g) => districtSize(members.get(g.id)?.length ?? 0));
  const longest = Math.max(0, ...sizes.map((s) => Math.max(s.width, s.depth)));
  const cell = Math.ceil((longest + DISTRICT_GAP) / SLOT) * SLOT;
  const cells = spiralCells(ordered.length);

  const districts: District[] = [];
  const slots: Slot[] = [];
  ordered.forEach((g, i) => {
    const size = sizes[i];
    const at = cells[i];
    if (!size || !at) return;
    const ids = members.get(g.id) ?? [];
    const district: District = {
      id: g.id,
      name: g.name,
      level: g.level,
      colorIndex: colorOf.get(g.id) ?? i,
      x: at[0] * cell,
      z: at[1] * cell,
      width: size.width,
      depth: size.depth,
      projectIds: ids,
      empty: ids.length === 0,
    };
    districts.push(district);
    ids.forEach((projectId, j) => {
      const col = j % size.cols;
      const row = Math.floor(j / size.cols);
      slots.push({
        projectId,
        groupId: g.id,
        x: district.x - size.width / 2 + DISTRICT_PADDING + (col + 0.5) * SLOT + (row % 2 === 1 ? STAGGER : 0),
        z: district.z - size.depth / 2 + DISTRICT_PADDING + (row + 0.5) * SLOT,
      });
    });
  });

  return { districts, slots, roads: roadsBetween(districts, cells), ...bounds(districts) };
}

function roadsBetween(districts: District[], cells: Array<[number, number]>): Road[] {
  const roads: Road[] = [];
  districts.forEach((a, i) => {
    districts.forEach((b, j) => {
      if (j <= i) return;
      const ca = cells[i];
      const cb = cells[j];
      if (!ca || !cb || Math.abs(ca[0] - cb[0]) + Math.abs(ca[1] - cb[1]) !== 1) return;
      const alongX = ca[1] === cb[1];
      const sign = alongX ? Math.sign(cb[0] - ca[0]) : Math.sign(cb[1] - ca[1]);
      const reach = (d: District) => (alongX ? d.width : d.depth) / 2;
      const start = { x: a.x + (alongX ? sign * reach(a) : 0), z: a.z + (alongX ? 0 : sign * reach(a)) };
      const end = { x: b.x - (alongX ? sign * reach(b) : 0), z: b.z - (alongX ? 0 : sign * reach(b)) };
      roads.push({ from: a.id, to: b.id, points: [start, end] });
    });
  });
  return roads;
}

function bounds(districts: District[]): { center: Point; radius: number } {
  if (districts.length === 0) return { center: { x: 0, z: 0 }, radius: SLOT };
  const xs = districts.flatMap((d) => [d.x - d.width / 2, d.x + d.width / 2]);
  const zs = districts.flatMap((d) => [d.z - d.depth / 2, d.z + d.depth / 2]);
  const [minX, maxX, minZ, maxZ] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  return { center: { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2 }, radius: Math.max(maxX - minX, maxZ - minZ) / 2 };
}
