import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Group, Mesh, Vector3 } from 'three';
import { planAlignment } from '../src/object-alignment.mjs';
import { makeCamera, wallCamera } from '../src/view-cameras.mjs';
import { writeItemPose } from '../src/selection-transform.mjs';
import { scenePositionLimit } from '../src/scene-object-data.mjs';

function box(position, size) {
  const unit = new Group();
  unit.position.fromArray(position);
  unit.add(new Mesh(new BoxGeometry(...size)));
  const item = { group: unit, data: {} };
  writeItemPose(item);
  return { unit, members: [item] };
}

function align(units, direction, reference, camera = makeCamera('plan', 'front')) {
  const plan = planAlignment(units, direction, reference, camera);
  assert.ifError(plan.error);
  for (const { item, position } of plan.placements) {
    item.group.position.copy(position);
    writeItemPose(item);
  }
  assert.deepEqual(planAlignment(units, direction, reference, camera).placements, []);
}

test('all six directions use the furthest face, even when a smaller object has a more extreme origin', () => {
  for (const [direction, axis, sign] of [
    ['left', 'x', -1], ['right', 'x', 1], ['bottom', 'y', -1],
    ['top', 'y', 1], ['back', 'z', -1], ['front', 'z', 1]
  ]) {
    const outer = box([0, 100, 0], [60, 60, 60]);
    const inner = box([10, 110, 10], [10, 10, 10]);
    const third = box([-10, 90, -10], [20, 20, 20]);
    const start = outer.unit.position.clone();
    const expected = inner.unit.position.clone();
    expected[axis] = start[axis] + sign * 25;
    align([inner, outer, third], direction, 'outer');
    assert.deepEqual(outer.unit.position, start);
    assert.deepEqual(inner.unit.position, expected);
    assert.equal(third.unit.position[axis], start[axis] + sign * 20);
  }
});

test('first and last follow selection order and account for rotated geometry and off-centre pivots', () => {
  const rotated = box([80, 20, 0], [60, 40, 35]);
  rotated.unit.rotation.y = Math.PI / 2;
  const offset = box([-20, 10, 0], [30, 20, 10]);
  offset.unit.children[0].position.x = 5;
  const middle = box([120, 10, 0], [30, 30, 30]);
  align([rotated, middle, offset], 'left', 'first');
  assert.deepEqual([rotated, middle, offset].map(u => u.unit.position.x), [80, 77.5, 72.5]);
  align([rotated, middle, offset], 'right', 'last');
  assert.deepEqual([rotated, middle, offset].map(u => u.unit.position.x), [75, 77.5, 72.5]);
  assert.equal(rotated.unit.rotation.y, Math.PI / 2);
});

test('a nested group translates as one unit, including hidden members, with 0.1 mm precision', () => {
  const a = box([10.01, 0, 0], [60, 40, 35]);
  const b = box([80.02, 0, 0], [60, 40, 35]);
  b.unit.visible = false;
  const parent = new Group().add(a.unit, new Group().add(b.unit));
  const group = { unit: parent, members: [...a.members, ...b.members] };
  const ref = box([40.03, 0, 0], [60, 40, 35]);
  align([group, ref], 'right', 'last');
  assert.equal(a.members[0].data.position.x, -29.98);
  assert.equal(b.members[0].data.position.x, 40.03);
  assert.equal(parent.position.length(), 0);
});

test('a half-tick difference between face coordinates does not oscillate on repeated clicks', () => {
  const ref = box([0, 0, 0], [60, 10, 10]);
  const other = box([100, 0, 0], [60.01, 10, 10]);
  align([ref, other], 'left', 'first');
  assert.ok([0, 0.01].includes(other.unit.position.x));
});

test('invalid placements fail atomically without moving other objects', () => {
  const base = box([0, 10, 0], [10, 20, 10]);
  const valid = box([100, 30, 0], [10, 20, 10]);
  const tall = box([0, 60, 0], [10, 120, 10]);
  const far = box([scenePositionLimit, 0, 0], [100, 10, 10]);
  const empty = { unit: new Group(), members: [] };
  const camera = makeCamera('plan', 'front');
  for (const plan of [
    planAlignment([base, valid, tall], 'top', 'first', camera),
    planAlignment([far, valid], 'right', 'outer', camera),
    planAlignment([base, valid, empty], 'left', 'last', camera)
  ]) {
    assert.ok(plan.error);
    assert.equal(plan.placements, undefined);
  }
  assert.deepEqual(valid.unit.position.toArray(), [100, 30, 0]);
});

test('the same selection follows front, rear, side and top cameras in all six directions', () => {
  const rear = wallCamera({ name: 'South' }, new Vector3(0, 0, -1));
  for (const [camera, axes] of [
    [makeCamera('plan', 'front'), ['+x', '+y', '+z']],
    [rear, ['-x', '+y', '-z']],
    [makeCamera('plan', 'side'), ['-z', '+y', '+x']],
    [makeCamera('plan', 'top'), ['+x', '-z', '+y']]
  ]) {
    for (const [i, pair] of [['left', 'right'], ['bottom', 'top'], ['back', 'front']].entries()) {
      const [sign, axis] = axes[i];
      for (const [index, direction] of pair.entries()) {
        const a = box([0, 80, 10], [10, 20, 30]);
        const b = box([30, 120, 60], [10, 20, 30]);
        const [anchor, moved] = (sign === '+') === Boolean(index) ? [b, a] : [a, b];
        const expected = moved.unit.position.clone();
        expected[axis] = anchor.unit.position[axis];
        align([a, b], direction, 'outer', camera);
        assert.deepEqual(moved.unit.position, expected);
      }
    }
  }
});

function screenEdge(unit, camera, axis, sign) {
  unit.updateWorldMatrix(true, true);
  let edge = -Infinity;
  unit.traverse(mesh => {
    if (!mesh.isMesh) return;
    const positions = mesh.geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const point = new Vector3().fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
      const screen = axis === 'z' ? point.applyMatrix4(camera.matrixWorldInverse) : point.project(camera);
      edge = Math.max(edge, sign * screen[axis]);
    }
  });
  return edge;
}

test('oblique views align projected silhouettes and depth without snapping to a project axis', () => {
  const orbit = makeCamera('orbit');
  orbit.position.set(-250, 400, 510);
  orbit.lookAt(0, 200, 0);
  for (const camera of [orbit, makeCamera('axon', 'ne')]) {
    for (const [direction, axis, sign] of [
      ['left', 'x', -1], ['right', 'x', 1], ['bottom', 'y', -1],
      ['top', 'y', 1], ['back', 'z', -1], ['front', 'z', 1]
    ]) {
      const a = box([35, 205, -30], [60, 82, 35]);
      const b = box([-40, 165, 70], [31, 40, 65]);
      b.unit.rotation.y = Math.PI / 5;
      const start = b.unit.position.clone();
      align([b, a], direction, 'last', camera);
      const error = screenEdge(a.unit, camera, axis, sign) - screenEdge(b.unit, camera, axis, sign);
      const tolerance = camera.isPerspectiveCamera && axis !== 'z' ? 0.00006 : 0.009;
      assert.ok(Math.abs(error) < tolerance, direction + ' projected error ' + error);
      const movement = b.unit.position.clone().sub(start).applyQuaternion(camera.quaternion.clone().invert());
      movement[axis] = 0;
      assert.ok(movement.length() < 0.009);
      assert.deepEqual(a.unit.position.toArray(), [35, 205, -30]);
    }
  }
});

test('perspective accounts for distance and switches the limiting vertex across the view centre', () => {
  const camera = makeCamera('orbit');
  camera.position.set(0, 100, 200);
  const a = box([40, 100, 90], [20, 30, 20]);
  const b = box([-60, 100, -20], [20, 30, 40]);
  align([a, b], 'right', 'first', camera);
  assert.equal(b.unit.position.x, 90);
  assert.equal(screenEdge(a.unit, camera, 'x', 1), screenEdge(b.unit, camera, 'x', 1));
  const clipped = box([0, 100, 200], [50, 50, 50]);
  assert.ok(planAlignment([a, clipped], 'left', 'outer', camera).error);
});

test('rounding oblique translations cannot move the outer edge on the next click', () => {
  const orbit = makeCamera('orbit');
  orbit.position.set(-250, 400, 510);
  orbit.lookAt(0, 200, 0);
  for (const camera of [orbit, makeCamera('axon', 'se')]) {
    for (const direction of ['left', 'top', 'front', 'back', 'right', 'bottom']) {
      const row = Array.from({ length: 5 }, (_, i) => {
        const part = box([i * 11, 150 + (i * 43) % 100, i * 4], [45, 28, 30]);
        part.unit.rotation.y = 0.01 * i;
        return part;
      });
      align(row, direction, 'outer', camera);
    }
  }

  // A full tick in an orthogonal view is still a real adjustment.
  const a = box([0, 0, 0], [10, 10, 10]);
  const b = box([0.01, 0, 0], [10, 10, 10]);
  align([a, b], 'right', 'outer');
  assert.equal(a.unit.position.x, 0.01);
});
