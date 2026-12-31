import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as THREE from 'three';
import { defaultBasicBoard, basicBoardError } from '../src/scene-object-data.mjs';
import { createBasicBoard } from '../src/basic-board.js';
import { disposeSceneObject } from '../src/scene-nodes.js';
import { collectCutList } from '../src/cut-list.mjs';
import { defaultCabinet, validateProject } from '../src/project-data.mjs';
import { withGrainRotation } from '../src/board-grain.mjs';
import { createCabinet, disposeCabinet } from '../src/cabinet.js';
import { displayScene } from '../src/view-materials.js';
import files from '../src/project-file.js';

test('a basic board is a single rectangular cutting blank with independent length and width', t => {
  const data = defaultBasicBoard();
  data.dimensions = { length: 83, width: 42, thickness: 1.8 };
  data.position = { x: 10, y: 5, z: 12 };
  const board = createBasicBoard(data);
  t.after(() => disposeSceneObject(board));
  board.group.name = 'Płyta podstawowa 1';
  const bounds = new THREE.Box3().setFromObject(board.group);
  assert.deepEqual(bounds.min.toArray().map(value => Number(value.toFixed(5))), [-31.5, 5, -9]);
  assert.deepEqual(bounds.max.toArray().map(value => Number(value.toFixed(5))), [51.5, 6.8, 33]);
  assert.deepEqual(collectCutList([board]), [['Płyta podstawowa 1', 'Płyta', 18, 830, 420, 0, 0, 'Bez przypisania']]);
});

test('CUBI 26 preserves a basic board and its assigned material', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cubi-basic-board-'));
  t.after(() => rm(dir, {recursive:true, force:true}));
  const file = join(dir, 'board.cubi');
  const data = defaultBasicBoard();
  assert.equal(basicBoardError(data), '');
  assert.match(basicBoardError({ ...data, dimensions: { ...data.dimensions, width: 0 } }), /wymiary/);
  const object = { ...data, materials: { panel: 'solid-white' } };
  await files.writeProject(file, [object]);
  assert.deepEqual(await files.readProject(file), [object]);
  assert.throws(() => validateProject({ format: 'cubicraft', version: 25, objects: [object] }));
});

test('saved grain rotations control both the texture and cut list on individual boards', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cubi-board-grain-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'grain.cubi');
  const data = defaultBasicBoard();
  data.dimensions = { length: 83, width: 42, thickness: 1.8 };
  const basic = withGrainRotation(data, 'panel', true);
  const cabinet = defaultCabinet();
  cabinet.interior.items = [{ type: 'shelves', mode: 'equal', count: 1, thickness: 1.8, sideClearance: 0 }];
  const rotated = ['body/top', 'fronts/0', 'interior/item/shelf/0']
    .reduce((record, key) => withGrainRotation(record, key, true), cabinet);
  await files.writeProject(file, [basic, rotated], 'mm');
  const [loadedBasic, loadedCabinet] = await files.readProject(file);
  assert.deepEqual(loadedBasic.rotatedGrain, ['panel']);
  assert.deepEqual(loadedCabinet.rotatedGrain, rotated.rotatedGrain);
  assert.equal(Object.hasOwn(withGrainRotation(loadedBasic, 'panel', false), 'rotatedGrain'), false);

  const board = createBasicBoard(loadedBasic);
  const furniture = createCabinet(loadedCabinet);
  t.after(() => { disposeSceneObject(board); disposeCabinet(furniture); });
  assert.deepEqual(collectCutList([board])[0].slice(2, 5), [18, 420, 830]);

  const scene = new THREE.Scene();
  scene.add(board.group, furniture.group);
  const map = new THREE.Texture();
  t.after(() => map.dispose());
  const finish = { map, color: new THREE.Color('white'), opacity: 1 };
  const shown = displayScene(scene, { type: 'orbit', detail: 'texture' }, null, () => finish);
  for (const [key, faceAxis, alongAxis] of [
    ['panel', 1, 2], ['body/top/0', 1, 2], ['fronts/0', 2, 0], ['interior/item/shelf/0', 1, 2]
  ]) {
    const { mesh, object } = shown.objects.find(({ object }) => object.userData.board?.key === key);
    const { position, normal, uv } = mesh.geometry.attributes;
    const face = Array.from({ length: position.count }, (_, i) => i)
      .filter(i => normal.getComponent(i, faceAxis) > 0.99);
    assert.ok(face.length > 0, key);
    for (const i of face) {
      const expected = position.getComponent(i, alongAxis) + object.position.getComponent(alongAxis);
      assert.ok(Math.abs(uv.getY(i) - expected) < 1e-5, key);
    }
  }
});
