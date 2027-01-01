import test from 'node:test';
import assert from 'node:assert/strict';
import { moventoCutSizes,moventoFits,moventoParts,moventoRunnerMountingPoints,moventoLengths } from '../src/movento.mjs';
const b={left:0,right:56.4,bottom:0,top:20,rear:0,front:50.3};
const item={type:'movento',variant:'drawer',runnerModel:'760H',thickness:16,height:150,nominalLength:500};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
test('MOVENTO wooden box stock and nominal dimensions',()=>{
  const c=moventoCutSizes(b,item);assert.ok(c);close(c.innerWidth,522);close(c.outerWidth,554);close(c.length,490);close(c.wallHeight,121);
  const parts=moventoParts(b,item);assert.equal(parts.filter(p=>p.material==='board').length,5);
  const bottom=parts.find(p=>p.key==='bottom');close(bottom.center[1]-bottom.size[1]/2,2.85);
  assert.equal(parts.filter(p=>p.key.startsWith('lock/')).length,2);
  assert.ok(parts.some(p=>p.name.includes('T51.7601')));
});
test('auto length, models and wall limits',()=>{
  assert.equal(moventoCutSizes({...b,front:50.2},{...item,nominalLength:'auto'}).nominalLength,480);
  assert.equal(moventoCutSizes({...b,front:75.3},{...item,runnerModel:'766H',nominalLength:'auto'}).nominalLength,750);
  for(const v of [{thickness:18},{thickness:11},{height:20},{runnerModel:'560H'},{runnerModel:'766H',nominalLength:480},{frontWall:false,thickness:12},{innerFront:null},{trayLock:true},{variant:'bad'}]) assert.equal(moventoFits(b,{...item,...v}),false);
  const parts=moventoParts(b,{...item,frontWall:false});assert.ok(parts);assert.equal(parts.some(p=>p.key==='front'),false);assert.equal(parts.filter(p=>p.shape==='cam').length,4);
});
test('MOVENTO reference mounting points are independent of TANDEM',()=>{
  const offsets=(runnerModel,nominalLength)=>moventoRunnerMountingPoints({...item,runnerModel,nominalLength},'cabinet').map(p=>p.offset);
  assert.deepEqual(offsets('760H',250),[37,69,197]);
  assert.deepEqual(offsets('760H',350),[37,69,261]);
  assert.deepEqual(offsets('760H',500),[37,69,243,261,293]);
  assert.deepEqual(offsets('766H',450),[37,69,243,261,293]);
  assert.deepEqual(offsets('766H',580),[37,69,243,261,293,357]);
  assert.deepEqual(offsets('766H',750),[37,69,243,261,293,357,453]);
  for(const [runnerModel,lengths] of Object.entries(moventoLengths)) for(const nominalLength of lengths) {
    const points=moventoRunnerMountingPoints({...item,runnerModel,nominalLength},'cabinet');
    assert.ok(points.length>=3);assert.ok(points.every(p=>p.height===38 && p.offset<nominalLength));
    assert.equal(new Set(points.map(p=>p.offset)).size,points.length);
  }
  assert.deepEqual(moventoRunnerMountingPoints(item,'drawer'),[]);
  assert.deepEqual(moventoRunnerMountingPoints({...item,runnerModel:'766H',nominalLength:480},'cabinet'),[]);
});
