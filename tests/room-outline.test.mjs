import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as THREE from 'three';
import { appendRoomWall, closeRoomOutline, matchOutlineWalls, outlineBounds, validRoomOutline } from '../src/room-outline.mjs';
import { createRoom, disposeRoom } from '../src/room.js';
import { makeCamera } from '../src/view-cameras.mjs';
import { validateProject } from '../src/project-data.mjs';
import files from '../src/project-file.js';

const dimensions = { height: 270, wallThickness: 10, floorThickness: 8 };
const lShape = [[0, 0], [400, 0], [400, 150], [200, 150], [200, 300], [0, 300]];

test('directional drawing closes at the first contact and retains the enclosed loop', () => {
  const full = appendRoomWall(lShape, [0, -50]);
  assert.equal(full.closed, true);
  assert.equal(full.trimmed, false);
  assert.deepEqual(full.points, lShape);

  const crossing = appendRoomWall([[0, 0], [400, 0], [400, 300], [200, 300]], [200, -100]);
  assert.equal(crossing.closed, true);
  assert.equal(crossing.trimmed, true);
  assert.deepEqual(crossing.points, [[200, 0], [400, 0], [400, 300], [200, 300]]);
});

test('manual closing supports diagonal walls and rejects crossing or overlapping edges', () => {
  const triangle = [[0, 0], [400, 0], [400, 300]];
  assert.deepEqual(closeRoomOutline(triangle), { points: triangle, closed: true });
  assert.match(closeRoomOutline([[0, 0], [400, 0], [0, 300], [400, 300]]).error, /przecinających/);
  assert.match(appendRoomWall([[0, 0], [400, 0]], [200, 0]).error, /nakłada/);
  assert.ok(validRoomOutline(lShape.slice().reverse()));
});

test('concave floors follow the footprint and each sloped wall has a perpendicular elevation', t => {
  const outline = [[0, 0], [400, 0], [430, 150], ...lShape.slice(3)];
  const room = createRoom(dimensions, ['edge2'], outline);
  t.after(() => disposeRoom(room));
  room.group.updateMatrixWorld(true);
  const floor = room.group.getObjectByName('Podłoga');
  const bounds = outlineBounds(outline);
  const hit = (x, z) => new THREE.Raycaster(
    new THREE.Vector3(x - (bounds.left + bounds.right) / 2, 1, z - (bounds.top + bounds.bottom) / 2),
    new THREE.Vector3(0, -1, 0)
  ).intersectObject(floor, false).length > 0;
  assert.ok(hit(50, 250));
  assert.equal(hit(300, 250), false);
  assert.equal(room.walls.length, 6);
  assert.equal(room.walls[1].mesh.visible, false);
  const wall = room.walls[1];
  assert.ok(Math.abs(wall.span - Math.hypot(30, 150)) < 1e-8);
  const camera = makeCamera('plan', 'edge2', room);
  assert.ok(camera.getWorldDirection(new THREE.Vector3()).dot(wall.inward) < -0.99999);
});

test('CUBI 25 preserves free outlines, visibility and wall materials', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cubi-outline-'));
  t.after(() => rm(dir, {recursive:true, force:true}));
  const file = join(dir, 'outline.cubi');
  const room = { type: 'room', dimensions, outline: lShape, hiddenWalls: ['edge4'], hiddenParts: [],
    materials: { 'walls/edge1': 'solid-white' } };
  await files.writeProject(file, [room]);
  assert.deepEqual(await files.readProject(file), [room]);
  assert.throws(() => validateProject({ format: 'cubicraft', version: 24, objects: [room] }));
  assert.throws(() => validateProject({ format: 'cubicraft', version: 25,
    objects: [{ ...room, hiddenWalls: ['north'] }] }), /ukrytych ścian/);
  const rotated = lShape.slice(1).concat(lShape.slice(0, 1));
  assert.equal(matchOutlineWalls(lShape, rotated).get('edge1'), 'edge6');
});
