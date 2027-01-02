import test from 'node:test';
import assert from 'node:assert/strict';
import { cornerOpening, validFrontHinge } from '../src/corner-opening.mjs';
const body={left:0,right:96.4,bottom:0,top:72};
const fixed={id:'b',opening:'fixed',left:-1.8,right:50,bottom:0,top:72};
const door={id:'d',opening:'left',left:50.2,right:98.2,bottom:0,top:72,hinge:{kind:'parallel',angle:95,intrusion:4.7}};
const post={left:49,right:51,bottom:0,top:72};
const fit=(d=door,p=undefined)=>cornerOpening({fronts:[fixed,d],body,post:p,frontId:'d'});
test('parallel without post, actual inner side and measured hinge loss',()=>{
  const result=fit(); assert.equal(result.error,undefined); assert.ok(Math.abs(result.width-41.5)<1e-8); assert.equal(result.verifiedMotion,false);
});
test('standard requires post and subtracts its intrusion',()=>{
  const d={...door,hinge:{...door.hinge,kind:'standard'}};
  assert.ok(fit(d).error); assert.ok(Math.abs(fit(d,post).width-40.7)<1e-8);
});
test('mirror geometry gives identical aperture',()=>{
  const mirror=f=>({...f,left:96.4-f.right,right:96.4-f.left});
  const result=cornerOpening({fronts:[mirror(fixed),{...mirror(door),opening:'right'}],body,frontId:'d'});
  assert.ok(Math.abs(result.width-fit().width)<1e-8);
});
test('wrong orientation, missing data and obstructing post fail',()=>{
  assert.ok(fit({...door,opening:'right'}).error); assert.ok(fit({...door,hinge:undefined}).error);
  assert.ok(fit(door,{...post,left:60,right:62}).error);
  assert.equal(validFrontHinge({...door.hinge,angle:181}),false);
  assert.equal(validFrontHinge({...door.hinge,intrusion:-1}),false);
});
