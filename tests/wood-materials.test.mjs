import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { woodTextures, woodMaterials } from '../src/wood-materials.mjs';
import { defaultMaterials, validMaterial, filterMaterials, mergeMaterials, textureFallback } from '../src/material-data.mjs';

test('wood catalogue contains 14 distinct offline materials', async () => {
  const records = woodMaterials();
  assert.equal(records.length, 14);
  assert.equal(new Set(records.map(m => m.id)).size, 14);
  assert.ok(records.every(validMaterial));
  assert.equal(filterMaterials(defaultMaterials(), 'plyty drewniane')[0].items.length, 14);
  assert.equal(filterMaterials(defaultMaterials(), 'dab czeczot')[0].items[0].id, 'wood-oak-burl');
  for (const record of records) {
    const spec = woodTextures[record.texture.textureId];
    assert.equal(textureFallback(record.texture), spec.fallback);
    const bytes = await readFile(new URL('../src/assets/wood/' + spec.fileName, import.meta.url));
    assert.deepEqual([...bytes.subarray(0, 3)], [255, 216, 255]);
  }
  const edited = { ...records[0], texture: { ...records[0].texture, widthMm: 900 } };
  assert.deepEqual(mergeMaterials([edited]).find(m => m.id === edited.id), edited);
  assert.equal(validMaterial({ ...records[0], texture: { ...records[0].texture, textureId: '../bad' } }), false);
});
