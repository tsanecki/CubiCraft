import { scenePositionLimit } from './scene-object-data.mjs';

const EPS = 1e-7;
const minus = ([x, z], [a, b]) => [x - a, z - b];
const cross = ([x, z], [a, b]) => x * b - z * a;
const dot = ([x, z], [a, b]) => x * a + z * b;
const norm = point => Math.hypot(...point);
const samePoint = (a, b) => norm(minus(a, b)) <= EPS;

export const outlineWallId = index => 'edge' + (index + 1);
export const outlineWall = (outline, index) => [outline[index], outline[(index + 1) % outline.length]];

export function outlineArea(points) {
  return points.reduce((sum, point, index) => sum + cross(point, points[(index + 1) % points.length]), 0) / 2;
}

export function outlineBounds(points) {
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const [x, z] of points) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, z);
    bottom = Math.max(bottom, z);
  }
  return { left, right, top, bottom, length: right - left, width: bottom - top };
}

function validPoint(point) {
  return Array.isArray(point) && point.length === 2
    && Array.from(point).every(value => Number.isFinite(value) && Math.abs(value) <= scenePositionLimit);
}

function backtracks(a, b, c) {
  const from = minus(b, a), to = minus(c, b);
  return Math.abs(cross(from, to)) <= EPS * Math.max(norm(from), norm(to)) && dot(from, to) < 0;
}

// First contact on A–B, including a touch at an endpoint or collinear contact.
function contact(a, b, c, d) {
  const r = minus(b, a), s = minus(d, c), q = minus(c, a);
  const length = norm(r), otherLength = norm(s);
  const determinant = cross(r, s);
  const tolerance = EPS / length;
  if (Math.abs(determinant) <= EPS * Math.max(length, otherLength)) {
    if (Math.abs(cross(q, r)) > EPS * length) return null;
    const t0 = dot(q, r) / dot(r, r), t1 = dot(minus(d, a), r) / dot(r, r);
    const start = Math.max(0, Math.min(t0, t1));
    const end = Math.min(1, Math.max(t0, t1));
    return start <= end + tolerance ? Math.min(1, start) : null;
  }

  const t = cross(q, s) / determinant, u = cross(q, r) / determinant;
  const otherTolerance = EPS / otherLength;
  return t >= -tolerance && t <= 1 + tolerance && u >= -otherTolerance && u <= 1 + otherTolerance
    ? Math.max(0, Math.min(1, t)) : null;
}

export function validRoomOutline(points) {
  if (!Array.isArray(points) || points.length < 3 || !Array.from(points).every(validPoint)) return false;
  if (Math.abs(outlineArea(points)) <= EPS) return false;
  for (let i = 0; i < points.length; i++) {
    const [a, b] = outlineWall(points, i);
    if (samePoint(a, b) || backtracks(a, b, points[(i + 2) % points.length])) return false;
  }
  for (let i = 0; i < points.length; i++) {
    const [a, b] = outlineWall(points, i);
    for (let j = i + 2; j < points.length; j++) {
      if (i === 0 && j === points.length - 1) continue;
      const [c, d] = outlineWall(points, j);
      if (contact(a, b, c, d) !== null) return false;
    }
  }
  return true;
}

export function appendRoomWall(points, end) {
  const start = points.at(-1);
  if (!validPoint(end) || samePoint(start, end)) return { error: 'Wpisz długość ściany mieszczącą się w obszarze projektu.' };
  if (points.length > 1 && backtracks(points.at(-2), start, end)) {
    return { error: 'Nowa ściana nakłada się na ostatnią ścianę. Cofnij ją lub zmień kierunek.' };
  }
  let hit;
  let fraction = Infinity;
  for (let i = 0; i < points.length - 2; i++) {
    const t = contact(start, end, points[i], points[i + 1]);
    if (t !== null && t < fraction) {
      hit = i;
      fraction = t;
    }
  }
  if (hit === undefined) return { points: [...points, end], closed: false };

  const joint = start.map((value, i) => value + fraction * (end[i] - value));
  const tail = points.slice(hit + 1);
  const outline = samePoint(joint, tail[0]) ? tail : [joint, ...tail];
  if (!validRoomOutline(outline)) return { error: 'To połączenie nie tworzy poprawnego obrysu pomieszczenia.' };
  return { points: outline, closed: true, trimmed: hit > 0 || !samePoint(joint, points[0]) };
}

export function closeRoomOutline(points) {
  return validRoomOutline(points)
    ? { points, closed: true }
    : { error: 'Ostatnią ścianę można połączyć z początkiem, jeśli powstanie obrys bez przecinających się ścian.' };
}

// Match surviving walls after editing an outline, keeping their scene assignments.
export function matchOutlineWalls(previous, next) {
  if (!previous || !next) return new Map();
  return new Map(previous.flatMap((_, i) => {
    const [a, b] = outlineWall(previous, i);
    const j = next.findIndex((_, index) => {
      const [c, d] = outlineWall(next, index);
      return (samePoint(a, c) && samePoint(b, d)) || (samePoint(a, d) && samePoint(b, c));
    });
    return j < 0 ? [] : [[outlineWallId(i), outlineWallId(j)]];
  }));
}
