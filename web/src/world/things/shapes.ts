import { BoxGeometry, BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, EdgesGeometry, Group, LineSegments, type Material, Mesh, SphereGeometry } from "three";
import { basicMaterial, dashedMaterial, lineMaterial, shareGeometry, solidMaterial } from "./materials.js";

export type ShapeName = "box" | "pyramid" | "cone" | "cylinder" | "wedge" | "ball";
export type Vec3 = [number, number, number];

const WEDGE_RADIUS = 1 / Math.sqrt(3);

/** Every shape is one unit across with its base on y = 0, so a part is placed and sized by its base. */
const GEOMETRIES: Record<ShapeName, BufferGeometry> = {
  box: new BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
  pyramid: new ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0),
  cone: new ConeGeometry(0.5, 1, 7).translate(0, 0.5, 0),
  cylinder: new CylinderGeometry(0.5, 0.5, 1, 10).translate(0, 0.5, 0),
  // A triangle prism: the base edge sits at x = 0 and the point at x = 1.
  wedge: new CylinderGeometry(WEDGE_RADIUS, WEDGE_RADIUS, 1, 3)
    .rotateY(Math.PI / 2)
    .translate(0.5 * WEDGE_RADIUS, 0.5, 0)
    .scale(1 / (1.5 * WEDGE_RADIUS), 1, 1),
  ball: new SphereGeometry(0.5, 10, 8),
};
const EDGES = new Map<ShapeName, BufferGeometry>();

for (const geometry of Object.values(GEOMETRIES)) shareGeometry(geometry);

function edgesOf(shape: ShapeName): BufferGeometry {
  let edges = EDGES.get(shape);
  if (!edges) EDGES.set(shape, (edges = shareGeometry(new EdgesGeometry(GEOMETRIES[shape]))));
  return edges;
}

/** A filled shape with optional edge lines. `position` is the middle of the base. */
export function part(shape: ShapeName, size: Vec3, position: Vec3, fill: string, edge: string | null): Group {
  const group = new Group();
  group.scale.set(...size);
  group.position.set(...position);
  group.add(new Mesh(GEOMETRIES[shape], solidMaterial(fill)));
  if (edge && shape !== "ball") group.add(new LineSegments(edgesOf(shape), lineMaterial(edge)));
  return group;
}

/** A dashed open box between two heights: the part that is about to be built. */
export function dashedBox(width: number, bottom: number, top: number, position: [number, number], colour: string): LineSegments {
  const half = width / 2;
  const corners: Array<[number, number]> = [[-half, -half], [half, -half], [half, half], [-half, half]];
  const positions: number[] = [];
  corners.forEach(([x, z], i) => {
    const [nx, nz] = corners[(i + 1) % 4] ?? [x, z];
    positions.push(x, bottom, z, nx, bottom, nz, x, top, z, nx, top, nz, x, bottom, z, x, top, z);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  const outline = new LineSegments(geometry, dashedMaterial(colour));
  outline.computeLineDistances();
  outline.position.set(position[0], 0, position[1]);
  return outline;
}

/** A ball with the given material: an unlit one keeps its colour in the dark, so it reads as glowing. */
export function ballMesh(size: number, position: Vec3, material: Material): Mesh {
  const ball = new Mesh(GEOMETRIES.ball, material);
  ball.scale.setScalar(size);
  ball.position.set(...position);
  return ball;
}

/** A shape in one flat colour that light does not change, so it reads as glowing in the dark. A ball is centred on `position`. */
export function glowPart(shape: ShapeName, size: Vec3, position: Vec3, colour: string): Mesh {
  const mesh = new Mesh(GEOMETRIES[shape], basicMaterial(colour));
  mesh.scale.set(...size);
  mesh.position.set(...position);
  return mesh;
}
