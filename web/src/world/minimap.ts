import { themeColor } from "../theme.js";
import type { Bounds, Ground } from "./camera-math.js";

/** How world units map to overview pixels: px = (x - x0) * scale + left, with north (low z) at the top. */
export type MapFit = { x0: number; z0: number; scale: number; left: number; top: number };
export type MapPoint = { x: number; y: number };
export type OverviewPlate = Bounds & { colour: string };
export type Overview = { bounds: Bounds; plates: OverviewPlate[]; buildings: Ground[]; frame: Ground[] };

/** The largest scale that fits the bounds in the box with a padding, centred. */
export function fitMap(bounds: Bounds, width: number, height: number, pad = 6): MapFit {
  const w = Math.max(1e-6, bounds.x1 - bounds.x0);
  const h = Math.max(1e-6, bounds.z1 - bounds.z0);
  const scale = Math.max(1e-6, Math.min((width - 2 * pad) / w, (height - 2 * pad) / h));
  return { x0: bounds.x0, z0: bounds.z0, scale, left: (width - w * scale) / 2, top: (height - h * scale) / 2 };
}

export function toMap(fit: MapFit, p: Ground): MapPoint {
  return { x: (p.x - fit.x0) * fit.scale + fit.left, y: (p.z - fit.z0) * fit.scale + fit.top };
}

export function toWorld(fit: MapFit, m: MapPoint): Ground {
  return { x: (m.x - fit.left) / fit.scale + fit.x0, z: (m.y - fit.top) / fit.scale + fit.z0 };
}

/**
 * A small overview of the whole world in a corner of the stage: the plates, the things, and a frame for the part of the ground
 * the camera sees. A click or a drag on it moves the view centre there.
 */
export class Minimap {
  readonly element: HTMLCanvasElement;
  private fit: MapFit | null = null;
  private dragging = false;
  private last: Overview | null = null;

  constructor(private readonly onJump: (to: Ground) => void) {
    const canvas = document.createElement("canvas");
    canvas.className = "world-minimap";
    canvas.setAttribute("aria-label", "Overview map");
    canvas.setAttribute("role", "img");
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointermove", this.onMove);
    canvas.addEventListener("pointerup", this.onUp);
    canvas.addEventListener("pointercancel", this.onUp);
    canvas.addEventListener("contextmenu", (event) => event.preventDefault());
    this.element = canvas;
  }

  /** False when the overview is hidden (on Main, or on a narrow screen), so nothing is drawn. */
  get shown(): boolean {
    return this.element.offsetWidth > 0;
  }

  draw(view: Overview): void {
    this.last = view;
    const canvas = this.element;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === 0 || h === 0) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const fit = (this.fit = fitMap(view.bounds, w, h));
    for (const plate of view.plates) {
      const a = toMap(fit, { x: plate.x0, z: plate.z0 });
      const b = toMap(fit, { x: plate.x1, z: plate.z1 });
      ctx.strokeStyle = plate.colour;
      ctx.lineWidth = 1;
      ctx.strokeRect(a.x + 0.5, a.y + 0.5, b.x - a.x, b.y - a.y);
    }
    ctx.fillStyle = themeColor("--text");
    for (const b of view.buildings) {
      const m = toMap(fit, b);
      ctx.beginPath();
      ctx.arc(m.x, m.y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    if (view.frame.length >= 3) {
      ctx.strokeStyle = themeColor("--accent");
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      view.frame.forEach((g, i) => {
        const m = toMap(fit, g);
        if (i === 0) ctx.moveTo(m.x, m.y);
        else ctx.lineTo(m.x, m.y);
      });
      ctx.closePath();
      ctx.stroke();
    }
  }

  /** Draws the last view again, for example after the overview was shown again. */
  redraw(): void {
    if (this.last) this.draw(this.last);
  }

  private jump(event: PointerEvent): void {
    if (!this.fit) return;
    const rect = this.element.getBoundingClientRect();
    this.onJump(toWorld(this.fit, { x: event.clientX - rect.left, y: event.clientY - rect.top }));
  }

  private readonly onDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    this.dragging = true;
    this.element.setPointerCapture?.(event.pointerId);
    this.jump(event);
  };

  private readonly onMove = (event: PointerEvent): void => {
    if (this.dragging) this.jump(event);
  };

  private readonly onUp = (event: PointerEvent): void => {
    this.dragging = false;
    if (this.element.hasPointerCapture?.(event.pointerId)) this.element.releasePointerCapture(event.pointerId);
  };
}
