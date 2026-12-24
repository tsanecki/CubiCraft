import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as THREE from 'three';
import { boardMachining, operationOutlines } from '../src/board-machining.mjs';
import { createBasicBoard } from '../src/basic-board.js';
import { collectCutList } from '../src/cut-list.mjs';
import { defaultBasicBoard } from '../src/scene-object-data.mjs';
import { disposeSceneObject } from '../src/scene-nodes.js';
import { validateProject } from '../src/project-data.mjs';
import files from '../src/project-file.js';

const circle = { type: 'circle', face: 'A', depth: null, center: [15, 15], diameter: 4 };
const pocket = { type: 'rectangle', face: 'A', depth: 0.6, corner: [23, 24], width: 10, height: 7 };
const groove = { type: 'groove', face: 'B', depth: 0.4, start: [40, 20], end: [50, 20], width: 1, count: 3, spacing: 2 };
const notch = { type: 'polygon', face: 'A', depth: null, points: [[-5, 39], [7, 42], [6, 48], [-4, 49]] };

test('a circular machining outline retains its nominal diameter along both board axes', () => {
  const [outline] = operationOutlines({ ...circle, diameter: 3.5 });
  for (const axis of [0, 1]) {
    const coordinates = outline.map(point => point[axis]);
    assert.equal(Math.max(...coordinates) - Math.min(...coordinates), 3.5);
  }
});

test('holes, pockets, open notches and repeated grooves remove real 3D material', t => {
  const data = { ...defaultBasicBoard(), machining: [circle, pocket, groove, notch] };
  const board = createBasicBoard(data);
  t.after(() => disposeSceneObject(board));
  board.group.updateMatrixWorld(true);
  const panel = board.group.children[0];
  const hit = (x, z, fromTop = true) => new THREE.Raycaster(
    new THREE.Vector3(x - 30, fromTop ? 5 : -5, z - 30), new THREE.Vector3(0, fromTop ? -1 : 1, 0)
  ).intersectObject(panel, false)[0]?.point.y;
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' != ' + b);
  assert.equal(hit(15, 15), undefined);
  assert.equal(hit(15, 15, false), undefined);
  assert.equal(hit(2, 45), undefined);
  near(hit(27, 26), 1.2);
  near(hit(27, 26, false), 0);
  for (const z of [20, 22, 24]) near(hit(45, z, false), 0.4);
  near(hit(45, 21, false), 0);
  near(hit(45, 24), 1.8);
  assert.equal(operationOutlines(groove).length, 3);
});

test('overlapping pockets on opposite faces can create a through opening', t => {
  const flipped = { ...pocket, face: 'B', depth: 1.3, corner: [25, 24] };
  const data = { ...defaultBasicBoard(), machining: [pocket, flipped] };
  const board = createBasicBoard(data);
  t.after(() => disposeSceneObject(board));
  board.group.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(new THREE.Vector3(-3, 5, -4), new THREE.Vector3(0, -1, 0));
  assert.equal(ray.intersectObject(board.group.children[0], false).length, 0);
});

test('a cut can shorten the result but the original blank stays in the cut list', t => {
  const data = { ...defaultBasicBoard(), machining: [
    { type: 'rectangle', face: 'A', depth: null, corner: [-1, -1], width: 6, height: 62 }
  ] };
  const board = createBasicBoard(data);
  t.after(() => disposeSceneObject(board));
  const bounds = new THREE.Box3().setFromObject(board.group);
  assert.equal(bounds.getSize(new THREE.Vector3()).x, 55);
  assert.deepEqual(collectCutList([board])[0].slice(2, 5), [18, 600, 600]);
});

test('invalid depths and detached pieces are rejected and CUBI 27 preserves the tool settings', async t => {
  const data = defaultBasicBoard();
  assert.match(boardMachining(data.dimensions, [{ ...circle, depth: 2 }]).error, /Głębokość/);
  assert.match(boardMachining(data.dimensions, [
    { type: 'rectangle', face: 'A', depth: null, corner: [25, -1], width: 2, height: 62 }
  ]).error, /rozdzielają/);
  assert.match(boardMachining(data.dimensions, [{ ...circle, center: [-20, -20] }]).error, /nie zachodzi/);
  const dir = await mkdtemp(join(tmpdir(), 'cubi-machining-'));
  t.after(() => rm(dir, {recursive:true, force:true}));
  const file = join(dir, 'machining.cubi');
  const machined = { ...data, machining: [circle, pocket, groove, notch], materials: { panel: 'solid-white' } };
  await files.writeProject(file, [data, machined]);
  assert.deepEqual(await files.readProject(file), [data, machined]);
  assert.throws(() => validateProject({ format: 'cubicraft', version: 26, objects: [machined] }), /CUBI 27/);
});
