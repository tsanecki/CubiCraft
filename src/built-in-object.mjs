import { externalAssetId, validateExternalMesh, externalMeshFloats, meshChannels } from './external-mesh-data.mjs';
import { libraryDimensions } from './object-library-data.mjs';
import { validObjectDisplayName, minExternalObjectSize, scenePositionLimit } from './scene-object-data.mjs';

// Bounds remain compatible with existing numeric geometry consumers.
export function withOpenRear(bounds, openRear) {
  return Object.defineProperty(bounds, 'openRear', { value: Boolean(openRear) });
}

// Derived cabinet-local geometry, kept non-enumerable like openRear.
export function withCabinetFronts(bounds, fronts) {
  return Object.defineProperty(bounds, 'cabinetFronts', { value: fronts ?? [] });
}

export function builtInFrontError(item, bounds) {
  if (!item.mountingDimensions) return '';
  const [width, height, depth] = item.dimensions;
  const protrusion = depth - item.mountingDimensions[2];
  if (protrusion <= 1e-8) return '';
  const x = (bounds.left + bounds.right) / 2;
  const envelope = { left: x-width/2, right: x+width/2,
    bottom: bounds.bottom, top: bounds.bottom+height,
    rear: bounds.front, front: bounds.front+protrusion };
  const overlaps = (a,b,c,d) => Math.min(b,d)-Math.max(a,c)>1e-8;
  if ((bounds.cabinetFronts ?? []).some(f =>
    overlaps(envelope.left,envelope.right,f.left,f.right) &&
    overlaps(envelope.bottom,envelope.top,f.bottom,f.top) &&
    overlaps(envelope.rear,envelope.front,f.rear,f.front))) {
    return 'Front urządzenia koliduje z frontem szafki. Usuń front w tej przestrzeni lub zmień podział frontów.';
  }
  return '';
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
    || Object.keys(item).some(k => !fields.includes(k) && k !== 'meshData' && k !== 'mountingDimensions')
    || typeof item.libraryId !== 'string' || !/^[a-z0-9-]{1,128}$/.test(item.libraryId)
    || typeof item.assetId !== 'string' || !externalAssetId.test(item.assetId)
    || !validObjectDisplayName(item.name) || typeof item.manufacturer !== 'string'
    || item.manufacturer.length > 255 || /[\x00-\x1f\x7f]/.test(item.manufacturer)
    || !Number.isFinite(item.size) || item.size < minExternalObjectSize || item.size > scenePositionLimit
    || !Array.isArray(item.dimensions) || item.dimensions.length !== 3
    || !Array.from(item.dimensions).every(d => Number.isFinite(d) && d > 0 && d <= item.size + 0.011)
    || Math.abs(Math.max(...item.dimensions) - item.size) > 0.011) return 'Nieprawidłowe dane obiektu do zabudowy.';
  if (Object.hasOwn(item, 'mountingDimensions') && (!Array.isArray(item.mountingDimensions)
    || item.mountingDimensions.length !== 3 || !Array.from(item.mountingDimensions).every((v,i) =>
      Number.isFinite(v) && v > 0 && v <= item.dimensions[i] + 1e-8))) return 'Nieprawidłowe wymiary montażowe.';
  if (Object.hasOwn(item, 'meshData')) {
    try { checkBuiltInMesh(item); } catch (error) { return error.message; }
  }
  const [w, h, d] = item.mountingDimensions ?? item.dimensions;
  const spans = [bounds.right - bounds.left, bounds.top - bounds.bottom, bounds.front - bounds.rear];
  if (!spans.every(s => Number.isFinite(s) && s > 0)) return 'Nieprawidłowa przestrzeń wyposażenia.';
  if (w > spans[0] + 1e-8) return 'Obiekt do zabudowy jest za szeroki.';
  if (h > spans[1] + 1e-8) return 'Obiekt do zabudowy jest za wysoki.';
  if (!bounds.openRear && d > spans[2] + 1e-8) return 'Obiekt do zabudowy jest za głęboki.';
  return builtInFrontError(item, bounds);
}

export function checkBuiltInMesh(item) {
  validateExternalMesh(item.meshData);
  const actual = libraryDimensions(item.meshData, item.size);
  if (actual.some((d, i) => Math.abs(d - item.dimensions[i]) > 1e-8)) {
    throw new Error('Wymiary obiektu do zabudowy nie odpowiadają siatce.');
  }
  if (item.mountingDimensions) {
    const [w,h,d] = item.mountingDimensions;
    const plane = d - item.dimensions[2]/2;
    const floats = externalMeshFloats(item.meshData);
    // Triangles crossing the mounting plane must fit too; clip edges at the plane.
    const check = ([x,y]) => { if (Math.abs(x)>w/2+0.011 || y>h+0.011) throw new Error('Siatka przekracza obrys montażowy.'); };
    for(let i=0;i<floats.length/meshChannels;i+=9) {
      const vertices = [0,3,6].map(j=>Array.from(floats.subarray(i+j,i+j+3),v=>v*item.size));
      for(let j=0;j<3;j++) {
        const a=vertices[j], b=vertices[(j+1)%3];
        if(a[2]<plane-0.011) check(a);
        if((a[2]<plane-0.011)!==(b[2]<plane-0.011)) {
          const t=(plane-0.011-a[2])/(b[2]-a[2]);
          check([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);
        }
      }
    }
  }
}

export function builtInPosition(item, bounds) {
  return [(bounds.left + bounds.right) / 2, bounds.bottom, bounds.front - item.dimensions[2] / 2 + (item.dimensions[2] - (item.mountingDimensions ?? item.dimensions)[2])];
}

// Snapshot the mesh; project contents do not depend on later library edits.
export function createBuiltInObject(entry, bytes, assetId) {
  if (entry.builtIn !== true) throw new Error('Obiekt nie jest oznaczony jako do zabudowy.');
  const item = { type: 'libraryObject', libraryId: entry.id, assetId, name: entry.name,
    manufacturer: entry.manufacturer ?? '', size: entry.size,
    dimensions: libraryDimensions(bytes, entry.size), meshData: Uint8Array.from(bytes) };
  if (entry.mountingDimensions) item.mountingDimensions = entry.mountingDimensions.slice();
  return item;
}
