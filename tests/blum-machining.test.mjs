import test from 'node:test';
import assert from 'node:assert/strict';
import { tandemParts, tandemFits } from '../src/tandem.mjs';
import { antaroParts } from '../src/antaro.mjs';
import { runnerPoints, supportRunnerOperations, collectRunnerDrawers, runnerBoardDimensions, runnerBoardOperationCenter } from '../src/runner-machining.mjs';
import { drawerCamOperations, frontCamOperations } from '../src/cam-machining.mjs';
import { tandemRearHookOperations, antaroBackOperations } from '../src/blum-machining.mjs';
const bounds = {left:1.8,right:58.2,bottom:10,top:40,front:55,rear:0};
const tandem = {type:'tandem',thickness:18,height:150,nominalLength:500};
const antaro = {type:'antaro',height:'M',nominalLength:500};
const stock = {left:0,right:1.8,bottom:0,top:70,rear:0,front:55};
const front = {dimensions:{length:60,width:30,thickness:1.8},frame:{elements:[0,0,0,0,0,0,0,0,0,0,0,0,30,25,55,1]}};
test('Blum cabinet pilots follow drawer position and model; no GTV side holes',()=>{
  assert.deepEqual(runnerPoints(bounds,tandem,'cabinet').map(p=>p.z),[51.3,48.1,28.9,26.6]);
  assert.equal(supportRunnerOperations(stock,[{bounds,item:tandem}])[0].face,'A');
  assert.equal(supportRunnerOperations({...stock,left:58.2,right:60},[{bounds,item:antaro}])[0].face,'B');
  assert.deepEqual(runnerPoints(bounds,antaro,'drawer'),[]);
  assert.equal(collectRunnerDrawers([{type:'division',cells:[[tandem],[antaro]]}],bounds,()=>[bounds,bounds]).length,2);
});
test('optional TANDEM front preserves old default and adds four cam joints',()=>{
  assert.ok(tandemParts(bounds,tandem).some(p=>p.key==='front'));
  const item={...tandem,frontWall:false};
  const parts=tandemParts(bounds,item);
  assert.ok(!parts.some(p=>p.key==='front'));
  assert.equal(parts.filter(p=>p.shape==='cam').length,4);
  assert.equal(drawerCamOperations(parts.find(p=>p.key==='side/left'),parts).length,4);
  assert.equal(frontCamOperations(front,[{bounds,item}]).length,4);
  assert.equal(tandemFits(bounds,{...item,thickness:12}),false);
  assert.equal(tandemFits(bounds,{...item,height:50}),false);
});
test('antaro front fixing and rear panel use their own machining',()=>{
  const ops=frontCamOperations(front,[{bounds,item:antaro}]);
  assert.equal(ops.length,4);
  assert.ok(ops.every(o=>o.face==='B' && o.diameter===1 && o.depth===1.2));
  assert.deepEqual(frontCamOperations({...front,dimensions:{...front.dimensions,length:20}},[{bounds,item:antaro}]),[]);
  const back=antaroParts(bounds,antaro).find(p=>p.key==='back');
  assert.equal(antaroBackOperations(antaro,back).length,4);
});
test('rear hook bores are located on bottom rear edge',()=>{
  const bottom=tandemParts(bounds,tandem).find(p=>p.key==='bottom');
  const ops=tandemRearHookOperations(bottom);
  assert.equal(ops.length,2);
  const [x,y,z]=bottom.size;
  const d=runnerBoardDimensions({x,y,z},'y');
  assert.equal(runnerBoardOperationCenter(d,'y',ops[0])[2],-z/2);
  assert.deepEqual(tandemRearHookOperations({...bottom,size:[x,1.2,z]}),[]);
});

test('automatic labels follow hardware, not hole diameter, on mixed boards', async () => {
  const { automaticMachiningLabel } = await import('../src/automatic-machining-label.mjs');
  const gtv = {type:'ballBearing',mechanism:'standard',nominalLength:500};
  const ops = supportRunnerOperations(stock,[{bounds,item:gtv},{bounds,item:tandem},{bounds,item:antaro}]);
  assert.deepEqual(new Set(ops.map(automaticMachiningLabel)),new Set(['GTV','Blum']));
  const item = {...tandem,frontWall:false};
  const parts = tandemParts(bounds,item);
  const blum = [...drawerCamOperations(parts.find(p=>p.key==='side/left'),parts,item),
    ...frontCamOperations(front,[{bounds,item},{bounds,item:antaro}]),
    ...tandemRearHookOperations(parts.find(p=>p.key==='bottom')),
    ...antaroBackOperations(antaro,antaroParts(bounds,antaro).find(p=>p.key==='back'))];
  assert.ok(blum.length > 0);
  assert.ok(blum.every(op=>automaticMachiningLabel(op)==='Blum'));
  assert.ok(blum.every(op=>Object.keys(op).length===5));
});
