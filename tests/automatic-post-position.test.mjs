import test from 'node:test';
import assert from 'node:assert/strict';
import { automaticPostPosition } from '../src/corner-opening.mjs';
const fixed = { id: 'b', opening: 'fixed', left: 0, right: 50, bottom: 0, top: 72 };
const door = { id: 'd', opening: 'left', left: 50.2, right: 100, bottom: 0, top: 72 };
const position = (fronts, thickness = 1.8) => automaticPostPosition({ fronts, left: 1.8, right: 98.2, thickness });
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-8, `${a} != ${b}`);
test('left hinge: post lies behind fixed front', () => {
  const p = position([fixed,door]); assert.equal(p.resolved,true); near(p.offset,46.5);
});
test('right hinge: mirrored position', () => {
  const mirror = f => ({...f,left:100-f.right,right:100-f.left});
  const p = position([mirror(fixed),{...mirror(door),opening:'right'}]);
  assert.equal(p.resolved,true); near(p.offset,48.1);
});
test('fallback for missing, wrong orientation, large gap or ambiguous positions', () => {
  for (const fronts of [[],[fixed],[fixed,{...door,opening:'right'}],[fixed,{...door,left:55}],
    [fixed,door,{...fixed,left:0,right:40},{...door,left:40.2}]]) {
    const p=position(fronts); assert.equal(p.resolved,false); near(p.offset,47.3);
  }
});
test('changing thickness and front split updates the calculated position', () => {
  near(position([fixed,door],2.2).offset,46.1);
  near(position([{...fixed,right:45},{...door,left:45.2}]).offset,41.5);
});

test('nearest decorative fixed front controls the post, even when backed by another fixed leaf', () => {
  const decorative = {...fixed, id: 'decorative', left: 48, right: 50};
  const concealed = {...fixed, id: 'concealed', right: 47.8};
  const p = position([concealed, decorative, door], 3.6);
  assert.equal(p.resolved, true);
  near(p.offset, 44.7);
  const mirror = f => ({...f, left: 100-f.right, right: 100-f.left});
  const m = position([{...mirror(door), opening:'right'}, mirror(decorative), mirror(concealed)], 3.6);
  assert.equal(m.resolved, true);
  near(m.offset, 48.1);
  const unsupported = position([{...concealed, right: 44}, decorative, door], 3.6);
  assert.equal(unsupported.resolved, false);
});
