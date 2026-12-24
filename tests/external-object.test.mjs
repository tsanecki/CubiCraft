import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync, zipSync } from 'fflate';
import { createExternalObject, parseExternalObject } from '../src/external-object.js';
import { validateExternalMesh } from '../src/external-mesh-data.mjs';
import { collectCutList } from '../src/cut-list.mjs';
import { identityRotation } from '../src/scene-object-data.mjs';
import { disposeSceneObject } from '../src/scene-nodes.js';
import files from '../src/project-file.js';

const obj = 'v 4 5 6\nv 14 5 6\nv 4 25 36\nf 1 2 3\n';
const metadata = {
  type: 'externalObject', assetId: '0123456789abcdef0123456789abcdef', name: 'Model', size: 75,
  position: { x: 10, y: 1.5, z: -6 }, rotation: identityRotation(), hiddenParts: []
};

test('OBJ normalizes the pivot to the base and preserves proportions at the chosen size', t => {
  const parsed = parseExternalObject({ format: 'obj', text: obj });
  assert.equal(parsed.metersPerUnit, null);
  assert.equal(parsed.span, 30);
  validateExternalMesh(parsed.bytes);
  const item = createExternalObject(metadata, parsed.bytes);
  t.after(() => disposeSceneObject(item));
  const { length, height, width } = item.dimensions;
  assert.ok(Math.abs(length - 25) < 1e-5);
  assert.ok(Math.abs(height - 50) < 1e-5);
  assert.equal(width, 75);
  assert.equal(item.group.children[0].geometry.boundingBox.min.y, 0);
  assert.deepEqual(collectCutList([item]), []);
  assert.throws(() => parseExternalObject({ format: 'obj', text: 'v 1 2 3\n' }), /powierzchni/);
});

test('CUBI embeds imported models, converts their physical size and rejects missing or corrupt assets', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cubi-imported-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const source = join(dir, 'source.obj');
  const file = join(dir, 'project.cubi');
  await writeFile(source, obj);
  const { bytes } = parseExternalObject({ format: 'obj', text: await readFile(source, 'utf8') });
  const objects = [{ ...metadata, meshData: bytes }];
  await files.writeProject(file, objects, 'm');
  await rm(source);
  const entries = unzipSync(await readFile(file));
  const saved = JSON.parse(new TextDecoder().decode(entries['project.json']));
  const asset = 'models/' + metadata.assetId + '.bin';
  assert.equal(saved.version, 31);
  assert.equal(saved.unit, 'm');
  assert.equal(saved.objects[0].size, 0.75);
  assert.equal(saved.objects[0].position.y, 0.015);
  assert.deepEqual(entries[asset], bytes);
  assert.deepEqual(await files.readProject(file), objects);

  await writeFile(file, zipSync({ 'project.json': entries['project.json'] }));
  await assert.rejects(files.readProject(file), /Brak siatki/);
  const invalid = Uint8Array.from(bytes);
  new DataView(invalid.buffer).setFloat32(0, NaN, true);
  await writeFile(file, zipSync({ ...entries, [asset]: invalid }));
  await assert.rejects(files.readProject(file), /Nieprawidłowe dane siatki/);
});
