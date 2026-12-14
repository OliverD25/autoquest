import { BufferGeometry, Color, LineBasicMaterial, LineDashedMaterial, MeshBasicMaterial, MeshStandardMaterial } from "three";
import { themeColor } from "../../theme.js";

const basics = new Map<string, MeshBasicMaterial>();
const lines = new Map<string, LineBasicMaterial>();
const dashes = new Map<string, LineDashedMaterial>();
const standards = new Map<string, MeshStandardMaterial>();

export function sceneColor(variable: string): string {
  return themeColor(variable);
}

export function basicMaterial(colour: string): MeshBasicMaterial {
  let m = basics.get(colour);
  if (!m) basics.set(colour, (m = new MeshBasicMaterial({ color: new Color(colour) })));
  return m;
}

export function lineMaterial(colour: string, opacity = 1): LineBasicMaterial {
  const key = `${colour}|${opacity}`;
  let m = lines.get(key);
  if (!m) lines.set(key, (m = new LineBasicMaterial({ color: new Color(colour), transparent: opacity < 1, opacity })));
  return m;
}

export function dashedMaterial(colour: string): LineDashedMaterial {
  let m = dashes.get(colour);
  if (!m) dashes.set(colour, (m = new LineDashedMaterial({ color: new Color(colour), dashSize: 0.2, gapSize: 0.14, transparent: true })));
  return m;
}

export function solidMaterial(colour: string, emissive = "", emissiveIntensity = 0): MeshStandardMaterial {
  const key = `${colour}|${emissive}|${emissiveIntensity}`;
  let m = standards.get(key);
  if (!m) {
    m = new MeshStandardMaterial({ color: new Color(colour), roughness: 0.85, metalness: 0.1 });
    if (emissive) {
      m.emissive = new Color(emissive);
      m.emissiveIntensity = emissiveIntensity;
    }
    standards.set(key, m);
  }
  return m;
}

export function shareGeometry<T extends BufferGeometry>(geometry: T): T {
  geometry.userData.shared = true;
  return geometry;
}

/** A colour between two theme colours, as a hex text, so parts can be tinted without a colour literal. */
export function tint(base: string, over: string, amount: number): string {
  return `#${new Color(base).lerp(new Color(over), amount).getHexString()}`;
}
