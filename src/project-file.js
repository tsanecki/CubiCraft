const { createReadStream } = require('node:fs');
const { open, rename, unlink } = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const crc32 = require('buffer-crc32');
const { zipSync } = require('fflate');
const yauzl = require('yauzl');

const projectEntry = 'project.json';
const maxArchiveBytes = 1024 * 1024;
const maxJsonBytes = 256 * 1024;
const projectData = import('./project-data.mjs');

async function extractProjectJson(archive) {
  const zip = await new Promise((resolve, reject) => {
    yauzl.fromBuffer(archive, { lazyEntries: true, strictFileNames: true }, (error, file) => {
      if (error) reject(error);
      else resolve(file);
    });
  });
  try {
    if (zip.entryCount !== 1) throw new Error('Archiwum musi zawierać tylko plik project.json.');
    const { entry, stream } = await new Promise((resolve, reject) => {
      zip.once('error', reject);
      zip.once('entry', (entry) => {
        if (entry.fileName !== projectEntry || entry.uncompressedSize > maxJsonBytes) {
          reject(new Error('Brak pliku project.json lub przekroczono limit jego rozmiaru.'));
          return;
        }
        zip.openReadStream(entry, (error, stream) => {
          if (error) reject(error);
          else resolve({ entry, stream });
        });
      });
      zip.readEntry();
    });
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    const json = Buffer.concat(chunks);
    if (crc32.unsigned(json) !== entry.crc32) {
      throw new Error('Plik project.json jest uszkodzony.');
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(json);
  } finally {
    zip.close();
  }
}

async function readProject(filePath) {
  const chunks = [];
  for await (const chunk of createReadStream(filePath, { end: maxArchiveBytes })) chunks.push(chunk);
  const archive = Buffer.concat(chunks);
  if (archive.length > maxArchiveBytes) throw new Error('Plik CUBI przekracza limit 1 MiB.');
  const { validateProject } = await projectData;
  return validateProject(JSON.parse(await extractProjectJson(archive)));
}

async function writeProject(filePath, objects) {
  const { validateProject } = await projectData;
  // Keep symmetric profiles readable by previous releases.
  const asymmetric = objects.some(item => item?.type === 'countertop'
    && item.dimensions?.topRadius !== item.dimensions?.bottomRadius);
  const measured = objects.some(item => item?.type === 'dimension');
  const styled = objects.some(item => item?.type === 'dimension' && Object.hasOwn(item, 'style'));
  const extended = objects.some(item => item?.type === 'dimension'
    && (Object.hasOwn(item, 'offsetCm') || item.style?.extension));
  const unitVisibility = objects.some(item => item?.type === 'dimension'
    && item.style && Object.hasOwn(item.style, 'showUnit'));
  const customLabel = objects.some(item => item?.type === 'dimension' && Object.hasOwn(item, 'labelOverride'));
  const frontDivision = objects.some(item => item?.type === 'cabinet' && item.front && Object.hasOwn(item.front, 'division'));
  const plinth = objects.some(item => item?.type === 'plinth');
  const legInsets = objects.some(item => item?.type === 'cabinet' && Object.hasOwn(item, 'legInsets'));
  const outlinedRoom = objects.some(item => item?.type === 'room' && Object.hasOwn(item, 'outline'));
  const basicBoard = objects.some(item => item?.type === 'basicBoard');
  const version = basicBoard ? 26 : outlinedRoom ? 25 : legInsets ? 24 : plinth ? 23 : frontDivision ? 22 : customLabel ? 21 : unitVisibility ? 20 : extended ? 19 : styled ? 18 : measured ? 17
    : asymmetric ? 16 : objects.some(item => item?.materials) ? 15 : 14;
  const encoded = version >= 16 ? objects : objects.map(item => {
    if (item?.type !== 'countertop') return item;
    const { topRadius, bottomRadius, ...dimensions } = item.dimensions;
    if (Object.hasOwn(dimensions, 'frontRadius')) throw new Error('Nieprawidłowe dane blatu.');
    return { ...item, dimensions: { ...dimensions, frontRadius: topRadius } };
  });
  const project = { format: 'cubicraft', version, objects: encoded };
  validateProject(project);
  const json = Buffer.from(JSON.stringify(project, null, 2) + '\n', 'utf8');
  if (json.length > maxJsonBytes) throw new Error('Dane projektu przekraczają limit 256 KiB.');
  const archive = zipSync({ [projectEntry]: json });
  const tempPath = path.join(path.dirname(filePath), `.cubicraft-${randomUUID()}.tmp`);
  const file = await open(tempPath, 'wx');
  try {
    try {
      await file.writeFile(archive);
    } finally {
      await file.close();
    }
    await rename(tempPath, filePath);
  } catch (error) {
    await unlink(tempPath).catch(() => {});
    throw error;
  }
}

module.exports = { readProject, writeProject };
