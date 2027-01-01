import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { boardMachining } from '../src/board-machining.mjs';
import { booleanBoardGeometry } from '../src/solid-machining.mjs';
const dimensions={length:40,width:20,thickness:1.8};
const hole={type:'circle',face:'X0',center:[10,0.9],diameter:0.8,depth:3.4};
test('edge depth is measured in the plane and the diameter fits stock thickness',()=>{
  assert.ok(!boardMachining(dimensions,[hole]).error);
  assert.ok(boardMachining(dimensions,[{...hole,depth:41}]).error);
  assert.ok(boardMachining(dimensions,[{...hole,diameter:2}]).error);
});
test('edge bore retains original rectangular bounds and ends at nominal depth',t=>{
  const g=booleanBoardGeometry({dimensions,machining:[hole]});
  const m=new THREE.MeshBasicMaterial(); t.after(()=>{g.dispose();m.dispose();});
  const mesh=new THREE.Mesh(g,m);
  const ray=new THREE.Raycaster(new THREE.Vector3(-25,0,0),new THREE.Vector3(1,0,0));
  const hit=ray.intersectObject(mesh,false)[0];
  assert.ok(Math.abs(hit.point.x-(-20+3.4))<1e-4);
  g.computeBoundingBox();
  assert.ok(g.boundingBox.getSize(new THREE.Vector3()).distanceTo(new THREE.Vector3(40,1.8,20))<1e-4);
});
