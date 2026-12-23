import { defaultBanding, validEdgeBanding } from './edge-banding-data.mjs';

// Scene units are centimetres; rotations are unit quaternions.
export const scenePositionLimit = 10000;
export const maxPlinthSegment = 280;
export const identityRotation = () => ({ x: 0, y: 0, z: 0, w: 1 });

function hasFields(value, fields) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === fields.length
    && fields.every(field => Object.hasOwn(value, field));
}

const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;

export function validScenePosition(position) {
  return hasFields(position, ['x', 'y', 'z'])
    && ['x', 'z'].every(axis => inRange(position[axis], -scenePositionLimit, scenePositionLimit))
    && inRange(position.y, 0, scenePositionLimit);
}

export function validRotation(rotation) {
  return hasFields(rotation, ['x', 'y', 'z', 'w'])
    && Object.values(rotation).every(Number.isFinite)
    && Math.abs(Math.hypot(rotation.x, rotation.y, rotation.z, rotation.w) - 1) <= 1e-6;
}

export function defaultCountertop() {
  return {
    type: 'countertop',
    dimensions: { length: 60, depth: 60, thickness: 3.8, topRadius: 0, bottomRadius: 0 },
    position: { x: 0, y: 0, z: 0 },
    rotation: identityRotation(),
    hiddenParts: [],
    edgeBanding: { board: defaultBanding({ type: 'countertop' }, 'board') }
  };
}

export function defaultBasicBoard() {
  return {
    type: 'basicBoard',
    dimensions: { length: 60, width: 60, thickness: 1.8 },
    position: { x: 0, y: 0, z: 0 },
    rotation: identityRotation(),
    hiddenParts: [],
    edgeBanding: {}
  };
}

export function basicBoardError(data) {
  if (!hasFields(data, Object.keys(defaultBasicBoard())) || data.type !== 'basicBoard') {
    return 'Nieprawidłowe dane płyty podstawowej.';
  }
  const { dimensions: d } = data;
  if (!hasFields(d, ['length', 'width', 'thickness']) || !inRange(d.length, 1, 2000)
    || !inRange(d.width, 1, 2000) || !inRange(d.thickness, 0.1, 200)) {
    return 'Podaj poprawne wymiary płyty.';
  }
  if (!validScenePosition(data.position) || !validRotation(data.rotation)) return 'Nieprawidłowe położenie lub obrót płyty.';
  if (!validEdgeBanding(data.edgeBanding) || !validHiddenParts(data.hiddenParts)) return 'Nieprawidłowe dane części płyty.';
  return '';
}

export function radiusError({ depth, thickness, topRadius, bottomRadius }) {
  if (![topRadius, bottomRadius].every(r => inRange(r, 0, depth))) {
    return 'Każdy promień musi mieścić się między zerem a głębokością blatu.';
  }
  // Accept touching arcs even when conversion from mm introduces roundoff.
  if (topRadius + bottomRadius > thickness + Number.EPSILON * thickness * 2) {
    return 'Suma promieni nie może przekraczać grubości blatu.';
  }
  return '';
}

export function countertopError(data) {
  if (!hasFields(data, Object.keys(defaultCountertop())) || data.type !== 'countertop') {
    return 'Nieprawidłowe dane blatu.';
  }
  const d = data.dimensions;
  if (!hasFields(d, ['length', 'depth', 'thickness', 'topRadius', 'bottomRadius'])
    || !inRange(d.length, 1, 2000) || !inRange(d.depth, 1, 2000)
    || !inRange(d.thickness, 0.1, 200)) return 'Podaj poprawne wymiary blatu.';
  const error = radiusError(d);
  if (error) return error;
  if (!validEdgeBanding(data.edgeBanding)) return 'Nieprawidłowe oklejanie blatu.';
  if (!validScenePosition(data.position) || !validRotation(data.rotation)) {
    return 'Nieprawidłowe położenie lub obrót blatu.';
  }
  if (!validHiddenParts(data.hiddenParts)) return 'Nieprawidłowe ukryte części blatu.';
  return '';
}

function validHiddenParts(parts) {
  return Array.isArray(parts) && Array.from(parts).every(key =>
    typeof key === 'string' && /^[a-z0-9]+(?:\/[a-z0-9]+)*$/.test(key))
    && new Set(parts).size === parts.length;
}

export function plinthError(data) {
  if (!hasFields(data, ['type', 'dimensions', 'segments', 'position', 'rotation', 'hiddenParts', 'edgeBanding'])
    || data.type !== 'plinth') return 'Nieprawidłowe dane cokołu.';
  const { dimensions, segments } = data;
  if (!hasFields(dimensions, ['length', 'height', 'depth']) || !inRange(dimensions.height, 0.1, 2000)
    || !inRange(dimensions.depth, 0.1, 200) || !Number.isFinite(dimensions.length) || dimensions.length <= 0
    || !Array.isArray(segments) || !segments.length
    || !Array.from(segments).every(length => Number.isFinite(length) && length > 0 && length <= maxPlinthSegment)
    || Math.abs(dimensions.length - segments.reduce((sum, length) => sum + length, 0)) > 1e-7) {
    return 'Nieprawidłowe wymiary lub długości odcinków cokołu.';
  }
  if (!validScenePosition(data.position) || !validRotation(data.rotation)) return 'Nieprawidłowe położenie lub obrót cokołu.';
  if (!validEdgeBanding(data.edgeBanding) || !validHiddenParts(data.hiddenParts)) return 'Nieprawidłowe dane części cokołu.';
  return '';
}
