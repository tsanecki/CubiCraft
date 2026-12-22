import test from 'node:test';
import assert from 'node:assert/strict';
import { nearestSnap } from '../src/corner-snap.mjs';
const project = p => [p[0],p[1]];
const pick = (p,c,e,t=15) => nearestSnap(p,c,e,t,project,project(p));
test('corner priority even if edge is closer',()=>{
  const r=pick([0,0,0],[[5,0,0]],[[[-10,1,0],[10,1,0]]]);
  assert.equal(r.kind,'corner');assert.deepEqual(r.point,[5,0,0]);
});
test('nearest eligible corner',()=>{
  assert.deepEqual(pick([0,0,0],[[4,0,0],[2,0,0]],[]).point,[2,0,0]);
});
test('edge projection onto a rotated segment',()=>{
  const r=pick([2,0,2],[],[[[0,0,0],[4,4,4]]]);
  assert.equal(r.kind,'edge');r.point.forEach(v=>assert.ok(Math.abs(v-4/3)<1e-10));
});
test('edge projection is clamped to segment',()=>{
  assert.deepEqual(pick([8,1,0],[],[[[0,0,0],[5,0,0]]]).point,[5,0,0]);
});
test('world and screen distance prevent unintended snapping',()=>{
  assert.equal(pick([0,0,0],[[0,0,16]],[]),null);
  assert.equal(pick([0,0,0],[[14.5,0,0]],[]),null);
  assert.equal(nearestSnap([0,0,0],[[1,0,0]],[],15,()=>null,[0,0]),null);
});
test('degenerate edge remains safe',()=>{
  assert.deepEqual(pick([1,0,0],[],[[[0,0,0],[0,0,0]]]).point,[0,0,0]);
});
