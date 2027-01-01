import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultCabinet,withEquipment,cabinetIssue,validateProject } from '../src/project-data.mjs';
import { encodeProjectLengths } from '../src/project-units.mjs';
import { effectiveDrawerLength } from '../src/drawer-length.mjs';
import { runnerPoints, supportRunnerOperations } from '../src/runner-machining.mjs';
import { moventoParts } from '../src/movento.mjs';
import { moventoRearHookOperations } from '../src/blum-machining.mjs';
import { automaticMachiningLabel } from '../src/automatic-machining-label.mjs';
import { drawerCamOperations } from '../src/cam-machining.mjs';
const item={type:'movento',variant:'drawer',runnerModel:'760H',thickness:16,height:150,nominalLength:'auto'};
test('MOVENTO box requires CUBI 62 and round trips all units',()=>{
  const c=withEquipment(defaultCabinet(),[],item);assert.equal(cabinetIssue(c),null);
  for(const unit of ['mm','cm','m']) {
    const p={format:'cubicraft',version:62,unit,objects:encodeProjectLengths([c],unit)};
    assert.deepEqual(validateProject(p)[0].interior.items[0],item);
    assert.throws(()=>validateProject({...p,version:61}),/CUBI 62/);
  }
});
test('runner points follow automatic length and optional tray front setback',()=>{
  const b={left:0,right:56.4,bottom:0,top:20,rear:0,front:52.1};
  assert.equal(effectiveDrawerLength(b,item),500);
  assert.deepEqual(runnerPoints(b,item,'cabinet').map(p=>p.y),Array(5).fill(3.8));
  const tray={type:'movento',variant:'tray',runnerModel:'760H',thickness:25,nominalLength:500,trayLock:true};
  const a=runnerPoints(b,tray,'cabinet'), z=runnerPoints(b,{...tray,innerFront:{thickness:18,height:50,leftGap:2,rightGap:2,topOffset:0}},'cabinet');
  assert.equal(a.length,5);a.forEach((p,i)=>assert.ok(Math.abs(p.z-z[i].z-1.8)<1e-7));
  const ops=supportRunnerOperations({left:-1.8,right:0,bottom:0,top:20,rear:0,front:52.1},[{bounds:b,item}]);
  assert.equal(ops.length,5);assert.ok(ops.every(op=>op.face==='A' && automaticMachiningLabel(op)==='Blum'));
});
test('rear hook bores and cam bores are only generated for appropriate stock',()=>{
  const b={left:0,right:56.4,bottom:0,top:20,rear:0,front:52.1};
  const parts=moventoParts(b,item), bottom=parts.find(p=>p.key==='bottom');
  const hooks=moventoRearHookOperations(item,bottom);
  assert.equal(hooks.length,2);
  assert.ok(hooks.every(op=>op.face==='Z0' && op.depth===1 && op.diameter===0.6 && automaticMachiningLabel(op)==='Blum'));
  assert.deepEqual(moventoRearHookOperations(item,{...bottom,size:[bottom.size[0],1.2,bottom.size[2]]}),[]);
  assert.deepEqual(moventoRearHookOperations({...item,variant:'tray'},bottom),[]);
  const camItem={...item,frontWall:false};
  const camParts=moventoParts(b,camItem), side=camParts.find(p=>p.key==='side/left');
  const cams=drawerCamOperations(side,camParts,camItem);
  assert.equal(cams.length,4);assert.ok(cams.every(op=>automaticMachiningLabel(op)==='Blum'));
});
