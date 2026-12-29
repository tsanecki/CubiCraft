import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { Group, Vector3 } from 'three';
import { validateProject } from '../src/project-data.mjs';
import files from '../src/project-file.js';
import { defaultBasicShape, validScenePosition } from '../src/scene-object-data.mjs';
import { createSelectionTransform } from '../src/selection-transform.mjs';

test('collective transforms rotate offsets and preserve the members’ separation at the floor', () => {
  const members = [-20, 20].map(x => {
    const group = new Group();
    group.position.x = x;
    return { group, data: defaultBasicShape() };
  });
  const selection = createSelectionTransform(members);
  selection.group.quaternion.setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2);
  assert.equal(selection.apply(), true);
  assert.ok(members[0].group.position.distanceTo(new Vector3(0, 0, 0)) < 1e-10);
  assert.ok(members[1].group.position.distanceTo(new Vector3(0, 40, 0)) < 1e-10);
  assert.ok(members.every(item => validScenePosition(item.data.position)));

  selection.group.position.x += 70;
  assert.equal(selection.apply(), true);
  assert.ok(members[1].group.position.distanceTo(new Vector3(70, 40, 0)) < 1e-10);
  assert.ok(members.every(item => item.group.quaternion.equals(selection.group.quaternion)));
});

test('CUBI saves nested groups and rejects cycles and duplicate parents', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cubi-groups-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'groups.cubi');
  const shape = { ...defaultBasicShape(), position: { x: 65, y: 1, z: -30 } };
  const group = { type: 'group', name: 'Grupa 1', visible: true, members: [0, 1] };
  const parent = { type: 'group', name: 'Grupa 2', visible: false, members: [3, 2] };
  const objects = [defaultBasicShape(), shape, defaultBasicShape(), group, parent];
  await files.writeProject(path, objects, 'mm');
  assert.deepEqual(await files.readProject(path), objects);

  for (const members of [[4, 2], [3, 0], [3, 3]]) {
    assert.throws(() => validateProject({ format: 'cubicraft', version: 40, unit: 'cm',
      objects: [...objects.slice(0, -1), { ...parent, members }] }), /lista obiektów grupy/);
  }
});

test('CUBI preserves custom object names independently of group membership', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cubi-names-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'names.cubi');
  const shape = { ...defaultBasicShape(), displayName: 'Półka Ł.1' };
  const group = { type: 'group', name: 'Zabudowa', visible: true, members: [0, 1] };
  const objects = [shape, { ...shape, position: { x: 65, y: 1, z: -30 } }, group];
  await files.writeProject(path, objects, 'mm');
  assert.deepEqual(await files.readProject(path), objects);

  for (const displayName of ['', '   ', 'Nazwa\nobiektu', 'A'.repeat(256), 1]) {
    assert.throws(() => validateProject({ format: 'cubicraft', version: 41, unit: 'cm',
      objects: [{ ...shape, displayName }] }), /nazwa obiektu/);
  }
  assert.throws(() => validateProject({ format: 'cubicraft', version: 40, unit: 'cm', objects: [shape] }), /nazwa obiektu/);
});
