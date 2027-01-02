import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createCabinetLibraryStore} from '../src/cabinet-library-store.cjs';
import {defaultCabinetCategories,addCabinetCategory,cabinetMaterialsWithoutBoards,cabinetLibraryRecord} from '../src/cabinet-library-data.mjs';

const source={type:'cabinet',dimensions:{width:60,height:82,depth:60},position:{x:120,y:20,z:30},rotation:{x:0,y:1,z:0,w:0},hiddenParts:['root','fronts'],materials:{body:'oak'},edgeBanding:{example:1},interior:{items:[{type:'cornerSystem',modelId:'example'}]}};
const codec={writeProject:async(path,records)=>writeFile(path,JSON.stringify(records)),readProject:async path=>JSON.parse(await readFile(path,'utf8'))};

test('folders can have nested paths; duplicate siblings and invalid parents are rejected',()=>{
  let paths=defaultCabinetCategories.map(p=>[...p]);
  paths=addCabinetCategory(paths,['Kuchnia'],'Dolne');
  paths=addCabinetCategory(paths,['Kuchnia','Dolne'],'Narożne');
  paths=addCabinetCategory(paths,['Salon'],'Dolne');
  assert.ok(paths.some(p=>p.join('/')==='Kuchnia/Dolne/Narożne'));
  assert.throws(()=>addCabinetCategory(paths,['Kuchnia'],'dolne'),/istnieje/);
  assert.throws(()=>addCabinetCategory(paths,['Nie istnieje'],'Nowa'));
  assert.throws(()=>addCabinetCategory(paths,[],'../x'));
});

test('index survives reopening, rename and move preserve the archived cabinet',async t=>{
  const root=await mkdtemp(join(tmpdir(),'cubi-cabinet-library-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const store=createCabinetLibraryStore(codec);
  assert.equal((await store.list(root)).categories.length,6);
  await Promise.all([store.addCategory(root,['Kuchnia'],'Dolne'),store.addCategory(root,['Salon'],'Witryny')]);
  await store.addCategory(root,['Kuchnia','Dolne'],'Narożne');
  const saved=await store.save(root,{name:'Szafka A',path:['Kuchnia','Dolne','Narożne']},source);
  const reopened=createCabinetLibraryStore(codec);
  assert.deepEqual((await reopened.list(root)).entries,[saved]);
  assert.equal((await reopened.read(root,saved.id)).displayName,'Szafka A');
  await reopened.edit(root,saved.id,{name:'Szafka B',path:['Salon','Witryny']});
  const read=await reopened.read(root,saved.id);
  assert.deepEqual(read,cabinetLibraryRecord(source,'Szafka B'));
  assert.deepEqual((await reopened.list(root)).entries[0].path,['Salon','Witryny']);
  read.dimensions.width=100;
  assert.equal((await reopened.read(root,saved.id)).dimensions.width,60);
  assert.equal(source.position.x,120);
  await assert.rejects(reopened.read(root,'../secret'));
  await assert.rejects(reopened.edit(root,saved.id,{name:'X',path:['missing']}));
});

test('removing board materials also removes inherited finishes on unkeyed board meshes',()=>{
  const node=(key,materialId,board,children=[])=>({userData:{...(key&&{sceneNode:{key}}),...(materialId&&{materialId}),...(board&&{board:{}})},children});
  const board=node(null,'board-finish',true), leg=node('legs/0','steel',false);
  const root=node('root','oak',false,[node('body','white',false,[board]),node('fronts',null,false,[node('fronts/0','red',true)]),node('legs',null,false,[leg]),node('interior/0',null,false)]);
  assert.deepEqual(cabinetMaterialsWithoutBoards(root),{legs:'oak','legs/0':'steel','interior/0':'oak'});
  assert.equal(root.userData.materialId,'oak');assert.equal(board.userData.materialId,'board-finish');
});
