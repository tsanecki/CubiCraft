import { bandingFor } from './edge-banding-data.mjs';

const axesFor = axis => axis === 'x' ? ['y', 'z'] : axis === 'z' ? ['x', 'y'] : ['x', 'z'];
const mm = cm => Math.round(cm * 10000) / 1000;

// left/right are the ends of the first in-plane axis, so their edges run
// along the second axis. front/rear run along the first axis.
export function boardDimensions(size, axis, flags) {
  if (!['x', 'y', 'z'].includes(axis)) throw new Error('Nieznana oś grubości płyty.');
  const [a, b] = axesFor(axis);
  const alongA = Number(flags.front) + Number(flags.rear);
  const alongB = Number(flags.left) + Number(flags.right);
  const aIsLength = size[a] >= size[b];
  return [mm(size[axis]), mm(size[aIsLength ? a : b]), mm(size[aIsLength ? b : a]),
    aIsLength ? alongA : alongB, aIsLength ? alongB : alongA];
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

export function collectCutList(items) {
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
      else boards.set(meta.key, { ...meta, bounds, name: mesh.name || meta.key });
    });
    let first = true;
    for (const board of boards.values()) {
      const { min, max } = board.bounds;
      const size = board.stockSize ?? { x: max.x-min.x, y: max.y-min.y, z: max.z-min.z };
      const dimensions = boardDimensions(size, board.axis, bandingFor(data, board.key));
      if (dimensions.slice(0, 3).some(value => !Number.isFinite(value) || value <= 0)) {
        throw new Error('Nieprawidłowe wymiary formatki: ' + board.name);
      }
      rows.push([first ? group.name : '', board.name, ...dimensions, '']);
      first = false;
    }
  }
  return rows;
}
