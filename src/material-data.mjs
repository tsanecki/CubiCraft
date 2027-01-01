import { ralColors, ncsColors } from './standard-colors.mjs';

// All physical texture sizes are in millimetres. Transparency is a percentage.
export const materialGroups = Object.freeze({ laminated: 'Płyty laminowane', acrylic: 'Płyty akrylowe', worktops: 'Materiały blatów', wood: 'Płyty drewniane',
  walls: 'Materiały ścian', solid: 'Kolory jednolite', ral: 'Kolory RAL', ncs: 'Kolory NCS', other: 'Inne' });
export const maxImageBytes = 8 * 1024 * 1024;
export const maxImageDimension = 8192;
export const maxImagePixels = 32 * 1024 * 1024;
export const maxMaterialRecords = 500;
export const maxLibraryBytes = 128 * 1024 * 1024;
export const maxRecordBytes = Math.ceil(maxImageBytes * 4 / 3) + 8192;
export const materialIdPattern = /^[a-z0-9][a-z0-9-]{0,79}$/;
export const materialOptics = Object.freeze({
  roughness: [0, 1],
  metalness: [0, 1],
  specularIntensity: [0, 1],
  transmission: [0, 1],
  ior: [1, 2.3]
});
const hex = /^#[0-9a-f]{6}$/i;
const asset = (code, imagePath, color, file = 'original.png') => Object.freeze({
  url: `https://cdn.egger.com/img/pim/${imagePath}/${file}`,
  page: `https://www.egger.com/pl/meble-i-aranzacja-wnetrz/dekory/${code}?country=PL`,
  fallback: color
});
// Decor code, Polish name, EGGER scan path, average color of the full scan.
const additionalEggerBoards = [
  ['W960_7', 'Biały klasyczny', '8854565912606/8854565945374', '#f5f4ef'],
  ['W1000_9', 'Biały premium', '8854478520350/8854478553118', '#fbfcf4'],
  ['W1100_9', 'Biały alpejski', '8854481928222/8854481960990', '#fefff9'],
  ['W1200_9', 'Biały porcelanowy', '8854485073950/8854565027870', '#f7f1e5'],
  ['U104_9', 'Alabaster', '8854424191006/8854424223774', '#fff9e3'],
  ['U201_9', 'Szary krzemowy', '8854429302814/8854429335582', '#b7ae9f'],
  ['U705_9', 'Szary Angora', '8854451716126/8854556639262', '#e3ddd1'],
  ['U708_9', 'Szary jasny', '8854452502558/8854557032478', '#d3cec8'],
  ['U732_9', 'Szary przykurzony', '8854457614366/8854457647134', '#848683'],
  ['U750_9', 'Szary Taupe', '8854460760094/8854558507038', '#d2c9ba'],
  ['U767_9', 'Szary kubanit', '8854462332958/8854559391774', '#897f75'],
  ['U604_9', 'Zieleń eukaliptusowa', '8854553427998/8854553460766', '#757f74'],
  ['U636_9', 'Zieleń Fjord', '8854446997534/8854554050590', '#909e9e'],
  ['U599_9', 'Niebieski indigo', '8854443065374/8854552936478', '#282e3a'],
  ['H1318_10', 'Dąb dziki naturalny', '8854374940702/8854527705118', '#c0986c'],
  ['H3157_12', 'Dąb Vicenza', '8854400598046/8854538453022', '#d2b389'],
  ['H3303_10', 'Dąb Hamilton naturalny', '8854408855582/8854540419102', '#c09f72'],
  ['H1714_19', 'Orzech Lincoln', '8854386737182/8854531801118', '#745035'],
  ['H3170_12', 'Dąb Kendal naturalny', '8854402170910/8854539239454', '#bda181'],
  ['H1385_40', 'Dąb Casella naturalny', '8854530424862/8854530457630', '#b78f68'],
  ['F416_10', 'Płótno beżowe', '8854334636062/8854514565150', '#d1c3aa']
];

const eggerId = code => code.split('_')[0].toLowerCase();
const eggerScanPreview = 'original.jpg?width=1024&srcext=png';

export const catalogAssets = Object.freeze({
  h1180: asset('H1180_37', '8854365503518/8854523150366', '#b69b76'),
  h1145: asset('H1145_10', '8854363537438/8854522462238', '#c4aa8d'),
  h3133: asset('H3133_12', '8854397452318/8854536978462', '#86715e'),
  u702: asset('U702_9', '8854449356830/8854449389598', '#d6c9ba'),
  w980: asset('W980_7', '8854566371358/8854566404126', '#f7f5e9'),
  u999: asset('U999_7', '8854562930718/8854562963486', '#171717'),
  f186: asset('F186_9', '8854324805662/8854505521182', '#a8a6a1'),
  f243: asset('F243_76', '8854512009246/8854512042014', '#b7b3af'),
  f206: asset('F206_9', '8854326771742/8854506012702', '#3c3a39'),
  ...Object.fromEntries(additionalEggerBoards.map(([code, , path, color]) =>
    [eggerId(code), asset(code, path, color, eggerScanPreview)]))
});
export { woodTextures } from './wood-materials.mjs';
import { woodTextures, woodMaterials } from './wood-materials.mjs';
export const wallTextures = Object.freeze({
  plaster: { name: 'Tynk wapienny', fileName: 'plaster.jpg', widthMm: 500, heightMm: 500, fallback: '#e8e2d5' },
  concrete: { name: 'Beton architektoniczny', fileName: 'concrete.jpg', widthMm: 1000, heightMm: 1000, fallback: '#a6a5a1' },
  brick: { name: 'Cegła licowa', fileName: 'brick.jpg', widthMm: 500, heightMm: 390, fallback: '#a4573f' },
  tiles: { name: 'Białe płytki cegiełki', fileName: 'tiles.jpg', widthMm: 600, heightMm: 600, fallback: '#efede4' }
});

export const builtinTextures = Object.freeze({ ...wallTextures, ...woodTextures });

export function textureFallback(texture) {
  if (texture?.source === 'egger') return catalogAssets[texture.catalogId]?.fallback;
  if (texture?.source === 'builtin') return builtinTextures[texture.textureId]?.fallback;
}

export const wallMaterial = category => ['walls', 'solid', 'ral', 'ncs'].includes(category);

const catalog = (category, catalogId, name) => ({ id: `${category === 'laminated' ? 'boards' : category}-${catalogId}`, name: `EGGER ${name}`, category,
  color: '#ffffff', transparency: 0, texture: { source: 'egger', catalogId, widthMm: null, heightMm: null } });
const solid = (id, name, color, transparency = 0, category = 'solid') => ({ id, name, category, color, transparency, texture: null });
// REHAU Polish RAUVISIO catalogue. RGB and roughness are visual approximations.
const nobleMattDecors = [
  ['2454L', 'High Low', '#f3f3ef'],
  ['2457L', 'Smoke Stack', '#888a86'],
  ['2459L', 'Gaslit Alley', '#515452'],
  ['2461L', 'After Dark', '#252526'],
  ['2453L', 'Casa Blanca', '#ece9e1'],
  ['2455L', 'Capital Starlit', '#e3dcd0'],
  ['2464L', 'Boxcar Blonde', '#c5baaa'],
  ['2740L', 'Nutmeg Brown', '#877667'],
  ['2463L', 'Maltese Mist', '#cfccc3'],
  ['2456L', 'Silver Lake', '#b6b7b3'],
  ['2458L', 'Trench Coat', '#77716a'],
  ['2736L', 'Pepper Grey', '#61605d'],
  ['3140L', 'Ground Chili', '#784a3e'],
  ['2742L', 'Curcuma Gold', '#ad823b'],
  ['3141L', 'Olive Detour', '#5f6248'],
  ['3145L', 'Midnight Dash', '#35404e'],
  ['2737L', 'Pink Salt', '#e3ccc7'],
  ['2741L', 'Vanilla Cream', '#e7d8bf'],
  ['2739L', 'Mint Cloud', '#a8b8a8'],
  ['2738L', 'Summer Breeze', '#a8bac2'],
  ['3614L', 'Silent Sage', '#b1b8a7']
];

const brilliantDecors = [
  // Name, preview RGB, high-gloss code, matt code (when available).
  ['Neve', '#f5f5f2', '1644L', '2262L'],
  ['Bianco', '#eceeed', '5000B', '1895L'],
  ['Meringa', '#ede5d7', '5026B', '1896L'],
  ['Nebbia', '#cbccca', '2411L', '2412L'],
  ['Cemento', '#a7a5a0', '1919L', '1920L'],
  ['Roccia', '#777774', '2101L', '2104L'],
  ['Grafite', '#46494b', '2100L', '2103L'],
  ['Moro', '#242426', '5112B', '1903L'],
  ['Magnolia', '#ebe0c9', '5335B', '1897L'],
  ['Cappuccino', '#b3a08d', '1917L', '1918L'],
  ['Cubanite metallic', '#837972', '5338B', '1898L'],
  ['Rame metallic', '#a76d56', '1678L', '1904L'],
  ['Gabbiano metallic', '#969fa5', '6339B', '1900L'],
  ['Bigio metallic', '#5f6266', '6340B', '1899L'],
  ['Titanio', '#65615c', '2102L', '2105L'],
  ['Luna', '#d2cbc0', '3228L']
];

function rehauBoard(code, name, color, roughness) {
  return { ...solid('boards-rehau-' + code.toLowerCase(), 'REHAU RAUVISIO ' + name, color, 0, 'acrylic'), roughness };
}

function rehauMaterials() {
  const nobleMatt = nobleMattDecors.map(([code, name, color]) =>
    rehauBoard(code, 'brilliant noble matt · ' + code + ' ' + name, color, 0.85));
  const brilliant = brilliantDecors.flatMap(([name, color, gloss, matt]) => {
    const prefix = 'brilliant · ';
    const boards = [rehauBoard(gloss, prefix + gloss + ' ' + name + ' · wysoki połysk', color, 0.13)];
    if (matt) boards.push(rehauBoard(matt, prefix + matt + ' ' + name + ' · mat', color, 0.65));
    return boards;
  });
  return [...nobleMatt, ...brilliant];
}

// Hubertus Design board palettes. RGB and roughness are visual approximations.
const hubertusGlossDecors = [
  ['11046', 'Biały zimny', '#f4f6f7'],
  ['1982', 'Biały', '#f5f3ed'],
  ['7496', 'Beż', '#e1d3bb'],
  ['85468', 'Jasny cappuccino', '#c4b8aa'],
  ['7498', 'Cappuccino', '#a88e7b'],
  ['5357', 'Gołębi', '#a4aaa2'],
  ['4670', 'Jasnoniebieski', '#a7bec9'],
  ['85384', 'Jasny szary', '#d2d1cd'],
  ['85383', 'Szary', '#9c9993'],
  ['85382', 'Ciemnoszary', '#4b4c4e'],
  ['8421', 'Czarny', '#19191a'],
  ['11036', 'Biała perła metalik', '#ecebe6'],
  ['7408/7499', 'Beż metalik', '#b6a58f'],
  ['4473/4562', 'Niebieski metalik', '#8ba3b1'],
  ['8636/85385', 'Szary srebrny metalik', '#a4a8aa'],
  ['8855/85387', 'Grafit metalik', '#5b5e61'],
  ['8378/8427', 'Czarny metalik', '#333436']
];

const hubertusMattDecors = [
  ['11082', 'Biały zimny', '#f5f6f5'],
  ['1982', 'Biały', '#f5f3ed'],
  ['7496', 'Beż', '#e1d3bb'],
  ['7498', 'Cappuccino', '#a88e7b'],
  ['5357', 'Gołębi', '#a4aaa2'],
  ['4670', 'Jasnoniebieski', '#a7bec9'],
  ['4702', 'Granat', '#303c56'],
  ['85468', 'Kaszmir', '#c9c4bb'],
  ['85383', 'Szary', '#9c9993'],
  ['85384', 'Popiel', '#d2d1cd'],
  ['85735', 'Granit', '#a4a5a2'],
  ['85728', 'Szary stalowy', '#777a7b'],
  ['85382', 'Ciemnoszary', '#4b4c4e'],
  ['8421', 'Czarny', '#19191a'],
  ['7408/7591', 'Beż metalik', '#b6a58f'],
  ['8855/85688', 'Grafit metalik', '#5b5e61'],
  ['85841/85848', 'Szary metalik', '#888a8c'],
  ['3493', 'Czerwony', '#814e48'],
  ['5406', 'Zielony', '#536457'],
  ['4775/4774', 'Blue metalik', '#536d82'],
  ['7649/7648', 'Złoty', '#b69a67']
];

function hubertusMaterials(decors, finish, collection, roughness) {
  return decors.map(([code, name, color]) => ({
    ...solid(`acrylic-hubertus-${finish}-${code.replace('/', '-')}`,
      `Hubertus Design ${collection} · ${code} ${name}`, color, 0, 'acrylic'),
    roughness
  }));
}

export function defaultMaterials() {
  return [
    catalog('laminated', 'h1180', 'H1180 ST37 – Dąb Halifax naturalny'),
    catalog('laminated', 'h1145', 'H1145 ST10 – Dąb Bardolino naturalny'),
    catalog('laminated', 'h3133', 'H3133 ST12 – Dąb Davos truflowy'),
    catalog('laminated', 'u702', 'U702 ST9 – Kaszmir'),
    catalog('laminated', 'w980', 'W980 ST7 – Biały platynowy'),
    catalog('laminated', 'u999', 'U999 ST7 – Czarny'),
    ...additionalEggerBoards.map(([code, name]) =>
      catalog('laminated', eggerId(code), code.replace('_', ' ST') + ' – ' + name)),
    ...rehauMaterials(),
    ...hubertusMaterials(hubertusGlossDecors, 'gloss', 'Super Połysk', 0.13),
    ...hubertusMaterials(hubertusMattDecors, 'matt', 'Super Mat', 0.85),
    ...woodMaterials(),
    solid('boards-hdf-3mm-white', 'HDF 3 mm – Biała', '#f7f7f4', 0, 'laminated'),
    solid('boards-hdf-3mm-black', 'HDF 3 mm – Czarna', '#181818', 0, 'laminated'),
    solid('boards-hdf-3mm-gray', 'HDF 3 mm – Szara', '#8e9092', 0, 'laminated'),
    solid('boards-hdf-3mm-raw', 'HDF 3 mm – Surowa', '#ad8962', 0, 'laminated'),
    catalog('worktops', 'h1180', 'H1180 ST37 – Dąb Halifax naturalny'),
    catalog('worktops', 'f186', 'F186 ST9 – Beton Chicago jasnoszary'),
    catalog('worktops', 'f243', 'F243 ST76 – Marmur Candela jasnoszary'),
    catalog('worktops', 'f206', 'F206 ST9 – Grigia Pietra czarna'),
    ...Object.entries(wallTextures).map(([textureId, { name, widthMm, heightMm }]) => ({
      ...solid('walls-' + textureId, name, '#ffffff', 0, 'walls'),
      texture: { source: 'builtin', textureId, widthMm, heightMm }
    })),
    ...[
      ['white','Biały','#ffffff'], ['ivory','Kość słoniowa','#f5efdf'], ['cream','Kremowy','#e9dfc7'],
      ['sand','Piaskowy','#d8c6a9'], ['beige','Beżowy','#c4ad90'], ['taupe','Taupe','#918577'],
      ['light-gray','Jasnoszary','#d0d2d3'], ['gray','Szary','#969ba0'], ['graphite','Grafitowy','#454950'],
      ['black','Czarny','#151515'], ['brown','Brązowy','#795542'], ['terracotta','Terakota','#b96b4e'],
      ['burgundy','Bordowy','#722c42'], ['red','Czerwony','#c53d3d'], ['coral','Koralowy','#ed8879'],
      ['orange','Pomarańczowy','#e68a32'], ['yellow','Żółty','#e9c752'], ['olive','Oliwkowy','#838448'],
      ['sage','Szałwiowy','#a4b09b'], ['green','Zielony','#356d4e'], ['mint','Miętowy','#8ed8c3'],
      ['turquoise','Turkusowy','#278f97'], ['sky','Błękitny','#8bb7dc'], ['navy','Granatowy','#273e67'],
      ['purple','Fioletowy','#8063a1'], ['pink','Różowy','#e6a8bc']
    ].map(([id,name,color]) => solid(`solid-${id}`,name,color)),
    ...Object.entries(ralColors).map(([code, color]) => solid('ral-' + code, 'RAL ' + code, color, 0, 'ral')),
    ...Object.entries(ncsColors).map(([code, color]) => solid('ncs-s-' + code.toLowerCase(), 'NCS S ' + code, color, 0, 'ncs')),
    { ...solid('other-steel','Metal – stal','#b6bac0',0,'other'), roughness: 0.3, metalness: 1 },
    { ...solid('other-aluminium','Metal – aluminium','#dfe1e3',0,'other'), roughness: 0.25, metalness: 1 },
    { ...solid('other-brass','Metal – mosiądz','#d4b273',0,'other'), roughness: 0.22, metalness: 1 },
    { ...solid('other-chrome','Metal – chrom','#d8dce2',0,'other'), roughness: 0.06, metalness: 1 },
    { ...solid('other-glass','Szkło bezbarwne','#f5faf8',85,'other'),
      roughness: 0.02, metalness: 0, specularIntensity: 1, transmission: 1, ior: 1.5 },
    { ...solid('other-smoked-glass','Szkło dymione','#ada9a4',55,'other'),
      roughness: 0.04, metalness: 0, specularIntensity: 1, transmission: 1, ior: 1.5 },
    { ...solid('other-mirror','Lustro','#f8f9fa',0,'other'), roughness: 0.01, metalness: 1 }
  ];
}
export function newMaterial(id) { return solid(id, 'Nowy materiał', '#ffffff'); }
export function validPixelSize(w,h) {
  return Number.isInteger(w) && Number.isInteger(h) && w > 0 && h > 0
    && w <= maxImageDimension && h <= maxImageDimension && w*h <= maxImagePixels;
}
export function defaultTextureScale(widthPx, heightPx) {
  if (!validPixelSize(widthPx, heightPx)) throw new Error('Nieprawidłowe wymiary grafiki.');
  if (widthPx === heightPx) return { widthMm: widthPx, heightMm: heightPx };
  const scale = 2800 / Math.max(widthPx,heightPx);
  return { widthMm: Math.round(widthPx*scale*1000)/1000, heightMm: Math.round(heightPx*scale*1000)/1000 };
}
const validMm = v => Number.isFinite(v) && v >= 0.001 && v <= 100000;
export function resolvedTextureScale(texture, widthPx, heightPx) {
  if (validMm(texture?.widthMm) && validMm(texture?.heightMm)) {
    return { widthMm: texture.widthMm, heightMm: texture.heightMm };
  }
  return defaultTextureScale(widthPx, heightPx);
}
export function textureRepeat(surfaceWidthMm, surfaceHeightMm, widthMm, heightMm) {
  if (![surfaceWidthMm,surfaceHeightMm,widthMm,heightMm].every(validMm)) throw new Error('Nieprawidłowa skala tekstury.');
  return { x: surfaceWidthMm/widthMm, y: surfaceHeightMm/heightMm };
}
export function materialOpacity(transparency) { return 1-Math.max(0,Math.min(100,Number(transparency)||0))/100; }
export function imageDataInfo(value) {
  if (typeof value !== 'string' || value.length > maxRecordBytes) return null;
  const match = /^data:(image\/(?:png|jpeg|webp));base64,/.exec(value);
  if (!match) return null;
  const payload = value.slice(match[0].length);
  if (!payload || payload.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(payload)) return null;
  const bytes = payload.length*3/4 - (payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0);
  return bytes > 0 && bytes <= maxImageBytes ? { mime: match[1], bytes, payload } : null;
}
const exact = (obj,keys) => obj && typeof obj === 'object' && !Array.isArray(obj)
  && Object.keys(obj).length === keys.length && keys.every(k=>Object.hasOwn(obj,k));
export function validMaterial(record) {
  const fields = ['id','name','category','color','transparency','texture'];
  for (const [name, [min, max]] of Object.entries(materialOptics)) {
    if (!record || !Object.hasOwn(record, name)) continue;
    const value = record[name];
    if (!Number.isFinite(value) || value < min || value > max) return false;
    fields.push(name);
  }
  if (!exact(record, fields)
    || typeof record.id !== 'string' || !materialIdPattern.test(record.id)
    || typeof record.name !== 'string' || !record.name.trim() || record.name.length > 160
    || typeof record.category !== 'string' || !Object.hasOwn(materialGroups,record.category) || typeof record.color !== 'string' || !hex.test(record.color)
    || !Number.isFinite(record.transparency) || record.transparency < 0 || record.transparency > 100) return false;
  const t = record.texture;
  if (t === null) return true;
  const scale = validMm(t?.widthMm) && validMm(t?.heightMm);
  if (t?.source === 'egger') return exact(t,['source','catalogId','widthMm','heightMm'])
    && typeof t.catalogId === 'string' && Object.hasOwn(catalogAssets,t.catalogId) && (scale || t.widthMm === null && t.heightMm === null);
  if (t?.source === 'builtin') return exact(t,['source','textureId','widthMm','heightMm'])
    && typeof t.textureId === 'string' && Object.hasOwn(builtinTextures,t.textureId) && scale;
  return exact(t,['source','fileName','dataUrl','pixelWidth','pixelHeight','widthMm','heightMm'])
    && t.source === 'file' && typeof t.fileName === 'string' && t.fileName.length > 0 && t.fileName.length <= 180
    && scale && validPixelSize(t.pixelWidth,t.pixelHeight) && Boolean(imageDataInfo(t.dataUrl));
}
export function mergeMaterials(overrides = []) {
  const records = new Map(defaultMaterials().map(m=>[m.id,m]));
  for (const record of overrides) {
    if (!validMaterial(record)) throw new Error('Nieprawidłowy materiał w bibliotece.');
    records.set(record.id,record);
  }
  return [...records.values()];
}
const normalized = text => String(text).toLocaleLowerCase('pl').normalize('NFD').replace(/\p{M}/gu,'').replaceAll('ł','l');
export function filterMaterials(records, query) {
  const terms = normalized(query).trim().split(/\s+/).filter(Boolean);
  const compactTerms = terms.map(term => term.replaceAll('-', ''));
  return Object.entries(materialGroups).map(([id,label])=>({ id,label, items: records.filter(record=>{
    if (record.category !== id) return false;
    const hay = normalized(`${record.name} ${label} ${record.texture?.catalogId ?? ''}`);
    const code = id === 'ral' || id === 'ncs' ? normalized(record.name).replace(/[\s-]/g, '') : '';
    return terms.every((term, index) => hay.includes(term)
      || Boolean(code && compactTerms[index] && code.includes(compactTerms[index])));
  }).sort((a,b)=>a.name.localeCompare(b.name,'pl',{numeric:true})) })).filter(group=>group.items.length);
}
