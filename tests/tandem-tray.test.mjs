import test from 'node:test';
import assert from 'node:assert/strict';
import { tandemFits, tandemParts, tandemCutSizes } from '../src/tandem.mjs';
import { effectiveDrawerLength } from '../src/drawer-length.mjs';
import { blumRunnerMountingPoints } from '../src/blum-machining.mjs';
const bounds={left:0,right:56.4,bottom:0,top:10,rear:0,front:50.3};
const tray={type:'tandem',variant:'tray',runnerModel:'560H',thickness:25,nominalLength:500,trayLock:true};
test('TANDEM tray sizes, distinct runner selection and automatic length',()=>{
  const h=tandemCutSizes(bounds,tray);
  assert.ok(h); assert.ok(Math.abs(h.width-542)<1e-6); assert.equal(h.length,462);
  assert.ok(Math.abs(h.shaftLength-477)<1e-6);
  const f=tandemCutSizes(bounds,{...tray,runnerModel:'560F'});
  assert.ok(Math.abs(f.width-535)<1e-6); assert.equal(f.lockPart,'295F5700');
  assert.equal(effectiveDrawerLength(bounds,{...tray,nominalLength:'auto'}),500);
  assert.equal(tandemParts(bounds,tray).filter(p=>p.material==='board').length,1);
  assert.ok(blumRunnerMountingPoints(tray,'cabinet').length);
});
test('TANDEM tray rejects invalid parameters and insufficient space',()=>{
  for(const item of [{...tray,thickness:18},{...tray,runnerModel:'bad'},{...tray,trayLock:false},{...tray,height:50}]) assert.equal(tandemFits(bounds,item),false);
  assert.equal(tandemFits({...bounds,front:50},tray),false);
  assert.equal(tandemFits({...bounds,top:5},tray),false);
});
test('legacy TANDEM box still uses original dimensions',()=>{
  const item={type:'tandem',thickness:16,height:60,nominalLength:500};
  assert.equal(tandemCutSizes(bounds,item).length,490);
  assert.ok(tandemParts(bounds,item).some(p=>p.key==='bottom'));
});
