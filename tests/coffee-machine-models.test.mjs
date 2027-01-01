import assert from 'node:assert/strict';
import test from 'node:test';
import { coffeeMachineModels, buildCoffeeMachine } from '../src/coffee-machine-models.mjs';
import { defaultObjectMetadata, objectLibraryPresets } from '../src/object-library-data.mjs';
import { objectPath, groupObjectLibrary } from '../src/object-library-tree.mjs';
const THREE = {
 BoxGeometry: class { constructor(...size){this.size=size;} },
 CylinderGeometry: class { constructor(r,_,h){this.size=[2*r,h,2*r];} },
 MeshStandardMaterial: class {},
 Mesh: class { constructor(geometry){this.geometry=geometry;this.rotation={x:0};this.position={set:(...p)=>{this.center=p;}};} }
};
test('30 coffee machines in six manufacturer groups with correct envelopes',()=>{
 const entries=Object.entries(coffeeMachineModels);assert.equal(entries.length,30);
 const counts=new Map();
 for(const [id,m] of entries){
  counts.set(m.manufacturer,(counts.get(m.manufacturer)||0)+1);
  const [name,category]=objectLibraryPresets[id];
  const metadata=defaultObjectMetadata(id,name);
  assert.deepEqual(metadata,{name:m.name,manufacturer:m.manufacturer,builtIn:false});
  assert.equal(objectPath({id,category,...metadata}).sub,'coffeeMachines');
  const meshes=[];buildCoffeeMachine(THREE,{add:mesh=>meshes.push(mesh)},m);
  assert.ok(meshes.length>8);
  for(let i=0;i<3;i++){
   const half=mesh=>mesh.geometry.size[mesh.rotation.x&&i!==0?3-i:i]/2;
   const min=Math.min(...meshes.map(mesh=>mesh.center[i]-half(mesh)));
   const max=Math.max(...meshes.map(mesh=>mesh.center[i]+half(mesh)));
   assert.ok(Math.abs(min-(i===1?0:-m.dimensions[i]/2))<1e-8,`${id} minimum axis ${i}: ${min}`);
   assert.ok(Math.abs(max-min-m.dimensions[i])<1e-8,`${id} size axis ${i}: ${max-min}`);
  }
 }
 assert.equal(counts.size,6);assert.ok([...counts.values()].every(n=>n===5));
});
test('coffee machines searchable in the existing hierarchy',()=>{
 const records=Object.keys(coffeeMachineModels).map(id=>({id,category:'smallAppliances',...defaultObjectMetadata(id,objectLibraryPresets[id][0])}));
 const result=groupObjectLibrary(records,'male agd ekspresy philips');
 assert.equal(result[0].children[0].children[0].entries.length,5);
 assert.equal(result[0].children[0].label,'Ekspresy do kawy');
});
