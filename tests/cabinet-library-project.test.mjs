import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import store from '../src/cabinet-library-store.cjs';
import {defaultCabinet} from '../src/project-data.mjs';
import {cabinetLibraryRecord} from '../src/cabinet-library-data.mjs';

test('real CUBI archive retains cabinet parameters and uses current project validation',async t=>{
  const root=await mkdtemp(join(tmpdir(),'cubi-cabinet-library-project-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const cabinet=defaultCabinet();
  cabinet.position={x:100,y:0,z:30};
  cabinet.frontBoards={'fronts/0':{opening:'pullout'}};
  const entry=await store.save(root,{name:'Szafka testowa',path:['Kuchnia']},cabinet);
  assert.deepEqual(await store.read(root,entry.id),cabinetLibraryRecord(cabinet,'Szafka testowa'));
  await store.edit(root,entry.id,{name:'Nowa nazwa',path:['Inne']});
  assert.deepEqual(await store.read(root,entry.id),cabinetLibraryRecord(cabinet,'Nowa nazwa'));
  await assert.rejects(store.save(root,{name:'Nieprawidłowa',path:['Kuchnia']},{...cabinet,dimensions:{...cabinet.dimensions,width:-1}}));
  assert.equal((await store.list(root)).entries.length,1);
});
