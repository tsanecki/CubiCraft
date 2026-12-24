import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as THREE from 'three';
import { unzipSync } from 'fflate';
import { createBasicBoard } from '../src/basic-board.js';
import { createBasicShape } from '../src/basic-shape.js';
import { collectCutList } from '../src/cut-list.mjs';
import { validateProject } from '../src/project-data.mjs';
import files from '../src/project-file.js';
import { disposeSceneObject } from '../src/scene-nodes.js';
import { basicBoardError, basicShapeError, defaultBasicBoard, defaultBasicShape } from '../src/scene-object-data.mjs';
import { booleanBoardError, booleanBoardOutline, captureBooleanTool } from '../src/solid-machining.mjs';

function shape(kind, dimensions, position = { x: 0, y: 0, z: 0 }) {
  return { ...defaultBasicShape(), shape: kind, dimensions, position };
}

function withTool(board, tool, mode) {
  return { ...board, booleanMachining: [...(board.booleanMachining ?? []), captureBooleanTool(board, tool, mode, tool.type)] };
}

function topHit(item, x, z) {
  item.group.updateMatrixWorld(true);
  return new THREE.Raycaster(new THREE.Vector3(x, 500, z), new THREE.Vector3(0, -1, 0))
    .intersectObject(item.group.children[0], false)[0]?.point.y;
}

test('all four solid shapes use a base pivot and stay out of the cut list', t => {
  for (const [kind, dimensions, expected] of [
    ['box', { length: 10, width: 20, height: 30 }, [10, 30, 20]],
    ['sphere', { diameter: 10 }, [10, 10, 10]],
    ['cylinder', { diameter: 10, height: 30 }, [10, 30, 10]],
    ['cone', { diameter: 10, height: 30 }, [10, 30, 10]]
  ]) {
    const data = shape(kind, dimensions);
    assert.equal(basicShapeError(data), '');
    const item = createBasicShape(data);
    t.after(() => disposeSceneObject(item));
    const bounds = new THREE.Box3().setFromObject(item.group);
    assert.ok(Math.abs(bounds.min.y) < 1e-6);
    assert.deepEqual(bounds.getSize(new THREE.Vector3()).toArray(), expected);
    assert.deepEqual(collectCutList([item]), []);
  }
});

test('a rotated board uses a rotated cylinder snapshot and keeps the original blank dimensions', t => {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  const board = { ...defaultBasicBoard(), position: { x: 20, y: 3, z: 15 },
    rotation: { x: q.x, y: q.y, z: q.z, w: q.w } };
  const tool = shape('cylinder', { diameter: 10, height: 10 }, { x: 20, y: 0, z: 5 });
  const data = withTool(board, tool, 'subtract');
  tool.position.x = 100;
  tool.dimensions.diameter = 3;
  assert.equal(basicBoardError(data), '');
  const item = createBasicBoard(data);
  t.after(() => disposeSceneObject(item));
  assert.equal(topHit(item, 20, 5), undefined);
  assert.ok(Math.abs(topHit(item, 20, 15) - 4.8) < 1e-6);
  assert.equal(booleanBoardOutline(data).length, 2);
  assert.deepEqual(collectCutList([item])[0].slice(2, 5), [18, 600, 600]);
});

test('a tilted tool cuts according to its full three-dimensional orientation', t => {
  const tool = shape('box', { length: 12, width: 6, height: 8 }, { x: 4, y: 4, z: 0 });
  tool.rotation = { x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 };
  const item = createBasicBoard(withTool(defaultBasicBoard(), tool, 'subtract'));
  t.after(() => disposeSceneObject(item));
  assert.equal(topHit(item, 0, 0), undefined);
  assert.ok(Math.abs(topHit(item, 5, 0) - 1.8) < 1e-6);
});

test('intersection uses the finished solid of another board and preserves manual machining', t => {
  const pocket = { type: 'rectangle', face: 'A', depth: 0.6, corner: [32, 32], width: 4, height: 5 };
  const hole = { type: 'circle', face: 'A', depth: null, center: [10, 10], diameter: 4 };
  const base = { ...defaultBasicBoard(), machining: [pocket] };
  const sourceBoard = { ...defaultBasicBoard(), dimensions: { length: 20, width: 20, thickness: 5 }, machining: [hole] };
  const source = withTool(sourceBoard, shape('box', { length: 2, width: 5, height: 6 }, { x: -9.5, y: 0, z: 5 }), 'subtract');
  const data = withTool(base, source, 'intersect');
  assert.equal(basicBoardError(data), '');
  const item = createBasicBoard(data);
  t.after(() => disposeSceneObject(item));
  assert.equal(topHit(item, 0, 0), undefined);
  assert.equal(topHit(item, -9, 5), undefined);
  assert.equal(topHit(item, 12, 0), undefined);
  assert.ok(Math.abs(topHit(item, 4, 4) - 1.2) < 1e-6);
  assert.ok(Math.abs(topHit(item, 8, 8) - 1.8) < 1e-6);
});

test('empty, tangent and disconnected results are rejected, but enclosed cavities are allowed', () => {
  const board = defaultBasicBoard();
  const box = shape('box', { length: 100, width: 100, height: 10 });
  assert.match(booleanBoardError(withTool(board, box, 'subtract')), /całą płytę/);
  const distant = { ...box, position: { x: 80, y: 0, z: 0 } };
  assert.match(booleanBoardError(withTool(board, distant, 'intersect')), /wspólnej objętości/);
  const divider = shape('box', { length: 4, width: 100, height: 5 });
  assert.match(booleanBoardError(withTool(board, divider, 'subtract')), /osobne części/);
  const cavity = shape('sphere', { diameter: 0.5 }, { x: 0, y: 0.3, z: 0 });
  assert.equal(booleanBoardError(withTool(board, cavity, 'subtract')), '');
});

test('CUBI persists solids and tool snapshots even when the source object is absent', async t => {
  const folder = await mkdtemp(join(tmpdir(), 'cubi-solids-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const file = join(folder, 'solids.cubi');
  const cone = shape('cone', { diameter: 20, height: 15 }, { x: 3, y: 0, z: 2 });
  const board = withTool(defaultBasicBoard(), cone, 'subtract');
  const objects = [shape('sphere', { diameter: 8 }), board];
  await files.writeProject(file, objects);
  assert.deepEqual(await files.readProject(file), objects);
  const saved = JSON.parse(new TextDecoder().decode(unzipSync(await readFile(file))['project.json']));
  assert.equal(saved.version, 30);
  assert.throws(() => validateProject({ format: 'cubicraft', version: 27, objects: [board] }), /CUBI 28/);
  const invalid = withTool(defaultBasicBoard(), { ...cone, position: { x: 100, y: 0, z: 0 } }, 'intersect');
  await assert.rejects(files.writeProject(file, [invalid]), /wspólnej objętości/);
  assert.deepEqual(await files.readProject(file), objects);
});
