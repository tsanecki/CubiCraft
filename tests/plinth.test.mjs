import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPlinth } from '../src/plinth.js';
import { planPlinth } from '../src/plinth-layout.mjs';
import { defaultCabinet, validateProject } from '../src/project-data.mjs';
import { collectCutList } from '../src/cut-list.mjs';
import { identityRotation, plinthError } from '../src/scene-object-data.mjs';
import { disposeSceneObject, removeSceneParts } from '../src/scene-nodes.js';
import files from '../src/project-file.js';

const settings = { height: 9.5, setback: 7 };
const yaw = angle => ({ x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + ' != ' + b);
const width = 60;
function cabinet(x, { z = 0, width: w = width, rotation = identityRotation() } = {}) {
  const data = defaultCabinet();
  data.position = { x, y: 0, z };
  data.legHeight = 10;
  data.dimensions.width = w;
  return { ...data, rotation };
}

function obstacle(x, z, angle) {
  return {
    type: 'plinth', dimensions: { length: 60, height: 10, depth: 1.8 },
    segments: [60], position: { x, y: 0, z }, rotation: yaw(angle),
    hiddenParts: [], edgeBanding: {}
  };
}

test('a plinth extends in both directions and splits only between cabinets', () => {
  const row = Array.from({ length: 12 }, (_, i) => cabinet(i * 65));
  const { data, error } = planPlinth(row[5], row, [], settings);
  assert.equal(error, undefined);
  assert.deepEqual(data.segments, [257.5, 260, 257.5]);
  assert.equal(data.dimensions.length, 775);
  near(data.position.x, 357.5);
  near(data.position.z + data.dimensions.depth / 2, 23);
  near(data.position.y, 0);
  assert.equal(data.dimensions.height, 9.5);

  const exact = cabinet(0, { width: 280 });
  assert.deepEqual(planPlinth(exact, [exact], [], settings).data.segments, [280]);
  const wide = cabinet(0, { width: 281 });
  assert.match(planPlinth(wide, [wide], [], settings).error, /styku szafek/);
});

test('extension stops at a cabinet with an existing plinth, even at a different setback', () => {
  const row = [cabinet(0), cabinet(60), cabinet(120), cabinet(180)];
  const existing = obstacle(120, 10, 0);
  const { data } = planPlinth(row[0], row, [existing], settings);
  assert.deepEqual(data.segments, [120]);
  assert.equal(data.position.x, 30);
  assert.match(planPlinth(row[2], row, [existing], settings).error, /już cokół/);
});

test('extension meets the actual edge of perpendicular and diagonal plinths', () => {
  const row = [cabinet(0), cabinet(60), cabinet(120)];
  for (const angle of [Math.PI / 2, Math.PI / 4]) {
    const { data } = planPlinth(row[0], row, [obstacle(60, 22.1, angle)], settings);
    const left = data.position.x - data.dimensions.length / 2;
    const right = data.position.x + data.dimensions.length / 2;
    near(left, -30);
    near(right, 60 - 0.9 * (1 + Math.cos(angle)) / Math.sin(angle));
  }
  const { data } = planPlinth(row[0], row, [obstacle(0, 22.1, Math.PI / 2)], settings);
  near(data.position.x + data.dimensions.length / 2, -0.9);
});

test('rotated cabinet rows use their own front planes and stop at misaligned cabinets', () => {
  const rotation = yaw(Math.PI / 2);
  const row = [
    cabinet(0, { rotation }),
    cabinet(0, { z: -60, rotation }),
    cabinet(2, { z: -120, rotation })
  ];
  const { data } = planPlinth(row[0], row, [], settings);
  assert.deepEqual(data.segments, [120]);
  near(data.position.z, -30);
  near(data.position.x, 22.1);
  assert.deepEqual(data.rotation, rotation);
});

test('a plinth fits between floor-length sides using the actual thickness of each side', () => {
  const seed = cabinet(0, { rotation: yaw(Math.PI / 2) });
  seed.floorSides = { left: true, right: true };
  seed.bodyBoards = { 'body/left': { thickness: 2.4 }, 'body/right': { thickness: 3 } };
  const { data, error } = planPlinth(seed, [seed], [], settings);
  assert.equal(error, undefined);
  near(data.position.z + data.dimensions.length / 2, 27.6);
  near(data.position.z - data.dimensions.length / 2, -27);
  near(data.position.x, 22.1);
});

test('a floor-length side stops the row on the side of the selected cabinet', () => {
  const row = [cabinet(0), cabinet(60), cabinet(120)];
  row[1].floorSides.left = true;
  const left = planPlinth(row[0], row, [], settings).data;
  near(left.position.x + left.dimensions.length / 2, 30);

  const right = planPlinth(row[1], row, [], settings).data;
  near(right.position.x - right.dimensions.length / 2, 31.8);
  near(right.position.x + right.dimensions.length / 2, 150);
});

test('floor-length sides only stop a plinth where they overlap its depth and still exist', () => {
  const seed = cabinet(0);
  seed.floorSides.right = true;
  const forward = planPlinth(seed, [seed], [], { ...settings, setback: 0 }).data;
  near(forward.dimensions.length, 60);
  seed.removedParts = ['body/right'];
  const removed = planPlinth(seed, [seed], [], settings).data;
  near(removed.dimensions.length, 60);
});

test('plinth segments survive project save and appear separately in the cut list', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cubi-plinth-'));
  t.after(() => rm(dir, {recursive:true, force:true}));
  const row = Array.from({ length: 5 }, (_, i) => cabinet(i * 60));
  const { data } = planPlinth(row[0], row, [], settings);
  const file = join(dir, 'plinth.cubi');
  const objects = [...row, { ...data, materials: { 'segments/0': 'solid-white' } }];
  await files.writeProject(file, objects);
  assert.deepEqual(await files.readProject(file), objects);
  assert.throws(() => validateProject({ format: 'cubicraft', version: 22, objects }));
  assert.match(plinthError({ ...data, segments: [281, 19] }), /odcinków/);
  const item = createPlinth(data);
  t.after(() => disposeSceneObject(item));
  assert.deepEqual(collectCutList([item]).map(row => row.slice(2, 5)), [[18, 2400, 95], [18, 600, 95]]);
});

test('deleted segments persist, release only unused resources and leave space for a new plinth', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cubi-deleted-parts-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const row = [cabinet(0), cabinet(60)];
  const plinth = obstacle(30, 22.1, 0);
  plinth.dimensions.length = 120;
  plinth.segments = [60, 60];
  const objects = [...row, { ...plinth, removedParts: ['segments/0'] }];
  const file = join(dir, 'removed.cubi');
  await files.writeProject(file, objects);
  assert.deepEqual(await files.readProject(file), objects);
  assert.throws(() => validateProject({ format: 'cubicraft', version: 28, objects }), /usuniętych części/);

  const item = createPlinth(plinth);
  t.after(() => disposeSceneObject(item));
  const [first, second] = item.group.children;
  let freedGeometry = false, freedSharedMaterial = false;
  first.geometry.addEventListener('dispose', () => { freedGeometry = true; });
  second.material.addEventListener('dispose', () => { freedSharedMaterial = true; });
  removeSceneParts(item.group, ['segments/0']);
  assert.deepEqual(item.group.children, [second]);
  assert.equal(freedGeometry, true);
  assert.equal(freedSharedMaterial, false);
  assert.equal(collectCutList([item]).length, 1);
  assert.deepEqual(planPlinth(row[0], row, [objects[2]], settings).data.segments, [60]);
});
