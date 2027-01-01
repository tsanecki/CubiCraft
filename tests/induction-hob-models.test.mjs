import assert from 'node:assert/strict';
import test from 'node:test';
import { inductionHobModels, buildInductionHob } from '../src/induction-hob-models.mjs';
import { objectLibraryPresets, defaultObjectMetadata } from '../src/object-library-data.mjs';
const THREE={BoxGeometry:class{constructor(...size){this.size=size}},MeshStandardMaterial:class{},Mesh:class{constructor(g){this.geometry=g;this.position={set:(...p)=>this.center=p};this.rotation={y:0};}}};
test('20 hobs, four per manufacturer, separate category and correct envelopes',()=>{
  const entries=Object.entries(inductionHobModels);
  assert.equal(entries.length,20);
  for(const brand of ['Bosch','Electrolux','Whirlpool','Samsung','Amica']) assert.equal(entries.filter(([,m])=>m.manufacturer===brand).length,4);
  for(const [id,m] of entries){
    assert.equal(objectLibraryPresets[id][1],'inductionHobs');
    assert.deepEqual(defaultObjectMetadata(id,objectLibraryPresets[id][0]),{name:m.name,manufacturer:m.manufacturer,builtIn:false});
    const meshes=[];buildInductionHob(THREE,{add:v=>meshes.push(v)},m);
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    for(const mesh of meshes){
      const [a,b,c]=mesh.geometry.size,angle=mesh.rotation.y;
      assert.ok([a,b,c].every(x=>Number.isFinite(x)&&x>0));
      const half=[(Math.abs(Math.cos(angle))*a+Math.abs(Math.sin(angle))*c)/2,b/2,(Math.abs(Math.sin(angle))*a+Math.abs(Math.cos(angle))*c)/2];
      for(let i=0;i<3;i++){min[i]=Math.min(min[i],mesh.center[i]-half[i]);max[i]=Math.max(max[i],mesh.center[i]+half[i]);}
    }
    for(let i=0;i<3;i++){assert.ok(Math.abs(max[i]-min[i]-m.dimensions[i])<1e-8,`${id} axis ${i}`);assert.ok(Math.abs(min[i]-(i===1?0:-m.dimensions[i]/2))<1e-8);}
  }
});
