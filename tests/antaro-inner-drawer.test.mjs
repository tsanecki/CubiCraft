import test from 'node:test';
import assert from 'node:assert/strict';
import { antaroOptions, antaroFits, antaroParts } from '../src/antaro.mjs';
import { antaroFrontOperations } from '../src/blum-machining.mjs';
const bounds = {left:0,right:56.8,bottom:0,top:25,rear:0,front:50.3};
const item = {type:'antaro',height:'M',nominalLength:500,internal:true};
test('internal Antaro excludes N and applies catalogue clearance', () => {
  assert.equal(antaroOptions(bounds,true).some(o=>o.height==='N'),false);
  assert.equal(antaroFits({...bounds,top:10.59},item),false);
  assert.equal(antaroFits({...bounds,top:10.6},item),true);
  assert.equal(antaroFits({...bounds,front:50.29},item),false);
  assert.equal(antaroFits(bounds,{...item,internal:false}),false);
});
test('system profile and cross gallery are not board stock', () => {
  for (const height of ['M','K','C','D']) {
    const parts=antaroParts(bounds,{...item,height});
    const profile=parts.find(p=>p.key==='inner-profile');
    assert.ok(Math.abs(profile.size[0]-43.6)<1e-8);
    assert.notEqual(profile.material,'board');
    assert.equal(parts.filter(p=>p.material==='board').length,2);
    const gallery=parts.find(p=>p.key==='cross-gallery');
    assert.equal(!!gallery,['C','D'].includes(height));
    if(gallery) assert.ok(Math.abs(gallery.size[0]-44.6)<1e-8);
    assert.equal(parts.some(p=>p.key.startsWith('dowel/')),false);
  }
});
test('external antaro remains unchanged; internal drawer does not drill door', () => {
  const {internal,...standard}=item;
  assert.equal(antaroParts(bounds,standard).some(p=>p.key==='inner-profile'),false);
  const stock={dimensions:{length:56.8,width:25,thickness:1.8},frame:{elements:[0,0,0,0,0,0,0,0,0,0,0,0,28.4,12.5,50.3]}};
  assert.ok(antaroFrontOperations(stock,[{bounds,item:standard}]).length>0);
  assert.deepEqual(antaroFrontOperations(stock,[{bounds,item}]),[]);
});
