import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultCountertop, countertopError, validRotation, validScenePosition, maxFrontRadius } from '../src/scene-object-data.mjs';
import { countertopProfile } from '../src/countertop-profile.mjs';

const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-9, `${a} != ${b}`);

test('default dimensions, transform and radius', () => {
  const d = defaultCountertop();
  assert.deepEqual(d.dimensions, {length:60, depth:60, thickness:3.8, frontRadius:0});
  assert.equal(countertopError(d), '');
  assert.equal(maxFrontRadius(d.dimensions), 1.9);
  assert.notEqual(countertopError({...d, dimensions:{...d.dimensions, frontRadius:1.91}}), '');
  assert.notEqual(countertopError({...d, dimensions:{...d.dimensions, frontRadius:-1}}), '');
  assert.notEqual(countertopError({...d, dimensions:{...d.dimensions, length:0}}), '');
  assert.notEqual(countertopError({...d, dimensions:{...d.dimensions, depth:NaN}}), '');
  assert.notEqual(countertopError({...d, hiddenParts:['board','board']}), '');
});

test('positions and rotations reject invalid input', () => {
  assert.ok(validScenePosition({x:-10, y:90, z:25}));
  assert.ok(!validScenePosition({x:0, y:-1, z:0}));
  assert.ok(!validScenePosition({x:Infinity, y:0, z:0}));
  assert.ok(validRotation({x:0, y:Math.sin(Math.PI/8), z:0, w:Math.cos(Math.PI/8)}));
  assert.ok(!validRotation({x:0,y:0,z:0,w:0}));
  assert.ok(!validRotation({x:0,y:0,z:0,w:NaN}));
  assert.ok(!validRotation({x:0,y:0,z:0,w:1,extra:0}));
});

test('square and rounded cross-sections preserve requested envelope', () => {
  let count = 0;
  for (const depth of [1, 3.8, 60, 120]) for (const thickness of [0.1, 3.8, 8, 200]) {
    const max = maxFrontRadius({depth, thickness});
    for (const frontRadius of [0, max/4, max/2, max]) {
      const p = countertopProfile({depth,thickness,frontRadius});
      near(Math.min(...p.map(v=>v[0])), -depth/2);
      near(Math.max(...p.map(v=>v[0])), depth/2);
      near(Math.min(...p.map(v=>v[1])), 0);
      near(Math.max(...p.map(v=>v[1])), thickness);
      for (let i=1;i<p.length;i++) assert.ok(Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1])>1e-12);
      assert.deepEqual(p[0], [-depth/2,0]);
      assert.deepEqual(p.at(-1), [-depth/2,thickness]);
      count++;
    }
  }
  assert.equal(count,64);
});
