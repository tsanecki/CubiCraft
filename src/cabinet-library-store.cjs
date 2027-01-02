const { randomUUID } = require('node:crypto');
const { mkdir, open, readFile, rename, rm, stat, writeFile } = require('node:fs/promises');
const { join } = require('node:path');
const schema = import('./cabinet-library-data.mjs');
const writes = new Map();
const maxIndexBytes = 4 * 1024 * 1024;
const maxLibraryBytes = 512 * 1024 * 1024;
const directory = root => join(root, 'cabinets-v1');
const indexPath = root => join(directory(root), 'index.json');
const projectPath = (root, id) => join(directory(root), id + '.cubi');
const thumbnailPath = (root, id) => join(directory(root), id + '.png');
const pngPrefix = 'data:image/png;base64,';
const pngSignature = Buffer.from([137,80,78,71,13,10,26,10]);
const thumbnailLimit = 128 * 1024;

async function validThumbnail(bytes) {
  const {cabinetThumbnailSize:{width,height}} = await schema;
  return bytes.length >= 45 && bytes.length <= thumbnailLimit
    && bytes.subarray(0,8).equals(pngSignature)
    && bytes.readUInt32BE(8) === 13 && bytes.toString('ascii',12,16) === 'IHDR'
    && bytes.readUInt32BE(16) === width && bytes.readUInt32BE(20) === height
    && bytes.readUInt32BE(bytes.length-12) === 0 && bytes.toString('ascii',bytes.length-8,bytes.length-4) === 'IEND';
}

// Reuse the normal project codec, including its validation, mesh assets,
// machining and archive limits. The index contains metadata only.
function createCabinetLibraryStore(projects) {
  async function list(root) {
    const { defaultCabinetCategories, validCabinetPath, pathExists, cabinetPathKey,
      validCabinetLibraryEntry } = await schema;
    let index;
    try {
      if ((await stat(indexPath(root))).size > maxIndexBytes) throw new Error('Za duży indeks biblioteki szafek.');
      index = JSON.parse(await readFile(indexPath(root), 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') return { categories: defaultCabinetCategories.map(p => [...p]), entries: [] };
      throw error;
    }
    if (index?.version !== 1 || !Array.isArray(index.categories) || !Array.isArray(index.entries)
      || !index.categories.every(p => validCabinetPath(p) && p.length && (p.length === 1 || pathExists(index.categories,p.slice(0,-1))))
      || new Set(index.categories.map(cabinetPathKey)).size !== index.categories.length
      || !index.entries.every(e => validCabinetLibraryEntry(e,index.categories))
      || new Set(index.entries.map(e => e.id)).size !== index.entries.length) throw new Error('Nieprawidłowy indeks biblioteki szafek.');
    return { categories:index.categories, entries:index.entries };
  }
  async function writeIndex(root, index) {
    const json = JSON.stringify({version:1,...index},null,2);
    if (Buffer.byteLength(json) > maxIndexBytes) throw new Error('Za duży indeks biblioteki szafek.');
    await mkdir(directory(root), {recursive:true});
    const temp = join(directory(root), randomUUID()+'.tmp');
    try {
      await writeFile(temp,json,{flag:'wx',mode:0o600});
      await rename(temp,indexPath(root));
    } finally { await rm(temp,{force:true}); }
  }
  function serial(root, action) {
    const next = (writes.get(root) ?? Promise.resolve()).catch(()=>{}).then(action);
    writes.set(root,next);
    next.finally(()=>{ if(writes.get(root)===next) writes.delete(root); }).catch(()=>{});
    return next;
  }
  async function checkedMetadata(index, metadata, previousDescription='') {
    const {validCabinetName,validCabinetDescription,pathExists} = await schema;
    if (!metadata || !validCabinetName(metadata.name) || !metadata.path?.length || !pathExists(index.categories,metadata.path))
      throw new Error('Podaj nazwę i wybierz istniejącą podkategorię szafek.');
    const description=metadata.description === undefined ? previousDescription : metadata.description;
    if(!validCabinetDescription(description)) throw new Error('Nieprawidłowy opis szafki (maks. 4000 znaków).');
    return {name:metadata.name.trim(),path:[...metadata.path],description:description.trim()};
  }
  function addCategory(root,parent,name) {
    return serial(root,async()=>{
      const index=await list(root);
      const {addCabinetCategory}=await schema;
      index.categories=addCabinetCategory(index.categories,parent,typeof name==='string'?name.trim():name);
      await writeIndex(root,index);
      return index.categories;
    });
  }
  function removeCategory(root,path) {
    return serial(root,async()=>{
      const index=await list(root);
      const {removeCabinetCategory}=await schema;
      index.categories=removeCabinetCategory(index,path);
      await writeIndex(root,index);
      return index.categories;
    });
  }
  function save(root,metadata,record) {
    return serial(root,async()=>{
      const index=await list(root);
      const value=await checkedMetadata(index,metadata);
      const {cabinetLibraryRecord,validCabinetLibraryEntry}=await schema;
      const cabinet=cabinetLibraryRecord(record,value.name);
      const id=randomUUID().replaceAll('-','');
      const {width,height,depth}=cabinet.dimensions ?? {};
      const entry={id,...value,dimensions:[width,height,depth]};
      if(!validCabinetLibraryEntry(entry,index.categories)) throw new Error('Nieprawidłowe wymiary szafki.');
      await mkdir(directory(root),{recursive:true});
      const path=projectPath(root,id);
      try {
        await projects.writeProject(path,[cabinet],'cm');
        let used=0;
        for(const existing of [...index.entries,entry]) used+=(await stat(projectPath(root,existing.id))).size;
        if(used>maxLibraryBytes) throw new Error('Biblioteka szafek przekracza limit 512 MiB.');
        index.entries.push(entry);
        await writeIndex(root,index);
      } catch(error) { await rm(path,{force:true}); throw error; }
      return entry;
    });
  }
  function edit(root,id,metadata) {
    return serial(root,async()=>{
      const index=await list(root);
      const entry=index.entries.find(e=>e.id===id);
      if(!entry) throw new Error('Nie znaleziono szafki w bibliotece.');
      Object.assign(entry,await checkedMetadata(index,metadata,entry.description??''));
      await writeIndex(root,index);
      return entry;
    });
  }
  async function findEntry(index,id) {
    const {cabinetLibraryId}=await schema;
    if(typeof id!=='string'||!cabinetLibraryId.test(id)) throw new Error('Nieprawidłowy identyfikator szafki.');
    const entry=index.entries.find(e=>e.id===id);
    if(!entry) throw new Error('Nie znaleziono szafki w bibliotece.');
    return entry;
  }
  function remove(root,id) {
    return serial(root,async()=>{
      const index=await list(root);
      await findEntry(index,id);
      index.entries=index.entries.filter(e=>e.id!==id);
      // Commit the index first: a failed index write never loses the cabinet.
      // If file cleanup fails, the UI must still reflect the committed deletion.
      await writeIndex(root,index);
      const cleanup=await Promise.allSettled([rm(projectPath(root,id),{force:true}),rm(thumbnailPath(root,id),{force:true})]);
      return {id,cleanupWarning:cleanup.some(result=>result.status==='rejected')};
    });
  }
  async function readThumbnail(root,id) {
    await findEntry(await list(root),id);
    let file;
    try { file=await open(thumbnailPath(root,id),'r'); }
    catch(error) { if(error.code==='ENOENT') return null; throw error; }
    try {
      const {buffer,bytesRead}=await file.read({buffer:Buffer.alloc(thumbnailLimit+1)});
      const bytes=buffer.subarray(0,bytesRead);
      return await validThumbnail(bytes)?pngPrefix+bytes.toString('base64'):null;
    } finally { await file.close(); }
  }
  function saveThumbnail(root,id,image) {
    return serial(root,async()=>{
      await findEntry(await list(root),id);
      if(typeof image!=='string'||!image.startsWith(pngPrefix)
        ||image.length>pngPrefix.length+Math.ceil(thumbnailLimit/3)*4) throw new Error('Nieprawidłowa miniatura szafki.');
      const bytes=Buffer.from(image.slice(pngPrefix.length),'base64');
      if(!await validThumbnail(bytes)) throw new Error('Nieprawidłowa miniatura szafki.');
      const target=thumbnailPath(root,id), temp=target+'.'+randomUUID()+'.tmp';
      try {
        await writeFile(temp,bytes,{flag:'wx',mode:0o600});
        await rename(temp,target);
        return true;
      } finally { await rm(temp,{force:true}); }
    });
  }
  async function read(root,id) {
    const {cabinetLibraryRecord}=await schema;
    const entry=await findEntry(await list(root),id);
    const records=await projects.readProject(projectPath(root,id));
    if(records.length!==1||records[0].type!=='cabinet') throw new Error('Nieprawidłowy plik szafki.');
    return cabinetLibraryRecord(records[0],entry.name);
  }
  return {list,addCategory,removeCategory,save,edit,read,remove,readThumbnail,saveThumbnail};
}
// Lazy loading also allows testing the index against an isolated codec.
const store=createCabinetLibraryStore({
  writeProject:(...args)=>require('./project-file.js').writeProject(...args),
  readProject:(...args)=>require('./project-file.js').readProject(...args)
});
module.exports={...store,createCabinetLibraryStore};
