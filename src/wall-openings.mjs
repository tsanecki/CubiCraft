import { fixedLength } from './length-units.mjs';
import { outlineWall, outlineWallId } from './room-outline.mjs';

export const openingNames = Object.freeze({ opening: 'Otwór', door: 'Drzwi', window: 'Okno' });
export const openingLengths = ['offset', 'sill', 'width', 'height'];
const epsilon = 1e-7;

export const openingKey = ({ wallId, id }) => `walls/${wallId}/openings/${id}`;

export function wallOpeningSpan(dimensions, outline, wallId) {
  if (!outline) {
    if (wallId === 'north' || wallId === 'south') return dimensions.length;
    if (wallId === 'east' || wallId === 'west') return dimensions.width;
    return null;
  }
  const index = outline.findIndex((_, i) => outlineWallId(i) === wallId);
  if (index < 0) return null;
  const [[ax, az], [bx, bz]] = outlineWall(outline, index);
  return Math.hypot(bx - ax, bz - az);
}

export function defaultWallOpening(type, wallId, span, wallHeight) {
  const width = Math.min(fixedLength(span), { opening: 80, door: 90, window: 120 }[type]);
  const height = Math.min(wallHeight, { opening: 200, door: 210, window: 120 }[type]);
  const sill = type === 'window' ? Math.min(90, wallHeight - height) : 0;
  return { type, wallId, offset: fixedLength((span - width) / 2), sill: fixedLength(sill), width, height,
    ...(type !== 'opening' && { hinge: 'left', swing: 'in' }) };
}

export function wallOpeningError(opening, span, wallHeight, peers = []) {
  if (!opening || !Object.hasOwn(openingNames, opening.type) || span === null) return 'Wybierz istniejącą ścianę.';
  const fields = ['id', 'wallId', 'type', ...openingLengths];
  if (opening.type !== 'opening') {
    fields.push('hinge', 'swing');
    if (!['left', 'right'].includes(opening.hinge) || !['in', 'out'].includes(opening.swing)) {
      return 'Wybierz stronę zawiasów i kierunek otwierania.';
    }
  }
  if (Object.keys(opening).length !== fields.length || !fields.every(key => Object.hasOwn(opening, key))
    || typeof opening.id !== 'string' || !/^[a-z0-9]{1,32}$/.test(opening.id)) return 'Nieprawidłowe dane elementu ściany.';
  const { offset, sill, width, height } = opening;
  if (![offset, sill, width, height].every(Number.isFinite) || offset < 0 || sill < 0 || width < 0.1 || height < 0.1) {
    return 'Podaj poprawne położenie i wymiary.';
  }
  if (offset + width > fixedLength(span) + epsilon || sill + height > wallHeight + epsilon) return 'Element musi mieścić się w obrysie ściany.';
  if (peers.some(other => other.wallId === opening.wallId && other.id !== opening.id
    && offset + width > other.offset + epsilon && other.offset + other.width > offset + epsilon
    && sill + height > other.sill + epsilon && other.sill + other.height > sill + epsilon)) {
    return 'Element nachodzi na inny otwór, drzwi lub okno.';
  }
  return '';
}

export function roomOpeningsError(openings, dimensions, outline, removed = []) {
  if (!Array.isArray(openings) || !openings.length) return 'Nieprawidłowa lista elementów ścian.';
  const checked = [];
  const ids = new Set();
  for (const opening of openings) {
    const span = removed.includes(`walls/${opening?.wallId}`) ? null : wallOpeningSpan(dimensions, outline, opening?.wallId);
    const error = wallOpeningError(opening, span, dimensions.height, checked);
    if (error) return error;
    if (ids.has(opening.id)) return 'Powtórzony identyfikator elementu ściany.';
    ids.add(opening.id);
    checked.push(opening);
  }
  return '';
}
