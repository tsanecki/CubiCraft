import { Box3, Ray, Raycaster, Vector3 } from 'three';
import { outlineBounds, outlineWall } from './room-outline.mjs';
import { lowestMeshProjection } from './scene-height.mjs';
import { visibleInScene } from './scene-nodes.js';

const up = new Vector3(0, 1, 0);
const down = new Vector3(0, -1, 0);
const epsilon = 1e-6;

export function roomSnapSurfaces(roots, room) {
  const parts = [];
  for (const root of roots) {
    if (!visibleInScene(root)) continue;
    root.updateWorldMatrix(true, true);
    root.traverseVisible(mesh => {
      if (!mesh.isMesh || !mesh.geometry.getAttribute('position')?.count) return;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const box = mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
      parts.push({ mesh, box, center: box.getCenter(new Vector3()), halfSize: box.getSize(new Vector3()).multiplyScalar(0.5) });
    });
  }
  if (!parts.length) return null;

  const walls = (room?.walls ?? []).filter(({ mesh }) => visibleInScene(mesh)).map(({ inward, innerFace }) => {
    const [[ax, az], [bx, bz]] = innerFace;
    const start = new Vector3(ax, 0, az);
    const tangent = new Vector3(bx - ax, 0, bz - az);
    const length = tangent.length();
    tangent.divideScalar(length);
    const plane = start.dot(inward);
    const wallParts = parts.map(({ mesh, box, center, halfSize }) => ({
      gap: lowestMeshProjection([mesh], inward) - plane,
      along: center.clone().sub(start).dot(tangent),
      reach: Math.abs(tangent.x) * halfSize.x + Math.abs(tangent.z) * halfSize.z,
      bottom: box.min.y, top: box.max.y
    }));
    return { inward, tangent, length, parts: wallParts };
  });

  return { walls, height: room?.dimensions.height, floorGap: floorContact(parts, room) };
}

function floorContact(parts, room) {
  const floor = room?.group.children.find(object => object.userData.sceneNode?.key === 'floor');
  if (room && (!floor || !visibleInScene(floor))) return () => Infinity;
  const supports = parts.map(({ mesh, box, center }) => ({ box, center, lowest: lowestMeshProjection([mesh], up) }))
    .sort((a, b) => a.lowest - b.lowest);
  if (!floor) return offset => supports[0].lowest + offset.y;

  const floorBounds = new Box3().setFromObject(floor);
  const ray = new Raycaster(undefined, down);
  const edges = [];
  if (room.outline) {
    const { left, right, top, bottom } = outlineBounds(room.outline);
    for (let i = 0; i < room.outline.length; i++) {
      const [[ax, az], [bx, bz]] = outlineWall(room.outline, i);
      const start = new Vector3(ax - (left + right) / 2, 0, az - (top + bottom) / 2);
      const span = new Vector3(bx - ax, 0, bz - az);
      const length = span.length();
      edges.push({ ray: new Ray(start, span.divideScalar(length)), length });
    }
  }

  return offset => {
    for (const { box, center, lowest } of supports) {
      const footprint = box.clone().translate(offset);
      footprint.min.y = -1;
      footprint.max.y = 1;
      if (!floorBounds.intersectsBox(footprint)) continue;
      if (!edges.length) return lowest + offset.y;
      // The footprint is either contained in the floor or crosses its boundary.
      ray.ray.origin.set(center.x + offset.x, 1, center.z + offset.z);
      if (ray.intersectObject(floor, false).length || edges.some(({ ray: edge, length }) => {
        if (footprint.containsPoint(edge.origin)) return true;
        const hit = edge.intersectBox(footprint, new Vector3());
        return hit && hit.distanceToSquared(edge.origin) <= length ** 2;
      })) return lowest + offset.y;
    }
    return Infinity;
  };
}

export function snapToRoom(surfaces, offset, accepts) {
  if (!surfaces) return null;
  const { walls, height, floorGap } = surfaces;
  function floorCorrection(at) {
    const gap = floorGap(at);
    return Number.isFinite(gap) && Math.abs(gap) > epsilon ? new Vector3(0, -gap, 0) : null;
  }
  let wall = null;
  let distance = Infinity;
  for (const { inward, tangent, length, parts } of walls) {
    const alongWall = offset.dot(tangent);
    let gap = Infinity;
    for (const { gap: partGap, along, reach, bottom, top } of parts) {
      if (along + alongWall + reach < 0 || along + alongWall - reach > length
        || bottom + offset.y >= height || top + offset.y <= 0) continue;
      gap = Math.min(gap, partGap);
    }
    const shift = -(gap + offset.dot(inward));
    if (Math.abs(shift) >= distance || Math.abs(shift) <= epsilon) continue;
    const correction = inward.clone().multiplyScalar(shift);
    if (!accepts(correction)) continue;
    distance = Math.abs(shift);
    wall = correction;
  }
  if (wall) {
    const floor = floorCorrection(offset.clone().add(wall));
    const combined = floor && wall.clone().add(floor);
    return combined && accepts(combined) ? combined : wall;
  }
  const floor = floorCorrection(offset);
  return floor && accepts(floor) ? floor : null;
}
