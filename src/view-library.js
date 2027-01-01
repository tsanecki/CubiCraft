import * as THREE from 'three';
import { materialOpacity, materialOptics, resolvedTextureScale, textureFallback, wallMaterial } from './material-data.mjs';

const slots = {
  body: ['Korpusy', 'boards-h1180'], front: ['Fronty', 'boards-u702'],
  worktop: ['Blaty', 'worktops-f186'], wall: ['Ściany', ''], floor: ['Podłoga', '']
};
const key = 'cubicraft.view-finishes.v1';
const records = new Map();
const current = new Map();
let request, selected = {};
const changed = () => window.dispatchEvent(new Event('cubi-finishes'));

let assignedIds = new Set();

export function retainFinishes(ids) {
  assignedIds = ids;
  const keep = new Set([...assignedIds, ...Object.values(selected)]);
  for (const [id, entry] of current) {
    if (!keep.has(id) || records.get(id) !== entry.record) {
      entry.map?.dispose();
      current.delete(id);
    }
  }
}

export function libraryRecord(id) {
  if (id && !records.size) request?.(id, false);
  return records.get(id);
}

export function viewFinish(slot, assigned, textured = true) {
  const id = assigned || selected[slot];
  if (!id) return null;
  request?.(id, textured);
  const entry = current.get(id);
  return textured ? entry : entry?.solid;
}

export function previewFinish(record, image) {
  const color = new THREE.Color(record.color);
  const opacity = materialOpacity(record.transparency);
  const optics = Object.fromEntries(Object.keys(materialOptics)
    .filter(name => record[name] !== undefined).map(name => [name, record[name]]));
  const spec = record.texture;
  if (!image || !spec) {
    const fallback = textureFallback(spec);
    if (fallback) color.multiply(new THREE.Color(fallback));
    return { color, opacity, map: null, ...optics };
  }
  const scale = resolvedTextureScale(spec, image.naturalWidth, image.naturalHeight);
  const ratio = 2048 / Math.max(image.naturalWidth, image.naturalHeight);
  let source = image;
  if (ratio < 1) {
    source = document.createElement('canvas');
    source.width = Math.max(1, Math.round(image.naturalWidth * ratio));
    source.height = Math.max(1, Math.round(image.naturalHeight * ratio));
    source.getContext('2d').drawImage(image, 0, 0, source.width, source.height);
  }
  const map = new THREE.Texture(source);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  // Geometry UVs are in centimetres, library periods are in millimetres.
  map.repeat.set(10 / scale.widthMm, 10 / scale.heightMm);
  map.needsUpdate = true;
  return { color, opacity, map, ...optics };
}

export function setupViewLibrary(container, loadLibrary, imageFor) {
  selected = Object.fromEntries(Object.entries(slots).map(([id, [, value]]) => [id, value]));
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    for (const id of Object.keys(slots)) if (typeof saved?.[id] === 'string') selected[id] = saved[id];
  } catch { /* Local storage may be disabled. */ }
  const inputs = new Map();
  request = (id, textured) => {
    if (!records.size) { loadLibrary(); return; }
    const record = records.get(id);
    if (!record) return;
    if (!current.has(id)) {
      const solid = previewFinish(record, null);
      current.set(id, { record, solid, ...solid });
    }
    const entry = current.get(id);
    if (textured && record.texture && !entry.requested) {
      entry.requested = true;
      imageFor(record.texture).then(image => {
        if (current.get(id) !== entry) return;
        Object.assign(entry, previewFinish(record, image));
        changed();
      }).catch(() => {
        if (current.get(id) !== entry) return;
        for (const select of inputs.values()) {
          if (select.value === id) select.title = 'Brak grafiki. Użyto koloru materiału.';
        }
      });
    }
  };
  for (const [id, [name]] of Object.entries(slots)) {
    const label = document.createElement('label');
    const select = document.createElement('select');
    inputs.set(id, select);
    select.disabled = true;
    select.onchange = () => {
      selected[id] = select.value;
      retainFinishes(assignedIds);
      select.title = select.selectedOptions[0].text;
      try { localStorage.setItem(key, JSON.stringify(selected)); } catch { /* Session only. */ }
      changed();
    };
    label.append(name, select);
    container.append(label);
  }
  return items => {
    records.clear();
    for (const item of items) records.set(item.id, item);
    retainFinishes(assignedIds);
    for (const [id, select] of inputs) {
      const compatible = items.filter(item => item.id === selected[id]
        || (id === 'wall' ? wallMaterial(item.category) : item.category !== 'walls'));
      select.replaceChildren(new Option('Kolor obiektu', ''), ...compatible.map(item => new Option(item.name, item.id)));
      select.value = compatible.some(item => item.id === selected[id]) ? selected[id] : '';
      select.title = select.selectedOptions[0].text;
      select.disabled = false;
    }
    window.dispatchEvent(new Event('cubi-records'));
    changed();
  };
}
