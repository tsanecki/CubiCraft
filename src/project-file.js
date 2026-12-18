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
  const project = { format: 'cubicraft', version: 10, objects };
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
