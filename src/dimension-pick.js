import * as THREE from 'three';
import { angleRadians, dimensionEnd } from './dimension-data.mjs';

const outlines = new WeakMap();
const planOutlines = new WeakMap();

export function outline(geometry, plan = false) {
  const cache = plan ? planOutlines : outlines;
  if (!cache.has(geometry)) {
    const edges = new THREE.EdgesGeometry(geometry, plan ? 1 : 20);
    const indices = new Map();
    const points = [];
    const pairs = [];
    const attribute = edges.attributes.position;
    for (let i = 0; i < attribute.count; i++) {
      const point = new THREE.Vector3().fromBufferAttribute(attribute, i);
      const key = point.toArray().join(',');
      if (!indices.has(key)) {
        indices.set(key, points.length);
        points.push(point);
      }
      pairs.push(indices.get(key));
    }
    edges.dispose();
    cache.set(geometry, { points, pairs });
  }
  return cache.get(geometry);
}

export function projectPoint(point, camera, width, height) {
  const p = point.clone().project(camera);
  if (p.z < -1 || p.z > 1 || !Number.isFinite(p.z)) return null;
  return { x: (1 + p.x) * width / 2, y: (1 - p.y) * height / 2, depth: p.z };
}

// Pick in CSS pixels. A plan measures in the plane of the first point, so
// picking two boards at different depths does not add depth to an elevation.
export function pickDimension(view, meshes, cursor, start, snap = true, lines = [], snapEdges = !start) {
  const { camera, canvas, controls } = view;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  camera.updateMatrixWorld(true);
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera({ x: cursor.x * 2 / w - 1, y: 1 - cursor.y * 2 / h }, camera);
  let point;
  if (snap) {
    const probe = new THREE.Raycaster();
    const ndc = p => ({ x: p.x * 2 / w - 1, y: 1 - p.y * 2 / h });
    const project = world => projectPoint(world, camera, w, h);
    const visible = ({ world, p }) => {
      if (view.detail === 'dashed') return true;
      probe.setFromCamera(ndc(p), camera);
      probe.far = probe.ray.origin.distanceTo(world) - 0.001;
      return !probe.intersectObjects(meshes, false).some(({ object }) =>
        !object.userData.sceneNode?.wallId || view.type === 'plan' || view.detail === 'photo');
    };
    const nearest = candidates => candidates.sort((a, b) => Math.abs(a.distance - b.distance) < 1e-6
      ? a.p.depth - b.p.depth : a.distance - b.distance).find(visible);
    const candidates = [], runnerCenters = [];
    for (const mesh of meshes) {
      for (const local of mesh.userData.board?.runnerCenters ?? []) {
        const world = new THREE.Vector3().fromArray(local).applyMatrix4(mesh.matrixWorld);
        const p = project(world);
        if (!p || p.x < 0 || p.y < 0 || p.x > w || p.y > h) continue;
        const distance = Math.hypot(p.x - cursor.x, p.y - cursor.y);
        if (distance <= 6) runnerCenters.push({ world, p, distance });
      }
      for (const local of outline(mesh.geometry).points) {
        const world = local.clone().applyMatrix4(mesh.matrixWorld);
        const p = project(world);
        if (!p || p.x < 0 || p.y < 0 || p.x > w || p.y > h) continue;
        const distance = Math.hypot(p.x - cursor.x, p.y - cursor.y);
        if (distance <= 12) candidates.push({ world, p, distance });
      }
    }
    point = nearest(runnerCenters)?.world ?? nearest(candidates)?.world;
    if (!point && snapEdges) {
      const edges = [];
      function consider(a, b) {
        if (!a.p || !b.p) return;
        const dx = b.p.x - a.p.x, dy = b.p.y - a.p.y;
        const lengthSq = dx * dx + dy * dy;
        if (lengthSq < 0.25 || a.world.distanceToSquared(b.world) < 1e-6) return;
        const t = THREE.MathUtils.clamp(((cursor.x - a.p.x) * dx + (cursor.y - a.p.y) * dy) / lengthSq, 0, 1);
        const p = { x: a.p.x + t * dx, y: a.p.y + t * dy, depth: THREE.MathUtils.lerp(a.p.depth, b.p.depth, t) };
        const distance = Math.hypot(p.x - cursor.x, p.y - cursor.y);
        if (distance > 8) return;
        // The corresponding 3D point is perspective-correct even on receding edges.
        const { x, y } = ndc(p);
        edges.push({ world: new THREE.Vector3(x, y, p.depth).unproject(camera), p, distance, edge: [a.world, b.world] });
      }
      function projected(local, object) {
        const world = local.clone().applyMatrix4(object.matrixWorld);
        return { world, p: project(world) };
      }
      for (const mesh of meshes) {
        const { points, pairs } = outline(mesh.geometry, view.type === 'plan');
        const screen = points.map(point => projected(point, mesh));
        for (let i = 0; i < pairs.length; i += 2) consider(screen[pairs[i]], screen[pairs[i + 1]]);
      }
      for (const line of lines) {
        const positions = line.geometry.getAttribute('position');
        if (!positions) continue;
        const index = line.geometry.index;
        const count = index?.count ?? positions.count;
        const vertex = i => projected(new THREE.Vector3().fromBufferAttribute(positions, index ? index.getX(i) : i), line);
        const step = line.isLineSegments ? 2 : 1;
        for (let i = 0; i + 1 < count; i += step) consider(vertex(i), vertex(i + 1));
        if (line.isLineLoop && count > 2) consider(vertex(count - 1), vertex(0));
      }
      const edge = nearest(edges);
      if (edge && !start) return { point: edge.world, snapped: true, edge: edge.edge };
      if (edge) point = edge.world;
    }
  }
  const snapped = Boolean(point);
  const normal = camera.getWorldDirection(new THREE.Vector3());
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, start ?? controls.target);
  if (view.type === 'plan' && start) {
    if (point) plane.projectPoint(point, point);
  } else if (!point) {
    const hits = raycaster.intersectObjects(meshes, false);
    // Look through transparent room walls when a cabinet is behind them.
    const hit = hits.find(h => !h.object.userData.sceneNode?.wallId) ?? hits[0];
    point = hit?.point;
  }
  point ??= raycaster.ray.intersectPlane(plane, new THREE.Vector3());
  return point && { point, snapped };
}

export function dimensionAxis(view, a, b) {
  const { camera, canvas } = view;
  camera.updateMatrixWorld(true);
  const project = point => projectPoint(point, camera, canvas.clientWidth, canvas.clientHeight);
  const first = project(a);
  if (!first) return null;
  const direction = b.clone().sub(a);
  const axes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)];
  if (view.type === 'plan') {
    const orientation = camera.getWorldQuaternion(new THREE.Quaternion());
    for (const axis of axes) axis.applyQuaternion(orientation);
  } else axes.push(new THREE.Vector3(0, 0, 1));
  let best = null;
  let longest = 0;
  for (const axis of axes) {
    const distance = direction.dot(axis);
    if (Math.abs(distance) < 0.001 || Math.abs(distance) <= longest) continue;
    const last = project(a.clone().addScaledVector(axis, distance));
    if (!last || Math.hypot(last.x - first.x, last.y - first.y) < 0.5) continue;
    best = axis.toArray();
    longest = Math.abs(distance);
  }
  return best;
}

// A signed offset in scene units follows zoom and resize. In perspective,
// use the scale at the midpoint so the projected guides remain parallel.
export function dimensionProjection(view, item) {
  const { camera, canvas } = view;
  camera.updateMatrixWorld(true);
  const a = new THREE.Vector3().fromArray(item.a);
  const b = new THREE.Vector3().fromArray(dimensionEnd(item));
  const project = p => projectPoint(p, camera, canvas.clientWidth, canvas.clientHeight);
  const first = project(a), last = project(b);
  if (!first || !last || Math.hypot(last.x - first.x, last.y - first.y) < 0.5) return null;
  const anchor = item.axis ? project(new THREE.Vector3().fromArray(item.b)) : last;
  if (!anchor) return null;
  const depth = camera.isPerspectiveCamera
    ? -a.lerp(b, 0.5).applyMatrix4(camera.matrixWorldInverse).z : 1;
  const scale = canvas.clientHeight * camera.projectionMatrix.elements[5] / (2 * depth);
  return { first, last, scale, anchors: [first, anchor] };
}

export function angleProjection(view, item) {
  const { camera, canvas } = view;
  camera.updateMatrixWorld(true);
  const project = point => projectPoint(point, camera, canvas.clientWidth, canvas.clientHeight);
  const vertex = new THREE.Vector3().fromArray(item.angle.vertex);
  const a = new THREE.Vector3().fromArray(item.a);
  const b = new THREE.Vector3().fromArray(item.b);
  const center = project(vertex), first = project(a), last = project(b);
  if (!center || !first || !last) return null;

  const u = a.sub(vertex), v = b.sub(vertex);
  const lengthA = u.length(), lengthB = v.length();
  const screenLength = point => Math.hypot(point.x - center.x, point.y - center.y);
  const scale = Math.max(screenLength(first) / lengthA, screenLength(last) / lengthB);
  if (!(scale > 0)) return null;
  const radius = THREE.MathUtils.clamp(Math.min(lengthA, lengthB) * 0.45, 18 / scale, 60 / scale);
  u.normalize();
  v.normalize();
  v.addScaledVector(u, -v.dot(u));
  // Collinear arms still define an angle. Face its semicircle toward the view.
  if (v.lengthSq() < 1e-16) {
    v.crossVectors(camera.getWorldDirection(new THREE.Vector3()), u);
    if (v.lengthSq() < 1e-16) v.set(1, 0, 0).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
  }
  v.normalize();
  const radians = angleRadians(item);
  const sweep = item.angle.exterior ? radians - 2 * Math.PI : radians;
  const count = Math.max(2, Math.ceil(Math.abs(sweep) / (Math.PI / 24)));
  const arc = Array.from({ length: count + 1 }, (_, i) => {
    const theta = sweep * i / count;
    return project(vertex.clone().addScaledVector(u, radius * Math.cos(theta)).addScaledVector(v, radius * Math.sin(theta)));
  });
  if (arc.some(point => !point)) return null;
  return {
    center, arc,
    arms: [lengthA < radius ? arc[0] : first, lengthB < radius ? arc.at(-1) : last]
  };
}

export function offsetAt({first, last, scale}, cursor) {
  const dx = last.x - first.x, dy = last.y - first.y;
  const pixels = ((cursor.y - first.y) * dx - (cursor.x - first.x) * dy) / Math.hypot(dx, dy);
  return Math.abs(pixels) < 4 ? 0 : THREE.MathUtils.clamp(pixels / scale, -100000, 100000);
}
