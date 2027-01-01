import { builtInObjects } from './built-in-object.mjs';
import * as THREE from 'three';
import { addLengths, fixedLength } from './length-units.mjs';
import { lowestMeshProjection } from './scene-height.mjs';
import { validScenePosition } from './scene-object-data.mjs';
import { maxExternalProjectBytes } from './external-mesh-data.mjs';
import { applyFittedCuts } from './furniture-fitting.js';
import { restoreMaterials } from './material-assignments.js';
import { applyHiddenSceneParts, disposeSceneObject, removeSceneParts } from './scene-nodes.js';

// Scene groups reference earlier records, so a subset needs its own indices.
export function copyRecords(records, indices) {
  const local = new Map(indices.map((index, i) => [index, i]));
  return structuredClone(indices.map(index => {
    const record = records[index];
    if (record.type !== 'group') return record;
    return { ...record, members: record.members.map(member => local.get(member)) };
  }));
}

export function prepareCopies(records, existing, factories) {
  const items = new Map();
  const assets = new Map();
  const copies = structuredClone(records);
  for (const record of copies) {
    if (record.type === 'externalObject') record.assetId = crypto.randomUUID().replaceAll('-', '');
    for (const item of builtInObjects(record)) item.assetId = crypto.randomUUID().replaceAll('-', '');
  }
  for (const record of [...existing, ...copies]) {
    if (record.meshData) assets.set(record.assetId, record.meshData.byteLength);
    for (const item of builtInObjects(record)) assets.set(item.assetId, item.meshData.byteLength);
    for (const { tool } of record.fittedCuts ?? []) {
      if (tool.meshData) assets.set(tool.assetId, tool.meshData.byteLength);
    }
  }
  if ([...assets.values()].reduce((a, b) => a + b, 0) > maxExternalProjectBytes) {
    throw new Error('Siatki w projekcie przekraczają limit 64 MiB.');
  }
  try {
    for (const record of copies) {
      if (record.type === 'group') continue;
      const { displayName, materials, removedParts, meshData, fittedCuts, ...data } = record;
      const item = factories[data.type](data, meshData);
      items.set(record, item);
      applyHiddenSceneParts(item.group, data.hiddenParts);
      removeSceneParts(item.group, removedParts);
      if (removedParts) item.removedParts = removedParts;
      if (fittedCuts) applyFittedCuts(item, fittedCuts);
      restoreMaterials(item.group, materials);
    }
    return { copies, items };
  } catch (error) {
    for (const item of items.values()) disposeSceneObject(item);
    throw error;
  }
}

export function copyAxes(view, room) {
  const wall = view.type === 'plan' && room?.walls.find(item => item.id === view.direction);
  const top = view.type === 'plan' && view.direction === 'top';
  const side = view.type === 'plan' && view.direction === 'side';
  const right = wall ? wall.frame.along : side ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(1, 0, 0);
  const up = top ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
  return { right, up };
}

export function copySpan(groups, axis) {
  return fixedLength(-lowestMeshProjection(groups, axis.clone().negate()) - lowestMeshProjection(groups, axis));
}

// In perspective, screen X depends on the ray through the selection, which
// can differ from the camera's central ray when the view is panned.
function screenRightAt(camera, centre) {
  const rotation = camera.getWorldQuaternion(new THREE.Quaternion());
  if (!camera.isPerspectiveCamera) return new THREE.Vector3(1, 0, 0).applyQuaternion(rotation);
  const towardCamera = camera.getWorldPosition(new THREE.Vector3()).sub(centre);
  return new THREE.Vector3(0, 1, 0).applyQuaternion(rotation).cross(towardCamera).normalize();
}

// Use the finished cabinet envelope, even when a panel has been removed or
// machined. The origin of a cabinet is at the centre of its base.
export function copyLayout(items, view, room) {
  const groups = items.map(item => item.group);
  const rotation = groups[0].quaternion.clone().normalize();
  const cabinets = items.every(item => item.data.type === 'cabinet'
    && item.group.quaternion.clone().normalize().angleTo(rotation) < 1e-6);
  if (!cabinets) {
    const { right, up } = copyAxes(view, room);
    return { groups, right, up, width: copySpan(groups, right), height: copySpan(groups, up) };
  }

  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(rotation);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(rotation);
  let left = Infinity, bottom = Infinity, end = -Infinity, top = -Infinity;
  for (const { group, data: { dimensions } } of items) {
    const relative = group.position.clone().sub(groups[0].position);
    const x = relative.dot(right), y = relative.dot(up);
    left = Math.min(left, x - dimensions.width / 2);
    end = Math.max(end, x + dimensions.width / 2);
    bottom = Math.min(bottom, y);
    top = Math.max(top, y + dimensions.height);
  }
  if (view.camera) {
    const centre = groups[0].position.clone()
      .addScaledVector(right, (left + end) / 2)
      .addScaledVector(up, (bottom + top) / 2);
    // Keep the local direction when the width projects to a point.
    if (right.dot(screenRightAt(view.camera, centre)) < -1e-8) right.negate();
  }
  return { groups, right, up, width: fixedLength(end - left), height: fixedLength(top - bottom), fitAxis: true };
}

export function copyDelta({ right, up }, x, y) {
  const delta = right.clone().multiplyScalar(x).addScaledVector(up, y);
  return delta.set(fixedLength(delta.x), fixedLength(delta.y), fixedLength(delta.z));
}

export function copyPosition({ x, y, z }, delta) {
  return { x: addLengths(x, delta.x), y: addLengths(y, delta.y), z: addLengths(z, delta.z) };
}

export function copyPositionError(items, delta) {
  for (const { group } of items) {
    if (!validScenePosition(copyPosition(group.position, delta))) return 'Położenie kopii wykracza poza zakres projektu.';
  }
  return '';
}

// Borrow only geometry. Neither the source materials nor the project graph change.
export function createGhost(groups) {
  const group = new THREE.Group();
  const fill = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.32, depthWrite: false, depthTest: false });
  const line = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false, depthTest: false });
  for (const root of groups) {
    root.updateWorldMatrix(true, true);
    // A hidden selection still needs a visible placement preview.
    const visit = root.visible ? 'traverseVisible' : 'traverse';
    root[visit](object => {
      if (!object.isMesh && !object.isLineSegments) return;
      const part = object.isMesh ? new THREE.Mesh(object.geometry, fill) : new THREE.LineSegments(object.geometry, line);
      part.matrixAutoUpdate = false;
      part.matrix.copy(object.matrixWorld);
      part.renderOrder = object.isMesh ? 0 : 1;
      group.add(part);
    });
  }
  return {
    group,
    update(delta, invalid) {
      group.position.copy(delta);
      fill.color.setHex(invalid ? 0xff544b : 0x49d8ff);
      line.color.setHex(invalid ? 0xffada6 : 0xb7f6ff);
    },
    dispose() {
      group.removeFromParent();
      fill.dispose();
      line.dispose();
    }
  };
}
