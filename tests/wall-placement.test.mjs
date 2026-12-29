import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Group, Mesh } from 'three';
import { createRoom } from '../src/room.js';
import { lowestMeshProjection } from '../src/scene-height.mjs';
import { planWallPlacement } from '../src/wall-placement.mjs';

const dimensions = { length: 400, width: 300, height: 260, wallThickness: 10, floorThickness: 5 };
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`);

function box(x, y, z) {
  const root = new Group();
  root.position.set(x, y, z);
  root.add(new Mesh(new BoxGeometry(30, 20, 40).translate(0, 10, 0)));
  return root;
}

test('places a group against the inner wall face while preserving the members’ separation', () => {
  const room = createRoom(dimensions, ['north']);
  const roots = [box(-80, 10, 30), box(-20, 25, 10)];
  const plan = planWallPlacement(roots, room, 5);
  assert.equal(plan.wall.id, 'north');
  close(plan.positions[0].z, -105);
  close(plan.positions[1].z, -125);
  assert.deepEqual(plan.positions[0].clone().sub(plan.positions[1]).toArray(), [-60, -15, 20]);
  close(roots[1].position.z, 10);
});

test('finds the wall from the object’s rotated rear and sets a perpendicular gap on a diagonal wall', () => {
  const room = createRoom(dimensions, [], [[0, 100], [100, 0], [200, 100], [100, 200]]);
  const root = box(30, 20, 0);
  root.rotation.y = -Math.PI / 6;
  const plan = planWallPlacement([root], room, 8);
  assert.equal(plan.wall.id, 'edge2');
  const [[x, z]] = plan.wall.innerFace;
  root.position.copy(plan.positions[0]);
  close(lowestMeshProjection([root], plan.wall.inward) - (x * plan.wall.inward.x + z * plan.wall.inward.z), 8);
  close(root.rotation.y, -Math.PI / 6);
  close(root.position.y, 20);
});

test('reports when the rear wall was removed or cannot be reached at the object height', () => {
  const room = createRoom(dimensions);
  assert.ok(planWallPlacement([box(0, 270, 0)], room, 0).error);
  room.walls = room.walls.filter(wall => wall.id !== 'north');
  assert.ok(planWallPlacement([box(0, 0, 0)], room, 0).error);
});
