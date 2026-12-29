import assert from 'node:assert/strict';
import test from 'node:test';
import { BufferGeometry, Float32BufferAttribute, Group, Line, Mesh } from 'three';
import { lowestSceneY } from '../src/scene-height.mjs';

test('the lowest point uses transformed mesh vertices across objects', () => {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([
    -2, 0, 0, 0, -2, 0, 0, 2, 0, -50, -50, 0
  ], 3));
  geometry.setIndex([0, 1, 2]);

  const group = new Group();
  const triangle = new Mesh(geometry);
  triangle.rotation.z = Math.PI / 4;
  group.position.y = 5;
  group.add(triangle);
  const guide = new Line(geometry);
  guide.position.y = -10;
  group.add(guide);
  assert.ok(Math.abs(lowestSceneY([group]) - (5 - Math.SQRT2)) < 1e-10);

  const lower = new Group();
  lower.position.y = 1;
  lower.add(new Mesh(geometry));
  assert.equal(lowestSceneY([group, lower]), -1);
});
