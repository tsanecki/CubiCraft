import { identityRotation, validHiddenParts, validRotation, validScenePosition } from './scene-object-data.mjs';

export const lightNames = Object.freeze({
  point: 'Światło punktowe', spot: 'Reflektor', directional: 'Światło kierunkowe', led: 'Listwa LED'
});
export const ledHeight = 0.8;
export const maxLedLength = 2000;

export function defaultLight(kind) {
  const data = {
    type: 'light', kind, enabled: true, kelvin: 3000,
    power: kind === 'directional' ? 1000 : 800,
    position: { x: 0, y: 170, z: 0 }, rotation: identityRotation(), hiddenParts: []
  };
  if (kind === 'spot') return { ...data, beam: 50, softness: 30 };
  if (kind === 'led') return { ...data, dimensions: { length: 60, width: 1.5 }, tilt: 0 };
  return data;
}

const range = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
const exact = (value, fields) => value && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field));

export function lightError(data) {
  if (!data || typeof data.kind !== 'string' || !Object.hasOwn(lightNames, data.kind) || data.type !== 'light'
    || !exact(data, Object.keys(defaultLight(data.kind))) || typeof data.enabled !== 'boolean'
    || !validScenePosition(data.position) || !validRotation(data.rotation) || !validHiddenParts(data.hiddenParts)
    || !range(data.kelvin, 1000, 12000) || !range(data.power, 0, 100000)) {
    return 'Sprawdź położenie, moc i temperaturę barwową światła.';
  }
  if (data.kind === 'spot' && (!range(data.beam, 2, 175) || !range(data.softness, 0, 100))) {
    return 'Sprawdź kąt wiązki i miękkość jej krawędzi.';
  }
  if (data.kind === 'led' && (!exact(data.dimensions, ['length', 'width'])
    || !range(data.dimensions.length, 1, maxLedLength) || !range(data.dimensions.width, 0.5, 10)
    || !range(data.tilt, -45, 45))) return 'Sprawdź długość, szerokość i kąt świecenia listwy.';
  return '';
}

export const validAmbient = value => range(value, 0, 2);
