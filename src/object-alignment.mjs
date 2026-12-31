import { Matrix4, Quaternion, Vector3 } from 'three';
import { addLengths, fromLengthTicks } from './length-units.mjs';
import { lowestMeshProjection } from './scene-height.mjs';
import { validScenePosition } from './scene-object-data.mjs';

const halfTick = fromLengthTicks(1) / 2;
const directions = {
  left: ['x', -1], right: ['x', 1],
  bottom: ['y', -1], top: ['y', 1],
  back: ['z', -1], front: ['z', 1]
};

// In perspective, the screen edge is the largest signed coordinate divided
// by depth. Zoom and aspect multiply all values by the same positive factor.
function perspectiveEdge(unit, camera, axis, sign) {
  let edge = -Infinity, nearest = Infinity;
  const modelView = new Matrix4();
  const point = new Vector3();
  unit.updateWorldMatrix(true, true);
  unit.traverse(mesh => {
    if (!mesh.isMesh) return;
    const positions = mesh.geometry.getAttribute('position');
    if (!positions) return;
    const index = mesh.geometry.index;
    modelView.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld);
    const count = index?.count ?? positions.count;
    for (let i = 0; i < count; i++) {
      point.fromBufferAttribute(positions, index ? index.getX(i) : i).applyMatrix4(modelView);
      if (-point.z < camera.near) {
        edge = Infinity;
        return;
      }
      nearest = Math.min(nearest, -point.z);
      edge = Math.max(edge, sign * point[axis] / -point.z);
    }
  });
  return { edge, nearest };
}

// Each unit is one selection in click order. Group containers have identity
// transforms, so all members can share a translation in project coordinates.
export function planAlignment(units, direction, reference, camera) {
  const [axis, sign] = directions[direction];
  const rotation = camera.getWorldQuaternion(new Quaternion());
  const outward = new Vector3();
  outward[axis] = sign;
  outward.applyQuaternion(rotation);
  const inward = outward.clone().negate();
  const perspective = camera.isPerspectiveCamera && axis !== 'z';
  const bounds = units.map(({ unit }) => perspective
    ? perspectiveEdge(unit, camera, axis, sign)
    : { edge: -lowestMeshProjection([unit], inward), nearest: 1 });
  const edges = bounds.map(bound => bound.edge);
  if (edges.includes(Infinity)) return { error: 'Oddal kamerę, aby objąć całe zaznaczenie przed wyrównaniem.' };
  const empty = edges.findIndex(edge => !Number.isFinite(edge));
  if (empty >= 0) return { error: 'Brak geometrii do wyrównania w obiekcie „' + units[empty].unit.name + '”.' };

  const target = reference === 'first' ? edges[0] : reference === 'last' ? edges.at(-1) : Math.max(...edges);
  // A perspective screen line defines a plane through the camera. Find the
  // limiting vertex again, since translating can change which one forms the edge.
  let planeOffset = target;
  if (perspective) {
    inward.addScaledVector(new Vector3(0, 0, 1).applyQuaternion(rotation), -target);
    planeOffset = -inward.dot(camera.getWorldPosition(new Vector3()));
  }
  // Each project coordinate can round by half a tick. Project that tolerance
  // onto the alignment plane to avoid nudging the same selection repeatedly.
  const tolerance = halfTick * (Math.abs(inward.x) + Math.abs(inward.y) + Math.abs(inward.z));
  if (reference === 'outer') {
    // Rounding can change which object is outermost. Stop if all edges already
    // share a screen line within their individual half-tick rounding intervals.
    let low = -Infinity, high = Infinity;
    for (const { edge, nearest } of bounds) {
      low = Math.max(low, edge - tolerance / nearest);
      high = Math.min(high, edge + tolerance / nearest);
    }
    if (low < high - 1e-12) return { placements: [] };
  }
  const placements = [];
  for (const [index, { unit, members }] of units.entries()) {
    if (edges[index] === target) continue;
    const delta = perspective ? planeOffset + lowestMeshProjection([unit], inward) : target - edges[index];
    if (Math.abs(delta) <= tolerance + 1e-8) continue;
    const shift = outward.clone().multiplyScalar(delta);
    for (const item of members) {
      const position = item.group.position.clone();
      for (const key of ['x', 'y', 'z']) position[key] = addLengths(position[key], shift[key]);
      if (!validScenePosition(position)) {
        return { error: 'Wyrównanie „' + unit.name + '” wykracza poza zakres położenia w projekcie.' };
      }
      placements.push({ item, position });
    }
  }
  return { placements };
}
