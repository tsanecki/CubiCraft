import { Quaternion, Vector3 } from 'three';
import { cabinetMeasures } from './project-data.mjs';
import { plinthError, maxPlinthSegment } from './scene-object-data.mjs';

const EPS = 1e-7;
const alignment = 0.1; // 1 mm for aligned faces and cabinet bases
const directionTolerance = 1e-4;
const neighborGap = 5; // Default spacing when cabinets are inserted side by side
const localAxes = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];

function axesOf({ rotation }) {
  const q = new Quaternion(rotation.x, rotation.y, rotation.z, rotation.w).normalize();
  return localAxes.map(axis => axis.clone().applyQuaternion(q));
}

function originOf({ position }) {
  return new Vector3(position.x, position.y, position.z);
}

function plinthBox(data) {
  const axes = axesOf(data);
  const { length, height, depth } = data.dimensions;
  return { axes, half: [length / 2, height / 2, depth / 2],
    center: originOf(data).addScaledVector(axes[1], height / 2) };
}

function plinthObstacles(data) {
  if (!data.removedParts?.length) return [plinthBox(data)];
  const removed = new Set(data.removedParts);
  const box = plinthBox(data);
  let start = -box.half[0];
  return data.segments.flatMap((length, index) => {
    const offset = start + length / 2;
    start += length;
    if (removed.has('segments/' + index)) return [];
    return [{ axes: box.axes, half: [length / 2, box.half[1], box.half[2]],
      center: box.center.clone().addScaledVector(box.axes[0], offset) }];
  });
}

function floorSideObstacles(cabinet) {
  const { floorSides, legHeight, dimensions: { width }, removedParts } = cabinet;
  if (legHeight <= 0 || (!floorSides?.left && !floorSides?.right) || removedParts?.includes('body')) return [];

  const axes = axesOf(cabinet);
  const { rear, frontZ, leftThickness, rightThickness } = cabinetMeasures(cabinet);
  const base = originOf(cabinet)
    .addScaledVector(axes[1], legHeight / 2)
    .addScaledVector(axes[2], (rear + frontZ) / 2);
  return [
    { side: 'left', thickness: leftThickness, direction: -1 },
    { side: 'right', thickness: rightThickness, direction: 1 }
  ].filter(({ side }) => floorSides[side] && !removedParts?.includes('body/' + side))
    .map(({ thickness, direction }) => ({
      axes,
      half: [thickness / 2, legHeight / 2, (frontZ - rear) / 2],
      center: base.clone().addScaledVector(axes[0], direction * (width - thickness) / 2)
    }));
}

// Find the forbidden interval along the new board using the separating axes
// of both boxes. A zero-length cross section represents the new board's sweep.
function intersectionInterval(section, obstacle) {
  const planes = [...section.axes, ...obstacle.axes];
  for (const a of section.axes) {
    for (const b of obstacle.axes) {
      const normal = new Vector3().crossVectors(a, b);
      if (normal.lengthSq() > EPS * EPS) planes.push(normal.normalize());
    }
  }
  const delta = obstacle.center.clone().sub(section.center);
  let start = -Infinity, end = Infinity;
  for (const axis of planes) {
    const radius = [section, obstacle].reduce((sum, box) =>
      sum + box.half.reduce((total, size, i) => total + size * Math.abs(axis.dot(box.axes[i])), 0), 0);
    const separation = axis.dot(delta);
    const rate = axis.dot(section.axes[0]);
    if (Math.abs(rate) <= EPS) {
      if (Math.abs(separation) >= radius - EPS) return null;
      continue;
    }
    const a = (separation - radius) / rate;
    const b = (separation + radius) / rate;
    start = Math.max(start, Math.min(a, b));
    end = Math.min(end, Math.max(a, b));
    if (end - start <= EPS) return null;
  }
  return { start, end };
}

function segmentLengths(left, right, seams) {
  const lengths = [];
  let start = left, last = left;
  for (const edge of [...seams.filter(seam => seam > left + EPS && seam < right - EPS), right]) {
    if (edge - start > maxPlinthSegment + EPS) {
      if (last - start <= EPS || edge - last > maxPlinthSegment + EPS) return null;
      lengths.push(Math.min(last - start, maxPlinthSegment));
      start = last;
    }
    last = edge;
  }
  lengths.push(Math.min(right - start, maxPlinthSegment));
  return lengths;
}

function freeSpan(left, right, initial, collisions) {
  let best;
  function consider(start, end) {
    const supported = Math.min(end, initial.right) - Math.max(start, initial.left);
    if (supported <= EPS) return;
    const centered = start <= 0 && end >= 0;
    if (!best || (centered && !best.centered) || (centered === best.centered && supported > best.supported)) {
      best = { start, end, centered, supported };
    }
  }
  let start = left;
  for (const collision of collisions.sort((a, b) => a.start - b.start)) {
    if (collision.start >= right) break;
    if (collision.start > start) consider(start, collision.start);
    start = Math.max(start, collision.end);
  }
  consider(start, right);
  return best;
}

export function planPlinth(seed, cabinets, plinths, { height, setback, limitLabel = '2800 mm' }) {
  const axes = axesOf(seed);
  const [along, up, forward] = axes;
  const thickness = seed.boardThickness;
  if (up.distanceTo(localAxes[1]) > directionTolerance) return { error: 'Wybierz szafkę ustawioną pionowo.' };
  if (!Number.isFinite(height) || height <= 0 || height > seed.legHeight + EPS) {
    return { error: 'Szerokość cokołu musi być dodatnia i mieścić się pod szafką.' };
  }
  if (!Number.isFinite(setback) || setback < 0 || setback + thickness > seed.dimensions.depth + EPS) {
    return { error: 'Głębokość montażu musi mieścić płytę cokołu pod szafką.' };
  }

  const origin = originOf(seed);
  const front = seed.dimensions.depth / 2;
  const middleZ = front - setback - thickness / 2;
  const obstacles = plinths.flatMap(plinthObstacles);
  const section = {
    axes, half: [0, height / 2, thickness / 2],
    center: origin.clone().addScaledVector(up, height / 2).addScaledVector(forward, middleZ)
  };

  function rowCabinet(cabinet) {
    const cabinetAxes = axesOf(cabinet);
    if (cabinetAxes[0].distanceTo(along) > directionTolerance
      || cabinetAxes[1].distanceTo(up) > directionTolerance) return;
    const center = originOf(cabinet);
    const relative = center.clone().sub(origin);
    const { width, depth } = cabinet.dimensions;
    if (Math.abs(relative.dot(up)) > alignment
      || Math.abs(relative.dot(forward) + depth / 2 - front) > alignment) return;
    const x = relative.dot(along);
    const span = { left: x - width / 2, right: x + width / 2 };
    const underCabinet = {
      axes, half: [0, cabinet.legHeight / 2, depth / 2],
      center: center.addScaledVector(up, cabinet.legHeight / 2)
    };
    const occupied = obstacles.some(obstacle => {
      if (Math.abs(obstacle.axes[0].dot(along)) < 1 - EPS) return false;
      const interval = intersectionInterval(underCabinet, obstacle);
      return interval && interval.end > -width / 2 + EPS && interval.start < width / 2 - EPS;
    });
    return { ...span, occupied,
      fits: height <= cabinet.legHeight + EPS && setback + thickness <= depth + EPS };
  }

  const initial = rowCabinet(seed);
  if (initial.occupied) return { error: 'Pod wybraną szafką jest już cokół.' };
  const row = cabinets.filter(cabinet => cabinet !== seed).map(rowCabinet).filter(Boolean);
  const seams = [];
  const used = new Set();

  function extend(end, direction) {
    const near = direction === 1 ? 'left' : 'right';
    const far = direction === 1 ? 'right' : 'left';
    let edge = end;
    while (true) {
      let next;
      let nearest = Infinity;
      for (const cabinet of row) {
        const gap = (cabinet[near] - edge) * direction;
        if (used.has(cabinet) || gap < -alignment || gap > neighborGap + EPS
          || (cabinet[far] - edge) * direction <= EPS || gap >= nearest) continue;
        next = cabinet;
        nearest = gap;
      }
      if (!next?.fits || next.occupied) break;
      seams.push((edge + next[near]) / 2);
      used.add(next);
      edge = next[far];
    }
    return edge;
  }

  const leftEdge = extend(initial.left, -1), rightEdge = extend(initial.right, 1);
  const sides = [...new Set([seed, ...cabinets])].flatMap(floorSideObstacles);
  const collisions = [...obstacles, ...sides].map(obstacle => intersectionInterval(section, obstacle)).filter(Boolean);
  const span = freeSpan(leftEdge, rightEdge, initial, collisions);
  if (!span) return { error: 'Brak miejsca na cokół pod wybraną szafką.' };
  const { start: left, end: right } = span;
  const segments = segmentLengths(left, right, seams.sort((a, b) => a - b));
  if (!segments) return { error: 'Nie ma styku szafek, który pozwala podzielić cokół na odcinki do ' + limitLabel + '.' };

  const position = origin.addScaledVector(along, (left + right) / 2).addScaledVector(forward, middleZ);
  const data = {
    type: 'plinth', dimensions: { length: segments.reduce((sum, length) => sum + length, 0), height, depth: thickness },
    segments, position: { x: position.x, y: seed.position.y, z: position.z },
    rotation: { ...seed.rotation }, hiddenParts: [], edgeBanding: {}
  };
  const error = plinthError(data);
  return error ? { error } : { data };
}
