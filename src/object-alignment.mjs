import { Quaternion, Vector3 } from 'three';
import { addLengths, fromLengthTicks } from './length-units.mjs';
import { lowestMeshProjection } from './scene-height.mjs';
import { validScenePosition } from './scene-object-data.mjs';

const directions = {
  left: ['x', -1], right: ['x', 1],
  bottom: ['y', -1], top: ['y', 1],
  back: ['z', -1], front: ['z', 1]
};
const epsilon = 1e-7;
const basis = rotation => [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)]
  .map(axis => axis.applyQuaternion(rotation));

// The view chooses the side. Distances are measured along the actual furniture,
// so zoom, perspective and the distance to the camera cannot move a side plane.
function physicalAxis(units, key, camera) {
  const members = units.flatMap(({ members }) => members);
  const rotation = members[0]?.group.quaternion.clone().normalize() ?? new Quaternion();
  const local = basis(rotation);
  const parallel = members.every(({ group }) => {
    const axes = basis(group.quaternion.clone().normalize());
    return axes.every((axis, i) => Math.abs(axis.dot(local[i])) > 1 - epsilon);
  });
  const axes = parallel ? local : basis(new Quaternion());
  const [right, up, front] = basis(camera.getWorldQuaternion(new Quaternion()));
  // Preserve width and height in oblique views of a row. A side or top
  // elevation exposes the depth instead. Mixed orientations use project axes.
  const row = parallel && Math.abs(axes[0].dot(right)) > epsilon
    && Math.abs(axes[1].dot(up)) > epsilon && Math.abs(axes[2].dot(front)) > epsilon;
  function take(screen) {
    let best = 0;
    for (let i = 1; !row && i < axes.length; i++) {
      if (Math.abs(axes[i].dot(screen)) > Math.abs(axes[best].dot(screen)) + epsilon) best = i;
    }
    const [axis] = axes.splice(best, 1);
    return axis.dot(screen) < 0 ? axis.negate() : axis;
  }
  return { x: take(right), y: take(up), z: take(front) }[key];
}

function tolerance(axis) {
  // At most half a tick of rounding per project coordinate.
  return fromLengthTicks(1) / 2 * (Math.abs(axis.x) + Math.abs(axis.y) + Math.abs(axis.z));
}

function measure(units, axis) {
  const reverse = axis.clone().negate();
  const bounds = [];
  for (const { unit, members } of units) {
    const min = lowestMeshProjection([unit], axis);
    const max = -lowestMeshProjection([unit], reverse);
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      return { error: 'Brak geometrii w obiekcie „' + unit.name + '”.' };
    }
    bounds.push({ unit, members, min, max, centre: (min + max) / 2, size: max - min });
  }
  return { bounds };
}

// Group containers have identity transforms. Validate every member before
// changing the scene and translate all members by the same rounded delta.
function planMoves(bounds, axis, distance) {
  const placements = [];
  for (const [index, bound] of bounds.entries()) {
    const delta = distance(bound, index);
    if (Math.abs(delta) <= tolerance(axis) + epsilon) continue;
    const shift = axis.clone().multiplyScalar(delta);
    for (const item of bound.members) {
      const position = item.group.position.clone();
      for (const key of ['x', 'y', 'z']) position[key] = addLengths(position[key], shift[key]);
      if (!validScenePosition(position)) {
        return { error: 'Położenie „' + bound.unit.name + '” wykracza poza zakres projektu.' };
      }
      placements.push({ item, position });
    }
  }
  return { placements };
}

export function planAlignment(units, direction, reference, camera) {
  const [key, sign] = directions[direction];
  const axis = physicalAxis(units, key, camera).multiplyScalar(sign);
  const { bounds, error } = measure(units, axis);
  if (error) return { error };
  // Projecting in the requested direction makes max the same physical side
  // for every object, including the stationary reference.
  const edges = bounds.map(bound => bound.max);
  const target = reference === 'first' ? edges[0] : reference === 'last' ? edges.at(-1) : Math.max(...edges);
  if (reference === 'outer' && target - Math.min(...edges) < 2 * tolerance(axis) - epsilon) {
    return { placements: [] };
  }
  return planMoves(bounds, axis, bound => target - bound.max);
}

export function planDistribution(units, key, mode, camera) {
  if (units.length < 3) return { error: 'Zaznacz co najmniej trzy obiekty.' };
  const axis = physicalAxis(units, key, camera);
  const { bounds, error } = measure(units, axis);
  if (error) return { error };
  bounds.sort((a, b) => a.centre - b.centre);
  const first = bounds[0], last = bounds.at(-1);
  const inner = bounds.slice(1, -1);
  const intervals = bounds.length - 1;
  if (mode === 'centres') {
    const step = (last.centre - first.centre) / intervals;
    return planMoves(inner, axis, (bound, i) => first.centre + (i + 1) * step - bound.centre);
  }
  const free = last.min - first.max - inner.reduce((sum, bound) => sum + bound.size, 0);
  if (free < -tolerance(axis)) return { error: 'Za mało miejsca na równe odstępy. Rozsuń skrajne obiekty.' };
  const gap = Math.max(0, free) / intervals;
  // Derive every destination from the first edge, without accumulating
  // rounding error when the gap is not a whole number of ticks.
  let edge = first.max;
  return planMoves(inner, axis, (bound, i) => {
    const target = edge + (i + 1) * gap;
    edge += bound.size;
    return target - bound.min;
  });
}
