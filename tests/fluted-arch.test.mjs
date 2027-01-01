import test from 'node:test';
import assert from 'node:assert/strict';
import { customFrontProfile, fluteArchTop } from '../src/custom-fronts.mjs';

for (const code of [539, 541, 542]) {
  test(`F${code}: symmetric arched field with a flat outer border`, () => {
    const p = customFrontProfile(`optifront-f${code}`);
    assert.equal(p.arch, true);
    for (const [w,h] of [[60,80],[100,20],[20,100]]) {
      const b = p.border;
      const top = x => fluteArchTop(p,w,h,x);
      assert.equal(top(w/2), h-b);
      assert.ok(top(b) < top(w/2));
      assert.ok(top(b) > b);
      assert.ok(Math.abs(top(b+1)-top(w-b-1)) < 1e-9);
      assert.ok(top(b+1) > top(b));
    }
  });
}

test('rectangular framed fronts retain a straight top', () => {
  for (const code of [522, 523, 531, 532, 537, 538, 544]) {
    const p = customFrontProfile(`optifront-f${code}`);
    assert.equal(p.arch, false);
    assert.equal(fluteArchTop(p,60,80,p.border), 80-p.border);
  }
});
