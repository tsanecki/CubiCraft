import * as THREE from 'three';

const vertices = new WeakMap();
function corners(geometry) {
  if (!vertices.has(geometry)) {
    const edges = new THREE.EdgesGeometry(geometry, 20);
    const points = new Map();
    const attribute = edges.attributes.position;
    for (let i = 0; i < attribute.count; i++) {
      const p = new THREE.Vector3().fromBufferAttribute(attribute, i);
      points.set(p.toArray().join(','), p);
    }
    edges.dispose();
    vertices.set(geometry, [...points.values()]);
  }
  return vertices.get(geometry);
}

export function projectPoint(point, camera, width, height) {
  const p = point.clone().project(camera);
  if (p.z < -1 || p.z > 1 || !Number.isFinite(p.z)) return null;
  return { x: (1 + p.x) * width / 2, y: (1 - p.y) * height / 2, depth: p.z };
}

// Pick in CSS pixels. A plan measures in the plane of the first point, so
// picking two boards at different depths does not add depth to an elevation.
export function pickDimension(view, meshes, cursor, start, snap = true) {
  const { camera, canvas, controls } = view;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  camera.updateMatrixWorld(true);
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera({ x: cursor.x * 2 / w - 1, y: 1 - cursor.y * 2 / h }, camera);
  let point;
  if (snap) {
    const candidates = [];
    for (const mesh of meshes) {
      for (const local of corners(mesh.geometry)) {
        const world = local.clone().applyMatrix4(mesh.matrixWorld);
        const p = projectPoint(world, camera, w, h);
        if (!p || p.x < 0 || p.y < 0 || p.x > w || p.y > h) continue;
        const distance = Math.hypot(p.x - cursor.x, p.y - cursor.y);
        if (distance <= 12) candidates.push({ world, p, distance });
      }
    }
    candidates.sort((a, b) => Math.abs(a.distance - b.distance) < 1e-6
      ? a.p.depth - b.p.depth : a.distance - b.distance);
    const probe = new THREE.Raycaster();
    for (const { world, p } of candidates) {
      // Only dashed elevations intentionally expose occluded edges.
      if (view.detail !== 'dashed') {
        probe.setFromCamera({ x: p.x * 2 / w - 1, y: 1 - p.y * 2 / h }, camera);
        probe.far = probe.ray.origin.distanceTo(world) - 0.001;
        const blocked = probe.intersectObjects(meshes, false).some(({ object }) =>
          !object.userData.sceneNode?.wallId || view.type === 'plan' || view.detail === 'photo');
        if (blocked) continue;
      }
      point = world;
      break;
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

// A signed offset in scene units follows zoom and resize. In perspective,
// use the scale at the midpoint so the projected guides remain parallel.
export function dimensionProjection(view, item) {
  const { camera, canvas } = view;
  camera.updateMatrixWorld(true);
  const a = new THREE.Vector3().fromArray(item.a);
  const b = new THREE.Vector3().fromArray(item.b);
  const project = p => projectPoint(p, camera, canvas.clientWidth, canvas.clientHeight);
  const first = project(a), last = project(b);
  if (!first || !last || Math.hypot(last.x - first.x, last.y - first.y) < 0.5) return null;
  const depth = camera.isPerspectiveCamera
    ? -a.lerp(b, 0.5).applyMatrix4(camera.matrixWorldInverse).z : 1;
  const scale = canvas.clientHeight * camera.projectionMatrix.elements[5] / (2 * depth);
  return { first, last, scale };
}

export function offsetAt({first, last, scale}, cursor) {
  const dx = last.x - first.x, dy = last.y - first.y;
  const pixels = ((cursor.y - first.y) * dx - (cursor.x - first.x) * dy) / Math.hypot(dx, dy);
  return Math.abs(pixels) < 4 ? 0 : THREE.MathUtils.clamp(pixels / scale, -100000, 100000);
}
