import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogFridgeModels, buildCatalogFridge } from '../src/catalog-fridge-models.mjs';
import { defaultObjectMetadata, objectLibraryPresets } from '../src/object-library-data.mjs';
import { objectPath } from '../src/object-library-tree.mjs';
import { builtInError } from '../src/built-in-object.mjs';

// Geometry-independent check of the actual boxes emitted by the builder.
const THREE = {
  BoxGeometry: class { constructor(...size) { this.size = size; } },
  MeshStandardMaterial: class {},
  Mesh: class { constructor(geometry) { this.geometry=geometry; this.position={set:(...p)=>{this.center=p;}}; } }
};

test('Catalog has thirty distinct entries with correct metadata and envelopes', () => {
  assert.equal(Object.keys(catalogFridgeModels).length, 30);
  assert.equal(Object.values(catalogFridgeModels).filter(m=>m.builtIn).length,12);
  for(const [id, model] of Object.entries(catalogFridgeModels)) {
    assert.equal(objectLibraryPresets[id][1], 'largeAppliances');
    assert.equal(objectPath({id,category:'largeAppliances',manufacturer:model.manufacturer}).sub, 'fridges');
    assert.deepEqual(defaultObjectMetadata(id,objectLibraryPresets[id][0]), {name:model.name,manufacturer:model.manufacturer,builtIn:model.builtIn});
    const boxes=[];
    buildCatalogFridge(THREE,{add:mesh=>boxes.push(mesh)},model);
    for(let i=0;i<3;i++) {
      const min=Math.min(...boxes.map(b=>b.center[i]-b.geometry.size[i]/2));
      const max=Math.max(...boxes.map(b=>b.center[i]+b.geometry.size[i]/2));
      assert.ok(Math.abs(max-min-model.dimensions[i])<1e-8, `${id} axis ${i}`);
      assert.ok(Math.abs(min-(i===1?0:-model.dimensions[i]/2))<1e-8);
    }
  }
});

test('integrated refrigerators fit with furniture fronts touching the mounting plane',()=>{
  for(const [id,m] of Object.entries(catalogFridgeModels).filter(([,m])=>m.builtIn)) {
    const [w,h,d]=m.dimensions;
    const item={type:'libraryObject',libraryId:id,assetId:'a'.repeat(32),name:m.name,manufacturer:m.manufacturer,size:Math.max(w,h,d),dimensions:m.dimensions,mountingDimensions:m.dimensions};
    const bounds={left:-w/2,right:w/2,bottom:0,top:h,rear:-d,front:0,cabinetFronts:[{left:-w/2,right:w/2,bottom:0,top:h,rear:0,front:1.8}]};
    assert.equal(builtInError(item,bounds),'');
    assert.notEqual(builtInError(item,{...bounds,rear:-d+1}),'');
    assert.equal(builtInError(item,{...bounds,rear:-d+1,openRear:true}),'');
  }
});
