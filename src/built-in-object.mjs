import { externalAssetId, validateExternalMesh } from './external-mesh-data.mjs';
import { libraryDimensions } from './object-library-data.mjs';
import { validObjectDisplayName, minExternalObjectSize, scenePositionLimit } from './scene-object-data.mjs';

// Bounds remain compatible with existing numeric geometry consumers.
export function withOpenRear(bounds, openRear) {
  return Object.defineProperty(bounds, 'openRear', { value: Boolean(openRear) });
}

export function* builtInObjects(record) {
  function* walk(items) {
    for (const item of Array.isArray(items) ? items : []) {
      if (item?.type === 'libraryObject') yield item;
      else if (item?.type === 'division' && Array.isArray(item.cells)) for (const cell of item.cells) yield* walk(cell);
    }
  }
  if (record?.type === 'cabinet') yield* walk(record.interior?.items);
}

export function mapBuiltInObjects(record, transform) {
  if (record?.type !== 'cabinet' || !record.interior) return record;
  function walk(items) {
    if (!Array.isArray(items)) return items;
    return items.map(item => item?.type === 'libraryObject' ? transform(item)
      : item?.type === 'division' && Array.isArray(item.cells) ? { ...item, cells: item.cells.map(walk) } : item);
  }
  return { ...record, interior: { ...record.interior, items: walk(record.interior.items) } };
}

export function builtInError(item, bounds) {
  const fields = ['type', 'libraryId', 'assetId', 'name', 'manufacturer', 'size', 'dimensions'];
  if (!item || item.type !== 'libraryObject' || !fields.every(k => Object.hasOwn(item, k))
    || Object.keys(item).some(k => !fields.includes(k) && k !== 'meshData')
    || typeof item.libraryId !== 'string' || !/^[a-z0-9-]{1,128}$/.test(item.libraryId)
    || typeof item.assetId !== 'string' || !externalAssetId.test(item.assetId)
    || !validObjectDisplayName(item.name) || typeof item.manufacturer !== 'string'
    || item.manufacturer.length > 255 || /[\x00-\x1f\x7f]/.test(item.manufacturer)
    || !Number.isFinite(item.size) || item.size < minExternalObjectSize || item.size > scenePositionLimit
    || !Array.isArray(item.dimensions) || item.dimensions.length !== 3
    || !Array.from(item.dimensions).every(d => Number.isFinite(d) && d > 0 && d <= item.size + 0.011)
    || Math.abs(Math.max(...item.dimensions) - item.size) > 0.011) return 'Nieprawidłowe dane obiektu do zabudowy.';
  if (Object.hasOwn(item, 'meshData')) {
    try { checkBuiltInMesh(item); } catch (error) { return error.message; }
  }
  const [w, h, d] = item.dimensions;
  const spans = [bounds.right - bounds.left, bounds.top - bounds.bottom, bounds.front - bounds.rear];
  if (!spans.every(s => Number.isFinite(s) && s > 0)) return 'Nieprawidłowa przestrzeń wyposażenia.';
  if (w > spans[0] + 1e-8) return 'Obiekt do zabudowy jest za szeroki.';
  if (h > spans[1] + 1e-8) return 'Obiekt do zabudowy jest za wysoki.';
  if (!bounds.openRear && d > spans[2] + 1e-8) return 'Obiekt do zabudowy jest za głęboki.';
  return '';
}

export function checkBuiltInMesh(item) {
  validateExternalMesh(item.meshData);
  const actual = libraryDimensions(item.meshData, item.size);
  if (actual.some((d, i) => Math.abs(d - item.dimensions[i]) > 1e-8)) {
    throw new Error('Wymiary obiektu do zabudowy nie odpowiadają siatce.');
  }
}

export function builtInPosition(item, bounds) {
  return [(bounds.left + bounds.right) / 2, bounds.bottom, bounds.front - item.dimensions[2] / 2];
}

// Snapshot the mesh; project contents do not depend on later library edits.
export function createBuiltInObject(entry, bytes, assetId) {
  if (entry.builtIn !== true) throw new Error('Obiekt nie jest oznaczony jako do zabudowy.');
  const item = { type: 'libraryObject', libraryId: entry.id, assetId, name: entry.name,
    manufacturer: entry.manufacturer ?? '', size: entry.size,
    dimensions: libraryDimensions(bytes, entry.size), meshData: Uint8Array.from(bytes) };
  return item;
}
