import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as THREE from 'three';
import files from '../src/project-file.js';
import { createRoom, disposeRoom } from '../src/room.js';
import { pickRoomPart } from '../src/wall-opening-geometry.js';
import { defaultWallOpening, openingKey, roomOpeningsError, wallOpeningError, wallOpeningSpan } from '../src/wall-openings.mjs';
import { displayScene } from '../src/view-materials.js';
import { assignMaterial, inheritedMaterial } from '../src/material-assignments.js';

const dimensions = { length: 500, width: 350, height: 270, wallThickness: 10, floorThickness: 8 };
const entry = { type: 'opening', wallId: 'north', id: 'a', offset: 55, sill: 70, width: 100, height: 140 };

test('cuts pass through both faces and the empty opening remains selectable in wall coordinates', t => {
  const outline = [[0, 0], [300, 150], [300, 400], [0, 400]];
  for (const [wallId, points] of [['north'], ['west'], ['south'], ['east'], ['edge1', outline], ['edge3', outline.toReversed()]]) {
    const opening = { ...entry, wallId };
    const room = createRoom(dimensions, [], points, [opening]);
    t.after(() => disposeRoom(room));
    room.group.updateMatrixWorld(true);
    const wall = room.walls.find(w => w.id === wallId);
    const { frame, mesh } = wall;
    const ray = (x, y, outside = false) => {
      const start = frame.start.clone().addScaledVector(frame.along, x)
        .addScaledVector(frame.inward, outside ? -30 : 20);
      start.y = y;
      return new THREE.Raycaster(start, frame.inward.clone().multiplyScalar(outside ? 1 : -1));
    };
    for (const outside of [true, false]) {
      assert.equal(ray(80, 95, outside).intersectObject(mesh, false).length, 0);
      assert.ok(ray(80, 50, outside).intersectObject(mesh, false).length);
      assert.ok(ray(40, 95, outside).intersectObject(mesh, false).length);
    }
    const selected = pickRoomPart(ray(80, 95), room, w => w === wall);
    assert.equal(selected.userData.sceneNode.key, openingKey(opening));
    assert.equal(pickRoomPart(ray(40, 95), room, w => w === wall), mesh);
    selected.visible = false;
    assert.equal(pickRoomPart(ray(80, 95), room, w => w === wall), null);
  }
});

test('both sash types respect hinge and swing and follow the wall in projections', t => {
  for (const type of ['door', 'window']) for (const hinge of ['left', 'right']) for (const swing of ['in', 'out']) {
    const opening = { ...entry, type, hinge, swing, sill: type === 'door' ? 0 : 80 };
    const room = createRoom(dimensions, [], undefined, [opening]);
    t.after(() => disposeRoom(room));
    const wall = room.walls[0].mesh;
    wall.userData.materialId = 'solid-white';
    const group = wall.getObjectByName(type === 'window' ? 'Okno 1' : 'Drzwi 1');
    const sash = group.children.find(child => child.isGroup);
    assert.equal(sash.position.x < opening.width / 2, hinge === 'left');
    room.group.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(sash);
    assert.equal(bounds.max.z > -dimensions.width / 2, swing === 'in');
    assert.equal(bounds.min.z < -dimensions.width / 2 - dimensions.wallThickness, swing === 'out');
    assert.equal(inheritedMaterial(sash.children[0]), null);
    assignMaterial(group, 'solid-red');
    assignMaterial(wall, 'solid-white');
    assert.equal(inheritedMaterial(sash.children[0]), 'solid-red');
    const view = { type: 'plan', direction: 'east', detail: 'color' };
    const display = displayScene(room.group, view, room, () => null);
    assert.ok(!display.objects.some(({ object }) => group.getObjectById(object.id)));
    if (type === 'window') {
      const front = displayScene(room.group, { ...view, direction: 'north' }, room, () => null);
      assert.ok(front.objects.find(({ object }) => object.userData.glazing).mesh.material.transparent);
    }
  }
});

test('adjacent openings are allowed, overlaps, removed walls and duplicate IDs are rejected', () => {
  const adjacent = { ...entry, id: 'b', offset: entry.offset + entry.width };
  assert.equal(roomOpeningsError([entry, adjacent], dimensions), '');
  assert.match(wallOpeningError({ ...adjacent, offset: 154 }, 500, 270, [entry]), /nachodzi/);
  assert.match(roomOpeningsError([entry, { ...adjacent, id: 'a' }], dimensions), /identyfikator/);
  assert.match(roomOpeningsError([entry], dimensions, null, ['walls/north']), /ścianę/);
  assert.match(roomOpeningsError([entry], { ...dimensions, height: 200 }), /obrysie/);
  assert.equal(wallOpeningSpan(dimensions, [[0, 0], [300, 400], [300, 0]], 'edge1'), 500);
});

test('CUBI 46 round-trips the opening, door and window with all display units', async t => {
  const folder = await mkdtemp(join(tmpdir(), 'cubi-wall-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const file = join(folder, 'room.cubi');
  const door = { ...defaultWallOpening('door', 'east', 350, 270), id: 'd' };
  const window = { ...defaultWallOpening('window', 'south', 500, 270), id: 'w', hinge: 'right', swing: 'out' };
  const room = { type: 'room', dimensions, hiddenWalls: [], hiddenParts: [openingKey(door)],
    wallOpenings: [entry, door, window], materials: { [openingKey(window)]: 'solid-white' } };
  for (const unit of ['mm', 'cm', 'm']) {
    await files.writeProject(file, [room], unit);
    assert.deepEqual(await files.readProject(file), [room]);
  }
});
