import assert from 'node:assert/strict';
import test from 'node:test';
import { builtInCatalog, catalogFitError, matchesBuiltIn, selectBuiltIn } from '../src/built-in-catalog.mjs';
import { defaultCabinet, interiorBounds, divisionParts, zeroInteriorMargins, withEquipment, cabinetIssue } from '../src/project-data.mjs';

// Packed positions, normals and RGB, with extents 30 x 30 x 60 cm.
const mesh = new Uint8Array(new Float32Array([
  -.25,0,-.5, .25,0,.5, 0,.5,0,
  0,1,0, 0,1,0, 0,1,0,
  1,1,1, 1,1,1, 1,1,1
]).buffer);
const importedId = 'c'.repeat(32);
const assetId = 'a'.repeat(32);
const preset = (id, name) => ({ id, name, category:'largeAppliances', size:60, dimensions:[30,30,60], bytes:mesh });
const imported = { id:importedId, name:'Własny model', category:'largeAppliances', size:60, dimensions:[30,30,60] };
const metadata = (id, builtIn, name, manufacturer = '') => ({id, builtIn, name, manufacturer});
const openCabinet = () => ({...defaultCabinet(), back:{type:'none'}});
const division = axis => ({type:'division', axis, mode:'equal', count:2, margins:zeroInteriorMargins(), cells:[[],[]]});

test('catalog uses all four default built-in presets and current overrides', () => {
  const presets = [preset('oven','Piekarnik do zabudowy'), preset('samsung-brb38g705dww','Samsung BRB38G705DWW'),
    preset('samsung-brb80f30adf0','Samsung BRB80F30ADF0'), preset('samsung-brb80f26acs0','Samsung BRB80F26ACS0'),
    preset('fridge','Lodówka')];
  assert.equal(builtInCatalog(presets,[imported],[]).length,4);
  const records = builtInCatalog(presets,[imported],[metadata('oven',false,'Piekarnik'), metadata(importedId,true,'Półka Łódź','Żółć')]);
  assert.equal(records.length,4);
  assert.ok(!records.some(e=>e.id==='oven'||e.id==='fridge'));
  const local = records.find(e=>e.id===importedId);
  assert.equal(local.manufacturer,'Żółć');
  assert.ok(matchesBuiltIn(local,'lodz zolc'));
  assert.ok(!matchesBuiltIn(local,'Samsung'));
  assert.ok(matchesBuiltIn(records.find(e=>e.id==='samsung-brb80f30adf0'),'brb80 samsung'));
});

test('fit follows the selected depth cell and actual selection creates valid equipment', async () => {
  const [entry] = builtInCatalog([], [imported], [metadata(importedId,true,'Test')]);
  const cabinet = openCabinet(), d = division('depth');
  cabinet.interior.items = [d];
  const [front,rear] = divisionParts(interiorBounds(cabinet),d);
  assert.match(catalogFitError(entry,front),/głęboki/);
  assert.equal(catalogFitError(entry,rear),'');
  assert.match(catalogFitError(entry,interiorBounds(defaultCabinet())),/głęboki/);
  let reads = 0;
  const read = async id => { assert.equal(id,importedId); reads++; return {...imported,bytes:mesh}; };
  await assert.rejects(selectBuiltIn(entry,front,read,assetId),/głęboki/);
  assert.equal(reads,0);
  const item = await selectBuiltIn(entry,rear,read,assetId);
  assert.equal(reads,1);
  assert.equal(item.name,'Test');
  assert.equal(item.assetId,assetId);
  assert.deepEqual(item.dimensions,[30,30,60]);
  assert.notEqual(item.meshData,mesh);
  assert.equal(cabinetIssue(withEquipment(cabinet,[1],item)),null);
  await assert.rejects(selectBuiltIn({...entry,builtIn:false},rear,read,assetId),/oznaczony/);
});

test('selection refuses stale catalogue dimensions when the actual mesh does not fit', async () => {
  const entry = {...imported,builtIn:true,manufacturer:'',dimensions:[20,30,60]};
  const bounds = {...interiorBounds(openCabinet()),left:0,right:25,openRear:true};
  assert.equal(catalogFitError(entry,bounds),'');
  await assert.rejects(selectBuiltIn(entry,bounds,async()=>({...imported,bytes:mesh}),assetId),/szeroki/);
});
