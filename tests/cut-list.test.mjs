import test from 'node:test';
import assert from 'node:assert/strict';
import { boardDimensions, collectCutList } from '../src/cut-list.mjs';
import ods from '../src/cut-list-ods.cjs';
const flags = { left: true, right: false, front: true, rear: true };
test('edge counts follow the actual long and short edges', () => {
  assert.deepEqual(boardDimensions({x:60,y:1.8,z:40},'y',flags),[18,600,400,2,1]);
  assert.deepEqual(boardDimensions({x:40,y:1.8,z:60},'y',flags),[18,600,400,1,2]);
  assert.deepEqual(boardDimensions({x:1.8,y:80,z:56},'x',flags),[18,800,560,2,1]);
  assert.deepEqual(boardDimensions({x:40,y:72,z:1.8},'z',flags),[18,720,400,1,2]);
});
test('alphabetical groups, one row per key, hidden boards included', () => {
  function item(name, type, specs) {
    const group={name,traverse(fn){for(const m of meshes)fn(m);}};
    function box(min,max){return {min:{...min},max:{...max},clone(){return box(this.min,this.max)},applyMatrix4(){return this},isEmpty(){return false},union(b){for(const a of ['x','y','z']){this.min[a]=Math.min(this.min[a],b.min[a]);this.max[a]=Math.max(this.max[a],b.max[a]);}return this;}};}
    const meshes=specs.map(([key,label,min,max])=>({name:label,isMesh:true,visible:false,parent:group,userData:{board:{key,axis:'y'}},updateMatrix(){},matrix:{clone(){return this}},geometry:{computeBoundingBox(){},boundingBox:box(min,max)}}));
    return {group,data:{type,edgeBanding:{}}};
  }
  const p=(x,z)=>({x,y:0,z}), q=(x,z)=>({x,y:1.8,z});
  const rows=collectCutList([item('Szafka 2','cabinet', [['interior/shelf/0','Półka',p(0,0),q(56,50)],['body/top/0','Wieniec',p(0,0),q(20,50)],['body/top/0','Wieniec',p(20,0),q(56,50)]]),item('Blat 1','countertop',[['board','Płyta blatu',p(0,0),q(100,60)]])]);
  assert.deepEqual(rows,[['Blat 1','Płyta blatu',18,1000,600,2,0,''],['Szafka 2','Półka',18,560,500,1,0,''],['','Wieniec',18,560,500,1,0,'']]);
});
test('ODS XML has numeric dimensions and escapes names as text',()=>{
  const rows=[['Szafka & 1','=1+2 <front>',18,600,400,2,1,'']];
  const content=ods.contentXml(rows);
  assert.match(content,/Szafka &amp; 1/);
  assert.match(content,/=1\+2 &lt;front&gt;/);
  assert.match(content,/office:value-type="float" office:value="600"/);
  assert.doesNotMatch(content,/table:formula/);
  assert.equal(Object.keys(ods.archiveEntries(rows))[0],'mimetype');
  assert.equal(ods.archiveEntries(rows).mimetype[1].level,0);
  assert.throws(()=>ods.contentXml([['a','b',18,600,400,3,0,'']]));
});
