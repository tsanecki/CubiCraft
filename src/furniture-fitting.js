import * as THREE from 'three';
import { localBounds } from './cut-list.mjs';
import { detachSceneParts } from './scene-nodes.js';
import { withFittingTool } from './solid-machining.mjs';

export function canFitObject(item) {
  return ['basicShape', 'externalObject'].includes(item?.data.type);
}

function prepareChanges(item, matrix, cutter, changes) {
  item.group.updateMatrixWorld(true);
  const toolBounds = cutter.bounds.clone().applyMatrix4(matrix);
  const worldTool = item.group.matrixWorld.clone().multiply(matrix);
  const stock = new Map(), boards = [];
  item.group.traverse(mesh => {
    const board = mesh.userData.board;
    if (!mesh.isMesh || !board) return;
    const bounds = localBounds(mesh, item.group);
    boards.push(mesh);
    const previous = stock.get(board.key);
    if (previous) previous.union(bounds);
    else stock.set(board.key, bounds.clone());
    if (!bounds.intersectsBox(toolBounds)) return;
    const meshTool = mesh.matrixWorld.clone().invert().multiply(worldTool);
    const geometry = cutter.subtract(item, mesh, meshTool);
    if (geometry !== undefined) changes.push({ item, mesh, geometry, stock, boards });
  });
}

function commitChanges(changes) {
  const removed = new Map();
  for (const { item, mesh, geometry, stock, boards } of changes) {
    const key = mesh.userData.board.key;
    const size = stock.get(key).getSize(new THREE.Vector3());
    for (const board of boards) {
      if (board.userData.board.key === key) board.userData.board.stockSize ??= size;
    }
    if (!geometry) {
      if (!removed.has(item)) removed.set(item, []);
      removed.get(item).push(mesh);
      continue;
    }
    mesh.geometry.dispose();
    mesh.geometry = geometry;
    for (const outline of mesh.children.filter(object => object.isLineSegments)) {
      const { thresholdAngle } = outline.geometry.parameters ?? {};
      outline.geometry.dispose();
      outline.geometry = new THREE.EdgesGeometry(geometry, thresholdAngle);
    }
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

export function applyFittedCuts(item, cuts) {
  for (const cut of cuts ?? []) {
    const changes = planChanges(cut.tool, (cutter, pending) => {
      prepareChanges(item, positionMatrix(cut), cutter, pending);
    });
    commitChanges(changes);
  }
  item.fittedCuts = cuts;
}

export function fitObject(source, items) {
  const { type, assetId, size, shape, dimensions } = source.data;
  const tool = type === 'externalObject' ? { type, assetId, size, meshData: source.bytes }
    : { type, shape, dimensions: { ...dimensions } };
  source.group.updateMatrixWorld(true);
  const records = new Map();
  const changes = planChanges(tool, (cutter, pending) => {
    for (const item of items) {
      item.group.updateMatrixWorld(true);
      const relative = item.group.matrixWorld.clone().invert().multiply(source.group.matrixWorld);
      const start = pending.length;
      prepareChanges(item, relative, cutter, pending);
      if (pending.length === start) continue;
      const position = new THREE.Vector3().setFromMatrixPosition(relative);
      const { x, y, z, w } = new THREE.Quaternion().setFromRotationMatrix(relative).normalize();
      records.set(item, {
        label: source.data.name ?? source.group.name,
        position: { x: position.x, y: position.y, z: position.z }, rotation: { x, y, z, w }, tool
      });
    }
  });
  commitChanges(changes);
  for (const [item, record] of records) item.fittedCuts = [...(item.fittedCuts ?? []), record];
  return new Set(changes.map(({ item, mesh }) => item.group.uuid + '/' + mesh.userData.board.key)).size;
}
