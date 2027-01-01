import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import * as THREE from 'three';
import { createCabinet, disposeCabinet } from '../src/cabinet.js';
import { defaultCabinet, interiorBounds, withEquipment } from '../src/project-data.mjs';
import { createBuiltInObject, builtInObjects } from '../src/built-in-object.mjs';
import { prepareCopies } from '../src/object-copy.js';
import files from '../src/project-file.js';

const mesh = new Uint8Array(new Float32Array([
  -.25,0,-.5, .25,0,.5, 0,.5,0,
  0,1,0, 0,1,0, 0,1,0,
  1,1,1, 1,1,1, 1,1,1
]).buffer);
const cabinet = () => withEquipment({...defaultCabinet(),back:{type:'none'}},[],
  createBuiltInObject({id:'test-device',name:'Test',manufacturer:'Test',size:60,builtIn:true},mesh,'a'.repeat(32)));

test('CUBI saves built-in meshes as separate assets and restores them without the library', async t => {
  const dir = await mkdtemp(join(tmpdir(),'cubi-built-in-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const file = join(dir,'device.cubi'), data = cabinet();
  await files.writeProject(file,[data],'mm');
  const entries = unzipSync(await readFile(file));
  const project = JSON.parse(new TextDecoder().decode(entries['project.json']));
  assert.equal(project.version,56);
  assert.equal(Object.hasOwn([...builtInObjects(project.objects[0])][0],'meshData'),false);
  assert.deepEqual(entries['models/'+'a'.repeat(32)+'.bin'],mesh);
  assert.deepEqual(await files.readProject(file),[data]);
});

test('built-in mesh is attached to cabinet, front-aligned and copied independently', t => {
  const data = cabinet(), model = createCabinet(data);
  t.after(()=>disposeCabinet(model));
  const bounds = interiorBounds(data), device = model.group.getObjectByName('Test');
  const box = new THREE.Box3().setFromObject(device);
  assert.ok(Math.abs(box.max.z-bounds.front)<1e-6);
  assert.ok(box.min.z<bounds.rear);
  assert.ok(Math.abs(box.min.y-bounds.bottom)<1e-6);
  const {copies,items} = prepareCopies([data],[data],{cabinet:createCabinet});
  t.after(()=>{ for(const item of items.values()) disposeCabinet(item); });
  const copied = [...builtInObjects(copies[0])][0];
  assert.notEqual(copied.assetId,[...builtInObjects(data)][0].assetId);
  assert.deepEqual(copied.meshData,mesh);
});

test('all new appliances pack and fit their geometric mounting envelope with real Three.js', async () => {
  const { defaultLibraryObjects } = await import('../src/object-library-presets.js');
  const { applianceModels } = await import('../src/built-in-appliance-models.mjs');
  const { createBuiltInObject, builtInError } = await import('../src/built-in-object.mjs');
  const entries = defaultLibraryObjects().filter(entry => Object.hasOwn(applianceModels, entry.id));
  assert.equal(entries.length, 24);
  for (const entry of entries) {
    const item = createBuiltInObject(entry, entry.bytes, 'd'.repeat(32));
    assert.deepEqual(item.dimensions, applianceModels[entry.id].dimensions, entry.id);
    const [w,h,d] = item.mountingDimensions;
    assert.equal(builtInError(item, {left:0,right:w,bottom:0,top:h,rear:0,front:d}), '', entry.id);
  }
});
