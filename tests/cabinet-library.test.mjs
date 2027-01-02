import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm,stat} from 'node:fs/promises';
import {deflateSync} from 'node:zlib';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createCabinetLibraryStore} from '../src/cabinet-library-store.cjs';
import {defaultCabinetCategories,addCabinetCategory,cabinetMaterialsWithoutBoards,cabinetLibraryRecord,cabinetThumbnailSize,cabinetDescriptionLimit} from '../src/cabinet-library-data.mjs';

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

// A real PNG with valid chunk CRCs, no optional dependencies.
function thumbnailPng(width,height) {
  function crc32(bytes) {
    let crc=0xffffffff;
    for(const byte of bytes) {
      crc^=byte;
      for(let i=0;i<8;i++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    return (crc^0xffffffff)>>>0;
  }
  function chunk(type,data) {
    const body=Buffer.concat([Buffer.from(type),data]),prefix=Buffer.alloc(4),crc=Buffer.alloc(4);
    prefix.writeUInt32BE(data.length);crc.writeUInt32BE(crc32(body));
    return Buffer.concat([prefix,body,crc]);
  }
  const header=Buffer.alloc(13);
  header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;header[9]=2;
  return 'data:image/png;base64,'+Buffer.concat([
    Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),
    chunk('IDAT',deflateSync(Buffer.alloc((width*3+1)*height))),chunk('IEND',Buffer.alloc(0))
  ]).toString('base64');
}

test('descriptions are optional for old v1 entries; new descriptions survive edits and reopening',async t=>{
  const root=await mkdtemp(join(tmpdir(),'cubi-cabinet-description-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const store=createCabinetLibraryStore(codec);
  const first=await store.save(root,{name:'Stara',path:['Kuchnia']},source);
  const indexFile=join(root,'cabinets-v1','index.json');
  const old=JSON.parse(await readFile(indexFile,'utf8'));
  delete old.entries[0].description;
  await writeFile(indexFile,JSON.stringify(old));
  assert.equal((await store.list(root)).entries[0].description,undefined);
  const description='Dolna szafka narożna.\nSprawdzić światło otworu.';
  const edited=await store.edit(root,first.id,{name:'Nowa',path:['Salon'],description});
  assert.equal(edited.description,description);
  await store.edit(root,first.id,{name:'Nowa nazwa',path:['Inne']});
  const reopened=createCabinetLibraryStore(codec);
  assert.equal((await reopened.list(root)).entries[0].description,description);
  assert.equal((await reopened.read(root,first.id)).displayName,'Nowa nazwa');
  assert.equal(Object.hasOwn(await reopened.read(root,first.id),'description'),false);
  const second=await store.save(root,{name:'Druga',path:['Kuchnia'],description:'  Nowy opis  '},source);
  assert.equal(second.description,'Nowy opis');
  await assert.rejects(store.edit(root,first.id,{name:'X',path:['Inne'],description:'x'.repeat(cabinetDescriptionLimit+1)}),/opis/);
  await assert.rejects(store.save(root,{name:'X',path:['Inne'],description:'a\x00b'},source),/opis/);
  assert.equal((await store.list(root)).entries.length,2);
});

test('cabinet PNG cache persists and is removed with the archive; deleted IDs cannot recreate it',async t=>{
  const root=await mkdtemp(join(tmpdir(),'cubi-cabinet-delete-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const store=createCabinetLibraryStore(codec);
  await store.addCategory(root,['Kuchnia'],'Dolne');
  const first=await store.save(root,{name:'Pierwsza',path:['Kuchnia','Dolne']},source);
  const second=await store.save(root,{name:'Druga',path:['Kuchnia']},source);
  const {width,height}=cabinetThumbnailSize,image=thumbnailPng(width,height);
  assert.equal(await store.readThumbnail(root,first.id),null);
  await assert.rejects(store.saveThumbnail(root,first.id,thumbnailPng(width-1,height)),/miniatura/);
  await assert.rejects(store.saveThumbnail(root,first.id,'data:image/png;base64,abc'),/miniatura/);
  await assert.rejects(store.readThumbnail(root,'../secret'),/identyfikator/);
  assert.equal(await store.saveThumbnail(root,first.id,image),true);
  const reopened=createCabinetLibraryStore(codec);
  assert.equal(await reopened.readThumbnail(root,first.id),image);
  await reopened.edit(root,first.id,{name:'Inna nazwa',path:['Salon'],description:'Opis'});
  assert.equal(await reopened.readThumbnail(root,first.id),image);
  assert.deepEqual(await reopened.remove(root,first.id),{id:first.id,cleanupWarning:false});
  assert.deepEqual((await reopened.list(root)).entries,[second]);
  assert.ok((await reopened.list(root)).categories.some(p=>p.join('/')==='Kuchnia/Dolne'));
  for(const extension of ['.cubi','.png']) await assert.rejects(stat(join(root,'cabinets-v1',first.id+extension)),{code:'ENOENT'});
  await assert.rejects(reopened.read(root,first.id),/Nie znaleziono/);
  await assert.rejects(reopened.saveThumbnail(root,first.id,image),/Nie znaleziono/);
  await assert.rejects(reopened.remove(root,'../secret'),/identyfikator/);
  assert.equal((await reopened.read(root,second.id)).dimensions.width,60);
  assert.equal(source.position.x,120);
});


test('only empty category subtrees can be removed; changes persist and the root is protected',async t=>{
  const root=await mkdtemp(join(tmpdir(),'cubi-cabinet-category-delete-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const store=createCabinetLibraryStore(codec);
  await store.addCategory(root,['Kuchnia'],'Dolne');
  await store.addCategory(root,['Kuchnia','Dolne'],'Narożne');
  await store.addCategory(root,['Salon'],'Puste');
  const entry=await store.save(root,{name:'Szafka',path:['Kuchnia','Dolne','Narożne']},source);
  await assert.rejects(store.removeCategory(root,['Kuchnia','Dolne','Narożne']),/zawierającej szafki/);
  await assert.rejects(store.removeCategory(root,['Kuchnia']),/zawierającej szafki/);
  await assert.rejects(store.removeCategory(root,[]),/podkategoria/);
  await assert.rejects(store.removeCategory(root,['missing']),/podkategoria/);
  await assert.rejects(store.removeCategory(root,['../secret']),/podkategoria/);
  await store.removeCategory(root,['Salon']);
  const reopened=createCabinetLibraryStore(codec);
  assert.ok(!(await reopened.list(root)).categories.some(p=>p[0]==='Salon'));
  assert.equal((await reopened.read(root,entry.id)).displayName,'Szafka');
  await reopened.remove(root,entry.id);
  await reopened.removeCategory(root,['Kuchnia']);
  assert.ok(!(await reopened.list(root)).categories.some(p=>p[0]==='Kuchnia'));
  await reopened.addCategory(root,[],'Kuchnia');
  assert.ok((await reopened.list(root)).categories.some(p=>p.join('/')==='Kuchnia'));
});

test('category deletion and cabinet writes are serialized against the same index',async t=>{
  const root=await mkdtemp(join(tmpdir(),'cubi-cabinet-category-race-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const store=createCabinetLibraryStore(codec);
  await store.addCategory(root,['Kuchnia'],'A');
  const saving=store.save(root,{name:'Szafka',path:['Kuchnia','A']},source);
  const deleting=assert.rejects(store.removeCategory(root,['Kuchnia','A']),/zawierającej szafki/);
  const entry=await saving;await deleting;
  assert.equal((await store.read(root,entry.id)).displayName,'Szafka');
  await store.addCategory(root,['Kuchnia'],'B');
  const removing=store.removeCategory(root,['Kuchnia','B']);
  const rejectedSave=assert.rejects(store.save(root,{name:'Nie zapisz',path:['Kuchnia','B']},source),/podkategorię/);
  await removing;await rejectedSave;
  assert.equal((await store.list(root)).entries.length,1);
});
