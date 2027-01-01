import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { materialGroups, catalogAssets, wallTextures, defaultMaterials, defaultTextureScale, resolvedTextureScale, textureRepeat,
  materialOpacity, validMaterial, filterMaterials, mergeMaterials, newMaterial, imageDataInfo } from '../src/material-data.mjs';
import store from '../src/material-library-store.cjs';

const defaultCount = defaultMaterials().length;
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=';
const dataUrl = 'data:image/png;base64,'+png;
const texture = { source:'file', fileName:'test.png',dataUrl,pixelWidth:1,pixelHeight:1,widthMm:100,heightMm:200 };
async function withStore(fn) {
  const root=await mkdtemp(join(tmpdir(),'cubi-materials-'));
  try { await fn(root); } finally { await rm(root,{recursive:true,force:true}); }
}

test('prostokat poziomy: dluzszy bok 2800 mm',()=>assert.deepEqual(defaultTextureScale(2000,1000),{widthMm:2800,heightMm:1400}));
test('prostokat pionowy: dluzszy bok 2800 mm',()=>assert.deepEqual(defaultTextureScale(1200,2400),{widthMm:1400,heightMm:2800}));
test('kwadrat: jeden piksel na milimetr',()=>assert.deepEqual(defaultTextureScale(1024,1024),{widthMm:1024,heightMm:1024}));
test('proporcje i wlasna skala zachowane',()=>{
  assert.deepEqual(defaultTextureScale(2048,1536),{widthMm:2800,heightMm:2100});
  assert.deepEqual(resolvedTextureScale({widthMm:550,heightMm:800},2048,1536),{widthMm:550,heightMm:800});
  assert.deepEqual(textureRepeat(600,400,300,200),{x:2,y:2});
  assert.throws(()=>defaultTextureScale(0,100)); assert.throws(()=>textureRepeat(600,400,0,20));
});
test('przezroczystosc przeliczana na opacity',()=>{
  assert.equal(materialOpacity(0),1); assert.equal(materialOpacity(100),0); assert.equal(materialOpacity(85),0.15000000000000002);
});
test('katalog ma unikalne, poprawne identyfikatory i osiem grup',()=>{
  const all=defaultMaterials(); assert.equal(new Set(all.map(m=>m.id)).size,all.length);
  assert.ok(all.every(validMaterial)); assert.deepEqual(filterMaterials(all,'').map(g=>g.id),Object.keys(materialGroups));
  assert.equal(filterMaterials(all, 'plyty laminowane')[0].id, 'laminated');
  assert.equal(filterMaterials(all, 'plyty akrylowe')[0].id, 'acrylic');
  assert.equal(filterMaterials(all,'DAB HALIFAX')[0].items[0].id,'boards-h1180');
  assert.equal(filterMaterials(all,'H1180 ST37').flatMap(g=>g.items).length,2);
  assert.equal(filterMaterials(all,'szklo bezbarwne')[0].items[0].id,'other-glass');
  assert.equal(filterMaterials(all, 'materiały ścian')[0].items.length, 4);
  assert.equal(filterMaterials(all,'nieznany dekor').length,0);
});
test('walidacja nie dopuszcza niebezpiecznych formatow, zlych skal lub identyfikatorow',()=>{
  const m=newMaterial('custom-valid'); assert.ok(validMaterial({...m,texture}));
  assert.equal(imageDataInfo(dataUrl).mime,'image/png');
  assert.equal(imageDataInfo('data:image/svg+xml;base64,AAAA'),null);
  assert.equal(imageDataInfo('data:image/png;base64,?'),null);
  assert.equal(validMaterial({...m,id:'../escape'}),false);
  assert.equal(validMaterial({...m,transparency:101}),false);
  assert.equal(validMaterial({...m,texture:{...texture,widthMm:0}}),false);
  assert.equal(validMaterial({...m,texture:{source:'egger',catalogId:'bad',widthMm:null,heightMm:null}}),false);
  assert.equal(validMaterial({...m,texture:{source:'egger',catalogId:'h1180',widthMm:200,heightMm:null}}),false);
});
test('edycja wpisu katalogowego zastepuje domyslny bez duplikacji',()=>{
  const initial=defaultMaterials()[0]; const changed={...initial,name:'Mój dąb',color:'#abcdef'};
  const merged=mergeMaterials([changed]); assert.equal(merged.length, defaultCount); assert.deepEqual(merged.find(m=>m.id===initial.id),changed);
});
test('zapis i odczyt materialu z grafika, skala i przezroczystoscia',()=>withStore(async root=>{
  assert.equal((await store.listMaterials(root)).length, defaultCount);
  const record={...newMaterial('custom-glass'),name:'Moje szkło',category:'other',transparency:80,texture};
  assert.equal(await store.saveMaterial(root,record),true);
  assert.deepEqual((await store.listMaterials(root)).find(m=>m.id===record.id),record);
  const updated={...record,texture:{...texture,widthMm:650},transparency:35};
  await store.saveMaterial(root,updated);
  assert.deepEqual((await store.listMaterials(root)).find(m=>m.id===record.id),updated);
  assert.deepEqual(await readdir(join(root,'records')),['custom-glass.json']);
}));
test('zapis odrzuca zafalszowana grafike i nieprawidlowy identyfikator',()=>withStore(async root=>{
  const record=newMaterial('custom-bad');
  await assert.rejects(store.saveMaterial(root,{...record,texture:{...texture,dataUrl:'data:image/png;base64,AAAA'}}));
  await assert.rejects(store.saveMaterial(root,{...record,id:'../bad'}));
  assert.equal((await store.listMaterials(root)).length, defaultCount);
}));
test('parametry powierzchni są opcjonalne, walidowane i zapisywane', () => withStore(async root => {
  const legacy = newMaterial('custom-legacy');
  const record = { ...newMaterial('custom-optics'), roughness: 0, metalness: 0.2,
    specularIntensity: 0, transmission: 1, ior: 1.52 };
  await store.saveMaterial(root, legacy);
  await store.saveMaterial(root, record);
  const library = new Map((await store.listMaterials(root)).map(item => [item.id, item]));
  assert.deepEqual(library.get(legacy.id), legacy);
  assert.deepEqual(library.get(record.id), record);
  assert.equal(validMaterial({ ...record, metalness: -0.1 }), false);
  assert.equal(validMaterial({ ...record, specularIntensity: '0' }), false);
  assert.equal(validMaterial({ ...record, transmission: 1.1 }), false);
  assert.equal(validMaterial({ ...record, ior: 0.9 }), false);
  assert.equal(validMaterial({ ...record, ior: 2.4 }), false);

  const mirror = library.get('other-mirror'), chrome = library.get('other-chrome');
  assert.equal(mirror.metalness, 1);
  assert.ok(mirror.roughness < chrome.roughness && chrome.roughness < library.get('other-brass').roughness);
  for (const id of ['other-chrome', 'other-brass', 'other-steel', 'other-aluminium']) {
    assert.equal(library.get(id).metalness, 1);
  }
  for (const id of ['other-glass', 'other-smoked-glass']) {
    assert.equal(library.get(id).transmission, 1);
    assert.equal(library.get(id).metalness, 0);
    assert.equal(library.get(id).ior, 1.5);
  }
}));
test('pobieranie z katalogu ograniczone do znanych adresow, cache dziala offline',()=>withStore(async root=>{
  let requests=0;
  const fetch=async(url,options)=>{requests++; assert.equal(url,catalogAssets.h1180.url); assert.equal(options.redirect,'error');
    return new Response(Buffer.from(png,'base64'),{headers:{'content-type':'image/png'}});};
  const a=await store.catalogImage(root,'h1180',fetch);
  const b=await store.catalogImage(root,'h1180',()=>{throw new Error('offline');});
  assert.equal(a,dataUrl); assert.equal(a,b); assert.equal(requests,1);
  assert.equal(await readFile(join(root,'egger-cache','h1180.txt'),'utf8'),dataUrl);
  await assert.rejects(store.catalogImage(root,'https://example.com',fetch));
  assert.equal(requests,1);
}));
test('odrzuca bledna odpowiedz HTTP i format grafiki',()=>withStore(async root=>{
  await assert.rejects(store.catalogImage(root,'f186',async()=>new Response('not found',{status:404})));
  await assert.rejects(store.catalogImage(root,'f186',async()=>new Response('<html/>',{headers:{'content-type':'text/html'}})));
}));

test('built-in wall textures are bundled and their scales can be saved locally', () => withStore(async root => {
  const builtins = defaultMaterials().filter(record => record.category === 'walls');
  for (const record of builtins) {
    const { fileName } = wallTextures[record.texture.textureId];
    const image = await readFile(new URL('../src/assets/walls/' + fileName, import.meta.url));
    assert.deepEqual([...image.subarray(0, 3)], [255, 216, 255]);
  }
  const record = { ...builtins[0], texture: { ...builtins[0].texture, widthMm: 275 } };
  assert.equal(await store.saveMaterial(root, record), true);
  assert.deepEqual((await store.listMaterials(root)).find(item => item.id === record.id), record);
  assert.equal(validMaterial({ ...record, texture: { ...record.texture, textureId: '../../test' } }), false);
}));


test('REHAU acrylic decors are searchable by code and available offline as board materials', () => withStore(async root => {
  const rehau = filterMaterials(await store.listMaterials(root), 'rehau');
  assert.equal(rehau.length, 1);
  assert.equal(rehau[0].id, 'acrylic');
  const boards = rehau[0].items;
  assert.equal(boards.length, 52);
  assert.equal(filterMaterials(boards, 'noble matt')[0].items.length, 21);

  const [gloss] = filterMaterials(boards, 'neve 1644L')[0].items;
  const [matt] = filterMaterials(boards, 'neve 2262L')[0].items;
  assert.equal(gloss.texture, null);
  assert.equal(matt.texture, null);
  assert.ok(gloss.roughness < matt.roughness);
  assert.equal(filterMaterials(boards, 'luna')[0].items.length, 1);

  const edited = { ...gloss, color: '#f3f3f3' };
  await store.saveMaterial(root, edited);
  assert.deepEqual((await store.listMaterials(root)).find(item => item.id === edited.id), edited);
  assert.equal(validMaterial({ ...edited, roughness: 1.1 }), false);
}));

test('previous board records retain their edits when moved to the new categories', () => withStore(async root => {
  const rehau = { ...defaultMaterials().find(record => record.id === 'boards-rehau-1644l'),
    category: 'boards', name: 'Moja płyta', color: '#f3f3f3' };
  const custom = { ...newMaterial('custom-panel'), category: 'boards', texture };
  const records = join(root, 'records');
  await mkdir(records);
  await writeFile(join(records, `${rehau.id}.json`), JSON.stringify(rehau));
  await writeFile(join(records, `${custom.id}.json`), JSON.stringify(custom));

  const materials = await store.listMaterials(root);
  assert.deepEqual(materials.find(record => record.id === rehau.id), { ...rehau, category: 'acrylic' });
  assert.deepEqual(materials.find(record => record.id === custom.id), { ...custom, category: 'laminated' });

  const reassigned = { ...rehau, category: 'laminated' };
  await store.saveMaterial(root, reassigned);
  assert.deepEqual((await store.listMaterials(root)).find(record => record.id === rehau.id), reassigned);
}));

test('Hubertus board palettes are available offline and searchable by finish and code', () => withStore(async root => {
  const materials = await store.listMaterials(root);
  const [{ id, items }] = filterMaterials(materials, 'hubertus design');
  assert.equal(id, 'acrylic');
  assert.equal(filterMaterials(items, 'super polysk')[0].items.length, 17);
  assert.equal(filterMaterials(items, 'super mat')[0].items.length, 21);
  assert.ok(items.every(record => record.texture === null));

  const [gloss] = filterMaterials(items, 'super polysk 1982')[0].items;
  const [matt] = filterMaterials(items, 'super mat 1982')[0].items;
  assert.notEqual(gloss.id, matt.id);
  assert.ok(gloss.roughness < matt.roughness);
  assert.equal(filterMaterials(items, '7648')[0].items[0].id, 'acrylic-hubertus-matt-7649-7648');
}));

test('EGGER W960 ST7 is searchable as a board and its official scan can be cached', () => withStore(async root => {
  const groups = filterMaterials(await store.listMaterials(root), 'W960 ST7');
  assert.equal(groups.length, 1);
  assert.equal(groups[0].id, 'laminated');
  const [record] = groups[0].items;
  assert.equal(record.name, 'EGGER W960 ST7 – Biały klasyczny');
  assert.equal(record.id, 'boards-w960');
  assert.equal(record.texture.source, 'egger');
  const request = async (url, options) => {
    const scan = new URL(url);
    assert.equal(scan.origin, 'https://cdn.egger.com');
    assert.equal(scan.searchParams.get('width'), '1024');
    assert.equal(options.redirect, 'error');
    return new Response(Buffer.from(png, 'base64'), { headers: { 'content-type': 'image/png' } });
  };
  assert.equal(await store.catalogImage(root, record.texture.catalogId, request), dataUrl);
  assert.equal(await store.catalogImage(root, record.texture.catalogId, () => { throw new Error('offline'); }), dataUrl);
}));
