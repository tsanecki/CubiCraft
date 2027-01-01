import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import test from 'node:test';
import crc32 from 'buffer-crc32';
import { defaultLibraryObjects } from '../src/object-library-presets.js';
import { libraryDimensions, objectCategories, objectThumbnailSize, validLibraryEntry } from '../src/object-library-data.mjs';
import { validateExternalMesh } from '../src/external-mesh-data.mjs';
import { setupObjectThumbnails } from '../src/object-thumbnail.js';
import store from '../src/object-library-store.cjs';

test('modele startowe pokrywają wszystkie kategorie, a rura zachowuje średnicę i długość', () => {
  const objects = defaultLibraryObjects();
  assert.deepEqual(new Set(objects.map(({ category }) => category)), new Set(Object.keys(objectCategories)));
  assert.ok(objects.filter(({ category }) => category === 'plumbing').length >= 3);
  for (const { bytes, dimensions, size } of objects) {
    validateExternalMesh(bytes);
    libraryDimensions(bytes, size).forEach((value, i) => assert.ok(Math.abs(value - dimensions[i]) < 0.011));
  }
  assert.deepEqual(libraryDimensions(objects.find(({ id }) => id === 'pipe').bytes, 25), [25, 5, 5]);
});

test('model zaworu GROHE zachowuje rozetę Ø55 oraz wykończenie chromowane', () => {
  const valve = defaultLibraryObjects().find(({ id }) => id === 'grohe-22032000');
  assert.equal(valve.category, 'plumbing');
  assert.equal(valve.materialId, 'other-chrome');
  assert.deepEqual(libraryDimensions(valve.bytes, valve.size), [5.5, 5.5, 7.1]);
});

test('biblioteka lokalna przechowuje metadane osobno od odczytu siatki', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'cubicraft-object-library-'));
  try {
    const { bytes, size, category } = defaultLibraryObjects()[0];
    const entries = await Promise.all(['Mój zlew', 'Drugi zlew'].map(name =>
      store.saveObject(directory, { name, size, category }, bytes)));
    assert.ok(entries.every(validLibraryEntry));
    assert.notEqual(entries[0].id, entries[1].id);
    const list = await store.listObjects(directory);
    assert.deepEqual(list.sort((a, b) => a.id.localeCompare(b.id)), entries.slice().sort((a, b) => a.id.localeCompare(b.id)));
    assert.equal(Object.hasOwn(list[0], 'bytes'), false);
    const loaded = await store.readObject(directory, entries[0].id);
    assert.deepEqual(loaded.bytes, bytes);
    await assert.rejects(store.readObject(directory, '../outside'));
    await assert.rejects(store.saveObject(directory, { name: 'Nieprawidłowy', size, category: 'nieznana' }, bytes));
    await assert.rejects(store.saveObject(directory, { name: 'Za krótki', size, category }, bytes.slice(0, 3)));
    assert.equal((await store.listObjects(directory)).length, 2);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

function thumbnailPng(width, height) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // Eight bits per channel.
  header[9] = 2; // RGB.
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    return Buffer.concat([length, body, crc32(body)]);
  };
  const bytes = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.alloc((width * 3 + 1) * height))),
    chunk('IEND', Buffer.alloc(0))
  ]);
  return 'data:image/png;base64,' + bytes.toString('base64');
}

test('miniatury modeli startowych i własnych są ponownie wczytywane bez odczytu siatki', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'cubicraft-object-thumbnails-'));
  try {
    const preset = defaultLibraryObjects()[0];
    const imported = await store.saveObject(directory, preset, preset.bytes);
    const { width, height } = objectThumbnailSize;
    const image = thumbnailPng(width, height);
    assert.equal(await store.readThumbnail(directory, imported.id), null);
    await store.saveThumbnail(directory, imported.id, image);
    await store.saveThumbnail(directory, preset.id, image);
    await assert.rejects(store.saveThumbnail(directory, preset.id, thumbnailPng(width - 1, height)));
    await assert.rejects(store.saveThumbnail(directory, '../outside', image));
    assert.equal(await store.readThumbnail(directory, preset.id), image);

    let reads = 0;
    const api = {
      readObjectThumbnail(id) { reads++; return store.readThumbnail(directory, id); },
      readLibraryObject() { assert.fail('Cachowana miniatura nie wymaga siatki.'); },
      saveObjectThumbnail() { assert.fail('Cachowana miniatura nie powinna być zapisywana ponownie.'); }
    };
    const thumbnail = setupObjectThumbnails(api);
    assert.deepEqual(await Promise.all([thumbnail(imported), thumbnail(imported)]), [image, image]);
    assert.equal(await thumbnail(imported), image);
    assert.equal(reads, 1);
    assert.equal(await setupObjectThumbnails(api)(imported), image);
    assert.equal(reads, 2);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
