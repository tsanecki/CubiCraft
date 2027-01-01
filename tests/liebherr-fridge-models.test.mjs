import assert from 'node:assert/strict';
import test from 'node:test';
import { liebherrModels, buildLiebherr } from '../src/liebherr-fridge-models.mjs';
import { defaultObjectMetadata, objectLibraryPresets } from '../src/object-library-data.mjs';
import { builtInError } from '../src/built-in-object.mjs';

// Geometry-independent check of the actual boxes emitted by the builder.
const THREE = {
  BoxGeometry: class { constructor(...size) { this.size = size; } },
  MeshStandardMaterial: class {},
  Mesh: class { constructor(geometry) { this.geometry=geometry; this.position={set:(...p)=>{this.center=p;}}; } }
};

test('Liebherr catalog has ten distinct entries with correct metadata and envelopes', () => {
  assert.equal(Object.keys(liebherrModels).length, 10);
  assert.equal(Object.values(liebherrModels).filter(m=>m.builtIn).length,4);
  for(const [id, model] of Object.entries(liebherrModels)) {
    assert.equal(objectLibraryPresets[id][1], 'largeAppliances');
    assert.deepEqual(defaultObjectMetadata(id,objectLibraryPresets[id][0]), {name:model.name,manufacturer:'Liebherr',builtIn:model.builtIn});
    const boxes=[];
    buildLiebherr(THREE,{add:mesh=>boxes.push(mesh)},model);
    for(let i=0;i<3;i++) {
      const min=Math.min(...boxes.map(b=>b.center[i]-b.geometry.size[i]/2));
      const max=Math.max(...boxes.map(b=>b.center[i]+b.geometry.size[i]/2));
      assert.ok(Math.abs(max-min-model.dimensions[i])<1e-8, `${id} axis ${i}`);
      assert.ok(Math.abs(min-(i===1?0:-model.dimensions[i]/2))<1e-8);
    }
  }
});

test('integrated refrigerators fit with furniture fronts touching the mounting plane',()=>{
  for(const [id,m] of Object.entries(liebherrModels).filter(([,m])=>m.builtIn)) {
    const [w,h,d]=m.dimensions;
    const item={type:'libraryObject',libraryId:id,assetId:'a'.repeat(32),name:m.name,manufacturer:'Liebherr',size:Math.max(w,h,d),dimensions:m.dimensions,mountingDimensions:m.dimensions};
    const bounds={left:-w/2,right:w/2,bottom:0,top:h,rear:-d,front:0,cabinetFronts:[{left:-w/2,right:w/2,bottom:0,top:h,rear:0,front:1.8}]};
    assert.equal(builtInError(item,bounds),'');
    assert.notEqual(builtInError(item,{...bounds,rear:-d+1}),'');
    assert.equal(builtInError(item,{...bounds,rear:-d+1,openRear:true}),'');
  }
});
