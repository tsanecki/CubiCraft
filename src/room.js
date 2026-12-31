import * as THREE from 'three';
import { wallCamera } from './view-cameras.mjs';
import { outlineArea, outlineBounds, outlineWall, outlineWallId } from './room-outline.mjs';
import { wallGeometryWithOpenings } from './solid-machining.mjs';
import { createWallOpening, wallOpeningFrame } from './wall-opening-geometry.js';
import { openingNames } from './wall-openings.mjs';
import { disposeSceneObject, sceneNode } from './scene-nodes.js';

const wallColor = 0xc3d2e4;
const selectedWallColor = 0x65aef7;

function extrudedFootprint(points, height) {
  const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)));
  return new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false }).rotateX(-Math.PI / 2);
}

function rectangularRoom({ length, width, height, wallThickness, floorThickness }) {
  const outerLength = length + 2 * wallThickness;
  const outerWidth = width + 2 * wallThickness;
  const floor = new THREE.BoxGeometry(outerLength, floorThickness, outerWidth).translate(0, -floorThickness / 2, 0);
  const walls = [
    { id: 'north', name: 'Ściana północna', span: outerLength, x: 0, z: -(width + wallThickness) / 2, alongX: true },
    { id: 'east', name: 'Ściana wschodnia', span: width, x: (length + wallThickness) / 2, z: 0, alongX: false },
    { id: 'south', name: 'Ściana południowa', span: outerLength, x: 0, z: (width + wallThickness) / 2, alongX: true },
    { id: 'west', name: 'Ściana zachodnia', span: width, x: -(length + wallThickness) / 2, z: 0, alongX: false }
  ].map(wall => ({
    ...wall,
    inward: new THREE.Vector3(-wall.x, 0, -wall.z).normalize(),
    innerFace: wall.alongX
      ? [[-length / 2, Math.sign(wall.z) * width / 2], [length / 2, Math.sign(wall.z) * width / 2]]
      : [[Math.sign(wall.x) * length / 2, -width / 2], [Math.sign(wall.x) * length / 2, width / 2]],
    footprint: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([dx, dz]) => [
      wall.x + dx * (wall.alongX ? wall.span : wallThickness) / 2,
      wall.z + dz * (wall.alongX ? wallThickness : wall.span) / 2
    ]),
    geometry: () => new THREE.BoxGeometry(wall.alongX ? wall.span : wallThickness, height,
      wall.alongX ? wallThickness : wall.span)
  }));
  return { floor, walls };
}

function polygonRoom({ height, wallThickness, floorThickness }, outline) {
  const { left, right, top, bottom } = outlineBounds(outline);
  const centerX = (left + right) / 2, centerZ = (top + bottom) / 2;
  const points = outline.map(([x, z]) => [x - centerX, z - centerZ]);
  const winding = Math.sign(outlineArea(points));
  const edges = points.map((_, index) => {
    const [a, b] = outlineWall(points, index);
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const span = Math.hypot(dx, dz);
    return { a, b, span, dx, dz, outward: [winding * dz / span, -winding * dx / span] };
  });
  const shifted = (point, normal) => point.map((value, i) => value + normal[i] * wallThickness);
  return {
    floor: extrudedFootprint(points, floorThickness).translate(0, -floorThickness, 0),
    walls: edges.map(({ a, b, span, dx, dz, outward }, i) => {
      const next = edges[(i + 1) % edges.length];
      // Rectangles overlap on inside corners. A bevel closes the gap on outside corners.
      const convex = winding * (dx * next.dz - dz * next.dx) > 1e-7;
      const shape = [a, b, ...(convex ? [shifted(b, next.outward)] : []), shifted(b, outward), shifted(a, outward)];
      const x = (a[0] + b[0] + wallThickness * outward[0]) / 2;
      const z = (a[1] + b[1] + wallThickness * outward[1]) / 2;
      return {
        id: outlineWallId(i), name: 'Ściana ' + (i + 1), span, x, z, innerFace: [a, b],
        inward: new THREE.Vector3(-outward[0], 0, -outward[1]),
        footprint: shape, geometry: () => extrudedFootprint(shape, height).translate(-x, -height / 2, -z)
      };
    })
  };
}

export function createRoom(dimensions, hiddenWalls = [], outline, wallOpenings = []) {
  const data = outline ? polygonRoom(dimensions, outline) : rectangularRoom(dimensions);
  const group = sceneNode(new THREE.Group(), 'root');
  group.name = 'Pomieszczenie';

  const floor = new THREE.Mesh(data.floor, new THREE.MeshStandardMaterial({ color: 0xa58469, roughness: 0.9 }));
  floor.name = 'Podłoga';
  group.add(sceneNode(floor, 'floor', { section: 'room' }));

  const walls = data.walls.map(({ id, name, span, x, z, footprint, geometry: uncut, inward, innerFace }) => {
    const frame = wallOpeningFrame(innerFace, inward);
    const entries = wallOpenings.filter(entry => entry.wallId === id);
    const geometry = entries.length
      ? wallGeometryWithOpenings(footprint, dimensions.height, dimensions.wallThickness, { x, z }, frame, entries)
      : uncut();
    const material = new THREE.MeshStandardMaterial({
      color: wallColor, roughness: 0.5, transparent: true, opacity: 0.5, depthWrite: false
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(x, dimensions.height / 2, z);
    mesh.visible = !hiddenWalls.includes(id);

    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(geometry),
      new THREE.LineBasicMaterial({ color: 0x94a9c5, transparent: true, opacity: 0.55 })
    );
    mesh.add(edges);
    group.add(sceneNode(mesh, 'walls/' + id, { wallId: id, wallAlong: [-inward.z, inward.x] }));
    const counts = {};
    for (const entry of entries) {
      counts[entry.type] = (counts[entry.type] ?? 0) + 1;
      const label = openingNames[entry.type] + ' ' + counts[entry.type];
      mesh.add(createWallOpening(entry, frame, mesh.position, dimensions.wallThickness, label));
    }
    return { id, name, span, mesh, inward, innerFace, frame, camera: wallCamera(mesh, inward) };
  });

  return { dimensions, outline, group, walls, wallOpenings };
}

export function highlightWall(wall, selected) {
  wall.mesh.material.color.setHex(selected ? selectedWallColor : wallColor);
}

export function disposeRoom(room) {
  disposeSceneObject(room);
}
