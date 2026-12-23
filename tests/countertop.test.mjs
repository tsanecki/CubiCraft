import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import files from '../src/project-file.js';
import { validateProject } from '../src/project-data.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultCountertop, countertopError, validRotation, validScenePosition } from '../src/scene-object-data.mjs';
import { countertopProfile } from '../src/countertop-profile.mjs';

const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-9, `${a} != ${b}`);

test('default dimensions, transform and radius', () => {
  const d = defaultCountertop();
  assert.deepEqual(d.dimensions, {length:60, depth:60, thickness:3.8, topRadius:0, bottomRadius:0});
  assert.equal(countertopError(d), '');
  assert.equal(countertopError({...d, dimensions:{...d.dimensions, topRadius:3, bottomRadius:0.8}}), '');
  assert.notEqual(countertopError({...d, dimensions:{...d.dimensions, topRadius:1.91, bottomRadius:1.9}}), '');
  assert.notEqual(countertopError({...d, dimensions:{...d.dimensions, bottomRadius:-1}}), '');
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
    const max = Math.min(depth, thickness/2);
    for (const frontRadius of [0, max/4, max/2, max]) {
      const p = countertopProfile({depth,thickness,topRadius:frontRadius,bottomRadius:frontRadius});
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

test('front arcs have independent tangents, including square corners and touching arcs', () => {
  for (const [topRadius, bottomRadius] of [[3, 0], [0, 3], [3, 0.8], [0.2, 1], [3.8, 0], [0, 3.8]]) {
    const p = countertopProfile({ depth: 60, thickness: 3.8, topRadius, bottomRadius });
    near(p[1][0], 30 - bottomRadius);
    near(p.at(-2)[0], 30 - topRadius);
    const front = p.filter(([z]) => z === 30);
    near(front[0][1], bottomRadius);
    near(front.at(-1)[1], 3.8 - topRadius);
    for (let i = 1; i < p.length; i++) {
      assert.ok(Math.hypot(p[i][0] - p[i-1][0], p[i][1] - p[i-1][1]) > 1e-12);
    }
  }
});

test('each radius must fit the depth and the sum must fit the thickness', () => {
  const d = defaultCountertop();
  const error = (topRadius, bottomRadius) => countertopError({ ...d,
    dimensions: { ...d.dimensions, depth: 1, thickness: 1.2, topRadius, bottomRadius } });
  assert.equal(error(1, 0.2), '');
  for (const [a, b] of [[1.1, 0], [0, 1.1], [1, 0.21], [-1, 0], [NaN, 0], [0, Infinity]]) {
    assert.ok(error(a, b));
  }
});

test('old front radius is restored on both sides without mutating input', () => {
  const old = { ...defaultCountertop(), dimensions: {length:60, depth:60, thickness:3.8, frontRadius:1.9} };
  for (const version of [12, 13, 14, 15]) {
    const [item] = validateProject({ format: 'cubicraft', version, objects: [old] });
    assert.deepEqual(item.dimensions, {length:60, depth:60, thickness:3.8, topRadius:1.9, bottomRadius:1.9});
    assert.equal(old.dimensions.frontRadius, 1.9);
  }
});

test('CUBI uses version 16 for unequal arcs and retains assignments and symmetric profiles', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cubi-radii-'));
  t.after(() => rm(dir, {recursive:true, force:true}));
  const file = join(dir, 'test.cubi');
  const version = async () => JSON.parse(new TextDecoder().decode(unzipSync(await readFile(file))['project.json'])).version;
  const item = defaultCountertop();
  item.dimensions.topRadius = item.dimensions.bottomRadius = 0.7;
  await files.writeProject(file, [item]);
  assert.equal(await version(), 14);
  assert.deepEqual(await files.readProject(file), [item]);
  item.materials = { board: 'solid-white' };
  await files.writeProject(file, [item]);
  assert.equal(await version(), 15);
  assert.deepEqual(await files.readProject(file), [item]);
  item.dimensions.topRadius = 2.8;
  const objects = [item, defaultCountertop()];
  await files.writeProject(file, objects);
  assert.equal(await version(), 16);
  assert.deepEqual(await files.readProject(file), objects);
});
