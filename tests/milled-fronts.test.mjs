import test from 'node:test';
import assert from 'node:assert/strict';
import { milledFrontCatalog,milledRecesses } from '../src/milled-fronts.mjs';
import { customFrontProfile,customFrontFits } from '../src/custom-fronts.mjs';

test('56 unique milled models are available in the existing catalog',()=>{
  assert.equal(milledFrontCatalog.length,56);
  assert.equal(new Set(milledFrontCatalog.map(p=>p.id)).size,56);
  for(const p of milledFrontCatalog) assert.equal(customFrontProfile(p.id),p);
});
test('recesses remain within stock for doors and small drawers',()=>{
  for(const p of milledFrontCatalog) for(const [w,h] of [[60,80],[80,12],[10,19.6],[5,5]]) {
    assert.ok(customFrontFits(p,w,h));
    for(const r of milledRecesses(p,w,h)) {
      assert.ok(r.depth>0 && r.depth<p.depth);
      assert.equal(r.outer.length,r.inner.length);
      for(const [x,y] of [...r.outer,...r.inner]) assert.ok(x>0 && x<w && y>0 && y<h,p.id);
    }
  }
});
test('arched and rounded models are not rectangular',()=>{
  for(const code of [403,601,609,620]) assert.ok(milledRecesses(customFrontProfile('optifront-f'+code),60,80)[0].outer.length>4);
});
