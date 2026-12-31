const subtract = (a, b) => a.map((value, i) => value - b[i]);
const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const interpolate = (a, b, t) => a.map((value, i) => value + t * (b[i] - value));
const clamp = t => Math.max(0, Math.min(1, t));

function closestParameter(point, a, b) {
  const edge = subtract(b, a);
  const lengthSquared = dot(edge, edge);
  return lengthSquared ? clamp(dot(subtract(point, a), edge) / lengthSquared) : 0;
}

function intersectsRange(a, b, point, radius) {
  return point.every((value, i) => value >= Math.min(a[i], b[i]) - radius && value <= Math.max(a[i], b[i]) + radius);
}

function intersection([a, b], [c, d]) {
  const u = subtract(b, a), v = subtract(d, c), delta = subtract(c, a);
  const normal = cross(u, v);
  const lengthSquared = dot(normal, normal);
  if (lengthSquared <= 1e-12 * dot(u, u) * dot(v, v)) return null;
  if (Math.abs(dot(delta, normal)) > 1e-4 * Math.sqrt(lengthSquared)) return null;
  const t = dot(cross(delta, v), normal) / lengthSquared;
  const s = dot(cross(delta, u), normal) / lengthSquared;
  // Shared endpoints are handled by the corner toggle.
  if (t < 0 || t > 1 || s < 0 || s > 1 || (t <= 1e-6 || t >= 1 - 1e-6) && (s <= 1e-6 || s >= 1 - 1e-6)) return null;
  return interpolate(a, b, t);
}

export function nearestSnap(point, corners, edges, tolerance, project, screenPoint, pixels = 14, unproject) {
  const cursor = screenPoint.slice(0, 2);
  let result, bestScore = Infinity;
  function consider(candidate, kind) {
    const distance = Math.hypot(...subtract(point, candidate));
    if (distance > tolerance) return;
    const screen = project(candidate);
    if (!screen) return;
    const screenDistance = Math.hypot(...subtract(cursor, screen));
    if (screenDistance > pixels) return;
    // Give discrete targets a small capture radius within the continuous edge snap.
    const score = screenDistance - (kind === 'intersection' ? 5 : kind === 'corner' ? 3 : 0);
    if (score > bestScore || score === bestScore && distance >= result.distance) return;
    bestScore = score;
    result = { point: candidate, distance, kind };
  }

  for (const corner of corners) consider(corner, 'corner');
  const nearby = [];
  for (const edge of edges) {
    const [a, b] = edge;
    if (!intersectsRange(a, b, point, tolerance)) continue;
    const start = project(a), end = project(b);
    if (start && end && !intersectsRange(start, end, cursor, pixels)) continue;
    if (unproject && start && end && Math.hypot(start[0] - end[0], start[1] - end[1]) > 1e-6) {
      const t = closestParameter(cursor, start.slice(0, 2), end.slice(0, 2));
      consider(unproject(interpolate(start, end, t)), 'edge');
    }
    consider(interpolate(a, b, closestParameter(point, a, b)), 'edge');
    if (start && end && !intersectsRange(start, end, cursor, pixels + 5)) continue;
    for (const other of nearby) {
      const crossing = intersection(edge, other);
      if (crossing) consider(crossing, 'intersection');
    }
    nearby.push(edge);
  }
  return result ?? null;
}
