import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { edgeForNormal, validEdgeBanding, emptyBanding } from '../src/edge-banding-data.mjs';
test('tray mask uses vertical board edges and accepts saved banding',()=>{
  const source=readFileSync(new URL('../src/cabinet.js',import.meta.url),'utf8');
  const match=source.match(/\/\\\/\(back\|front\|innerFront\)\$\//);
  assert.ok(match,'innerFront must use axis z');
  const normals=[{x:-1,y:0,z:0},{x:1,y:0,z:0},{x:0,y:1,z:0},{x:0,y:-1,z:0}];
  assert.deepEqual(normals.map(n=>edgeForNormal(n,'z')),['left','right','front','rear']);
  assert.equal(edgeForNormal({x:0,y:0,z:1},'z'),null);
  assert.ok(validEdgeBanding({'interior/0/innerFront':emptyBanding()}));
});
