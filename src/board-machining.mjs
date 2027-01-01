import clipping from 'polygon-clipping';
import { validRoomOutline } from './room-outline.mjs';

const EPS = 1e-8;
export const machiningNames = { circle: 'Otwór okrągły', rectangle: 'Wycięcie prostokątne', polygon: 'Obrys dowolny', groove: 'Rowek' };
export const edgeFaces = ['X0', 'X1', 'Z0', 'Z1'];
export const isEdgeFace = face => edgeFaces.includes(face);
export function faceDimensions(dimensions, face) {
  if (!isEdgeFace(face)) return dimensions;
  const { length, width, thickness } = dimensions;
  return face.startsWith('X') ? { length: width, width: thickness, thickness: length }
    : { length, width: thickness, thickness: width };
}
export function edgeHoleError(op, dimensions) {
  const face = faceDimensions(dimensions, op.face);
  const r = op.diameter / 2;
  const [u, v] = op.center;
  if (u - r < -EPS || u + r > face.length + EPS || v - r < -EPS || v + r > face.width + EPS
    || (op.depth !== null && op.depth > face.thickness + EPS)) return 'Otwor czołowy musi mieścić się w płycie.';
  return '';
}
export function hasEdgeMachining(record) {
  if (!record || typeof record !== 'object') return false;
  return Boolean(record.machining?.some?.(op => isEdgeFace(op?.face))
    || record.booleanMachining?.some?.(op => hasEdgeMachining(op?.tool))
    || Object.values(record.bodyBoards ?? {}).some(hasEdgeMachining)
    || Object.values(record.frontBoards ?? {}).some(hasEdgeMachining));
}
export const maxGrooves = 100;
const scalar = value => Number.isFinite(value) && Math.abs(value) <= 10000;
const positive = value => scalar(value) && value >= 0.01;
const hasFields = (value, fields) => value && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).length === fields.length && fields.every(key => Object.hasOwn(value, key));
const point = value => Array.isArray(value) && value.length === 2 && Array.from(value).every(scalar);

export function rectanglePoints(x, z, width, height) {
  return [[x, z], [x + width, z], [x + width, z + height], [x, z + height]];
}

export function operationOutlines(operation) {
  switch (operation.type) {
    case 'circle': {
      const [x, z] = operation.center;
      const radius = operation.diameter / 2;
      if (!(radius > 0)) return [];
      const quarter = Math.ceil(Math.PI / (4 * Math.acos(Math.max(0, 1 - 0.003 / radius))));
      const count = 4 * Math.min(64, Math.max(8, quarter));
      return [Array.from({ length: count }, (_, i) => {
        const angle = i * 2 * Math.PI / count;
        return [x + radius * Math.cos(angle), z + radius * Math.sin(angle)];
      })];
    }
    case 'rectangle':
      return [rectanglePoints(...operation.corner, operation.width, operation.height)];
    case 'polygon':
      return operation.points.length ? [operation.points] : [];
    case 'groove': {
      const [x, z] = operation.start, [endX, endZ] = operation.end;
      const length = Math.hypot(endX - x, endZ - z);
      if (!(length > 0)) return [];
      const nx = (z - endZ) / length, nz = (endX - x) / length;
      return Array.from({ length: Math.min(maxGrooves, Math.max(0, operation.count || 0)) }, (_, i) => {
        const gap = i ? i * operation.spacing : 0;
        const low = gap - operation.width / 2, high = gap + operation.width / 2;
        return [[x + nx * low, z + nz * low], [endX + nx * low, endZ + nz * low],
          [endX + nx * high, endZ + nz * high], [x + nx * high, z + nz * high]];
      });
    }
    default:
      return [];
  }
}

export function operationError(operation, thickness) {
  const shape = operation?.type;
  if (isEdgeFace(operation?.face)) {
    return shape === 'circle' && hasFields(operation, ['type', 'face', 'depth', 'center', 'diameter'])
      && point(operation.center) && positive(operation.diameter)
      && (operation.depth === null || positive(operation.depth)) ? '' : 'Nieprawidłowy otwór czołowy.';
  }
  if (!Object.hasOwn(machiningNames, shape) || !['A', 'B'].includes(operation.face)) {
    return 'Sprawdź rodzaj obróbki i stronę płyty.';
  }
  if (!(operation.depth === null || (positive(operation.depth) && operation.depth <= thickness + EPS))) {
    return 'Głębokość obróbki musi mieścić się w grubości płyty.';
  }
  const fields = ['type', 'face', 'depth'];
  if (shape === 'circle' && hasFields(operation, [...fields, 'center', 'diameter'])
    && point(operation.center) && positive(operation.diameter)) return '';
  if (shape === 'rectangle' && hasFields(operation, [...fields, 'corner', 'width', 'height'])
    && point(operation.corner) && positive(operation.width) && positive(operation.height)) return '';
  if (shape === 'polygon' && hasFields(operation, [...fields, 'points'])
    && operation.points?.length <= 128 && validRoomOutline(operation.points)) return '';
  if (shape === 'groove' && hasFields(operation, [...fields, 'start', 'end', 'width', 'count', 'spacing'])
    && point(operation.start) && point(operation.end) && positive(operation.width)
    && positive(Math.hypot(operation.end[0] - operation.start[0], operation.end[1] - operation.start[1]))
    && Number.isInteger(operation.count) && operation.count >= 1 && operation.count <= maxGrooves
    && (operation.count === 1 ? operation.spacing === 0 : positive(operation.spacing))) return '';
  return 'Sprawdź położenie, rozmiar i liczbę elementów obróbki. Dowolny obrys powinien mieć co najmniej trzy punkty i nie może się przecinać.';
}

function staysOnePiece(layers) {
  // Adjacent pieces are joined only when their shared horizontal area is nonzero.
  let previous = [];
  let component = 0;
  let links = [];
  const root = id => {
    while (links[id] !== id) id = links[id];
    return id;
  };
  for (const { solid } of layers) {
    const current = solid.map(polygon => {
      const id = component++;
      links.push(id);
      for (const [other, otherId] of previous) {
        if (clipping.intersection(polygon, other).length) links[root(otherId)] = root(id);
      }
      return [polygon, id];
    });
    previous = current;
  }
  return component > 0 && links.every((_, id) => root(id) === root(0));
}

export function boardMachining(dimensions, operations) {
  if (!Array.isArray(operations) || operations.length > 100) {
    return { error: 'Płyta może zawierać do 100 operacji obróbki.' };
  }
  const { length, width, thickness } = dimensions;
  const stock = [rectanglePoints(0, 0, length, width)];
  // Match closed rings returned by polygon-clipping even in uncut layers.
  stock[0].push(stock[0][0]);
  const levels = new Set([0, thickness]);
  const cuts = [];
  let count = 0;
  for (const [index, operation] of operations.entries()) {
    const error = operationError(operation, thickness);
    if (error) return { error: 'Obróbka ' + (index + 1) + '. ' + error };
    if (isEdgeFace(operation.face)) {
      const message = edgeHoleError(operation, dimensions);
      if (message) return { error: message };
      count++;
      continue; // Cylindrical edge cuts are applied by the 3D solid engine.
    }
    const pieces = operationOutlines(operation).map(ring => [ring]);
    count += pieces.length;
    if (count > 500) return { error: 'Zmniejsz liczbę powtórzeń. Płytę można obrabiać w maksymalnie 500 miejscach.' };
    const polygons = clipping.intersection(stock, clipping.union(...pieces));
    if (!polygons.length) return { error: 'Obróbka ' + (index + 1) + ' nie zachodzi na płytę.' };
    const depth = Math.min(operation.depth ?? thickness, thickness);
    const from = operation.face === 'A' ? thickness - depth : 0;
    const to = operation.face === 'A' ? thickness : depth;
    levels.add(from);
    levels.add(to);
    cuts.push({ from, to, polygons });
  }
  const boundaries = [...levels].sort((a, b) => a - b).filter((value, i, values) => i === 0 || value - values[i - 1] > EPS);
  const layers = boundaries.slice(1).map((to, i) => {
    const from = boundaries[i];
    const center = (from + to) / 2;
    const active = cuts.filter(cut => cut.from < center && cut.to > center).map(cut => cut.polygons);
    return { from, to, solid: active.length ? clipping.difference(stock, ...active) : [stock] };
  });
  return staysOnePiece(layers) ? { layers } : { error: 'Obróbki rozdzielają płytę na osobne części albo usuwają ją w całości.' };
}
