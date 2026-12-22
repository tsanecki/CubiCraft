import { defaultBanding, validEdgeBanding } from './edge-banding-data.mjs';

// Scene units are centimetres; rotations are unit quaternions.
export const scenePositionLimit = 10000;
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
    dimensions: { length: 60, depth: 60, thickness: 3.8, frontRadius: 0 },
    position: { x: 0, y: 0, z: 0 },
    rotation: identityRotation(),
    hiddenParts: [],
    edgeBanding: { board: defaultBanding({ type: 'countertop' }, 'board') }
  };
}

export const maxFrontRadius = ({ thickness, depth }) => Math.min(thickness / 2, depth);

export function countertopError(data) {
  if (!hasFields(data, Object.keys(defaultCountertop())) || data.type !== 'countertop') {
    return 'Nieprawidłowe dane blatu.';
  }
  const d = data.dimensions;
  if (!hasFields(d, ['length', 'depth', 'thickness', 'frontRadius'])
    || !inRange(d.length, 1, 2000) || !inRange(d.depth, 1, 2000)
    || !inRange(d.thickness, 0.1, 200)) return 'Podaj poprawne wymiary blatu.';
  if (!inRange(d.frontRadius, 0, maxFrontRadius(d))) {
    return 'Promień R nie może przekraczać połowy grubości ani głębokości blatu.';
  }
  if (!validEdgeBanding(data.edgeBanding)) return 'Nieprawidłowe oklejanie blatu.';
  if (!validScenePosition(data.position) || !validRotation(data.rotation)) {
    return 'Nieprawidłowe położenie lub obrót blatu.';
  }
  if (!Array.isArray(data.hiddenParts) || !Array.from(data.hiddenParts).every(key =>
    typeof key === 'string' && /^[a-z0-9]+(?:\/[a-z0-9]+)*$/.test(key))
    || new Set(data.hiddenParts).size !== data.hiddenParts.length) return 'Nieprawidłowe ukryte części blatu.';
  return '';
}
