import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as THREE from 'three';
import { createBasicBoard } from '../src/basic-board.js';
import { createBasicShape } from '../src/basic-shape.js';
import { createCabinet } from '../src/cabinet.js';
import { createExternalObject } from '../src/external-object.js';
import { applyFittedCuts, fitObject, fittingBoardKey, withoutFittings } from '../src/furniture-fitting.js';
import { defaultCabinet } from '../src/project-data.mjs';
import files from '../src/project-file.js';
import { disposeSceneObject } from '../src/scene-nodes.js';
import { defaultBasicBoard, defaultBasicShape, identityRotation } from '../src/scene-object-data.mjs';
import { booleanBoardOutline } from '../src/solid-machining.mjs';

function ringTool() {
  const square = radius => [new THREE.Vector2(-radius, -radius), new THREE.Vector2(radius, -radius),
    new THREE.Vector2(radius, radius), new THREE.Vector2(-radius, radius)];
  const ring = new THREE.Shape(square(0.5));
  ring.holes.push(new THREE.Path(square(0.4).reverse()));
  const geometry = new THREE.ExtrudeGeometry(ring, { bevelEnabled: false, depth: 1 });
  geometry.rotateX(-Math.PI / 2);
  const vertices = geometry.getAttribute('position').array;
  const packed = new Float32Array(vertices.length * 3);
  packed.set(vertices.map(value => Math.abs(value) < 1e-10 ? 0 : value));
  geometry.dispose();
  return createExternalObject({
    type: 'externalObject', assetId: '0123456789abcdef0123456789abcdef', name: 'Umywalka', size: 20,
    position: { x: 0, y: 0, z: 0 }, rotation: identityRotation(), hiddenParts: []
  }, new Uint8Array(packed.buffer));
}

function hitsBoard(item, key, x, z) {
  item.group.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(new THREE.Vector3(x, 500, z), new THREE.Vector3(0, -1, 0));
  return ray.intersectObject(item.group, true).some(({ object }) => object.userData.board && fittingBoardKey(object) === key);
}

test('fitting an imported ring removes the enclosed offcut by default and replays after saving', async t => {
  const tool = ringTool();
  const board = createBasicBoard(defaultBasicBoard());
  const keepFragments = createBasicBoard(defaultBasicBoard());
  t.after(() => [tool, board, keepFragments].forEach(disposeSceneObject));
  assert.equal(fitObject(tool, [board]), 1);
  assert.equal(hitsBoard(board, 'panel', 0, 0), false);
  assert.equal(hitsBoard(board, 'panel', 20, 0), true);
  assert.equal(booleanBoardOutline(board.data, board.fittedCuts).length, 2);
  assert.equal(fitObject(tool, [keepFragments], { removeLooseFragments: false }), 1);
  assert.equal(hitsBoard(keepFragments, 'panel', 0, 0), true);
  assert.equal(hitsBoard(keepFragments, 'panel', 9, 0), false);

  const dir = await mkdtemp(join(tmpdir(), 'cubicraft-fitting-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'project.cubi');
  // The cut must remain usable after the imported object is deleted.
  await files.writeProject(file, [board, keepFragments].map(({ data, fittedCuts }) => ({ ...data, fittedCuts })), 'mm');
  for (const [index, { fittedCuts, ...data }] of (await files.readProject(file)).entries()) {
    const reopened = createBasicBoard(data);
    t.after(() => disposeSceneObject(reopened));
    applyFittedCuts(reopened, fittedCuts);
    assert.equal(fittedCuts[0].removeLooseFragments, index === 0);
    assert.equal(hitsBoard(reopened, 'panel', 0, 0), index === 1);
  }
});

test('removing a fitting from one cabinet panel rebuilds it and keeps the remaining cuts', t => {
  const data = defaultCabinet();
  const cabinet = createCabinet(data);
  const tool = createBasicShape({ ...defaultBasicShape(), dimensions: { length: 10, width: 10, height: 150 } });
  const rebuilt = createCabinet(data);
  t.after(() => [cabinet, tool, rebuilt].forEach(disposeSceneObject));
  assert.equal(fitObject(tool, [cabinet]), 2);
  const { boardKeys } = cabinet.fittedCuts[0];
  assert.deepEqual(boardKeys.toSorted(), ['body/bottom', 'body/top']);
  const cuts = withoutFittings(cabinet, new Map([[0, new Set(['body/top'])]]));
  applyFittedCuts(rebuilt, cuts);
  assert.equal(hitsBoard(rebuilt, 'body/top', 0, 0), true);
  assert.equal(hitsBoard(rebuilt, 'body/bottom', 0, 0), false);
});

test('fitting joins profile slices before discarding the smaller piece of a cabinet side', t => {
  const data = defaultCabinet();
  data.joints.topLeft = 'miter';
  data.top = { type: 'rail', front: { width: 10, orientation: 'vertical' }, rear: { width: 10, orientation: 'horizontal' } };
  const cabinet = createCabinet(data);
  const tool = createBasicShape({
    ...defaultBasicShape(), dimensions: { length: 5, width: 80, height: 1 }, position: { x: -29, y: 20, z: 0 }
  });
  t.after(() => [cabinet, tool].forEach(disposeSceneObject));
  const side = cabinet.group.getObjectByProperty('name', 'Lewy bok');
  assert.ok(side?.children.length > 1);
  fitObject(tool, [cabinet]);
  const { min, max } = new THREE.Box3().setFromObject(side);
  assert.ok(Math.abs(min.y - 21) < 1e-5);
  assert.ok(max.y > 79);
});

test('a fully removed board can be restored and legacy cuts retain disconnected fragments', t => {
  const data = defaultBasicBoard();
  const board = createBasicBoard(data);
  const legacy = createBasicBoard(data);
  const ring = ringTool();
  const box = createBasicShape({ ...defaultBasicShape(), dimensions: { length: 100, width: 100, height: 10 } });
  const restored = createBasicBoard(data);
  t.after(() => [board, legacy, ring, box, restored].forEach(disposeSceneObject));
  const panel = board.group.children[0];
  assert.equal(fitObject(box, [board]), 1);
  assert.equal(hitsBoard(board, 'panel', 0, 0), false);
  assert.equal(board.group.children[0], panel);
  applyFittedCuts(restored, withoutFittings(board, new Map([[0, new Set(['panel'])]])));
  assert.equal(hitsBoard(restored, 'panel', 0, 0), true);

  fitObject(ring, [restored]);
  const [{ boardKeys, removeLooseFragments, ...oldCut }] = restored.fittedCuts;
  applyFittedCuts(legacy, [oldCut]);
  assert.equal(hitsBoard(legacy, 'panel', 0, 0), true);
  assert.deepEqual(legacy.fittedBoards, [['panel']]);
});
