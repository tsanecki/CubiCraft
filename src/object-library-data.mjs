import { externalAssetId, externalMeshFloats, meshChannels, validateExternalMesh } from './external-mesh-data.mjs';
import { fixedLength } from './length-units.mjs';
import { minExternalObjectSize, scenePositionLimit, validObjectDisplayName } from './scene-object-data.mjs';

export const objectCategories = Object.freeze({
  sinks: 'Zlewy', basins: 'Umywalki', largeAppliances: 'Duże AGD',
  smallAppliances: 'Małe AGD', plumbing: 'Hydraulika'
});

export const objectLibraryPresets = Object.freeze({
  sink: ['Zlew jednokomorowy', 'sinks'],
  basin: ['Umywalka owalna', 'basins'],
  oven: ['Piekarnik do zabudowy', 'largeAppliances'],
  fridge: ['Lodówka z zamrażarką', 'largeAppliances'],
  microwave: ['Kuchenka mikrofalowa', 'smallAppliances'],
  drain: ['Odpływ Ø40', 'plumbing'],
  valve: ['Zawór wody', 'plumbing'],
  'grohe-22032000': ['Zawór kątowy GROHE 22032000 · chrom ½″ × ½″', 'plumbing', 'other-chrome'],
  pipe: ['Rura PVC Ø50 × 250 mm', 'plumbing']
});
export const objectThumbnailSize = Object.freeze({ width: 192, height: 144 });

export function validLibraryObject({ name, category, size } = {}) {
  return validObjectDisplayName(name) && typeof category === 'string' && Object.hasOwn(objectCategories, category)
    && Number.isFinite(size) && size >= minExternalObjectSize && size <= scenePositionLimit;
}

export function validLibraryEntry(entry) {
  return Boolean(entry && typeof entry.id === 'string' && externalAssetId.test(entry.id)
    && validLibraryObject(entry) && Array.isArray(entry.dimensions) && entry.dimensions.length === 3
    && entry.dimensions.every(value => Number.isFinite(value) && value >= 0 && value <= entry.size));
}

export function libraryDimensions(bytes, size) {
  validateExternalMesh(bytes);
  const floats = externalMeshFloats(bytes);
  const maximums = [-Infinity, -Infinity, -Infinity], minimums = [Infinity, Infinity, Infinity];
  for (let i = 0, count = floats.length / meshChannels; i < count; i++) {
    const axis = i % 3;
    maximums[axis] = Math.max(maximums[axis], floats[i]);
    minimums[axis] = Math.min(minimums[axis], floats[i]);
  }
  return maximums.map((value, axis) => fixedLength((value - minimums[axis]) * size));
}
