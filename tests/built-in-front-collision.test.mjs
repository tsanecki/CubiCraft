import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultCabinet, interiorBounds, cabinetIssue, withEquipment, zeroInteriorMargins, equipmentAt } from '../src/project-data.mjs';
import { builtInError } from '../src/built-in-object.mjs';
import { catalogFitError, selectBuiltIn } from '../src/built-in-catalog.mjs';

const item = {type:'libraryObject', libraryId:'oven-test', assetId:'a'.repeat(32), name:'Test', manufacturer:'', size:59.5, dimensions:[59.5,59.5,55], mountingDimensions:[56,58,53]};
const cabinet = () => ({...defaultCabinet(),back:{type:'none'}});
const front = (cells, direction='vertical', sizes=cells.map(()=>'*')) => ({type:'frontDivision',id:'root',direction,sizes,gap:0,margins:{top:0,bottom:0,left:0,right:0},cells});
const leaf = id => ({type:'front',id});
const divide = (axis,cells) => ({type:'division',axis,mode:'equal',count:cells.length,margins:zeroInteriorMargins(),cells});

test('closed cabinet front blocks protruding appliance in catalog and cabinet validation', async () => {
  const c = cabinet(), bounds = interiorBounds(c);
  assert.match(builtInError(item,bounds),/koliduje/);
  const entry = {...item,id:item.libraryId,builtIn:true};
  assert.match(catalogFitError(entry,bounds),/koliduje/);
  await assert.rejects(selectBuiltIn(entry,bounds,()=>assert.fail('mesh should not be read'),item.assetId),/koliduje/);
  assert.match(cabinetIssue(withEquipment(c,[],item)).message,/koliduje/);
  const regular = {...item, dimensions:[56,58,55], size:58};
  delete regular.mountingDimensions;
  assert.equal(builtInError(regular,bounds),'');
});

test('empty front and non-overlapping upper front allow insertion; partial overlap blocks', () => {
  const c = cabinet();
  c.front = { thickness:1.8, bodyGap:0, toFloor:false, division:front([null]) };
  assert.equal(cabinetIssue(withEquipment(c,[],item)),null);
  c.front.division = front([leaf('upper'),null],'vertical',[15,'*']);
  assert.equal(builtInError(item,interiorBounds(c)),'');
  c.front.division.sizes = [30,'*'];
  assert.match(builtInError(item,interiorBounds(c)),/koliduje/);
});

test('front bounds propagate through nested depth and width divisions', () => {
  const c = cabinet();
  const small = {...item, size:30, dimensions:[30,30,27], mountingDimensions:[27,29,25]};
  c.interior.items=[divide('depth',[[divide('horizontal',[[],[]])],[]])];
  const first = equipmentAt(c,[0,0]).bounds;
  assert.match(builtInError(small,first),/koliduje/);
  assert.equal(builtInError(small,equipmentAt(c,[1]).bounds),'');
  assert.equal(Object.keys(first).includes('cabinetFronts'),false);
  assert.match(cabinetIssue(withEquipment(c,[0,0],small)).message,/koliduje/);
});

test('body gap and front thickness use actual z coordinates; touching is allowed', () => {
  const c = cabinet();
  c.front.bodyGap=2;
  assert.equal(builtInError(item,interiorBounds(c)),'');
  c.front.bodyGap=1.99;
  assert.match(builtInError(item,interiorBounds(c)),/koliduje/);
  const normal = {...item,dimensions:[56,58,55],size:58};
  delete normal.mountingDimensions;
  assert.equal(builtInError(normal,interiorBounds(c)),'');
});
