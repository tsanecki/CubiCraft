import test from 'node:test';
import assert from 'node:assert/strict';
import { magicCornerModels } from '../src/magic-corner-catalog.mjs';
import { magicCornerFit } from '../src/magic-corner.mjs';
import { magicCornerPreviewFit } from '../src/magic-corner-preview.mjs';

const model=id=>magicCornerModels.find(m=>m.id===id);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const item=(m,upperShelfHeight='auto')=>({type:'cornerSystem',modelId:m.id,upperShelfHeight});
function fixture(m,{width=Math.max(m.minWidth,(m.minOuterWidth??0)-36)/10,depth=60,height=72,opening=m.mount==='pullout'?'pullout':'left',doorWidth=m.door/10,intrusion=.3,angle=110,standard=false,post,upperShelfHeight='auto'}={}){
  const body={left:0,right:width,bottom:0,top:height,rear:0,front:depth};
  const edge=width+1.8-doorWidth;
  const door={id:'door',type:'front',opening,left:edge,right:width+1.8,bottom:0,top:height};
  if(opening!=='pullout')door.hinge={kind:standard?'standard':'parallel',angle,intrusion};
  const blind={id:'blind',type:'front',opening:'fixed',left:-1.8,right:edge-.2,bottom:0,top:height};
  if(standard&&!post)post={left:edge-2.6,right:edge-.1,bottom:0,top:height,rear:depth-7,front:depth};
  const mirror=f=>({...f,left:width-f.right,right:width-f.left});
  const fronts=m.side==='right'?[door,blind]:[{...mirror(door),opening:opening==='left'?'right':opening},mirror(blind)];
  const supports=[{rear:0,front:depth}];
  const context={body,fronts,post:post&&(m.side==='right'?post:mirror(post)),outerWidth:width+3.6,upperSupports:supports,lowerSupports:supports};
  return {context,item:item(m,upperShelfHeight)};
}
function fit(m,opts){const f=fixture(m,opts);return magicCornerFit(m,f.item,f.context);}
const ok=f=>{assert.equal(f.error,undefined,f.error);assert.equal(f.verifiedMotion,false);assert.equal(f.verifiedGeometry,false);return f;};

test('all 34 Magic Corner references have valid closed-position mirrored previews',()=>{
  assert.equal(magicCornerModels.length,34);
  assert.equal(new Set(magicCornerModels.map(m=>m.id)).size,34);
  for(const m of magicCornerModels.filter(m=>m.side==='right')){
    const r=ok(magicCornerPreviewFit(m)),l=ok(magicCornerPreviewFit(model(m.id.replace(/right$/,'left'))));
    assert.equal(r.boxes.length,l.boxes.length);
    r.boxes.forEach((b,i)=>{near(b.center[0],-l.boxes[i].center[0]);near(b.center[1],l.boxes[i].center[1]);near(b.center[2],l.boxes[i].center[2]);assert.deepEqual(b.size,l.boxes[i].size);});
    assert.equal(r.boxes.filter(b=>['floor','wireFloor'].includes(b.material)).length,4);
  }
});

test('front mounting type is not interchangeable: Peka, GTV and REJS',()=>{
  const standard=model('peka-standard-900-450-right');
  ok(fit(standard));assert.match(fit(standard,{opening:'left'}).error,/wyciągany/);
  const comfort=model('peka-comfort-900-450-right');
  ok(fit(comfort));assert.match(fit(comfort,{opening:'pullout'}).error,/zawiasach/);
  for(const id of ['gtv-movix-wmc450-01-right','gtv-movix-wmc500-01-right']){
    const m=model(id);ok(fit(m));ok(fit(m,{opening:'pullout'}));
  }
  const uch=model('gtv-movix-umc450-60-right');ok(fit(uch));assert.match(fit(uch,{opening:'left'}).error,/wyciągany/);
  const rejs=model('rejs-front-evo-900-right');ok(fit(rejs));assert.match(fit(rejs,{opening:'left'}).error,/wyciągany/);
});

test('Peka catalogue width range, depth, height, aperture and manual shelf height',()=>{
  const m=model('peka-standard-900-450-right');
  ok(fit(m,{width:86,depth:50,height:54}));ok(fit(m,{width:97.1}));
  assert.match(fit(m,{width:85.99}).error,/szerokość/);
  assert.match(fit(m,{width:97.11}).error,/szerokość/);
  assert.match(fit(m,{depth:49.9}).error,/500/);
  assert.match(fit(m,{height:53.9}).error,/540/);
  assert.match(fit(m,{doorWidth:44.4}).error,/front nominalny/);
  near(ok(fit(m,{upperShelfHeight:30})).upper,30);
  assert.match(fit(m,{upperShelfHeight:49}).error,/wysokość/);
  const comfort=model('peka-comfort-900-450-right');
  assert.match(fit(comfort,{intrusion:4}).error,/394/);
});

test('GTV 450 hinged aperture, full bottom and conservative depth checks',()=>{
  const m=model('gtv-movix-wmc450-01-right');
  ok(fit(m,{depth:54,intrusion:.9}));
  assert.match(fit(m,{intrusion:1}).error,/423/);
  assert.match(fit(m,{depth:53.9}).error,/540/);
  assert.match(fit(m,{height:58.9}).error,/590/);
  const f=fixture(m);f.context.lowerSupports=[{rear:0,front:10},{rear:50,front:60}];
  assert.match(magicCornerFit(m,f.item,f.context).error,/dolny wieniec/);
});

test('REJS Comfort depth depends on mounting; Corner Front needs upper support',()=>{
  const m=model('rejs-comfort-classic-1000-right');
  ok(fit(m,{width:96.4,depth:51}));
  ok(fit(m,{width:96.4,depth:54,standard:true}));
  assert.match(fit(m,{width:96.4,depth:53.9,standard:true}).error,/540/);
  assert.match(fit(m,{width:96.4,height:65.3}).error,/654/);
  const front=model('rejs-front-evo-900-right');
  const f=fixture(front);f.context.upperSupports=[];
  assert.match(magicCornerFit(front,f.item,f.context).error,/podparcia górnego/);
  assert.match(fit(front,{height:86.1}).error,/860/);
});

test('no wrong handedness, ambiguity or obstruction; the static model has fixed basket sizes',()=>{
  const m=model('peka-standard-900-450-right');
  const f=fixture(m);const opposite=model(m.id.replace(/right$/,'left'));
  assert.match(magicCornerFit(opposite,item(opposite),f.context).error,/przeciwnej/);
  f.context.fronts.push({...f.context.fronts[0],id:'another'});
  assert.match(magicCornerFit(m,f.item,f.context).error,/jeden front/);
  const a=ok(fit(m,{width:86.4})),b=ok(fit(m,{width:96.4}));
  assert.deepEqual(a.boxes.map(x=>x.size),b.boxes.map(x=>x.size));
  const blocked=fit(m,{post:{left:60,right:62,bottom:0,top:72,rear:50,front:60}});
  assert.ok(blocked.error);
});

test('REJS Corner Space has revisioned width ranges and optional front fixing only for 900–1000',()=>{
  const small=model('rejs-space-classic-900-right');
  ok(fit(small,{width:86.4,depth:49,height:59}));
  ok(fit(small,{width:96.4,opening:'pullout',doorWidth:40}));
  assert.match(fit(small,{width:96.4,opening:'pullout',doorWidth:50.1}).error,/400–500/);
  assert.match(fit(small,{width:96.4,depth:48.9}).error,/490/);
  const large=model('rejs-space-classic-1100-right');
  ok(fit(large,{width:106.4}));
  assert.match(fit(large,{width:106.4,opening:'pullout'}).error,/zawiasach/);
});
