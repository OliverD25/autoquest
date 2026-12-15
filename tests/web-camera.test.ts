import { describe, expect, it } from "vitest";
import {
  clampGround,
  EDGE_BAND,
  EdgeTimer,
  edgeDirection,
  groundHit,
  groundStep,
  heading,
  isClick,
  keyInput,
  orthoRay,
  panShift,
  turnAround,
  viewBounds,
  viewFrame,
  type OrthoView,
  type V3,
} from "../web/src/world/camera-math.js";
import { fitMap, toMap, toWorld } from "../web/src/world/minimap.js";

const norm = (v: V3): V3 => {
  const l = Math.hypot(v.x, v.y, v.z);
  return { x: v.x / l, y: v.y / l, z: v.z / l };
};
const cross = (a: V3, b: V3): V3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });

/** An orthographic camera at `position` looking at `target`, like the World camera (tilted, turned). */
function view(position: V3, target: V3, halfWidth = 20, halfHeight = 12): OrthoView {
  const forward = norm({ x: target.x - position.x, y: target.y - position.y, z: target.z - position.z });
  const right = norm(cross(forward, { x: 0, y: 1, z: 0 }));
  return { position, forward, right, up: cross(right, forward), halfWidth, halfHeight };
}

const moved = (v: OrthoView, dx: number, dz: number): OrthoView => ({ ...v, position: { x: v.position.x + dx, y: v.position.y, z: v.position.z + dz } });

describe("moving the map: camera math", () => {
  const camera = view({ x: 52, y: 41, z: 31 }, { x: 0, y: 0, z: 0 });

  it("keeps the grabbed ground point under the pointer while dragging", () => {
    const grab = groundHit(orthoRay(camera, { x: 0.3, y: -0.2 }));
    if (!grab) throw new Error("no ground");
    for (const pointer of [{ x: -0.4, y: 0.5 }, { x: 0.9, y: 0.9 }, { x: 0.31, y: -0.2 }]) {
      const under = groundHit(orthoRay(camera, pointer));
      if (!under) throw new Error("no ground");
      const shift = panShift(grab, under);
      const after = groundHit(orthoRay(moved(camera, shift.x, shift.z), pointer));
      expect(after?.x).toBeCloseTo(grab.x, 9);
      expect(after?.z).toBeCloseTo(grab.z, 9);
    }
  });

  it("finds no ground for a ray that runs away from it", () => {
    expect(groundHit({ origin: { x: 0, y: 5, z: 0 }, dir: { x: 0, y: 1, z: 0 } })).toBeNull();
    expect(groundHit({ origin: { x: 0, y: 5, z: 0 }, dir: { x: 1, y: 0, z: 0 } })).toBeNull();
  });

  it("keeps the view centre inside the plates plus a 20% margin", () => {
    const bounds = viewBounds([{ x0: 0, z0: 0, x1: 10, z1: 4 }, { x0: 20, z0: -6, x1: 30, z1: 4 }]);
    expect(bounds).toEqual({ x0: -6, z0: -12, x1: 36, z1: 10 });
    if (!bounds) throw new Error("bounds");
    expect(clampGround({ x: 100, z: -100 }, bounds)).toEqual({ x: 36, z: -12 });
    expect(clampGround({ x: 3, z: 3 }, bounds)).toEqual({ x: 3, z: 3 });
    expect(viewBounds([])).toBeNull();
  });

  it("moves with the keys relative to where the camera looks, not to the world axes", () => {
    const axes = heading(camera.forward, camera.right);
    const w = groundStep(axes, keyInput(["KeyW"]), 2);
    expect(Math.hypot(w.x, w.z)).toBeCloseTo(2);
    expect(w.x).toBeLessThan(0);
    expect(w.z).toBeLessThan(0);
    const d = groundStep(axes, keyInput(["ArrowRight"]), 2);
    expect(d.x * w.x + d.z * w.z).toBeCloseTo(0);
    expect(d.x * axes.right.x + d.z * axes.right.z).toBeCloseTo(2);
    const diagonal = groundStep(axes, keyInput(["KeyW", "KeyD"]), 2);
    expect(Math.hypot(diagonal.x, diagonal.z)).toBeCloseTo(2);
    expect(keyInput(["KeyW", "KeyS", "KeyQ"])).toEqual({ forward: 0, right: 0, turn: 1 });
    expect(keyInput(["KeyA", "ArrowLeft", "KeyE", "Space"])).toEqual({ forward: 0, right: -1, turn: -1 });
    const turned = view({ x: -52, y: 41, z: -31 }, { x: 0, y: 0, z: 0 });
    const w2 = groundStep(heading(turned.forward, turned.right), keyInput(["KeyW"]), 2);
    expect(w2.x).toBeGreaterThan(0);
  });

  it("turns the camera around the view centre at the same height and distance", () => {
    const p = turnAround({ x: 10, y: 7, z: 0 }, { x: 2, y: 0, z: 0 }, Math.PI / 2);
    expect(p.x).toBeCloseTo(2);
    expect(p.y).toBe(7);
    expect(Math.abs(p.z)).toBeCloseTo(8);
  });

  it("scrolls at the edge only after the pointer rested 0.3 s in the band", () => {
    expect(edgeDirection(5, 300, 800, 600)).toEqual({ right: -1, forward: 0 });
    expect(edgeDirection(790, 5, 800, 600)).toEqual({ right: 1, forward: 1 });
    expect(edgeDirection(400, 600 - EDGE_BAND + 1, 800, 600)).toEqual({ right: 0, forward: -1 });
    expect(edgeDirection(400, 300, 800, 600)).toEqual({ right: 0, forward: 0 });
    expect(edgeDirection(-3, 300, 800, 600)).toEqual({ right: 0, forward: 0 });
    const timer = new EdgeTimer();
    const left = { right: -1, forward: 0 };
    expect(timer.update(left, 10)).toBeNull();
    expect(timer.update(left, 10.29)).toBeNull();
    expect(timer.update(left, 10.3)).toEqual(left);
    expect(timer.update({ right: 0, forward: 0 }, 10.4)).toBeNull();
    expect(timer.update(left, 10.5)).toBeNull();
    expect(timer.update(left, 10.81)).toEqual(left);
    timer.reset();
    expect(timer.update(left, 10.9)).toBeNull();
  });

  it("tells a click from a drag at 5 pixels", () => {
    expect(isClick({ x: 100, y: 100 }, { x: 103, y: 104 })).toBe(true);
    expect(isClick({ x: 100, y: 100 }, { x: 106, y: 100 })).toBe(false);
  });
});

describe("overview map math", () => {
  const bounds = { x0: -10, z0: -5, x1: 30, z1: 15 };

  it("maps the world into the box and back", () => {
    const fit = fitMap(bounds, 160, 110, 6);
    const corner = toMap(fit, { x: -10, z: -5 });
    const far = toMap(fit, { x: 30, z: 15 });
    expect(corner.x).toBeCloseTo(6);
    expect(far.x).toBeCloseTo(154);
    expect((corner.y + far.y) / 2).toBeCloseTo(55);
    for (const p of [{ x: 0, z: 0 }, { x: 25, z: -3 }, { x: -10, z: 15 }]) {
      const back = toWorld(fit, toMap(fit, p));
      expect(back.x).toBeCloseTo(p.x);
      expect(back.z).toBeCloseTo(p.z);
    }
  });

  it("draws the view frame where the screen corners meet the ground", () => {
    const top = view({ x: 0, y: 50, z: 0.0001 }, { x: 0, y: 0, z: 0 }, 8, 5);
    const frame = viewFrame(top);
    expect(frame).toHaveLength(4);
    const xs = frame.map((g) => g.x).sort((a, b) => a - b);
    const zs = frame.map((g) => g.z).sort((a, b) => a - b);
    expect(xs[0]).toBeCloseTo(-8, 3);
    expect(xs[3]).toBeCloseTo(8, 3);
    expect(zs[0]).toBeCloseTo(-5, 3);
    expect(zs[3]).toBeCloseTo(5, 3);
    const tilted = viewFrame(camera());
    expect(tilted).toHaveLength(4);
    const centre = groundHit(orthoRay(camera(), { x: 0, y: 0 }));
    const mid = { x: tilted.reduce((s, g) => s + g.x, 0) / 4, z: tilted.reduce((s, g) => s + g.z, 0) / 4 };
    expect(mid.x).toBeCloseTo(centre?.x ?? NaN);
    expect(mid.z).toBeCloseTo(centre?.z ?? NaN);
  });
});

function camera(): OrthoView {
  return view({ x: 52, y: 41, z: 31 }, { x: 0, y: 0, z: 0 });
}
