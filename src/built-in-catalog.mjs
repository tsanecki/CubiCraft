import { defaultObjectMetadata, validObjectMetadata, validLibraryEntry, libraryDimensions } from './object-library-data.mjs';
import { builtInError, createBuiltInObject } from './built-in-object.mjs';
import { cornerSystemModel } from './corner-system-catalog.mjs';
import { cornerSystemFit } from './corner-system.mjs';

const normalize = value => value.toLocaleLowerCase('pl').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ł', 'l');

// Read persisted overrides for both bundled and imported objects, even when the
// object library dock has never been opened in this session.
export function builtInCatalog(presets, imported, metadata) {
  if (!Array.isArray(imported) || !imported.every(validLibraryEntry) || !Array.isArray(metadata)) {
    throw new Error('Nieprawidłowy katalog obiektów.');
  }
  const overrides = new Map(metadata.filter(validObjectMetadata).map(entry => [entry.id, entry]));
  return [...presets, ...imported].map(entry => {
    const defaults = entry.manufacturer === undefined ? defaultObjectMetadata(entry.id, entry.name) : {};
    const override = overrides.get(entry.id);
    const merged = { ...entry, ...defaults, ...(override && {
      name: override.name, manufacturer: override.manufacturer, builtIn: override.builtIn
    }) };
    return merged;
  }).filter(entry => entry.builtIn === true).map(entry => ({
    ...entry, dimensions: entry.bytes ? libraryDimensions(entry.bytes, entry.size) : entry.dimensions
  })).sort((a, b) => (a.manufacturer + ' ' + a.name).localeCompare(b.manufacturer + ' ' + b.name, 'pl'));
}

export function matchesBuiltIn(entry, query) {
  const haystack = normalize([entry.manufacturer, entry.name, entry.id].join(' '));
  return normalize(query.trim()).split(/\s+/).every(word => haystack.includes(word));
}

export function cornerCatalogItem(entry, upperShelfHeight = 'auto') {
  return { type: 'cornerSystem', modelId: entry.id, upperShelfHeight };
}

export function catalogFitError(entry, bounds, upperShelfHeight = 'auto') {
  if (cornerSystemModel(entry.id)) return cornerSystemFit(cornerCatalogItem(entry, upperShelfHeight), bounds).error ?? '';
  return builtInError({ type: 'libraryObject', libraryId: entry.id, assetId: '0'.repeat(32),
    name: entry.name, manufacturer: entry.manufacturer ?? '', size: entry.size, dimensions: entry.dimensions, ...(entry.mountingDimensions && { mountingDimensions: entry.mountingDimensions }) }, bounds);
}

// Catalogue dimensions are only a preview; validate the real mesh again on selection.
export async function selectBuiltIn(entry, bounds, readModel, assetId, upperShelfHeight = 'auto') {
  if (entry.builtIn !== true) throw new Error('Obiekt nie jest oznaczony jako do zabudowy.');
  const error = catalogFitError(entry, bounds, upperShelfHeight);
  if (error) throw new Error(error);
  // Parametric equipment is regenerated from the revisioned catalogue,
  // not serialized as an ordinary centered library mesh.
  if (cornerSystemModel(entry.id)) return cornerCatalogItem(entry, upperShelfHeight);
  const model = entry.bytes ? entry : await readModel(entry.id);
  if (!model?.bytes || model.size !== entry.size) throw new Error('Nie można odczytać aktualnej siatki obiektu.');
  const item = createBuiltInObject(entry, model.bytes, assetId);
  const actualError = builtInError(item, bounds);
  if (actualError) throw new Error(actualError);
  return item;
}
