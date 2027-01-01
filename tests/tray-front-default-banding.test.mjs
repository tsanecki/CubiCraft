import test from 'node:test';
import assert from 'node:assert/strict';
import { bandingFor, emptyBanding, defaultBanding } from '../src/edge-banding-data.mjs';
test('tray inner fronts are banded on all four edges by default, including nested equipment',()=>{
  const all={left:true,right:true,front:true,rear:true};
  for(const key of ['interior/0/innerFront','interior/0/1/2/innerFront']) {
    assert.deepEqual(defaultBanding({type:'cabinet'},key),all);
    assert.deepEqual(bandingFor({type:'cabinet',edgeBanding:{[key]:emptyBanding()}},key),emptyBanding());
  }
  assert.deepEqual(defaultBanding({type:'cabinet'},'interior/0/tray'),emptyBanding());
});
