import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Group, Mesh, Vector3 } from 'three';
import { nearestSnap } from '../src/corner-snap.mjs';
import { roomSnapSurfaces, snapToRoom } from '../src/room-snap.mjs';
import { createRoom, disposeRoom } from '../src/room.js';
import { lowestSceneY, lowestMeshProjection } from '../src/scene-height.mjs';
const project = p => [p[0],p[1]];
const pick = (p,c,e,t=15) => nearestSnap(p,c,e,t,project,project(p));
test('corner wins over a slightly closer edge within its screen-space preference',()=>{
  const r=pick([0,0,0],[[3,0,0]],[[[-10,1,0],[10,1,0]]]);
  assert.equal(r.kind,'corner');assert.deepEqual(r.point,[3,0,0]);
});
test('edge wins when corner is outside its screen-space preference',()=>{
  const r=pick([0,0,0],[[5,0,0]],[[[-10,1,0],[10,1,0]]]);
  assert.equal(r.kind,'edge');assert.deepEqual(r.point,[0,1,0]);
});
test('nearest eligible corner',()=>{
  assert.deepEqual(pick([0,0,0],[[4,0,0],[2,0,0]],[]).point,[2,0,0]);
});
test('edge projection onto a rotated segment',()=>{
  const r=pick([2,0,2],[],[[[0,0,0],[4,4,4]]]);
  assert.equal(r.kind,'edge');r.point.forEach(v=>assert.ok(Math.abs(v-4/3)<1e-10));
});
test('edge projection is clamped to segment',()=>{
  assert.deepEqual(pick([8,1,0],[],[[[0,0,0],[5,0,0]]]).point,[5,0,0]);
});
test('world and screen distance prevent unintended snapping',()=>{
  assert.equal(pick([0,0,0],[[0,0,16]],[]),null);
  assert.equal(pick([0,0,0],[[14.5,0,0]],[]),null);
  assert.equal(nearestSnap([0,0,0],[[1,0,0]],[],15,()=>null,[0,0]),null);
});
test('degenerate edge remains safe',()=>{
  assert.deepEqual(pick([1,0,0],[],[[[0,0,0],[0,0,0]]]).point,[0,0,0]);
});

const dimensions = { length: 400, width: 300, height: 260, wallThickness: 10, floorThickness: 5 };
const withinTolerance = shift => shift.length() <= 15;

function box(t, x, y, z) {
  const root = new Group();
  const mesh = new Mesh(new BoxGeometry(30, 20, 40).translate(0, 10, 0));
  root.add(mesh);
  root.position.set(x, y, z);
  t.after(() => { mesh.geometry.dispose(); mesh.material.dispose(); });
  return root;
}

test('moving an object snaps its supporting geometry to the wall and floor together', t => {
  const room = createRoom(dimensions);
  t.after(() => disposeRoom(room));
  const root = box(t, 0, 16, -100);
  root.rotation.x = Math.PI / 6;
  const desired = new Vector3(0, -2, -22);
  const correction = snapToRoom(roomSnapSurfaces([root], room), desired, withinTolerance);
  assert.ok(correction.y < 0 && correction.z < 0);
  root.position.add(desired).add(correction);
  assert.ok(Math.abs(lowestSceneY([root])) < 1e-8);
  assert.ok(Math.abs(lowestMeshProjection([root], new Vector3(0, 0, 1)) + 150) < 1e-8);
});

test('wall snapping respects the extent, height and visibility of the wall', t => {
  const room = createRoom(dimensions);
  t.after(() => disposeRoom(room));
  const root = box(t, 0, 20, -124);
  const offset = new Vector3();
  assert.ok(snapToRoom(roomSnapSurfaces([root], room), offset, withinTolerance));
  assert.equal(snapToRoom(roomSnapSurfaces([root], room), new Vector3(225, 0, 0), withinTolerance), null);
  assert.equal(snapToRoom(roomSnapSurfaces([root], room), new Vector3(0, 241, 0), withinTolerance), null);
  room.walls[0].mesh.visible = false;
  assert.equal(snapToRoom(roomSnapSurfaces([root], room), offset, withinTolerance), null);
});

test('a selection only snaps to the floor when one of its members overlaps it', t => {
  const room = createRoom(dimensions);
  t.after(() => disposeRoom(room));
  const roots = [box(t, -250, 4, 0), box(t, 250, 8, 0)];
  const surfaces = roomSnapSurfaces(roots, room);
  assert.equal(snapToRoom(surfaces, new Vector3(), withinTolerance), null);
  const correction = snapToRoom(surfaces, new Vector3(-65, 0, 0), withinTolerance);
  assert.equal(correction.y, -8);
});

test('a diagonal wall snaps along its normal and a hidden floor cannot attract a board', t => {
  const room = createRoom(dimensions, [], [[0, 100], [100, 0], [200, 100], [100, 200]]);
  t.after(() => disposeRoom(room));
  const root = box(t, 30, 5, -25);
  const wall = room.walls[1];
  room.group.children.find(object => object.userData.sceneNode.key === 'floor').visible = false;
  const result = snapToRoom(roomSnapSurfaces([root], room), new Vector3(), withinTolerance);
  assert.ok(result);
  assert.ok(Math.abs(result.y) < 1e-8);
  assert.ok(result.clone().cross(wall.inward).length() < 1e-8);
  root.position.add(result);
  const [x, z] = wall.innerFace[0];
  assert.ok(Math.abs(lowestMeshProjection([root], wall.inward) - (x * wall.inward.x + z * wall.inward.z)) < 1e-8);
  const outsideFloor = box(t, 80, 5, 80);
  room.group.children.find(object => object.userData.sceneNode.key === 'floor').visible = true;
  assert.equal(snapToRoom(roomSnapSurfaces([outsideFloor], room), new Vector3(), withinTolerance), null);
});
