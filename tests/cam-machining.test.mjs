import test from 'node:test';
import assert from 'node:assert/strict';
import { ballBearingParts } from '../src/ball-bearing-drawer.mjs';
import { drawerCamOperations, frontCamOperations } from '../src/cam-machining.mjs';
const bounds = { left: 0, right: 50, bottom: 10, top: 30, rear: -45, front: 5 };
const item = { type: 'ballBearing', mechanism: 'standard', slideThickness: 12.7,
  thickness: 18, height: 120, nominalLength: 500, frontWall: false };
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-8);
test('each side gets two mirrored cam sockets and two edge bores', () => {
  const parts = ballBearingParts(bounds, item);
  for (const [side, face] of [['left','A'], ['right','B']]) {
    const ops = drawerCamOperations(parts.find(p => p.key === 'side/'+side), parts);
    assert.equal(ops.length,4);
    const [socket, bore] = ops;
    assert.equal(socket.face,face);
    assert.equal(socket.diameter,1.5);
    assert.equal(socket.depth,1.3);
    near(socket.center[0],46.6);
    assert.equal(bore.face,'X1');
    assert.equal(bore.depth,3.4);
    assert.equal(bore.diameter,0.8);
    near(bore.center[1],0.9);
  }
  const closed = ballBearingParts(bounds,{...item,frontWall:true});
  assert.deepEqual(drawerCamOperations(closed.find(p=>p.key==='side/left'),closed),[]);
});
test('matching front receives four pilot holes and follows drawer position', () => {
  const stock = { dimensions:{length:50,width:30,thickness:1.8}, frame:{elements:[0,0,0,0,0,0,0,0,0,0,0,0,25,15,5,1]} };
  const ops = frontCamOperations(stock,[{bounds,item}]);
  assert.equal(ops.length,4);
  assert.ok(ops.every(op=>op.face==='B' && op.diameter===0.5 && op.depth===1.1));
  const moved = frontCamOperations(stock,[{bounds:{...bounds,bottom:11},item}]);
  near(ops[0].center[1]-moved[0].center[1],1);
  assert.deepEqual(frontCamOperations(stock,[{bounds,item:{...item,frontWall:true}}]),[]);
});
