import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyBanding, bandingFor, validEdgeBanding, edgeForNormal, signedArea, subtractConvex } from '../src/edge-banding-data.mjs';
import { defaultCountertop, countertopError } from '../src/scene-object-data.mjs';
const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
const area=polys=>polys.reduce((s,p)=>s+Math.abs(signedArea(p)),0);
test('missing banding defaults to four raw edges',()=>assert.deepEqual(bandingFor({},'body/top/0'),emptyBanding()));
test('flags are independent per board and validated',()=>{
 const data={edgeBanding:{'body/top/0':{...emptyBanding(),front:true}}};
 assert.equal(bandingFor(data,'body/top/0').front,true);
 assert.equal(bandingFor(data,'body/bottom/0').front,false);
 assert.equal(validEdgeBanding(data.edgeBanding),true);
 assert.equal(validEdgeBanding({'body/top/0':{front:true}}),false);
 assert.equal(validEdgeBanding({'bad key':emptyBanding()}),false);
});
test('full coverage produces no edge',()=>assert.equal(area(subtractConvex(rect(0,0,10,2),rect(0,0,10,2))),0));
test('no overlap leaves entire edge',()=>assert.equal(area(subtractConvex(rect(0,0,10,2),rect(12,0,4,2))),20));
test('partial coverage preserves exactly uncovered area',()=>assert.equal(area(subtractConvex(rect(0,0,10,2),rect(3,0,4,2))),12));
test('union of two neighboring cover surfaces',()=>{
 let pieces=[rect(0,0,10,2)];
 for(const c of [rect(0,0,6,2),rect(5,0,5,2)])pieces=pieces.flatMap(p=>subtractConvex(p,c));
 assert.equal(area(pieces),0);
});
test('opposite winding and triangular face coverage',()=>{
 const tri=[[0,0],[10,0],[10,2]];
 const result=subtractConvex(tri,rect(5,0,5,2).reverse());
 assert.ok(Math.abs(area(result)-2.5)<1e-8);
});
test('horizontal, side and vertical board edges exclude broad faces',()=>{
 for(const axis of ['x','y','z']){const n={x:0,y:0,z:0};n[axis]=1;assert.equal(edgeForNormal(n,axis),null);}
 assert.equal(edgeForNormal({x:-1,y:0,z:0},'y'),'left');
 assert.equal(edgeForNormal({x:0,y:0,z:1},'x'),'front');
 assert.equal(edgeForNormal({x:0,y:1,z:0},'z'),'front');
 assert.equal(edgeForNormal({x:0,y:.99,z:.1},'y'),'front');
});
test('countertop validates edge settings',()=>{
 const data=defaultCountertop();assert.equal(countertopError(data),'');
 data.edgeBanding={'board':{...emptyBanding(),front:true}};assert.equal(countertopError(data),'');
 data.edgeBanding.board.front='yes';assert.notEqual(countertopError(data),'');
});
