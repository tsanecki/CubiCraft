// Cabinet-library paths are logical labels, never filesystem paths.
export const defaultCabinetCategories = Object.freeze([
  'Kuchnia', 'Salon', 'Sypialnia', 'Łazienka', 'Przedpokój', 'Inne'
].map(name => Object.freeze([name])));
export const cabinetPathKey = path => JSON.stringify(path);
export const cabinetPathLabel = path => ['Szafki', ...path].join(' / ');
export const validCabinetName = name => typeof name === 'string' && name.trim().length > 0
  && name.length <= 255 && !/[\x00-\x1f\x7f]/.test(name);
export const validCategoryName = name => validCabinetName(name) && name.length <= 80
  && name === name.trim() && !/[\\/]/.test(name) && name !== '.' && name !== '..';
export const validCabinetPath = path => Array.isArray(path) && path.length <= 32
  && Array.from(path).every(validCategoryName);
export const cabinetLibraryId = /^[a-f0-9]{32}$/;
export const cabinetDescriptionLimit = 4000;
export const cabinetThumbnailSize = Object.freeze({width:192,height:144});
// Multiline plain text, not markup. Old v1 entries have no description.
export const validCabinetDescription = value => typeof value === 'string'
  && value.length <= cabinetDescriptionLimit && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value);
export const pathExists = (paths, path) => validCabinetPath(path)
  && paths.some(value => cabinetPathKey(value) === cabinetPathKey(path));
export function addCabinetCategory(paths, parent, name) {
  if (!validCabinetPath(parent) || (parent.length && !pathExists(paths, parent))
    || !validCategoryName(name)) throw new Error('Nieprawidłowa podkategoria szafek.');
  const path = [...parent, name];
  if (!validCabinetPath(path)) throw new Error('Maksymalna głębokość podkategorii: 32.');
  if (paths.some(p => p.length === path.length && cabinetPathKey(p.slice(0,-1)) === cabinetPathKey(parent)
    && p.at(-1).toLocaleLowerCase('pl') === name.toLocaleLowerCase('pl'))) {
    throw new Error('Taka podkategoria już istnieje.');
  }
  return [...paths, path];
}
// A folder may be removed only if its entire subtree contains no cabinets.
export function cabinetCategoryRemovalError(index, path) {
  if (!validCabinetPath(path) || !path.length || !pathExists(index.categories,path))
    return 'Nieprawidłowa lub nieistniejąca podkategoria szafek.';
  if (index.entries.some(entry => cabinetPathKey(entry.path.slice(0,path.length)) === cabinetPathKey(path)))
    return 'Nie można usunąć podkategorii zawierającej szafki, również w folderach podrzędnych.';
  return '';
}
export function removeCabinetCategory(index, path) {
  const error=cabinetCategoryRemovalError(index,path);
  if(error) throw new Error(error);
  const key=cabinetPathKey(path);
  return index.categories.filter(p=>cabinetPathKey(p.slice(0,path.length))!==key);
}
export function validCabinetLibraryEntry(entry, paths) {
  return !!entry && typeof entry.id === 'string' && cabinetLibraryId.test(entry.id)
    && validCabinetName(entry.name) && entry.path?.length > 0 && pathExists(paths, entry.path)
    && (!Object.hasOwn(entry,'description') || validCabinetDescription(entry.description))
    && Array.isArray(entry.dimensions) && entry.dimensions.length === 3
    && entry.dimensions.every(n => Number.isFinite(n) && n > 0);
}
export function cabinetLibraryRecord(record, name) {
  if (record?.type !== 'cabinet' || !validCabinetName(name)) throw new Error('Nieprawidłowa szafka.');
  return { ...record, displayName: name.trim(), position: {x:0,y:0,z:0}, rotation:{x:0,y:0,z:0,w:1},
    hiddenParts: (record.hiddenParts ?? []).filter(key => key !== 'root') };
}

// A board can be an unkeyed mesh below a keyed body/crown group. Remove
// assignments from every such ancestor, not just from the board mesh itself.
// Preserve effective finishes on independent non-board branches by re-homing
// inherited assignments where needed. Never alter the original scene graph.
export function cabinetMaterialsWithoutBoards(root) {
  const blocked = new Set();
  function scan(node) {
    let board = Boolean(node.userData?.board);
    for (const child of node.children ?? []) if (scan(child)) board = true;
    if (board) blocked.add(node);
    return board;
  }
  scan(root);
  const result = [];
  function visit(node, inherited, retained) {
    if (node.userData?.board) return;
    const effective = node.userData?.materialId || inherited;
    const key = node.userData?.sceneNode?.key;
    if (!blocked.has(node) && key && effective && effective !== retained) {
      result.push([key, effective]);
      retained = effective;
    }
    for (const child of node.children ?? []) visit(child, effective, retained);
  }
  visit(root, undefined, undefined);
  return Object.fromEntries(result);
}
