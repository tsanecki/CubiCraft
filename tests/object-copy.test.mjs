import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCabinet } from '../src/cabinet.js';
import { makeCamera, wallCamera } from '../src/view-cameras.mjs';
import { defaultCabinet } from '../src/project-data.mjs';
import { createBasicBoard } from '../src/basic-board.js';
import { defaultBasicBoard, identityRotation } from '../src/scene-object-data.mjs';
import { createExternalObject } from '../src/external-object.js';
import { disposeSceneObject, hiddenSceneParts, removeSceneParts } from '../src/scene-nodes.js';
import { copyAxes, copyDelta, copyLayout, copyPosition, copyPositionError, copyRecords, copySpan, createGhost, prepareCopies } from '../src/object-copy.js';

test('clipboard snapshots remap nested groups and rebuild independent furniture with its materials and hidden parts', t => {
  const cabinet = { ...defaultCabinet(), hiddenParts: ['fronts'], materials: { body: 'solid-white' },
    removedParts: ['body/left'], displayName: 'Narożna' };
  const group = { type: 'group', name: 'Para', visible: true, members: [3, 1] };
  const parent = { ...group, name: 'Zestaw', members: [4] };
  const snapshot = copyRecords([{}, cabinet, {}, defaultBasicBoard(), group, parent], [1, 3, 4, 5]);
  cabinet.dimensions.width += 8;
  assert.deepEqual(snapshot[2].members, [1, 0]);
  assert.deepEqual(snapshot[3].members, [2]);
  const factories = { cabinet: createCabinet, basicBoard: createBasicBoard };
  for (let i = 0; i < 2; i++) {
    const { copies, items } = prepareCopies(snapshot, [], factories);
    t.after(() => { for (const item of items.values()) disposeSceneObject(item); });
    const copy = items.get(copies[0]);
    assert.equal(copy.data.dimensions.width, defaultCabinet().dimensions.width);
    assert.deepEqual(hiddenSceneParts(copy.group), ['fronts']);
    assert.equal(copy.group.getObjectByName('Korpus').userData.materialId, 'solid-white');
    assert.deepEqual(copy.removedParts, ['body/left']);
    assert.equal(copies[0].displayName, 'Narożna');
    copy.data.dimensions.width += 5;
  }
});

test('preview borrows geometry, preserves source materials and measures rotated width across the whole selection', t => {
  const data = defaultBasicBoard();
  data.dimensions.width = 40;
  const first = createBasicBoard(data), second = createBasicBoard(defaultBasicBoard());
  t.after(() => [first, second].forEach(disposeSceneObject));
  first.group.rotation.y = Math.PI / 2;
  second.group.position.x = 50;
  const groups = [first.group, second.group];
  const { right, up } = copyAxes({ type: 'orbit' });
  assert.ok(Math.abs(copySpan(groups, right) - 100) < 1e-6);
  assert.ok(copyPositionError([first, second], up.clone().negate()));
  assert.equal(copyPositionError([first, second], right.clone().multiplyScalar(-100)), '');
  const source = first.group.children[0];
  let disposed = false;
  source.geometry.addEventListener('dispose', () => { disposed = true; });
  const ghost = createGhost(groups);
  const overlay = new THREE.Scene();
  overlay.add(ghost.group);
  const preview = ghost.group.children[0];
  assert.equal(preview.geometry, source.geometry);
  assert.notEqual(preview.material, source.material);
  assert.ok(preview.material.transparent && preview.material.opacity < 1);
  for (const axis of [right, up, right.clone().negate(), up.clone().negate()]) {
    const delta = axis.clone().multiplyScalar(100);
    ghost.update(delta, false);
    assert.deepEqual(ghost.group.position, delta);
    assert.equal(first.group.position.length(), 0);
    assert.equal(source.material.opacity, 1);
  }
  ghost.dispose();
  assert.equal(overlay.children.length, 0);
  assert.equal(disposed, false);
});

test('top view moves in the floor plane and elevation follows the selected wall', () => {
  const along = new THREE.Vector3(0.6, 0, 0.8);
  const room = { walls: [{ id: 'edge1', frame: { along } }] };
  const top = copyAxes({ type: 'plan', direction: 'top' }, room);
  assert.deepEqual(top.up.toArray(), [0, 0, -1]);
  const wall = copyAxes({ type: 'plan', direction: 'edge1' }, room);
  assert.deepEqual(wall.right, along);
  assert.deepEqual(wall.up.toArray(), [0, 1, 0]);
});

test('imported models get fresh asset IDs and independent data on every paste', t => {
  const data = { type: 'externalObject', name: 'Model', assetId: 'a'.repeat(32), size: 35, hiddenParts: [],
    rotation: identityRotation(), position: { x: 0, y: 0, z: 0 }, meshData: new Uint8Array(108) };
  const ids = new Set([data.assetId]);
  for (let i = 0; i < 2; i++) {
    const { copies, items } = prepareCopies([data], [data], { externalObject: createExternalObject });
    const item = items.get(copies[0]);
    t.after(() => disposeSceneObject(item));
    ids.add(item.data.assetId);
    assert.deepEqual(item.bytes, data.meshData);
    assert.notEqual(item.bytes, data.meshData);
  }
  assert.equal(ids.size, 3);
});

test('changing direction replaces the preview, Escape cancels and fast repeated pastes commit once each', async () => {
  const { showCopyDialog } = await import('../src/copy-dialog.js');
  const dialog = new EventTarget();
  const elements = new Map();
  dialog.querySelector = selector => {
    if (!elements.has(selector)) elements.set(selector, new EventTarget());
    return elements.get(selector);
  };
  dialog.querySelectorAll = () => [];
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; };
  const input = dialog.querySelector('input');
  Object.defineProperty(input, 'valueAsNumber', { get: () => Number(input.value) });
  const key = value => dialog.dispatchEvent(Object.assign(new Event('keydown'), { key: value }));
  const overlay = new THREE.Scene();
  const commits = [], finished = [];
  const start = () => showCopyDialog(dialog, overlay, () => {}, {
    groups: [], title: 'Duplikuj', width: 25, height: 40,
    place: (x, y) => ({ delta: new THREE.Vector3(x, y, 0), error: y < 0 ? 'Podłoga' : '',
      commit() { commits.push([x, y]); } }),
    finish: accepted => finished.push(accepted)
  });
  start();
  assert.equal(overlay.children[0].position.x, 25);
  key('ArrowDown');
  key('Enter');
  assert.equal(commits.length, 0);
  dialog.dispatchEvent(new Event('cancel'));
  assert.equal(overlay.children.length, 0);
  start();
  key('ArrowUp');
  dialog.querySelector('[data-adjoin]').dispatchEvent(new Event('click'));
  key('Enter');
  start();
  dialog.dispatchEvent(new Event('close'));
  key('ArrowLeft');
  key('Enter');
  key('Enter');
  assert.deepEqual(commits, [[0, 40], [-25, 0]]);
  assert.deepEqual(finished, [false, true, true]);
  assert.equal(overlay.children.length, 0);
});

test('without a camera cabinet directions and pitch follow the body after rotation', t => {
  for (const [angle, right] of [[0, [60, 0, 0]], [90, [0, 0, -60]], [-90, [0, 0, 60]], [180, [-60, 0, 0]]]) {
    const data = defaultCabinet();
    data.dimensions.depth = 35;
    const half = THREE.MathUtils.degToRad(angle) / 2;
    data.rotation = { x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) };
    const item = createCabinet(data);
    t.after(() => disposeSceneObject(item));
    if (angle === 90) assert.equal(copySpan([item.group], new THREE.Vector3(1, 0, 0)), 35);
    for (const view of [{ type: 'orbit' }, { type: 'plan', direction: 'top' }, { type: 'plan', direction: 'side' }]) {
      const plan = copyLayout([item], view);
      assert.equal(plan.width, 60);
      assert.equal(plan.height, 82);
      assert.deepEqual(copyDelta(plan, plan.width, 0).toArray(), right);
      assert.deepEqual(copyDelta(plan, -plan.width, 0).toArray(), right.map(n => n ? -n : 0));
      assert.deepEqual(copyDelta(plan, 0, plan.height).toArray(), [0, 82, 0]);
      assert.deepEqual(copyDelta(plan, 0, -plan.height).toArray(), [0, -82, 0]);
    }
  }
});

test('left and right follow the screen from both sides of a cabinet while keeping the body axes', t => {
  const item = createCabinet(defaultCabinet());
  t.after(() => disposeSceneObject(item));
  const centre = new THREE.Vector3(0, 41, 0);
  const orbit = makeCamera('orbit');
  function check(camera) {
    const plan = copyLayout([item], { camera });
    const x = centre.clone().project(camera).x;
    for (const sign of [-1, 1]) {
      const delta = copyDelta(plan, sign * plan.width, 0);
      const moved = centre.clone().add(delta).project(camera).x;
      assert.ok(sign * (moved - x) > 0, 'copy moves to the requested side of the screen');
      const local = delta.applyQuaternion(item.group.quaternion.clone().invert());
      assert.ok(Math.abs(Math.abs(local.x) - 60) < 0.01 && Math.abs(local.z) < 0.01);
    }
    assert.deepEqual(copyDelta(plan, 0, plan.height).toArray(), [0, 82, 0]);
  }
  for (const angle of [0, 37, 90, 180, -90]) {
    item.group.rotation.y = THREE.MathUtils.degToRad(angle);
    for (const side of [1, -1]) {
      const normal = new THREE.Vector3(0, 0, side).applyQuaternion(item.group.quaternion);
      check(wallCamera({ name: 'Ściana' }, normal));
      orbit.position.copy(centre).addScaledVector(normal, 300);
      orbit.position.y += 120;
      orbit.lookAt(centre);
      check(orbit);
      check(makeCamera('axon', side === 1 ? 'se' : 'nw'));
    }
  }
  // Looking straight down the width axis leaves no horizontal direction on screen.
  item.group.rotation.y = -Math.PI / 2;
  const sideOn = copyLayout([item], { camera: makeCamera('plan', 'front') });
  assert.deepEqual(copyDelta(sideOn, 60, 0).toArray(), [0, 0, 60]);
});

test('perspective uses the cabinet position when the orbit target is off to one side', t => {
  const item = createCabinet(defaultCabinet());
  t.after(() => disposeSceneObject(item));
  item.group.rotation.y = Math.PI / 2;
  item.group.position.x = 80;
  const camera = makeCamera('orbit');
  camera.position.set(0, 41, 400);
  camera.lookAt(0, 41, 0);
  const plan = copyLayout([item], { camera });
  assert.deepEqual(copyDelta(plan, 35, 0).toArray(), [0, 0, 35]);
});

test('aligned cabinets share local axes and their full row width even with missing panels', t => {
  const cabinets = [0, -60.01].map(z => {
    const data = defaultCabinet();
    data.dimensions.width = 60.01;
    data.position.z = z;
    data.rotation = { x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 };
    const cabinet = createCabinet(data);
    t.after(() => disposeSceneObject(cabinet));
    removeSceneParts(cabinet.group, ['body/left', 'body/right']);
    return cabinet;
  });
  const plan = copyLayout(cabinets, { type: 'orbit' });
  assert.equal(plan.width, 120.02);
  assert.deepEqual(copyDelta(plan, plan.width, 0).toArray(), [0, 0, -120.02]);
  const rear = copyLayout(cabinets, { camera: makeCamera('axon', 'sw') });
  assert.equal(rear.width, 120.02);
  assert.deepEqual(copyDelta(rear, rear.width, 0).toArray(), [0, 0, 120.02]);
});

test('repeating a rotated cabinet at a 0.1 mm pitch does not accumulate position errors', t => {
  const data = defaultCabinet();
  data.dimensions.width = 60.01;
  data.dimensions.depth = 35;
  data.rotation = { x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 };
  const cabinet = createCabinet(data);
  t.after(() => disposeSceneObject(cabinet));
  const plan = copyLayout([cabinet], { type: 'orbit' });
  const delta = copyDelta(plan, plan.width, 0);
  let position = { x: 0.01, y: 0, z: 0.03 };
  for (let i = 0; i < 100; i++) position = copyPosition(position, delta);
  assert.deepEqual(position, { x: 0.01, y: 0, z: -6000.97 });
});
