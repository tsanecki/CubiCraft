import test from 'node:test';
import assert from 'node:assert/strict';
import { moventoCutSizes,moventoFits,moventoParts } from '../src/movento.mjs';
import { effectiveDrawerLength } from '../src/drawer-length.mjs';
import { defaultCabinet,withEquipment,cabinetIssue,validateProject } from '../src/project-data.mjs';
import { encodeProjectLengths } from '../src/project-units.mjs';
const b={left:0,right:56.4,bottom:0,top:10,rear:0,front:52.1};
const tray={type:'movento',variant:'tray',runnerModel:'760H',thickness:25,nominalLength:500,trayLock:true};
const innerFront={thickness:18,height:50,leftGap:2,rightGap:2,topOffset:0};
const item={...tray,innerFront};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7);
test('MOVENTO sizes and front geometry',()=>{
  const cut=moventoCutSizes(b,item); assert.ok(cut);
  close(cut.width,542);close(cut.length,462);close(cut.shaftLength,477);
  assert.equal(cut.lockPart,'295H5700');
  const front=moventoParts(b,item).find(p=>p.key==='innerFront');
  close(front.center[1]+front.size[1]/2,5.35);
  assert.equal(moventoParts(b,item).filter(p=>p.material==='board').length,2);
  assert.equal(moventoFits(b,{...item,runnerModel:'560H'}),false);
  assert.equal(moventoFits(b,{...item,runnerModel:'766H',nominalLength:480}),false);
  assert.equal(effectiveDrawerLength({...b,front:50.3},{...item,nominalLength:'auto'}),480);
  assert.equal(effectiveDrawerLength({...b,front:75.3},{...tray,runnerModel:'766H',nominalLength:'auto'}),750);
});
test('MOVENTO project units and archive version',()=>{
  const c=withEquipment(defaultCabinet(),[],{...item,nominalLength:450});
  assert.equal(cabinetIssue(c),null);
  for(const unit of ['mm','cm','m']){
    const p={format:'cubicraft',version:61,unit,objects:encodeProjectLengths([c],unit)};
    assert.deepEqual(validateProject(p)[0].interior.items[0].innerFront,innerFront);
    assert.throws(()=>validateProject({...p,version:60}),/CUBI 61/);
  }
});
