import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultCabinet, cabinetIssue, interiorBounds, divisionParts, equipmentAt, withEquipment, validateProject, zeroInteriorMargins } from '../src/project-data.mjs';
import { builtInError, builtInPosition, createBuiltInObject, builtInObjects, mapBuiltInObjects, checkBuiltInMesh } from '../src/built-in-object.mjs';
import { encodeProjectLengths } from '../src/project-units.mjs';

// A minimal valid packed mesh with extents 0.5 x 0.5 x 1.
const mesh = new Uint8Array(new Float32Array([
  -.25,0,-.5, .25,0,.5, 0,.5,0,
  0,1,0, 0,1,0, 0,1,0,
  1,1,1, 1,1,1, 1,1,1
]).buffer);
const device = () => createBuiltInObject({ id:'test-device', name:'Test', manufacturer:'Test', size:60, builtIn:true }, mesh, 'a'.repeat(32));
const division = (axis, cells) => ({ type:'division', axis, mode:'equal', count:cells.length, margins:zeroInteriorMargins(), cells });
const cabinet = () => ({ ...defaultCabinet(), back:{type:'none'} });

test('fits only on width/height and permits rear overhang without a back', () => {
  const item = device(), c = cabinet();
  const bounds = interiorBounds(c);
  assert.equal(bounds.openRear, true);
  assert.equal(builtInError(item,bounds), '');
  assert.match(builtInError(item,interiorBounds(defaultCabinet())), /głęboki/);
  assert.match(builtInError(item,{...bounds,right:bounds.left+29}), /szeroki/);
  assert.match(builtInError(item,{...bounds,top:bounds.bottom+29}), /wysoki/);
  assert.deepEqual(builtInPosition(item,bounds), [(bounds.left+bounds.right)/2,bounds.bottom,bounds.front-30]);
});

test('only the rearmost depth cell inherits openRear, including nested divisions', () => {
  const c = cabinet(), d = division('depth',[[],[]]);
  c.interior.items = [d];
  const parts = divisionParts(interiorBounds(c),d);
  assert.equal(parts[0].openRear,false);
  assert.equal(parts[1].openRear,true);
  assert.match(cabinetIssue(withEquipment(c,[0],device())).message,/głęboki/);
  assert.equal(cabinetIssue(withEquipment(c,[1],device())),null);
  d.cells[1] = [division('vertical',[[],[]])];
  assert.equal(equipmentAt(c,[1,0]).bounds.openRear,true);
  assert.equal(cabinetIssue(withEquipment(c,[1,0],device())),null);
});

test('project metadata round trips in all units, old formats reject new equipment', () => {
  const c = withEquipment(cabinet(),[],device());
  const records = [mapBuiltInObjects(c,({meshData,...item})=>item)];
  for (const unit of ['mm','cm','m']) {
    const project = {format:'cubicraft',version:56,unit,objects:encodeProjectLengths(records,unit)};
    assert.deepEqual([...builtInObjects(validateProject(project)[0])][0].dimensions,[30,30,60]);
    assert.throws(()=>validateProject({...project,version:55}),/56/);
  }
  assert.throws(()=>checkBuiltInMesh({...device(),dimensions:[29,30,60]}),/siatce/);
  assert.throws(()=>createBuiltInObject({builtIn:false},mesh,'a'.repeat(32)),/oznaczony/);
});
