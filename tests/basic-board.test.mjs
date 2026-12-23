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
import { validateProject } from '../src/project-data.mjs';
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
  assert.deepEqual(collectCutList([board]), [['Płyta podstawowa 1', 'Płyta', 18, 830, 420, 0, 0, '']]);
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
