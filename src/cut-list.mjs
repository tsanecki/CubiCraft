import { fixedLength } from './length-units.mjs';
import { bandingFor } from './edge-banding-data.mjs';
import { boardAxes, boardGrainAxes } from './board-grain.mjs';
import { inheritedMaterial } from './material-assignments.js';

const mm = cm => fixedLength(cm, 'cm', 'mm');

// left/right are the ends of the first in-plane axis, so their edges run
// along the second axis. front/rear run along the first axis.
export function boardDimensions(size, board, flags) {
  const [height, width] = boardGrainAxes(board);
  const [first, second] = boardAxes[board.axis];
  const banding = { [first]: Number(flags.front) + Number(flags.rear),
    [second]: Number(flags.left) + Number(flags.right) };
  return [mm(size[board.axis]), mm(size[height]), mm(size[width]), banding[height], banding[width]];
}

// Local bounds, independent of the scene position/orientation. Multiple
// profile slices of a single side panel share a board key and form one blank.
export function localBounds(mesh, root) {
  mesh.geometry.computeBoundingBox();
  const bounds = mesh.geometry.boundingBox.clone();
  mesh.updateMatrix();
  const matrix = mesh.matrix.clone();
  for (let node = mesh.parent; node && node !== root; node = node.parent) {
    node.updateMatrix();
    matrix.premultiply(node.matrix);
  }
  return bounds.applyMatrix4(matrix);
}

export function collectCutList(items, materials = []) {
  const names = new Map(materials.map(({ id, name }) => [id, name]));
  const sorted = [...items].sort((a, b) => a.group.name.localeCompare(b.group.name, 'pl', { numeric: true }));
  const rows = [];
  for (const { group, data } of sorted) {
    const boards = new Map();
    group.traverse(mesh => {
      const meta = mesh.userData?.board;
      if (!mesh.isMesh || !meta || !mesh.geometry) return;
      const bounds = localBounds(mesh, group);
      if (bounds.isEmpty()) return;
      const previous = boards.get(meta.key);
      if (previous) previous.bounds.union(bounds);
      else boards.set(meta.key, { ...meta, bounds, name: mesh.name || meta.key, materialId: inheritedMaterial(mesh) });
    });
    let first = true;
    for (const board of boards.values()) {
      const { min, max } = board.bounds;
      const size = board.stockSize ?? { x: max.x-min.x, y: max.y-min.y, z: max.z-min.z };
      const dimensions = boardDimensions(size, board, bandingFor(data, board.key));
      if (dimensions.slice(0, 3).some(value => !Number.isFinite(value) || value <= 0)) {
        throw new Error('Nieprawidłowe wymiary formatki: ' + board.name);
      }
      const material = board.materialId ? names.get(board.materialId) ?? board.materialId : 'Bez przypisania';
      rows.push([first ? group.name : '', board.name, ...dimensions, material]);
      first = false;
    }
  }
  return rows;
}
