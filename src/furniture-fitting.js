import * as THREE from 'three';
import { localBounds } from './cut-list.mjs';
import { detachSceneParts } from './scene-nodes.js';
import { withFittingTool } from './solid-machining.mjs';

export function canFitObject(item) {
  return ['basicShape', 'externalObject'].includes(item?.data.type);
}

export function fittingBoardKey(mesh) {
  return mesh.userData.sceneNode?.cabinetBoard ?? mesh.userData.board.key;
}

function prepareChanges(item, matrix, cutter, changes, removeLooseFragments, boardKeys) {
  item.group.updateWorldMatrix(true, true);
  const toolBounds = cutter.bounds.clone().applyMatrix4(matrix);
  const worldTool = item.group.matrixWorld.clone().multiply(matrix);
  const targets = boardKeys && new Set(boardKeys);
  const boards = new Map();
  item.group.traverse(mesh => {
    if (!mesh.isMesh || !mesh.userData.board) return;
    const key = fittingBoardKey(mesh);
    if (targets && !targets.has(key)) return;
    const bounds = localBounds(mesh, item.group);
    if (bounds.isEmpty()) return;
    if (!boards.has(key)) boards.set(key, { meshes: [], bounds: new THREE.Box3() });
    const target = boards.get(key);
    target.meshes.push(mesh);
    target.bounds.union(bounds);
  });
  const legacy = removeLooseFragments === undefined;
  for (const [key, { meshes, bounds }] of boards) {
    if (!bounds.intersectsBox(toolBounds)) continue;
    const size = bounds.getSize(new THREE.Vector3());
    // Older files cut each profile slice independently.
    for (const parts of legacy ? meshes.map(mesh => [mesh]) : [meshes]) {
      const [mesh] = parts;
      if (legacy && !localBounds(mesh, item.group).intersectsBox(toolBounds)) continue;
      const meshTool = mesh.matrixWorld.clone().invert().multiply(worldTool);
      const geometry = cutter.subtract(item, parts, meshTool, removeLooseFragments);
      if (geometry !== undefined) changes.push({ item, key, parts, stock: meshes, size, geometry, legacy });
    }
  }
}

function emptyGeometry() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute([], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([], 2));
  return geometry;
}

function replaceGeometry(mesh, geometry) {
  mesh.geometry.dispose();
  mesh.geometry = geometry;
  for (const outline of mesh.children.filter(object => object.isLineSegments)) {
    const { thresholdAngle } = outline.geometry.parameters ?? {};
    outline.geometry.dispose();
    outline.geometry = new THREE.EdgesGeometry(geometry, thresholdAngle);
  }
}

function commitChanges(changes) {
  const removed = new Map();
  for (const { item, parts, stock, size, geometry, legacy } of changes) {
    for (const mesh of stock) mesh.userData.board.stockSize ??= size;
    const [mesh, ...otherSlices] = parts;
    if (legacy && !geometry) {
      if (!removed.has(item)) removed.set(item, []);
      removed.get(item).push(mesh);
      continue;
    }
    // Keep scene nodes so the cut can be edited even when it consumes the entire board.
    replaceGeometry(mesh, geometry ?? emptyGeometry());
    for (const slice of otherSlices) replaceGeometry(slice, emptyGeometry());
  }
  for (const [item, meshes] of removed) detachSceneParts(item.group, meshes);
}

function planChanges(tool, prepare) {
  const changes = [];
  try { withFittingTool(tool, cutter => prepare(cutter, changes)); }
  catch (error) {
    for (const { geometry } of changes) geometry?.dispose();
    throw error;
  }
  return changes;
}

function positionMatrix({ position, rotation }) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(position.x, position.y, position.z),
    new THREE.Quaternion(rotation.x, rotation.y, rotation.z, rotation.w).normalize(),
    new THREE.Vector3(1, 1, 1)
  );
}

export function fittedBoardKeys(item, cut, index) {
  return cut.boardKeys ?? item.fittedBoards?.[index] ?? [];
}

export function withoutFittings(item, removed) {
  return (item.fittedCuts ?? []).flatMap((cut, index) => {
    if (!removed.has(index)) return [cut];
    const keys = removed.get(index);
    const boardKeys = fittedBoardKeys(item, cut, index).filter(key => !keys.has(key));
    return boardKeys.length ? [{ ...cut, boardKeys }] : [];
  });
}

export function applyFittedCuts(item, cuts) {
  item.fittedBoards = (cuts ?? []).map(cut => {
    const changes = planChanges(cut.tool, (cutter, pending) => {
      prepareChanges(item, positionMatrix(cut), cutter, pending, cut.removeLooseFragments, cut.boardKeys);
    });
    commitChanges(changes);
    return [...new Set(changes.map(({ key }) => key))];
  });
  item.fittedCuts = cuts;
}

export function fitObject(source, items, { removeLooseFragments = true } = {}) {
  const { type, assetId, size, shape, dimensions } = source.data;
  const tool = type === 'externalObject' ? { type, assetId, size, meshData: source.bytes }
    : { type, shape, dimensions: { ...dimensions } };
  source.group.updateWorldMatrix(true, false);
  const records = new Map();
  const changes = planChanges(tool, (cutter, pending) => {
    for (const item of items) {
      item.group.updateWorldMatrix(true, false);
      const relative = item.group.matrixWorld.clone().invert().multiply(source.group.matrixWorld);
      const start = pending.length;
      prepareChanges(item, relative, cutter, pending, removeLooseFragments);
      if (pending.length === start) continue;
      const boardKeys = [...new Set(pending.slice(start).map(({ key }) => key))];
      const position = new THREE.Vector3().setFromMatrixPosition(relative);
      const { x, y, z, w } = new THREE.Quaternion().setFromRotationMatrix(relative).normalize();
      records.set(item, {
        label: source.group.userData.displayName ?? source.data.name ?? (source.group.name || 'Obiekt'),
        position: { x: position.x, y: position.y, z: position.z }, rotation: { x, y, z, w }, tool,
        boardKeys, removeLooseFragments
      });
    }
  });
  commitChanges(changes);
  let count = 0;
  for (const [item, record] of records) {
    item.fittedCuts = [...(item.fittedCuts ?? []), record];
    item.fittedBoards = [...(item.fittedBoards ?? []), record.boardKeys];
    count += record.boardKeys.length;
  }
  return count;
}
