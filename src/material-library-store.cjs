const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const dataModule = import('./material-data.mjs');
const writeQueues = new Map();
const inFlight = new Map();

async function atomicWrite(file, text) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(tmp, text, { flag: 'wx', mode: 0o600 });
    await fs.rename(tmp, file);
  } finally { await fs.unlink(tmp).catch(()=>{}); }
}
async function recordFiles(root) {
  const dir = path.join(root,'records');
  let files;
  try { files = await fs.readdir(dir,{withFileTypes:true}); }
  catch(error) { if(error.code==='ENOENT') return []; throw error; }
  const { materialIdPattern, maxMaterialRecords, maxRecordBytes, maxLibraryBytes } = await dataModule;
  const result = []; let size = 0;
  for (const file of files) {
    if (!file.name.endsWith('.json')) continue;
    if (!file.isFile() || !materialIdPattern.test(file.name.slice(0,-5))) throw new Error('Nieprawidłowy plik biblioteki materiałów.');
    const target = path.join(dir,file.name);
    const stat = await fs.stat(target);
    size += stat.size;
    if (stat.size > maxRecordBytes || size > maxLibraryBytes || result.length >= maxMaterialRecords) throw new Error('Przekroczono limit biblioteki materiałów.');
    result.push({ target, id: file.name.slice(0,-5), size: stat.size });
  }
  return result;
}
function signatureMatches(bytes,mime) {
  if(mime==='image/png') return bytes.length>=8 && bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if(mime==='image/jpeg') return bytes.length>=3 && bytes[0]===255 && bytes[1]===216 && bytes[2]===255;
  return mime==='image/webp' && bytes.length>=12 && bytes.toString('ascii',0,4)==='RIFF' && bytes.toString('ascii',8,12)==='WEBP';
}
async function verifyImageData(value) {
  const { imageDataInfo } = await dataModule;
  const info = imageDataInfo(value);
  return !!info && signatureMatches(Buffer.from(info.payload,'base64'),info.mime);
}
async function listMaterials(root) {
  const { validMaterial, mergeMaterials } = await dataModule;
  const overrides = [];
  for(const file of await recordFiles(root)) {
    const record = JSON.parse(await fs.readFile(file.target,'utf8'));
    if (record?.category === 'boards') {
      record.category = file.id.startsWith('boards-rehau-') ? 'acrylic' : 'laminated';
    }
    if(!validMaterial(record)||record.id!==file.id || record.texture?.source==='file' && !await verifyImageData(record.texture.dataUrl)) {
      throw new Error(`Nieprawidłowy zapis materiału: ${file.id}`);
    }
    overrides.push(record);
  }
  return mergeMaterials(overrides);
}
async function saveRecord(root,record) {
  const { validMaterial, maxRecordBytes, maxMaterialRecords, maxLibraryBytes } = await dataModule;
  if(!validMaterial(record) || record.texture?.source==='file' && !await verifyImageData(record.texture.dataUrl)) throw new Error('Nieprawidłowe dane materiału lub grafiki.');
  const json = JSON.stringify(record);
  const size = Buffer.byteLength(json);
  const files = await recordFiles(root);
  const others = files.filter(f=>f.id!==record.id);
  if(size>maxRecordBytes || others.length>=maxMaterialRecords || size+others.reduce((sum,f)=>sum+f.size,0)>maxLibraryBytes) {
    throw new Error('Przekroczono limit biblioteki materiałów (128 MiB / 500 zapisanych materiałów).');
  }
  await atomicWrite(path.join(root,'records',record.id+'.json'),json);
  return true;
}
function saveMaterial(root,record) {
  const previous = writeQueues.get(root) ?? Promise.resolve();
  const next = previous.catch(()=>{}).then(()=>saveRecord(root,record));
  writeQueues.set(root,next);
  next.finally(()=>{ if(writeQueues.get(root)===next) writeQueues.delete(root); }).catch(()=>{});
  return next;
}
async function getCatalogImage(root,id,fetchImpl) {
  const { catalogAssets,maxImageBytes,maxRecordBytes } = await dataModule;
  if(typeof id!=='string'||!Object.hasOwn(catalogAssets,id)) throw new Error('Nieznany dekor EGGER.');
  const file=path.join(root,'egger-cache',id+'.txt');
  try {
    const stat=await fs.stat(file);
    if(stat.size<=maxRecordBytes) {
      const cached=await fs.readFile(file,'utf8');
      if(await verifyImageData(cached)) return cached;
    }
  } catch(error) { if(error.code!=='ENOENT') throw error; }
  const response=await fetchImpl(catalogAssets[id].url,{ redirect:'error', signal:AbortSignal.timeout(15000) });
  if(!response.ok) throw new Error(`Skan EGGER niedostępny (HTTP ${response.status}).`);
  const mime=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
  if(!['image/png','image/jpeg','image/webp'].includes(mime)||!response.body) throw new Error('EGGER nie zwrócił obsługiwanej grafiki.');
  if(Number(response.headers.get('content-length'))>maxImageBytes) throw new Error('Skan EGGER przekracza limit 8 MiB.');
  const reader=response.body.getReader(), chunks=[]; let size=0;
  try {
    for(;;) {
      const {done,value}=await reader.read(); if(done) break;
      size+=value.byteLength;
      if(size>maxImageBytes) throw new Error('Skan EGGER przekracza limit 8 MiB.');
      chunks.push(Buffer.from(value));
    }
  } finally { await reader.cancel().catch(()=>{}); reader.releaseLock(); }
  const bytes=Buffer.concat(chunks,size);
  if(!signatureMatches(bytes,mime)) throw new Error('Nieprawidłowy skan EGGER.');
  const dataUrl=`data:${mime};base64,${bytes.toString('base64')}`;
  await atomicWrite(file,dataUrl);
  return dataUrl;
}
function catalogImage(root,id,fetchImpl=globalThis.fetch) {
  // IDs are checked before any file or network access; no arbitrary URL IPC.
  if(typeof id!=='string') return Promise.reject(new Error('Nieznany dekor EGGER.'));
  const key=JSON.stringify([root,id]);
  if(inFlight.has(key)) return inFlight.get(key);
  const result=getCatalogImage(root,id,fetchImpl);
  inFlight.set(key,result);
  result.finally(()=>inFlight.delete(key)).catch(()=>{});
  return result;
}
module.exports={listMaterials,saveMaterial,catalogImage};
