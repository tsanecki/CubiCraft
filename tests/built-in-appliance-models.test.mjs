import assert from 'node:assert/strict';
import test from 'node:test';
import { applianceModels, buildAppliance } from '../src/built-in-appliance-models.mjs';
import { defaultObjectMetadata, objectLibraryPresets } from '../src/object-library-data.mjs';
import { builtInError, builtInPosition, createBuiltInObject, checkBuiltInMesh } from '../src/built-in-object.mjs';
import { defaultCabinet, withEquipment, cabinetIssue, validateProject } from '../src/project-data.mjs';
import { encodeProjectLengths } from '../src/project-units.mjs';

// Dependency-free geometry test: each primitive is represented by its bounding
// box, including the rotated control knobs. Pack the box triangles into the
// same coordinate and channel convention as packMesh().
const THREE = {
  BoxGeometry: class { constructor(...size) { this.size=size; } },
  CylinderGeometry: class { constructor(r,_,h) { this.size=[2*r,h,2*r]; } },
  MeshStandardMaterial: class {},
  Mesh: class { constructor(geometry) { this.geometry=geometry; this.rotation={x:0}; this.position={set:(...p)=>{this.center=p;}}; } }
};
function packed(model) {
  const pieces=[];
  buildAppliance(THREE,{add:p=>pieces.push(p)},model);
  const positions=[];
  const [w,h,d]=model.dimensions, size=Math.max(w,h,d);
  for(const p of pieces) {
    const [x,y,z]=p.geometry.size;
    const spans=p.rotation.x?[x,z,y]:[x,y,z];
    const corners=Array.from({length:8},(_,i)=>spans.map((s,j)=>(p.center[j]+((i>>j)&1 ? 1 : -1)*s/2)/size));
    for(const i of [0,1,3,0,3,2,4,7,5,4,6,7,0,4,5,0,5,1,2,3,7,2,7,6,0,2,6,0,6,4,1,5,7,1,7,3]) positions.push(...corners[i].map((v,j)=>Math.max(j===1?0:-.5,Math.min(j===1?1:.5,v))));
  }
  return {size,bytes:new Uint8Array(new Float32Array([...positions,...positions.map(()=>0),...positions.map(()=>1)]).buffer)};
}

test('24 built-in models have valid envelopes, metadata and fit in an appropriate niche',()=>{
  assert.equal(Object.keys(applianceModels).length,24);
  for(const [id,m] of Object.entries(applianceModels)) {
    const {size,bytes}=packed(m);
    const entry={id,...defaultObjectMetadata(id,objectLibraryPresets[id][0]),size,mountingDimensions:m.mountingDimensions};
    assert.equal(entry.builtIn,true,id);
    assert.equal(entry.manufacturer,m.manufacturer,id);
    const item=createBuiltInObject(entry,bytes,'b'.repeat(32));
    assert.deepEqual(item.dimensions,m.dimensions,id);
    checkBuiltInMesh(item);
    const [w,h,d]=m.mountingDimensions;
    const bounds={left:0,right:w,bottom:0,top:h,rear:0,front:d};
    assert.equal(builtInError(item,bounds),'',id);
    assert.match(builtInError(item,{...bounds,right:w-.1}),/szeroki/,id);
    assert.match(builtInError(item,{...bounds,front:d-.1}),/głęboki/,id);
    assert.equal(builtInError(item,{...bounds,front:d-.1,openRear:true}),'',id);
    const center=builtInPosition(item,bounds);
    assert.ok(Math.abs(center[2]-item.dimensions[2]/2)<1e-8,id);
  }
});

test('mounting envelope persists across project units and needs CUBI 57',()=>{
  const id='bosch-hba534es3', m=applianceModels[id], {size,bytes}=packed(m);
  const item=createBuiltInObject({id,name:m.name,manufacturer:m.manufacturer,builtIn:true,size,mountingDimensions:m.mountingDimensions},bytes,'c'.repeat(32));
  const {meshData,...record}=item;
  const base=defaultCabinet();
  base.front={thickness:1.8,bodyGap:0,toFloor:false,division:{type:'frontDivision',id:'root',
    direction:'vertical',sizes:['*'],gap:0,margins:{top:0,bottom:0,left:0,right:0},cells:[null]}};
  const cabinet=withEquipment(base,[],record);
  assert.equal(cabinetIssue(cabinet),null);
  for(const unit of ['mm','cm','m']) {
    const project={format:'cubicraft',version:57,unit,objects:encodeProjectLengths([cabinet],unit)};
    assert.deepEqual(validateProject(project)[0].interior.items[0].mountingDimensions,m.mountingDimensions);
    assert.throws(()=>validateProject({...project,version:56}),/57/);
  }
  assert.throws(()=>checkBuiltInMesh({...item,mountingDimensions:[1,1,1]}),/obrys/);
});
