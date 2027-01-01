import test from 'node:test';
import assert from 'node:assert/strict';
import { tandemFits,tandemParts,tandemCutSizes } from '../src/tandem.mjs';
import { effectiveDrawerLength } from '../src/drawer-length.mjs';
import { runnerPoints } from '../src/runner-machining.mjs';
import { defaultCabinet,withEquipment,cabinetIssue,validateProject } from '../src/project-data.mjs';
import { encodeProjectLengths } from '../src/project-units.mjs';
const bounds={left:0,right:56.4,bottom:0,top:10,rear:0,front:52.1};
const tray={type:'tandem',variant:'tray',runnerModel:'560H',thickness:25,nominalLength:500,trayLock:true};
const innerFront={thickness:18,height:50,leftGap:2,rightGap:2,topOffset:0};
const item={...tray,innerFront};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
test('front is separate stock and all tray hardware is set back',()=>{
  const parts=tandemParts(bounds,item), bare=tandemParts(bounds,tray);
  const front=parts.find(p=>p.key==='innerFront');
  assert.equal(parts.filter(p=>p.material==='board').length,2);
  close(front.size[0],56); close(front.size[1],5); close(front.size[2],1.8);
  close(front.center[1]+front.size[1]/2,5.25);
  for(const part of bare) close(parts.find(p=>p.key===part.key).center[2],part.center[2]-1.8);
  const a=runnerPoints(bounds,tray,'cabinet'), b=runnerPoints(bounds,item,'cabinet');
  assert.ok(a.length); a.forEach((p,i)=>{close(b[i].z,p.z-1.8);close(b[i].y,p.y);});
});
test('front reduces available nominal lengths; invalid fronts rejected',()=>{
  const small={...bounds,front:50.3};
  assert.equal(tandemFits(small,item),false);
  assert.equal(effectiveDrawerLength(small,{...item,nominalLength:'auto'}),480);
  assert.equal(effectiveDrawerLength(small,{...tray,nominalLength:'auto'}),500);
  for(const front of [null,{...innerFront,height:60},{...innerFront,height:10},{...innerFront,leftGap:12},{...innerFront,thickness:0},{...innerFront,topOffset:-1},{...innerFront,extra:1}]) assert.equal(tandemFits(bounds,{...tray,innerFront:front}),false);
  assert.equal(tandemFits(bounds,{...tray,runnerModel:'560F',innerFront}),true);
  assert.equal(tandemCutSizes(bounds,tray).innerFront,undefined);
});
test('front dimensions round trip in CUBI 60 and old archive rejects feature',()=>{
  const cabinet=withEquipment(defaultCabinet(),[],{...item,nominalLength:450});
  assert.equal(cabinetIssue(cabinet),null);
  for(const unit of ['mm','cm','m']) {
    const project={format:'cubicraft',version:60,unit,objects:encodeProjectLengths([cabinet],unit)};
    assert.deepEqual(validateProject(project)[0].interior.items[0].innerFront,innerFront);
    assert.throws(()=>validateProject({...project,version:59}),/CUBI 60/);
  }
});
