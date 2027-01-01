import test from 'node:test';
import assert from 'node:assert/strict';
import { ballBearingCutSizes,ballBearingParts } from '../src/ball-bearing-drawer.mjs';
import { tandemCutSizes,tandemParts } from '../src/tandem.mjs';
import { moventoCutSizes,moventoParts } from '../src/movento.mjs';
import { effectiveDrawerLength } from '../src/drawer-length.mjs';
import { runnerPoints } from '../src/runner-machining.mjs';
import { drawerInnerFrontCamOperations,frontCamOperations } from '../src/cam-machining.mjs';
import { bandingFor } from '../src/edge-banding-data.mjs';

const bounds={left:10,right:66.4,bottom:3,top:23,rear:0,front:55};
const front={thickness:18,height:120,leftGap:2,rightGap:3,topOffset:0,setback:5};
const items=[
  [{type:'ballBearing',mechanism:'standard',slideThickness:12.7,thickness:18,height:120,nominalLength:500},ballBearingCutSizes,ballBearingParts],
  [{type:'tandem',thickness:18,height:120,nominalLength:500},tandemCutSizes,tandemParts],
  [{type:'movento',variant:'drawer',runnerModel:'760H',thickness:16,height:120,nominalLength:500},moventoCutSizes,moventoParts]
];
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
for(const [base,cut,parts] of items) {
  test(`${base.type}: applied front shifts box and runner points, no extra handle or spacer`,()=>{
    const item={...base,innerFront:front};
    const c=cut(bounds,item), raw=parts(bounds,base), p=parts(bounds,item);
    assert.ok(c);assert.ok(p);assert.equal(p.length,raw.length+1);
    const f=p.find(x=>x.key==='innerFront');
    assert.equal(f.axis,'z');assert.equal(f.material,'board');
    near(f.size[0],55.9);near(f.size[1],12);near(f.size[2],1.8);
    near(f.center[2]+f.size[2]/2,bounds.front-.5);
    for(const x of raw) {const actual=p.find(y=>y.key===x.key);assert.deepEqual(actual.size,x.size);near(actual.center[2],x.center[2]-2.3);near(actual.center[1],x.center[1]);}
    for(const member of ['cabinet','drawer']) {
      const a=runnerPoints(bounds,base,member), b=runnerPoints(bounds,item,member);
      assert.equal(a.length,b.length);if(member==='cabinet')assert.ok(a.length);
      a.forEach((v,i)=>{near(v.z-b[i].z,2.3);near(v.y,b[i].y);});
    }
    assert.deepEqual(drawerInnerFrontCamOperations(f,p,item),[]);
    const flags=bandingFor({type:'cabinet'},'interior/0/1/innerFront');assert.ok(Object.values(flags).every(Boolean));
  });
  test(`${base.type}: construction front and its own four pilot holes, no holes in door`,()=>{
    const item={...base,frontWall:false,innerFront:front};
    const p=parts(bounds,item);assert.ok(p);
    assert.equal(p.filter(x=>x.key==='front').length,0);
    const f=p.find(x=>x.key==='innerFront');
    const ops=drawerInnerFrontCamOperations(f,p,item);
    assert.equal(ops.length,4);assert.ok(ops.every(o=>o.face==='B'&&o.diameter===.5&&o.depth===1.1));
    const stock={dimensions:{length:100,width:30,thickness:1.8},frame:{elements:[0,0,0,0,0,0,0,0,0,0,0,0,38.2,13,55,1]}};
    assert.deepEqual(frontCamOperations(stock,[{bounds,item}]),[]);
    assert.equal(frontCamOperations(stock,[{bounds,item:{...base,frontWall:false}}]).length,4);
  });
  test(`${base.type}: depth, invalid front, lowered front and automatic length`,()=>{
    const b={...bounds,front:51};
    const item={...base,innerFront:front};
    assert.equal(cut(b,item),null);
    const n=effectiveDrawerLength(b,{...item,nominalLength:'auto'});
    assert.ok(n!==null&&n<500);
    assert.equal(effectiveDrawerLength(b,{...base,nominalLength:'auto'}),500);
    assert.ok(cut(bounds,{...item,innerFront:{...front,height:100,topOffset:-20}}));
    for(const bad of [null,undefined,{...front,setback:-1},{...front,leftGap:25},{...front,height:200},{...front,topOffset:100},{...front,handle:true}]) {
      assert.equal(cut(bounds,{...base,innerFront:bad}),null);
    }
    assert.equal(cut(bounds,{...item,frontWall:false,thickness:12}),null);
  });
}

test('36 mm trays preserve underside and fittings; upper face rises by 11 mm',()=>{
  const b={left:0,right:56.4,bottom:0,top:10,rear:0,front:53};
  for(const [type,model,cut,parts] of [['tandem','560H',tandemCutSizes,tandemParts],['tandem','560F',tandemCutSizes,tandemParts],['movento','760H',moventoCutSizes,moventoParts],['movento','766H',moventoCutSizes,moventoParts]]) {
    const a={type,variant:'tray',runnerModel:model,thickness:25,nominalLength:500,trayLock:true};
    const v={...a,thickness:36};
    const c=cut(b,v), p=parts(b,v), original=parts(b,a);
    assert.ok(c.customThickBlank);assert.equal(c.thickness,36);
    const t=p.find(x=>x.key==='tray'), old=original.find(x=>x.key==='tray');
    near(t.size[1],3.6);near(t.center[1]-t.size[1]/2,old.center[1]-old.size[1]/2);
    near(t.center[1]+t.size[1]/2,old.center[1]+old.size[1]/2+1.1);
    assert.deepEqual(p.filter(x=>x.key!=='tray'),original.filter(x=>x.key!=='tray'));
    assert.equal(cut({...b,top:6},v),null);assert.equal(cut(b,{...v,thickness:35}),null);
    const masked={...v,innerFront:{thickness:18,height:61,leftGap:2,rightGap:2,topOffset:0}};
    const mp=parts(b,masked);assert.ok(mp);
    const f=mp.find(x=>x.key==='innerFront');near(f.center[1]+f.size[1]/2,t.center[1]+t.size[1]/2);
    assert.equal(effectiveDrawerLength(b,{...masked,nominalLength:'auto'}),500);
  }
});
