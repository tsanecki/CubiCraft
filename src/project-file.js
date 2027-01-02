const { createReadStream } = require('node:fs');
const { open, rename, unlink } = require('node:fs/promises');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const crc32 = require('buffer-crc32');
const { zipSync } = require('fflate');
const yauzl = require('yauzl');

const projectEntry = 'project.json';
const maxArchiveBytes = 1024 * 1024;
const maxJsonBytes = 256 * 1024;
const modelEntry = id => 'models/' + id + '.bin';
const projectData = import('./project-data.mjs');
const meshData = import('./external-mesh-data.mjs');

async function extractEntries(archive) {
  const { maxExternalProjectBytes, validExternalMeshSize } = await meshData;
  const zip = await new Promise((resolve, reject) => {
    yauzl.fromBuffer(archive, { lazyEntries: true, strictFileNames: true }, (error, file) => {
      if (error) reject(error);
      else resolve(file);
    });
  });
  const result = new Map();
  let modelBytes = 0;
  try {
    for (let i = 0; i < zip.entryCount; i++) {
      const next = once(zip, 'entry');
      zip.readEntry();
      const [entry] = await next;
      const { fileName, uncompressedSize } = entry;
      if (result.has(fileName)) throw new Error('Archiwum CUBI zawiera powtórzony wpis.');
      if (fileName === projectEntry) {
        if (uncompressedSize > maxJsonBytes) throw new Error('Dane projektu przekraczają limit 256 KiB.');
      } else {
        if (!/^models\/[a-f0-9]{32}\.bin$/.test(fileName) || !validExternalMeshSize(uncompressedSize)) {
          throw new Error('Niedozwolony wpis w archiwum CUBI.');
        }
        modelBytes += uncompressedSize;
        if (modelBytes > maxExternalProjectBytes) throw new Error('Siatki w projekcie przekraczają limit 64 MiB.');
      }
      const stream = await new Promise((resolve, reject) => {
        zip.openReadStream(entry, (error, input) => error ? reject(error) : resolve(input));
      });
      const chunks = [];
      for await (const chunk of stream) chunks.push(chunk);
      const bytes = Buffer.concat(chunks);
      if (crc32.unsigned(bytes) !== entry.crc32) throw new Error('Archiwum CUBI zawiera uszkodzony wpis.');
      result.set(fileName, bytes);
    }
    return result;
  } finally {
    zip.close();
  }
}

async function readProject(filePath) {
  const { maxExternalProjectBytes, validateExternalMesh } = await meshData;
  const limit = maxArchiveBytes + maxExternalProjectBytes;
  const chunks = [];
  for await (const chunk of createReadStream(filePath, { end: limit })) chunks.push(chunk);
  const archive = Buffer.concat(chunks);
  if (archive.length > limit) throw new Error('Plik CUBI przekracza limit 65 MiB.');
  const entries = await extractEntries(archive);
  const json = entries.get(projectEntry);
  if (!json) throw new Error('Brak pliku project.json w archiwum CUBI.');
  entries.delete(projectEntry);
  const project = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(json));
  if (![31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69].includes(project?.version) && archive.length > maxArchiveBytes) throw new Error('Plik CUBI przekracza limit 1 MiB.');
  const { validateProject } = await projectData;
  const objects = validateProject(project);
  const { builtInObjects, checkBuiltInMesh } = await import('./built-in-object.mjs');
  const loaded = new Map();
  function loadAsset(object) {
    const entry = modelEntry(object.assetId);
    if (!loaded.has(entry)) {
      const bytes = entries.get(entry);
      if (!bytes) throw new Error('Brak siatki importowanego obiektu w archiwum CUBI.');
      entries.delete(entry);
      validateExternalMesh(bytes);
      loaded.set(entry, Uint8Array.from(bytes));
    }
    object.meshData = loaded.get(entry);
  }
  for (const object of objects) {
    if (object.type === 'externalObject') loadAsset(object);
    for (const item of builtInObjects(object)) { loadAsset(item); checkBuiltInMesh(item); }
    for (const cut of object.fittedCuts ?? []) {
      if (cut.tool.type === 'externalObject') loadAsset(cut.tool);
    }
  }
  if (entries.size) throw new Error('Archiwum CUBI zawiera siatkę bez obiektu.');
  await checkMachining(objects);
  const tools = objects.flatMap(object => object.fittedCuts ?? []).map(cut => cut.tool)
    .filter(tool => tool.type === 'externalObject');
  if (tools.length) {
    const { validateFittingTool } = await import('./solid-machining.mjs');
    for (const tool of new Map(tools.map(tool => [tool.assetId, tool])).values()) validateFittingTool(tool);
  }
  return objects;
}

async function checkMachining(objects) {
  const { hasEdgeMachining } = await import('./board-machining.mjs');
  const boards = objects.filter(item => item.type === 'basicBoard' && (item.booleanMachining?.length || hasEdgeMachining(item)));
  const cabinets = objects.filter(item => item.type === 'cabinet' && (item.bodyBoards || item.frontBoards));
  if (!boards.length && !cabinets.length) return;
  const { booleanBoardError, validateCabinetBoardMachining } = await import('./solid-machining.mjs');
  for (const cabinet of cabinets) validateCabinetBoardMachining(cabinet);
  for (const board of boards) {
    const error = booleanBoardError(board);
    if (error) throw new Error(error);
  }
}

async function writeProject(filePath, objects, unit) {
  const { hasFrontOpeningDirections, hasInteriorEquipment, validateProject } = await projectData;
  const { defaultLengthUnit, isLengthUnit } = await import('./length-units.mjs');
  const { encodeProjectLengths } = await import('./project-units.mjs');
  const { maxExternalProjectBytes, externalAssetId, validateExternalMesh } = await meshData;
  unit ??= defaultLengthUnit;
  if (!isLengthUnit(unit)) throw new Error('Nieprawidłowa jednostka długości w pliku CUBI.');
  if (!Array.isArray(objects)) throw new Error('Nieprawidłowa lista obiektów.');
  const assets = {};
  let modelBytes = 0;
  function storeAsset(object) {
    const { meshData: bytes, ...record } = object;
    if (typeof record.assetId !== 'string' || !externalAssetId.test(record.assetId)) {
      throw new Error('Nieprawidłowy identyfikator siatki.');
    }
    const entry = modelEntry(record.assetId);
    if (assets[entry]) {
      if (!(bytes instanceof Uint8Array) || (assets[entry] !== bytes && !Buffer.from(assets[entry]).equals(bytes))) {
        throw new Error('Projekt przypisuje różne siatki do tego samego identyfikatora.');
      }
      return record;
    }
    validateExternalMesh(bytes);
    modelBytes += bytes.byteLength;
    if (modelBytes > maxExternalProjectBytes) throw new Error('Siatki w projekcie przekraczają limit 64 MiB.');
    assets[entry] = bytes;
    return record;
  }
  const { mapBuiltInObjects, builtInObjects, checkBuiltInMesh } = await import('./built-in-object.mjs');
  const records = objects.map(source => {
    const object = mapBuiltInObjects(source, item => { checkBuiltInMesh(item); return storeAsset(item); });
    if (object?.type === 'externalObject') return storeAsset(object);
    if (!Array.isArray(object?.fittedCuts)) return object;
    return {
      ...object, fittedCuts: object.fittedCuts.map(cut => cut?.tool?.type === 'externalObject'
        ? { ...cut, tool: storeAsset(cut.tool) } : cut)
    };
  });
  const fitted = records.some(object => object && Object.hasOwn(object, 'fittedCuts'));
  const targetedFitting = records.some(object => Array.isArray(object?.fittedCuts)
    && object.fittedCuts.some(cut => cut?.boardKeys));
  const editedBody = records.some(object => object?.type === 'cabinet' && Object.hasOwn(object, 'bodyBoards'));
  const editedFronts = records.some(object => object?.type === 'cabinet' && Object.hasOwn(object, 'frontBoards'));
  const insetFronts = records.some(object => object?.type === 'cabinet' && object.front?.inset !== undefined);
  const groovedBacks = records.filter(object => object?.type === 'cabinet' && object.back?.type === 'grooved');
  const customGrooves = groovedBacks.some(({ back }) => Object.hasOwn(back, 'rebateDepths') || Object.hasOwn(back, 'margins'));
  const disabledRails = records.some(object => object?.type === 'cabinet' && ['top', 'bottom'].some(end =>
    object[end]?.type === 'rail' && (object[end].front?.enabled === false || object[end].rear?.enabled === false)));
  const overlaidCrowns = groovedBacks.some(({ back }) => Object.hasOwn(back, 'overlayCrowns'));
  const grouped = records.some(object => object?.type === 'group');
  const named = records.some(object => object && Object.hasOwn(object, 'displayName'));
  const axialDimensions = records.some(object => object?.type === 'dimension' && Object.hasOwn(object, 'axis'));
  const angularDimensions = records.some(object => object?.type === 'dimension' && Object.hasOwn(object, 'angle'));
  const rotatedGrain = records.some(object => object && Object.hasOwn(object, 'rotatedGrain'));
  const wallOpenings = records.some(object => object && Object.hasOwn(object, 'wallOpenings'));
  const interiorPanels = records.some(object => object?.type === 'cabinet'
    && hasInteriorEquipment(object.interior?.items, item => item.type === 'panel'));
  const dividedPanels = records.some(object => object?.type === 'cabinet'
    && hasInteriorEquipment(object.interior?.items, item => item.type === 'panel', true));
  const ballBearingDrawers = records.some(object => object?.type === 'cabinet'
    && hasInteriorEquipment(object.interior?.items, item => item.type === 'ballBearing'));
  const adjustableDrawerFront = records.some(object => object?.type === 'cabinet'
    && hasInteriorEquipment(object.interior?.items, item => item.type === 'ballBearing' && Object.hasOwn(item, 'frontWall')));
  const openingDirections = records.some(object => object?.type === 'cabinet' && hasFrontOpeningDirections(object.frontBoards));
  const { hasEdgeMachining } = await import('./board-machining.mjs');
  const { hasCustomFront } = await import('./custom-fronts.mjs');
  const customFronts = records.some(object => object?.type === 'cabinet' && hasCustomFront(object.front?.division));
  const tandemDrawerFront = records.some(object => object?.type === 'cabinet'
    && hasInteriorEquipment(object.interior?.items, item => item.type === 'tandem' && Object.hasOwn(item, 'frontWall')));
  const lighting = records.some(object => object?.type === 'light' || object?.type === 'lighting');
  const { isAutomaticDrawer } = await import('./drawer-nominal-length.mjs');
  const automaticDrawers = records.some(object => object?.type === 'cabinet'
    && hasInteriorEquipment(object.interior?.items, isAutomaticDrawer));
  const tandemVariants = records.some(object => object?.type === 'cabinet' && hasInteriorEquipment(object.interior?.items, item => item.type === 'tandem' && Object.hasOwn(item,'variant')));
  const trayFronts = records.some(object => object?.type === 'cabinet' && hasInteriorEquipment(object.interior?.items, item => item.type === 'tandem' && Object.hasOwn(item,'innerFront')));
  const moventoDrawers = records.some(object => object?.type === 'cabinet' && hasInteriorEquipment(object.interior?.items, item => item.type === 'movento'));
  const moventoBoxes = records.some(object => object?.type === 'cabinet' && hasInteriorEquipment(object.interior?.items, item => item.type === 'movento' && item.variant === 'drawer'));
  const internalDrawers = records.some(object => object?.type === 'cabinet' && hasInteriorEquipment(object.interior?.items, item => ['ballBearing','tandem','movento'].includes(item.type) && (item.variant==='tray' ? item.thickness===36 : Object.hasOwn(item,'innerFront'))));
  const internalAntaro = records.some(object => object?.type === 'cabinet' && hasInteriorEquipment(object.interior?.items, item => item.type === 'antaro' && item.internal === true));
  const mountingPost = records.some(object => object?.type === 'cabinet' && Object.hasOwn(object, 'post'));
  const hingeFronts = records.some(object => object?.type === 'cabinet' && Object.values(object.frontBoards ?? {}).some(b => b?.opening === 'fixed' || Object.hasOwn(b ?? {}, 'hinge')));
  const automaticPost = records.some(object => object?.type === 'cabinet' && object.post?.offset === 'auto');
  const cornerSystems = records.some(object => object?.type === 'cabinet' && hasInteriorEquipment(object.interior?.items, item => item.type === 'cornerSystem'));
  const pulloutFronts = records.some(object => object?.type === 'cabinet' && Object.values(object.frontBoards ?? {}).some(b => b?.opening === 'pullout'));
  const version = pulloutFronts ? 69 : cornerSystems ? 68 : automaticPost ? 67 : hingeFronts ? 66 : mountingPost ? 65 : internalAntaro ? 64 : internalDrawers ? 63 : moventoBoxes ? 62 : moventoDrawers ? 61 : trayFronts ? 60 : tandemVariants ? 59 : automaticDrawers ? 58 : records.some(object => [...builtInObjects(object)].some(item => item.mountingDimensions)) ? 57 : records.some(object => !builtInObjects(object).next().done) ? 56 : lighting ? 55 : tandemDrawerFront ? 54 : customFronts ? 53 : records.some(hasEdgeMachining) ? 52 : openingDirections ? 51 : adjustableDrawerFront ? 50 : ballBearingDrawers ? 49 : dividedPanels ? 48 : interiorPanels ? 47 : wallOpenings ? 46 : rotatedGrain ? 45 : targetedFitting ? 44 : angularDimensions ? 43 : axialDimensions ? 42 : named ? 41 : grouped ? 40 : overlaidCrowns ? 39 : disabledRails ? 38 : customGrooves ? 37 : groovedBacks.length ? 36
    : insetFronts ? 35 : editedFronts ? 34 : editedBody ? 33 : fitted ? 32 : modelBytes ? 31 : 30;
  const project = { format: 'cubicraft', version, unit, objects: encodeProjectLengths(records, unit) };
  const normalized = validateProject(project);
  const json = Buffer.from(JSON.stringify(project, null, 2) + '\n', 'utf8');
  if (json.length > maxJsonBytes) throw new Error('Dane projektu przekraczają limit 256 KiB.');
  await checkMachining(normalized);
  const archive = zipSync({ [projectEntry]: json, ...assets });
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
