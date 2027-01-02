import { coffeeMachineModels } from './coffee-machine-models.mjs';
import { cornerSystemCatalog, cornerSystemModel } from './corner-system-catalog.mjs';
import { catalogFridgeModels } from './catalog-fridge-models.mjs';
import { validObjectSubcategory } from './object-library-tree.mjs';
import { inductionHobModels } from './induction-hob-models.mjs';
import { liebherrModels } from './liebherr-fridge-models.mjs';
import { applianceModels } from './built-in-appliance-models.mjs';
import { externalAssetId, externalMeshFloats, meshChannels, validateExternalMesh } from './external-mesh-data.mjs';
import { fixedLength } from './length-units.mjs';
import { minExternalObjectSize, scenePositionLimit, validObjectDisplayName } from './scene-object-data.mjs';

export const objectCategories = Object.freeze({
  sinks: 'Zlewy', basins: 'Umywalki', largeAppliances: 'Duże AGD',
  smallAppliances: 'Małe AGD', plumbing: 'Hydraulika',
  toilets: 'Toalety WC', inductionHobs: 'Płyty indukcyjne',
  cornerSystems: 'Systemy narożne'
});

export const objectLibraryPresets = Object.freeze({
  ...Object.fromEntries(Object.values(cornerSystemCatalog).map(model => [model.id, [model.manufacturer + ' ' + model.name, 'cornerSystems']])),
  ...Object.fromEntries(Object.entries(coffeeMachineModels).map(([id, model]) => [id, [model.manufacturer + ' ' + model.name, 'smallAppliances']])),
  ...Object.fromEntries(Object.entries(catalogFridgeModels).map(([id, model]) => [id, [model.manufacturer + ' ' + model.name, 'largeAppliances']])),
  ...Object.fromEntries(Object.entries(inductionHobModels).map(([id, model]) => [id, [model.manufacturer + ' ' + model.name, 'inductionHobs']])),
  ...Object.fromEntries(Object.entries(liebherrModels).map(([id, model]) => [id, ['Liebherr ' + model.name, 'largeAppliances']])),
  ...Object.fromEntries(Object.entries(applianceModels).map(([id, model]) => [id, [model.manufacturer + ' ' + model.name, model.kind === 'oven' ? 'largeAppliances' : 'smallAppliances']])),
  sink: ['Zlew jednokomorowy', 'sinks'],
  'franke-bfg-611-62': ['Franke Basis BFG 611-62', 'sinks'],
  'franke-bfg-611-97': ['Franke Basis BFG 611-97', 'sinks'],
  'franke-bfg-651-78': ['Franke Basis BFG 651-78', 'sinks'],
  'franke-ubg-610-50': ['Franke Urban UBG 610-50', 'sinks'],
  'franke-kng-pro-110-52': ['Franke Kanon KNG PRO 110-52', 'sinks'],
  'franke-bxx-pro-210-50-tl': ['Franke Box Pro BXX PRO 210-50 TL', 'sinks'],
  'franke-mrg-620-35-35': ['Franke Maris MRG 620-35-35', 'sinks'],
  'franke-rog-611-62': ['Franke Ronda ROG 611-62', 'sinks'],
  'franke-sid-610-49': ['Franke Sirius SID 610-49', 'sinks'],
  'franke-azg-611-86': ['Franke Antea AZG 611-86', 'sinks'],
  basin: ['Umywalka owalna', 'basins'],
  'roca-a32768j000': ['Roca Ona Round 37 · nablatowa (A32768J000)', 'basins'],
  'roca-a327691000': ['Roca Tura 45 · nablatowa (A327691000)', 'basins'],
  'roca-a3270y2000': ['Roca Gap prostokątna 60 · nablatowa (A3270Y2000)', 'basins'],
  'roca-a3270y1000': ['Roca Gap owalna 55 · nablatowa (A3270Y1000)', 'basins'],
  'roca-a3270y0000': ['Roca Gap owalna 55 z otworem · nablatowa (A3270Y0000)', 'basins'],
  'roca-a327502000': ['Roca Inspira Soft 37 · nablatowa (A327502000)', 'basins'],
  'roca-a327523000': ['Roca Inspira Round 37 · nablatowa (A327523000)', 'basins'],
  'roca-a327532000': ['Roca Inspira Square 37 · nablatowa (A327532000)', 'basins'],
  'roca-a327a15000': ['Roca Ohtake 38 · nablatowa (A327A15000)', 'basins'],
  'roca-a327a1p000': ['Roca Ohtake 62,5 · nablatowa (A327A1P000)', 'basins'],
  'roca-a32768m000': ['Roca Ona 60 · wpuszczana (A32768M000)', 'basins'],
  'roca-a32768l000': ['Roca Ona 50 z otworem · wpuszczana (A32768L000)', 'basins'],
  'roca-a3270y8000': ['Roca Gap prostokątna 60 · wpuszczana (A3270Y8000)', 'basins'],
  'roca-a3270ya000': ['Roca Gap prostokątna 60 z otworem · wpuszczana (A3270YA000)', 'basins'],
  'roca-a3270y5000': ['Roca Gap owalna 55 · wpuszczana (A3270Y5000)', 'basins'],
  'roca-a3270y4000': ['Roca Gap okrągła 40 z otworem · wpuszczana (A3270Y4000)', 'basins'],
  'roca-a3270yc000': ['Roca Gap owalna 55 · podblatowa (A3270YC000)', 'basins'],
  'roca-a3270yf000': ['Roca Gap prostokątna 55 · podblatowa (A3270YF000)', 'basins'],
  'roca-a3270ye000': ['Roca Gap prostokątna 40 · podblatowa (A3270YE000)', 'basins'],
  'roca-a3270yb000': ['Roca Gap okrągła 35 · podblatowa (A3270YB000)', 'basins'],
  oven: ['Piekarnik do zabudowy', 'largeAppliances'],
  fridge: ['Lodówka z zamrażarką', 'largeAppliances'],
  'samsung-rb38c7b6ab1': ['Samsung RB38C7B6AB1', 'largeAppliances'],
  'samsung-rb38c7b5c22': ['Samsung RB38C7B5C22', 'largeAppliances'],
  'samsung-rb38c7b5c12': ['Samsung RB38C7B5C12', 'largeAppliances'],
  'samsung-rb38t607bs9': ['Samsung RB38T607BS9', 'largeAppliances'],
  'samsung-rb34c603cww': ['Samsung RB34C603CWW', 'largeAppliances'],
  'samsung-rb34c675ebn': ['Samsung RB34C675EBN', 'largeAppliances'],
  'samsung-brb38g705dww': ['Samsung BRB38G705DWW', 'largeAppliances'],
  'samsung-brb80f30adf0': ['Samsung BRB80F30ADF0', 'largeAppliances'],
  'samsung-brb80f26acs0': ['Samsung BRB80F26ACS0', 'largeAppliances'],
  'samsung-rr39c7bj5s9': ['Samsung RR39C7BJ5S9', 'largeAppliances'],
  'samsung-rz32c7bbes9': ['Samsung RZ32C7BBES9', 'largeAppliances'],
  'samsung-rs65r54422c': ['Samsung RS65R54422C', 'largeAppliances'],
  'samsung-rs90f66bef': ['Samsung RS90F66BEF', 'largeAppliances'],
  'samsung-rf65dg9h0eb1': ['Samsung RF65DG9H0EB1', 'largeAppliances'],
  'samsung-rm90f67cec': ['Samsung RM90F67CEC', 'largeAppliances'],
  'samsung-rf24bb620eb1': ['Samsung RF24BB620EB1', 'largeAppliances'],
  'samsung-rf65db960e22': ['Samsung RF65DB960E22', 'largeAppliances'],
  'samsung-rm70f63ner': ['Samsung RM70F63NER', 'largeAppliances'],
  'samsung-rf50c530eb1': ['Samsung RF50C530EB1', 'largeAppliances'],
  'samsung-rf48a400eb4': ['Samsung RF48A400EB4', 'largeAppliances'],
  microwave: ['Kuchenka mikrofalowa', 'smallAppliances'],
  drain: ['Odpływ Ø40', 'plumbing'],
  valve: ['Zawór wody', 'plumbing'],
  'grohe-22032000': ['Zawór kątowy GROHE 22032000 · chrom ½″ × ½″', 'plumbing', 'other-chrome'],
  pipe: ['Rura PVC Ø50 × 250 mm', 'plumbing'],
  'sapho-pc103wr': ['SAPHO BELLO PC103WR', 'toilets'],
  'kerra-kasos': ['Kerra KASOS', 'toilets']
});
export const objectThumbnailSize = Object.freeze({ width: 192, height: 144 });

const builtInPresets = new Set(['oven', 'samsung-brb38g705dww',
  'samsung-brb80f30adf0', 'samsung-brb80f26acs0']);

export function defaultObjectMetadata(id, name) {
  const corner = cornerSystemModel(id);
  if (corner) return { name: corner.name, manufacturer: corner.manufacturer, builtIn: true };
  if (Object.hasOwn(coffeeMachineModels, id)) {
    const { name, manufacturer } = coffeeMachineModels[id];
    return { name, manufacturer, builtIn: false };
  }
  if (Object.hasOwn(catalogFridgeModels, id)) {
    const { name, manufacturer, builtIn } = catalogFridgeModels[id];
    return { name, manufacturer, builtIn };
  }
  const manufacturer = ['Franke', 'Roca', 'Samsung', 'GROHE', 'SAPHO', 'Kerra', 'Whirlpool', 'Bosch', 'Electrolux', 'Liebherr', 'Amica']
    .find(brand => name.toLowerCase().includes(brand.toLowerCase())) ?? '';
  return { name: manufacturer && name.startsWith(manufacturer + ' ')
    ? name.slice(manufacturer.length + 1) : name,
    manufacturer, builtIn: builtInPresets.has(id) || Object.hasOwn(applianceModels, id) || liebherrModels[id]?.builtIn === true };
}

export function validObjectMetadata(value) {
  return Boolean(value && validObjectDisplayName(value.name)
    && typeof value.manufacturer === 'string' && value.manufacturer.length <= 255
    && !/[\x00-\x1f\x7f]/.test(value.manufacturer)
    && typeof value.builtIn === 'boolean'
    && (!Object.hasOwn(value, 'subcategory') || validObjectSubcategory(value.subcategory)));
}

export function validLibraryObject({ name, category, size } = {}) {
  return validObjectDisplayName(name) && typeof category === 'string' && (Object.hasOwn(objectCategories, category) || validObjectSubcategory(category))
    && Number.isFinite(size) && size >= minExternalObjectSize && size <= scenePositionLimit;
}

export function validLibraryEntry(entry) {
  return Boolean(entry && typeof entry.id === 'string' && externalAssetId.test(entry.id)
    && validLibraryObject(entry) && Array.isArray(entry.dimensions) && entry.dimensions.length === 3
    && entry.dimensions.every(value => Number.isFinite(value) && value >= 0 && value <= entry.size));
}

export function libraryDimensions(bytes, size) {
  validateExternalMesh(bytes);
  const floats = externalMeshFloats(bytes);
  const maximums = [-Infinity, -Infinity, -Infinity], minimums = [Infinity, Infinity, Infinity];
  for (let i = 0, count = floats.length / meshChannels; i < count; i++) {
    const axis = i % 3;
    maximums[axis] = Math.max(maximums[axis], floats[i]);
    minimums[axis] = Math.min(minimums[axis], floats[i]);
  }
  return maximums.map((value, axis) => fixedLength((value - minimums[axis]) * size));
}
