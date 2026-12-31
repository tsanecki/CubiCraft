import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Group, Mesh, Vector3 } from 'three';
import { planAlignment, planDistribution } from '../src/object-alignment.mjs';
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

test('the camera chooses matching physical edges of unequal bodies without changing their depth', () => {
  const orbit = makeCamera('orbit');
  for (const angle of [0, Math.PI / 2, Math.PI / 6]) {
    const right = new Vector3(Math.cos(angle), 0, -Math.sin(angle));
    const depth = new Vector3(Math.sin(angle), 0, Math.cos(angle));
    for (const side of [1, -1]) {
      orbit.position.copy(depth).multiplyScalar(260 * side).addScaledVector(right, 320);
      orbit.position.y = 230;
      orbit.lookAt(0, 0, 0);
      for (const [direction, sign] of [['left', -1], ['right', 1]]) {
        const a = box([0, 40, 0], [60, 80, 35]);
        const b = box([100, 120, -90], [40, 60, 50]);
        a.unit.rotation.y = b.unit.rotation.y = angle;
        const before = b.unit.position.dot(depth);
        align([a, b], direction, 'first', orbit);
        assert.ok(Math.abs(b.unit.position.dot(right) - sign * side * 10) < 0.008);
        assert.ok(Math.abs(b.unit.position.dot(depth) - before) < 0.008);
        assert.equal(b.unit.position.y, 120);
        assert.deepEqual(a.unit.position.toArray(), [0, 40, 0]);
      }
    }
  }
});

test('perspective and axonometric views keep upright rows on the floor', () => {
  const camera = makeCamera('orbit');
  camera.position.set(190, 220, 290);
  camera.lookAt(0, 0, 0);
  for (const view of [camera, makeCamera('axon', 'se')]) {
    const a = box([40, 0, 90], [60, 80, 20]);
    const b = box([-60, 0, -20], [40, 60, 40]);
    align([a, b], 'right', 'first', view);
    assert.deepEqual(b.unit.position.toArray(), [50, 0, -20]);
    align([a, b], 'front', 'first', view);
    assert.deepEqual(b.unit.position.toArray(), [50, 0, 80]);
    align([a, b], 'top', 'first', view);
    assert.deepEqual(b.unit.position.toArray(), [50, 10, 80]);
  }
});

test('rounding oblique translations cannot move the outer edge on the next click', () => {
  const orbit = makeCamera('orbit');
  orbit.position.set(-250, 400, 510);
  orbit.lookAt(0, 200, 0);
  for (const camera of [orbit, makeCamera('axon', 'se')]) {
    for (const direction of ['left', 'top', 'front', 'back', 'right', 'bottom']) {
      const row = Array.from({ length: 5 }, (_, i) => {
        const part = box([i * 11, 150 + (i * 43) % 100, i * 4], [45, 28, 30]);
        part.unit.rotation.y = 0.37;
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

function distribute(units, axis, mode, camera = makeCamera('plan', 'front')) {
  const plan = planDistribution(units, axis, mode, camera);
  assert.ifError(plan.error);
  for (const { item, position } of plan.placements) {
    item.group.position.copy(position);
    writeItemPose(item);
  }
  assert.deepEqual(planDistribution(units, axis, mode, camera).placements, []);
}

test('distributing centres or gaps sorts by geometry, keeps endpoints and accounts for unequal sizes', () => {
  for (const axis of ['x', 'y']) {
    for (const mode of ['centres', 'gaps']) {
      const row = [[50, 60], [110, 30], [260, 50], [350, 100]].map(([centre, size]) => {
        const part = box([0, 0, 0], [size, size, size]);
        part.unit.position[axis] = centre;
        return part;
      });
      // The second object has an asymmetric pivot.
      row[1].unit.children[0].position[axis] = 10;
      distribute([row[2], row[3], row[0], row[1]], axis, mode);
      const positions = row.map(part => part.unit.position[axis]);
      // Outer faces at 80 and 300 leave 140 for three gaps of 46.666... cm.
      assert.deepEqual(positions, mode === 'centres' ? [50, 140, 250, 350] : [50, 131.67, 228.33, 350]);
    }
  }
});

test('distribution follows the row in a rear view and moves a group as one object', () => {
  const first = box([10, 20, 0], [40, 20, 40]);
  const last = box([50, 30, -220], [40, 20, 60]);
  const a = box([90, 40, -60], [20, 20, 20]);
  const b = box([90, 40, -90], [20, 20, 20]);
  const group = { unit: new Group().add(a.unit, b.unit), members: [...a.members, ...b.members] };
  for (const item of [first, a, b, last]) item.unit.rotation.y = Math.PI / 2;
  distribute([first, group, last], 'x', 'gaps', makeCamera('axon', 'sw'));
  assert.deepEqual(a.unit.position.toArray(), [90, 40, -95]);
  assert.deepEqual(b.unit.position.toArray(), [90, 40, -125]);
});

test('distribution rejects insufficient space, missing geometry and fewer than three units without partial moves', () => {
  const camera = makeCamera('plan', 'front');
  const a = box([0, 0, 0], [50, 30, 30]);
  const b = box([30, 0, 0], [50, 30, 30]);
  const c = box([80, 0, 0], [50, 30, 30]);
  const empty = { unit: new Group(), members: [] };
  for (const units of [[a, b], [a, b, c], [a, b, empty]]) {
    const plan = planDistribution(units, 'x', 'gaps', camera);
    assert.ok(plan.error);
    assert.equal(plan.placements, undefined);
  }
  assert.equal(b.unit.position.x, 30);
});
