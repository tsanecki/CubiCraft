import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { objectLibraryPresets, defaultObjectMetadata, validLibraryObject, validObjectMetadata } from '../src/object-library-data.mjs';
import { objectPath, groupObjectLibrary } from '../src/object-library-tree.mjs';
import store from '../src/object-library-store.cjs';
const records = Object.entries(objectLibraryPresets).map(([id,[name,category]]) => ({ id, category, ...defaultObjectMetadata(id,name) }));
const leaves = groups => groups.flatMap(g => g.entries ?? leaves(g.children));
test('all presets appear exactly once and appliance categories are correct', () => {
  assert.deepEqual(leaves(groupObjectLibrary(records)).map(e=>e.id).sort(),records.map(e=>e.id).sort());
  const counts = {};
  for (const entry of records) { const p=objectPath(entry); counts[p.sub]=(counts[p.sub]??0)+1; }
  assert.equal(counts.inductionHobs,20); assert.equal(counts.fridges,61);
  assert.equal(counts.ovens,13); assert.equal(counts.microwaves,12);
  assert.equal(counts.sinks,11); assert.equal(counts.basins,21);
});
test('search across levels, case and accents; manufacturer groups merge', () => {
  assert.equal(leaves(groupObjectLibrary(records,'duze agd plyty indukcyjne bosch')).length,4);
  assert.equal(leaves(groupObjectLibrary(records,'lodowki liebherr')).length,10);
  assert.equal(leaves(groupObjectLibrary(records,'nothing matches')).length,0);
  const entries = [{id:'a',category:'sinks',manufacturer:'Brand',name:'Z2'}, {id:'b',category:'sinks',manufacturer:'brand',name:'Z1'}];
  const brands=groupObjectLibrary(entries)[0].children[0].children;
  assert.equal(brands.length,1); assert.deepEqual(brands[0].entries.map(x=>x.id),['b','a']);
});
test('legacy and new imports, explicit reassignment and missing brand',()=>{
  const entry={id:'a'.repeat(32),category:'largeAppliances',name:'Custom',manufacturer:'',builtIn:false,size:10};
  assert.ok(validLibraryObject(entry)); assert.equal(objectPath(entry).sub,'largeAppliances');
  assert.equal(objectPath(entry).brand,'Bez producenta');
  assert.ok(validLibraryObject({...entry,category:'ovens'}));
  assert.equal(objectPath({...entry,subcategory:'ovens'}).sub,'ovens');
  assert.ok(validObjectMetadata(entry)); assert.ok(!validObjectMetadata({...entry,subcategory:'bad'}));
});
test('subcategory overrides persist without breaking old metadata',async()=>{
  const root=await mkdtemp(join(tmpdir(),'cubi-tree-'));
  try {
    const old={name:'Piekarnik',manufacturer:'',builtIn:true};
    await store.saveMetadata(root,'oven',old);
    assert.deepEqual((await store.listMetadata(root)).find(e=>e.id==='oven'),{id:'oven',...old});
    const updated={...old,subcategory:'microwaves',manufacturer:'Test'};
    await store.saveMetadata(root,'oven',updated);
    assert.deepEqual((await store.listMetadata(root)).find(e=>e.id==='oven'),{id:'oven',...updated});
    await assert.rejects(store.saveMetadata(root,'oven',{...updated,subcategory:'invalid'}));
  } finally { await rm(root,{recursive:true,force:true}); }
});
