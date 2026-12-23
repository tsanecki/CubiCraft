// All physical texture sizes are in millimetres. Transparency is a percentage.
export const materialGroups = Object.freeze({ boards: 'Materiały płyt', worktops: 'Materiały blatów',
  walls: 'Materiały ścian', solid: 'Kolory jednolite', other: 'Inne' });
export const maxImageBytes = 8 * 1024 * 1024;
export const maxImageDimension = 8192;
export const maxImagePixels = 32 * 1024 * 1024;
export const maxMaterialRecords = 500;
export const maxLibraryBytes = 128 * 1024 * 1024;
export const maxRecordBytes = Math.ceil(maxImageBytes * 4 / 3) + 8192;
export const materialIdPattern = /^[a-z0-9][a-z0-9-]{0,79}$/;
const hex = /^#[0-9a-f]{6}$/i;
const asset = (code, imagePath, color) => Object.freeze({
  url: `https://cdn.egger.com/img/pim/${imagePath}/original.png`,
  page: `https://www.egger.com/pl/meble-i-aranzacja-wnetrz/dekory/${code}?country=PL`,
  fallback: color
});
// Verified manufacturer scan URLs. No scan is distributed in this patch.
export const catalogAssets = Object.freeze({
  h1180: asset('H1180_37', '8854365503518/8854523150366', '#b69b76'),
  h1145: asset('H1145_10', '8854363537438/8854522462238', '#c4aa8d'),
  h3133: asset('H3133_12', '8854397452318/8854536978462', '#86715e'),
  u702: asset('U702_9', '8854449356830/8854449389598', '#d6c9ba'),
  w980: asset('W980_7', '8854566371358/8854566404126', '#f7f5e9'),
  u999: asset('U999_7', '8854562930718/8854562963486', '#171717'),
  f186: asset('F186_9', '8854324805662/8854505521182', '#a8a6a1'),
  f243: asset('F243_76', '8854512009246/8854512042014', '#b7b3af'),
  f206: asset('F206_9', '8854326771742/8854506012702', '#3c3a39')
});
export const wallTextures = Object.freeze({
  plaster: { name: 'Tynk wapienny', fileName: 'plaster.jpg', widthMm: 500, heightMm: 500, fallback: '#e8e2d5' },
  concrete: { name: 'Beton architektoniczny', fileName: 'concrete.jpg', widthMm: 1000, heightMm: 1000, fallback: '#a6a5a1' },
  brick: { name: 'Cegła licowa', fileName: 'brick.jpg', widthMm: 500, heightMm: 390, fallback: '#a4573f' },
  tiles: { name: 'Białe płytki cegiełki', fileName: 'tiles.jpg', widthMm: 600, heightMm: 600, fallback: '#efede4' }
});

export function textureFallback(texture) {
  if (texture?.source === 'egger') return catalogAssets[texture.catalogId]?.fallback;
  if (texture?.source === 'builtin') return wallTextures[texture.textureId]?.fallback;
}

export const wallMaterial = category => category === 'walls' || category === 'solid';

const catalog = (category, catalogId, name) => ({ id: `${category}-${catalogId}`, name: `EGGER ${name}`, category,
  color: '#ffffff', transparency: 0, texture: { source: 'egger', catalogId, widthMm: null, heightMm: null } });
const solid = (id, name, color, transparency = 0, category = 'solid') => ({ id, name, category, color, transparency, texture: null });
export function defaultMaterials() {
  return [
    catalog('boards', 'h1180', 'H1180 ST37 – Dąb Halifax naturalny'),
    catalog('boards', 'h1145', 'H1145 ST10 – Dąb Bardolino naturalny'),
    catalog('boards', 'h3133', 'H3133 ST12 – Dąb Davos truflowy'),
    catalog('boards', 'u702', 'U702 ST9 – Kaszmir'),
    catalog('boards', 'w980', 'W980 ST7 – Biały platynowy'),
    catalog('boards', 'u999', 'U999 ST7 – Czarny'),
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
    solid('other-steel','Metal – stal','#a5abb2',0,'other'),
    solid('other-aluminium','Metal – aluminium','#c6cbd0',0,'other'),
    solid('other-brass','Metal – mosiądz','#c3a267',0,'other'),
    solid('other-glass','Szkło bezbarwne','#e2f5f7',85,'other'),
    solid('other-smoked-glass','Szkło dymione','#565c65',55,'other'),
    solid('other-mirror','Lustro (podgląd koloru)','#c7d0d9',0,'other')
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
  if (!exact(record,['id','name','category','color','transparency','texture'])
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
    && typeof t.textureId === 'string' && Object.hasOwn(wallTextures,t.textureId) && scale;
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
  return Object.entries(materialGroups).map(([id,label])=>({ id,label, items: records.filter(record=>{
    const hay = normalized(`${record.name} ${label} ${record.texture?.catalogId ?? ''}`);
    return record.category===id && terms.every(term=>hay.includes(term));
  }).sort((a,b)=>a.name.localeCompare(b.name,'pl',{numeric:true})) })).filter(group=>group.items.length);
}
