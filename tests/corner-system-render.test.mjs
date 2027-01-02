import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import * as THREE from 'three';
import { cornerSystemCatalog } from '../src/corner-system-catalog.mjs';
import { buildCornerPreview } from '../src/corner-system-models.mjs';
import { createCabinet, disposeCabinet } from '../src/cabinet.js';
import { defaultLibraryObjects } from '../src/object-library-presets.js';
import { disposeSceneObject } from '../src/scene-nodes.js';
import { collectCutList } from '../src/cut-list.mjs';
import files from '../src/project-file.js';
import { testCabinet } from './fixtures/corner-system.mjs';

test('all catalogue preview geometries are finite and library entries are packed',()=>{
  for(const model of Object.values(cornerSystemCatalog)){
    const group=new THREE.Group();
    try {
      buildCornerPreview(THREE,group,model);
      const bounds=new THREE.Box3().setFromObject(group);
      assert.ok(!bounds.isEmpty());
      assert.ok([...bounds.min,...bounds.max].every(Number.isFinite));
    } finally {disposeSceneObject({group});}
  }
  const entries=defaultLibraryObjects().filter(e=>Object.hasOwn(cornerSystemCatalog,e.id));
  assert.equal(entries.length,Object.keys(cornerSystemCatalog).length);
  assert.ok(entries.every(e=>e.bytes.length>0&&e.builtIn));
});

test('scene equipment is hardware, not board stock; actual CUBI ZIP round-trips',async t=>{
  const c=testCabinet('trigon-2024-450-right','standard');
  const scene=createCabinet(c);t.after(()=>disposeCabinet(scene));
  const system=scene.group.getObjectByName('Häfele '+cornerSystemCatalog[c.interior.items[0].modelId].name);
  assert.ok(system);assert.ok(system.children.length>2);
  assert.ok(system.children.every(child=>!child.userData.board));
  assert.ok(!collectCutList([scene]).some(row=>String(row[1]).includes('Trigon')));
  const directory=await mkdtemp(join(tmpdir(),'cubi-corner-'));t.after(()=>rm(directory,{recursive:true,force:true}));
  const file=join(directory,'corner.cubi');
  for(const unit of ['mm','cm','m']){
    await files.writeProject(file,[c],unit);
    const zip=unzipSync(await readFile(file));
    assert.deepEqual(Object.keys(zip),['project.json']);
    const saved=JSON.parse(new TextDecoder().decode(zip['project.json']));assert.equal(saved.version,68);
    assert.deepEqual(await files.readProject(file),[c]);
  }
});
