import { coffeeMachineModels } from './coffee-machine-models.mjs';
import { catalogFridgeModels } from './catalog-fridge-models.mjs';
import { applianceModels } from './built-in-appliance-models.mjs';
import { liebherrModels } from './liebherr-fridge-models.mjs';
// Presentation taxonomy. Legacy category values remain valid in .cubo files.
export const objectTree = {
  'Duże AGD': { fridges: 'Lodówki i zamrażarki', ovens: 'Piekarniki', inductionHobs: 'Płyty indukcyjne', microwaves: 'Kuchenki mikrofalowe do zabudowy', largeAppliances: 'Pozostałe duże AGD' },
  'Małe AGD': { coffeeMachines: 'Ekspresy do kawy', microwaveStandalone: 'Kuchenki mikrofalowe', smallAppliances: 'Pozostałe małe AGD' },
  'Wyposażenie kuchni': { sinks: 'Zlewy' },
  'Wyposażenie meblowe': { cornerSystems: 'Systemy narożne' },
  'Wyposażenie łazienki': { basins: 'Umywalki', toilets: 'Toalety WC' },
  'Hydraulika': { valves: 'Zawory', pipes: 'Rury', drains: 'Odpływy', plumbing: 'Pozostała hydraulika' }
};
const paths = new Map(Object.entries(objectTree).flatMap(([category, children]) =>
  Object.entries(children).map(([id, subcategory]) => [id, { category, subcategory }])));
export const validObjectSubcategory = id => typeof id === 'string' && paths.has(id);
export function objectSubcategory(entry) {
  if (validObjectSubcategory(entry.subcategory)) return entry.subcategory;
  const { id, category } = entry;
  if (Object.hasOwn(coffeeMachineModels, id)) return 'coffeeMachines';
  if (Object.hasOwn(applianceModels, id)) return applianceModels[id].kind === 'oven' ? 'ovens' : 'microwaves';
  if (Object.hasOwn(catalogFridgeModels, id) || Object.hasOwn(liebherrModels, id)) return 'fridges';
  if (category === 'largeAppliances') {
    if (id === 'fridge' || /^(samsung-(rb|brb|rr|rz|rs|rf|rm)|liebherr-)/.test(id)) return 'fridges';
    if (id === 'oven' || /^(samsung-nv|whirlpool-akz|bosch-hb|electrolux-eo)/.test(id)) return 'ovens';
  }
  if (category === 'smallAppliances') {
    if (id === 'microwave') return 'microwaveStandalone';
    // Unknown imported items keep their original category until classified by the user.
  }
  if (category === 'plumbing') {
    if (id === 'valve' || id.startsWith('grohe-')) return 'valves';
    if (id === 'pipe') return 'pipes';
    if (id === 'drain') return 'drains';
  }
  return validObjectSubcategory(category) ? category : 'largeAppliances';
}
const normalize = value => String(value ?? '').toLocaleLowerCase('pl').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ł', 'l');
export function objectPath(entry) {
  const sub = objectSubcategory(entry);
  const brand = entry.manufacturer?.trim() || 'Bez producenta';
  return { ...paths.get(sub), sub, brand, brandKey: normalize(brand) };
}
export function groupObjectLibrary(records, query = '') {
  const words = normalize(query.trim()).split(/\s+/);
  const groups = new Map();
  for (const entry of records) {
    const path = objectPath(entry);
    const haystack = normalize([entry.name, entry.id, path.category, path.subcategory, path.brand, entry.builtIn ? 'do zabudowy' : ''].join(' '));
    if (!words.every(word => haystack.includes(word))) continue;
    if (!groups.has(path.category)) groups.set(path.category, new Map());
    const subs = groups.get(path.category);
    if (!subs.has(path.sub)) subs.set(path.sub, new Map());
    const brands = subs.get(path.sub);
    if (!brands.has(path.brandKey)) brands.set(path.brandKey, { label: path.brand, entries: [] });
    brands.get(path.brandKey).entries.push(entry);
  }
  return Object.entries(objectTree).flatMap(([category, children]) => {
    const subs = groups.get(category);
    if (!subs) return [];
    return [{ label: category, key: JSON.stringify([category]), children: Object.entries(children).flatMap(([sub, label]) => {
      const brands = subs.get(sub);
      if (!brands) return [];
      return [{ label, key: JSON.stringify([category, sub]), children: [...brands.entries()]
        .sort((a,b) => a[1].label.localeCompare(b[1].label, 'pl')).map(([brand, group]) => ({
          label: group.label, key: JSON.stringify([category, sub, brand]), entries: group.entries.sort((a,b) => a.name.localeCompare(b.name, 'pl', { numeric: true }))
        })) }];
    }) }];
  });
}
export function populateObjectSubcategories(select) {
  for (const [category, children] of Object.entries(objectTree)) {
    const group = document.createElement('optgroup');
    group.label = category;
    for (const [id, label] of Object.entries(children)) group.append(new Option(label, id));
    select.append(group);
  }
}
