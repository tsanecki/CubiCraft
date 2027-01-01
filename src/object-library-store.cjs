const { randomUUID } = require('node:crypto');
const { mkdir, open, readdir, rename, rm, stat, writeFile } = require('node:fs/promises');
const { join } = require('node:path');

const meshData = import('./external-mesh-data.mjs');
const objectData = import('./object-library-data.mjs');
const headerLimit = 2048;
const libraryLimit = 512 * 1024 * 1024;
const writes = new Map();
const extension = '.cubo';
// Bump the directory version when thumbnail framing or a bundled mesh changes.
const thumbnailDirectory = 'thumbnails-v1';
const pngPrefix = 'data:image/png;base64,';
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const thumbnailLimit = 128 * 1024;

async function readEntry(root, id, includeMesh = false) {
  const { externalAssetId, validExternalMeshSize, validateExternalMesh } = await meshData;
  const { validLibraryEntry } = await objectData;
  if (typeof id !== 'string' || !externalAssetId.test(id)) throw new Error('Nieprawidłowy identyfikator modelu.');
  const file = await open(join(root, id + extension), 'r');
  try {
    const prefix = await file.read({ buffer: Buffer.alloc(4) });
    const length = prefix.buffer.readUInt32LE();
    if (prefix.bytesRead !== 4 || !length || length > headerLimit) throw new Error('Nieprawidłowy nagłówek modelu.');
    const header = await file.read({ buffer: Buffer.alloc(length), position: 4 });
    const byteLength = (await file.stat()).size - 4 - length;
    if (header.bytesRead !== length || !validExternalMeshSize(byteLength)) throw new Error('Nieprawidłowy rozmiar modelu.');
    const entry = JSON.parse(header.buffer.toString());
    if (!validLibraryEntry(entry) || entry.id !== id) throw new Error('Nieprawidłowe dane modelu.');
    if (!includeMesh) return entry;
    const bytes = new Uint8Array(byteLength);
    for (let offset = 0; offset < byteLength;) {
      const { bytesRead } = await file.read(bytes, offset, byteLength - offset, 4 + length + offset);
      if (!bytesRead) throw new Error('Nie można odczytać całej siatki.');
      offset += bytesRead;
    }
    validateExternalMesh(bytes);
    return { ...entry, bytes };
  } finally { await file.close(); }
}

async function listObjects(root) {
  const { externalAssetId } = await meshData;
  let files;
  try { files = await readdir(root, { withFileTypes: true }); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  const entries = [];
  for (const file of files) {
    if (!file.isFile() || !file.name.endsWith(extension)) continue;
    const id = file.name.slice(0, -extension.length);
    if (externalAssetId.test(id)) entries.push(await readEntry(root, id));
  }
  return entries;
}

async function writeEntry(root, metadata, bytes) {
  const { validLibraryObject, libraryDimensions } = await objectData;
  if (!metadata || !validLibraryObject(metadata)) throw new Error('Nieprawidłowe dane modelu.');
  const { name, category, size } = metadata;
  const id = randomUUID().replaceAll('-', '');
  const entry = { id, name: name.trim(), category, size, dimensions: libraryDimensions(bytes, size) };
  const json = Buffer.from(JSON.stringify(entry), 'utf8');
  const length = Buffer.alloc(4);
  length.writeUInt32LE(json.byteLength);
  await mkdir(root, { recursive: true });
  let used = 0;
  for (const file of await readdir(root, { withFileTypes: true })) {
    if (!file.isFile() || !file.name.endsWith(extension)) continue;
    const existing = await open(join(root, file.name), 'r');
    try { used += (await existing.stat()).size; }
    finally { await existing.close(); }
  }
  if (used + bytes.byteLength + json.byteLength + 4 > libraryLimit) throw new Error('Biblioteka obiektów przekracza limit 512 MiB.');
  const temporary = join(root, id + '.tmp');
  try {
    const file = await open(temporary, 'wx', 0o600);
    try { await file.writeFile(Buffer.concat([length, json, bytes])); }
    finally { await file.close(); }
    await rename(temporary, join(root, id + extension));
  } finally { await rm(temporary, { force: true }); }
  return entry;
}

function saveObject(root, metadata, bytes) {
  const next = (writes.get(root) ?? Promise.resolve()).catch(() => {}).then(() => writeEntry(root, metadata, bytes));
  writes.set(root, next);
  next.finally(() => { if (writes.get(root) === next) writes.delete(root); }).catch(() => {});
  return next;
}

async function thumbnailPath(root, id) {
  const { externalAssetId } = await meshData;
  const { objectLibraryPresets } = await objectData;
  if (typeof id !== 'string' || (!Object.hasOwn(objectLibraryPresets, id) && !externalAssetId.test(id))) {
    throw new Error('Nieprawidłowy identyfikator miniatury.');
  }
  return join(root, thumbnailDirectory, id + '.png');
}

async function validThumbnail(bytes) {
  const { objectThumbnailSize } = await objectData;
  return bytes.length >= 45 && bytes.length <= thumbnailLimit
    && bytes.subarray(0, 8).equals(pngSignature)
    && bytes.readUInt32BE(8) === 13 && bytes.toString('ascii', 12, 16) === 'IHDR'
    && bytes.readUInt32BE(16) === objectThumbnailSize.width && bytes.readUInt32BE(20) === objectThumbnailSize.height
    && bytes.readUInt32BE(bytes.length - 12) === 0 && bytes.toString('ascii', bytes.length - 8, bytes.length - 4) === 'IEND';
}

async function readThumbnail(root, id) {
  const path = await thumbnailPath(root, id);
  let file;
  try { file = await open(path, 'r'); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  try {
    const { bytesRead, buffer } = await file.read({ buffer: Buffer.alloc(thumbnailLimit + 1) });
    const bytes = buffer.subarray(0, bytesRead);
    return await validThumbnail(bytes) ? pngPrefix + bytes.toString('base64') : null;
  } finally { await file.close(); }
}

async function saveThumbnail(root, id, image) {
  const path = await thumbnailPath(root, id);
  const { externalAssetId } = await meshData;
  if (externalAssetId.test(id) && !(await stat(join(root, id + extension))).isFile()) {
    throw new Error('Brak modelu dla tej miniatury.');
  }
  if (typeof image !== 'string' || !image.startsWith(pngPrefix)
    || image.length > pngPrefix.length + Math.ceil(thumbnailLimit / 3) * 4) {
    throw new Error('Nieprawidłowa miniatura modelu.');
  }
  const bytes = Buffer.from(image.slice(pngPrefix.length), 'base64');
  if (!await validThumbnail(bytes)) throw new Error('Nieprawidłowa miniatura modelu.');
  await mkdir(join(root, thumbnailDirectory), { recursive: true });
  const temporary = path + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(temporary, bytes, { flag: 'wx', mode: 0o600 });
    await rename(temporary, path);
    return true;
  } finally { await rm(temporary, { force: true }); }
}

// Metadata overrides are separate from geometry and survive application updates.
async function metadataPath(root, id) {
  const { externalAssetId } = await meshData;
  const { objectLibraryPresets } = await objectData;
  if (typeof id !== 'string' || (!Object.hasOwn(objectLibraryPresets, id) && !externalAssetId.test(id))) {
    throw new Error('Nieprawidłowy identyfikator modelu.');
  }
  if (!Object.hasOwn(objectLibraryPresets, id)) await readEntry(root, id);
  return join(root, 'metadata-v1', id + '.json');
}

async function listMetadata(root) {
  const { objectLibraryPresets, validObjectMetadata } = await objectData;
  const entries = [...Object.keys(objectLibraryPresets), ...(await listObjects(root)).map(entry => entry.id)];
  const result = [];
  for (const id of entries) {
    try {
      const file = await open(await metadataPath(root, id), 'r');
      try {
        const { buffer, bytesRead } = await file.read({ buffer: Buffer.alloc(4097) });
        if (bytesRead > 4096) continue;
        const value = JSON.parse(buffer.subarray(0, bytesRead).toString('utf8'));
        if (validObjectMetadata(value)) result.push({ id, name: value.name, manufacturer: value.manufacturer, builtIn: value.builtIn, ...(value.subcategory && { subcategory: value.subcategory }) });
      } finally { await file.close(); }
    } catch (error) { if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error; }
  }
  return result;
}

async function saveMetadata(root, id, value) {
  const { validObjectMetadata } = await objectData;
  if (!validObjectMetadata(value)) throw new Error('Nieprawidłowe dane obiektu.');
  const path = await metadataPath(root, id);
  const record = { name: value.name.trim(), manufacturer: value.manufacturer.trim(), builtIn: value.builtIn, ...(value.subcategory && { subcategory: value.subcategory }) };
  await mkdir(join(root, 'metadata-v1'), { recursive: true });
  const temporary = path + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(temporary, JSON.stringify(record), { flag: 'wx', mode: 0o600 });
    await rename(temporary, path);
  } finally { await rm(temporary, { force: true }); }
  return { id, ...record };
}

module.exports = { listObjects, saveObject, readObject: (root, id) => readEntry(root, id, true), readThumbnail, saveThumbnail, listMetadata, saveMetadata };
