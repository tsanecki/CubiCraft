import test from 'node:test';
import assert from 'node:assert/strict';
import { cornerSystemCatalog, cornerSystemModel } from '../src/corner-system-catalog.mjs';
import { cornerSystemFit, polygonRectOverlap, cornerSystemRemovedPartsError } from '../src/corner-system.mjs';
import { cornerPreviewFit } from '../src/corner-system-models.mjs';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const item=(id, upperShelfHeight='auto')=>({type:'cornerSystem',modelId:id,upperShelfHeight});
// Cabinet-local centimetres; A is the structural aperture, distinct from
// the existing cornerOpening's estimate after subtracting hinge intrusion.
function fixture(id,{standard=false,width,height=72,depth=52,bodyDepth=56.5,A,thickness=1.8,postWidth,postDepth=7,inset=false,intrusion=.5,angle=110}={}) {
  const m=cornerSystemModel(id), right=m.side==='right';
  width??=Math.max(m.minWidth/10+.2,(m.minOuterWidth??m.referenceOuterWidth)/10-2*thickness);
  const body={left:0,right:width,bottom:0,top:height,rear:0,front:depth};
  const edge=width+thickness-m.door/10;
  const door={id:'door',type:'front',opening:'left',hinge:{kind:standard?'standard':'parallel',angle,intrusion},left:edge,right:width+thickness,bottom:0,top:height};
  const blind={id:'blind',type:'front',opening:'fixed',left:-thickness,right:standard?edge-.2:width-(A??(m.door/10-thickness+.2)),bottom:0,top:height};
  const post=standard?{left:width-(A??(m.door/10-3.5))-(postWidth??(m.family==='Trigon'?3.6:2.5)),right:width-(A??(m.door/10-3.5)),bottom:0,top:height,rear:depth-postDepth,front:depth}:null;
  const mirror=f=>({...f,left:width-f.right,right:width-f.left});
  const fronts=right?[door,blind]:[{...mirror(door),opening:'right'},mirror(blind)];
  const bounds={...body};
  Object.defineProperty(bounds,'cornerContext',{value:{body,fronts,post:post&&(right?post:mirror(post)),outerWidth:width+2*thickness,bodyDepth,sideThickness:[thickness,thickness],frontInset:inset,upperSupports:[{rear:0,front:depth}],lowerSupports:[{rear:0,front:depth}]}});
  return bounds;
}
const fit=(id,options,height='auto')=>cornerSystemFit(item(id,height),fixture(id,options));
const ok=result=>{assert.equal(result.error,undefined,result.error);assert.equal(result.verifiedMotion,false);assert.equal(result.verifiedGeometry,false);return result;};

test('14 kidney-shelf variants have valid mirrored library previews',()=>{
  const models=Object.values(cornerSystemCatalog).filter(m=>!m.magicCorner);
  assert.equal(models.length,14);
  assert.equal(models.filter(m=>m.family==='Trigon').length,6);
  assert.equal(models.filter(m=>m.family==='LeMans II').length,8);
  for(const model of models)ok(cornerPreviewFit(model));
  for(const model of models.filter(m=>m.side==='right')){
    const r=ok(cornerPreviewFit(model)),l=ok(cornerPreviewFit(cornerSystemModel(model.id.replace(/right$/,'left'))));
    near(r.axisX,-l.axisX);near(r.axisZ,l.axisZ);
    r.polygon.forEach(([x,z],i)=>{near(x,-l.polygon[i][0]);near(z,l.polygon[i][1]);});
  }
});

test('every kidney-shelf variant fits a reference cabinet with both mounting types',()=>{
  for(const model of Object.values(cornerSystemCatalog).filter(m=>!m.magicCorner)){
    const A=(model.family==='Trigon'?model.minOpeningPost:model.openingRange[0]+4)/10;
    const r=ok(fit(model.id,{standard:true,A}));
    near(r.aperture,A*10);
    ok(fit(model.id));
  }
});

test('Trigon dimensional limits, including 36 mm post and different depth by mounting type',()=>{
  const id='trigon-2024-450-right';
  ok(fit(id,{standard:true,A:41.2,depth:49}));
  assert.match(fit(id,{standard:true,A:41.1}).error,/otwór konstrukcyjny/);
  assert.match(fit(id,{standard:true,A:41.2,depth:48.9}).error,/490 mm/);
  assert.match(fit(id,{standard:true,A:41.2,depth:50.9,inset:true}).error,/510 mm/);
  ok(fit(id,{standard:true,A:41.2,depth:51,inset:true}));
  assert.match(fit(id,{standard:true,A:41.2,postWidth:3.1}).error,/słupek/);
  assert.match(fit(id,{standard:true,A:41.2,postDepth:8.1}).error,/słupek/);
  assert.match(fit(id,{standard:true,A:41.2,angle:109}).error,/110/);
  ok(fit(id,{A:43.3,depth:50.5}));
  assert.match(fit(id,{A:43.2}).error,/otwór konstrukcyjny/);
  assert.match(fit(id,{A:43.3,depth:50.4}).error,/505 mm/);
  assert.match(fit(id,{height:61}).error,/611 mm/);
  assert.match(fit(id,{bodyDepth:58.1}).error,/550–580/);
});

test('LeMans A boundaries are not reduced by hinge intrusion twice; depth and axle range checked',()=>{
  const id='lemans2-2022-450-right';
  for(const A of [41.1,41.8]){
    const result=ok(fit(id,{standard:true,A,intrusion:3.5,depth:50}));
    near(result.aperture,A*10);assert.ok(result.opening.width*10<result.aperture);
    assert.deepEqual(result.axleRange,[600,750]);
  }
  assert.match(fit(id,{standard:true,A:41.0}).error,/wymiar A/);
  assert.match(fit(id,{standard:true,A:41.9}).error,/wymiar A/);
  assert.match(fit(id,{depth:49.9}).error,/500 mm/);
  assert.match(fit(id,{angle:84}).error,/85/);
  assert.match(fit(id,{height:59.9}).error,/osi/);
  assert.match(fit(id,{height:90.1}).error,/osi/);
  assert.deepEqual(ok(fit(id,{height:78})).axleRange,[650,800]);
  const b=fixture(id);b.cornerContext.upperSupports=[{rear:46.1,front:52}];
  assert.match(cornerSystemFit(item(id),b).error,/podparcia osi/);
  b.cornerContext.upperSupports=[{rear:46,front:52}];ok(cornerSystemFit(item(id),b));
});

test('reject missing hinge, wrong side, ambiguities, divided/margined spaces, invalid item',()=>{
  const id='trigon-2024-450-right';
  const b=fixture(id);assert.match(cornerSystemFit(item(id.replace(/right$/,'left')),b).error,/przeciwnej/);
  assert.match(cornerSystemFit(item(id),{...b}).error,/całego wnętrza/);
  const left=b.left;b.left+=.1;assert.match(cornerSystemFit(item(id),b).error,/marginesów/);b.left=left;
  b.cornerContext.fronts[0].hinge=undefined;assert.match(cornerSystemFit(item(id),b).error,/zawiasem/);
  b.cornerContext.fronts[0].hinge={kind:'parallel',angle:110,intrusion:0};
  b.cornerContext.fronts.push({...b.cornerContext.fronts[0],id:'door2'});assert.match(cornerSystemFit(item(id),b).error,/jednoznaczny/);
  assert.match(cornerSystemFit(item('__proto__'),b).error,/Nieprawidłowy/);
});

test('upper shelf preview height is regenerated and checked against available height',()=>{
  const id='lemans2-2022-450-left';
  near(ok(fit(id,{},40)).upper,40);
  assert.match(fit(id,{},8).error,/wysokość/);
  assert.match(fit(id,{},69).error,/wysokość/);

});

test('static preview collision clipping and removed structural parts',()=>{
  const poly=[[0,0],[4,0],[4,1],[1,1],[1,4],[0,4]];
  assert.equal(polygonRectOverlap(poly,{left:2,right:3,rear:2,front:3}),false);
  assert.equal(polygonRectOverlap(poly,{left:.5,right:1.5,rear:2,front:3}),true);
  assert.equal(polygonRectOverlap(poly,{left:4,right:5,rear:0,front:1}),false);
  const c={type:'cabinet',interior:{items:[item('trigon-2024-450-right')]}};
  assert.match(cornerSystemRemovedPartsError(c,['body/post']),/Usuń system/);
  assert.match(cornerSystemRemovedPartsError(c,['fronts/door']),/Usuń system/);
  assert.equal(cornerSystemRemovedPartsError(c,['legs/0']),'');
  assert.equal(cornerSystemRemovedPartsError({type:'cabinet',interior:{items:[]}},['body/post']),'');
});

test('multiple fixed fronts use the nearest blend, with unchanged catalogue aperture',()=>{
  for(const model of Object.values(cornerSystemCatalog).filter(m=>!m.magicCorner)){
    for(const standard of [false,true]){
      const A=(model.family==='Trigon'?model.minOpeningPost:model.openingRange[0]+4)/10;
      const b=fixture(model.id,{standard,A:standard?A:undefined});
      const original=ok(cornerSystemFit(item(model.id),b));
      const blind=b.cornerContext.fronts.find(f=>f.opening==='fixed');
      const right=model.side==='right';
      const split=right?blind.right-5:blind.left+5;
      const concealed={...blind,id:'concealed',...(right?{right:split-.2}:{left:split+.2})};
      Object.assign(blind,right?{left:split}:{right:split});
      b.cornerContext.fronts.push(concealed);
      const actual=ok(cornerSystemFit(item(model.id),b));
      assert.equal(actual.opening.blindFrontId,blind.id);
      near(actual.aperture,original.aperture);
      near(actual.opening.width,original.opening.width);
      near(actual.axisX,original.axisX);
    }
  }
});

test('outer front coverage is not mandatory, but another panel cannot obstruct structural A',()=>{
  const id='trigon-2024-450-right',b=fixture(id);
  const [door,blind]=b.cornerContext.fronts;
  blind.left+=8;
  ok(cornerSystemFit(item(id),b));
  // Recess both leaves horizontally, leaving an uncovered strip at the right.
  for(const f of [door,blind]){f.left-=2.5;f.right-=2.5;}
  ok(cornerSystemFit(item(id),b));
  b.cornerContext.fronts.push({...blind,id:'obstacle',left:door.right+.1,right:b.right});
  assert.match(cornerSystemFit(item(id),b).error,/zasłania otwór konstrukcyjny/);
});
