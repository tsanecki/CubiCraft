import { lengthUnit } from './display-units.js';
import { acceptsMaterial, inheritedMaterial, materialType } from './material-assignments.js';
import { libraryRecord, retainFinishes } from './view-library.js';
import { visibleInScene } from './scene-nodes.js';
import { dimensionDisplayLabel } from './dimension-data.mjs';

const svgNs = 'http://www.w3.org/2000/svg';

function icon(path) {
  const svg = document.createElementNS(svgNs, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS(svgNs, 'path');
  shape.setAttribute('d', path);
  svg.append(shape);
  return svg;
}

const eye = 'M2 12s3.7-6 10-6 10 6 10 6-3.7 6-10 6-10-6-10-6Z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z';
const eyeOff = 'M3 3l18 18 M10 6.2A12 12 0 0 1 12 6c6.3 0 10 6 10 6a16 16 0 0 1-3.3 3.4 M14.8 17.6a11 11 0 0 1-2.8.4c-6.3 0-10-6-10-6a16 16 0 0 1 4.1-4';

export const objectTreeKey = object => object.userData.treeKey ?? object.uuid;

export function setupObjectTree(container, { select, edit, toggle, assign, canEdit, contextActions }) {
  const expansion = new Map();
  const rows = new Map();
  let selected = new Set();
  let anchor, menuAnchor;
  const menu = document.createElement('div');
  menu.id = 'objectContextMenu';
  menu.className = 'object-context-menu';
  menu.hidden = true;
  menu.setAttribute('role', 'menu');
  document.body.append(menu);

  function closeMenu(restoreFocus = false) {
    if (!menuAnchor) return;
    const source = menuAnchor;
    menuAnchor = null;
    source.setAttribute('aria-expanded', 'false');
    menu.hidden = true;
    menu.replaceChildren();
    if (restoreFocus && source.isConnected) source.focus({ preventScroll: true });
  }

  function showMenu(object, name, x, y) {
    closeMenu();
    const actions = contextActions(object);
    if (!actions.length) return;
    anchor = menuAnchor = name;
    name.setAttribute('aria-expanded', 'true');
    menu.setAttribute('aria-label', name.textContent);
    for (const { label, shortcut, run } of actions) {
      const button = document.createElement('button');
      button.type = 'button';
      button.tabIndex = -1;
      button.setAttribute('role', 'menuitem');
      button.append(label);
      if (shortcut) {
        const key = document.createElement('kbd');
        key.textContent = shortcut;
        button.append(key);
      }
      button.onclick = () => { closeMenu(true); run(); };
      menu.append(button);
    }
    menu.hidden = false;
    const margin = 4;
    menu.style.left = `${Math.max(margin, Math.min(x, window.innerWidth - menu.offsetWidth - margin))}px`;
    menu.style.top = `${Math.max(margin, Math.min(y, window.innerHeight - menu.offsetHeight - margin))}px`;
    menu.firstElementChild.focus({ preventScroll: true });
  }

  menu.addEventListener('keydown', event => {
    const items = [...menu.children];
    const index = items.indexOf(document.activeElement);
    switch (event.key) {
      case 'ArrowDown': items[(index + 1) % items.length].focus(); break;
      case 'ArrowUp': items[(index + items.length - 1) % items.length].focus(); break;
      case 'Home': items[0].focus(); break;
      case 'End': items.at(-1).focus(); break;
      case 'Escape': closeMenu(true); break;
      default: return;
    }
    event.preventDefault();
    event.stopPropagation();
  });
  menu.addEventListener('focusout', event => { if (!menu.contains(event.relatedTarget)) closeMenu(); });
  document.addEventListener('pointerdown', event => { if (!menu.contains(event.target)) closeMenu(); }, true);
  window.addEventListener('scroll', event => { if (event.target !== menu) closeMenu(); }, true);
  window.addEventListener('resize', () => closeMenu());
  window.addEventListener('blur', () => closeMenu());

  function selectRow(object, event) {
    let range = [];
    if (event.shiftKey && anchor) {
      const visible = [...container.querySelectorAll('.object-tree-name')]
        .filter(button => !button.closest('[hidden]'));
      const first = visible.indexOf(anchor);
      const last = visible.indexOf(event.currentTarget);
      if (first >= 0 && last >= 0) {
        const byName = new Map([...rows.values()].map(row => [row.name, row.object]));
        range = visible.slice(Math.min(first, last), Math.max(first, last) + 1).map(button => byName.get(button));
        if (first > last) range.reverse();
      }
    }
    if (!range.length) anchor = event.currentTarget;
    select(object, { range, toggle: event.ctrlKey || event.metaKey, shift: event.shiftKey });
  }

  function refreshMaterials() {
    const ids = new Set();
    for (const { object, badge, clear } of rows.values()) {
      if (!badge) continue;
      const id = inheritedMaterial(object);
      badge.hidden = !id;
      clear.hidden = !object.userData.materialId;
      if (!id) continue;
      ids.add(id);
      const record = libraryRecord(id);
      const inherited = !object.userData.materialId;
      badge.textContent = (inherited ? '↳ ' : '') + (record?.name ?? 'Brak w bibliotece · ' + id);
      badge.title = (inherited ? 'Materiał odziedziczony · ' : '') + badge.textContent;
      badge.classList.toggle('is-inherited', inherited);
    }
    retainFinishes(ids);
  }
  window.addEventListener('cubi-records', refreshMaterials);

  function refreshVisibility() {
    for (const { object, visibility, label, name } of rows.values()) {
      name.setAttribute('aria-pressed', selected.has(object));
      if (!visibility) continue;
      const inherited = object.visible && !visibleInScene(object);
      visibility.classList.toggle('tree-inherited', inherited);
      visibility.setAttribute('aria-pressed', !object.visible);
      const description = (object.visible ? 'Ukryj ' : 'Pokaż ') + object.name;
      visibility.setAttribute('aria-label', description);
      visibility.title = inherited ? description + ' · ukryty obiekt nadrzędny' : description;
      visibility.firstChild.firstChild.setAttribute('d', object.visible ? eye : eyeOff);
      label.classList.toggle('tree-object-hidden', !visibleInScene(object));
    }
  }

  function buildNode(object, prefix, root = false) {
    const dimension = object.type === 'dimension';
    const key = dimension ? prefix : prefix + ':' + object.userData.sceneNode.key;
    const entry = document.createElement('li');
    const label = document.createElement('div');
    label.className = 'object-tree-row';
    const name = document.createElement('button');
    name.type = 'button';
    name.className = 'object-tree-name';
    name.setAttribute('aria-haspopup', 'menu');
    name.setAttribute('aria-expanded', 'false');
    name.textContent = dimension ? (object.angle ? 'Kąt · ' : 'Wymiar · ')
      + dimensionDisplayLabel(object, { ...object.style, unit: lengthUnit() }) : object.name;
    name.title = name.textContent + ' · Delete, aby usunąć';
    name.setAttribute('aria-keyshortcuts', 'Delete');
    name.addEventListener('click', event => selectRow(object, event));
    label.addEventListener('contextmenu', event => {
      event.preventDefault();
      showMenu(object, name, event.clientX, event.clientY);
    });
    name.addEventListener('keydown', event => {
      if (event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey)) return;
      event.preventDefault();
      const { left, bottom } = name.getBoundingClientRect();
      showMenu(object, name, left, bottom);
    });
    if (canEdit(object)) {
      name.title += ' · Dwuklik lub F2, aby edytować';
      name.setAttribute('aria-keyshortcuts', 'Delete F2');
      name.addEventListener('dblclick', event => {
        if (!event.shiftKey && !event.ctrlKey && !event.metaKey) edit(object);
      });
      name.addEventListener('keydown', (event) => {
        if (event.key === 'F2') {
          event.preventDefault();
          edit(object);
        }
      });
    }

    if (dimension) {
      label.append(document.createElement('span'), name);
      entry.append(label);
      rows.set(key, { object, label, name });
      return entry;
    }

    const visibility = document.createElement('button');
    visibility.type = 'button';
    visibility.className = 'object-tree-icon';
    visibility.append(icon(eye));
    visibility.addEventListener('click', () => toggle(object));

    const children = object.children.filter((child) => child.userData.sceneNode);
    const branch = document.createElement('ul');
    let disclosure, setExpanded;
    if (children.length) {
      disclosure = document.createElement('button');
      disclosure.type = 'button';
      disclosure.className = 'object-tree-icon object-tree-disclosure';
      disclosure.append(icon('M9 5l7 7-7 7'));
      setExpanded = (expanded) => {
        expansion.set(key, expanded);
        disclosure.setAttribute('aria-expanded', expanded);
        disclosure.setAttribute('aria-label', (expanded ? 'Zwiń ' : 'Rozwiń ') + object.name);
        branch.hidden = !expanded;
      };
      disclosure.addEventListener('click', () => setExpanded(branch.hidden));
      branch.append(...children.map(child => {
        const childPrefix = object.userData.objectGroup ? key + ':' + objectTreeKey(child) : prefix;
        return buildNode(child, childPrefix);
      }));
      setExpanded(expansion.get(key) ?? (root || Boolean(object.userData.objectGroup)));
    } else {
      disclosure = document.createElement('span');
    }
    label.append(disclosure, name, visibility);
    let badge, clear;
    let hasSurface = false;
    if (!object.userData.objectGroup) object.traverse(child => { if (child.isMesh) hasSurface = true; });
    if (hasSurface || object.userData.materialId) {
      badge = document.createElement('span');
      badge.className = 'tree-material';
      clear = document.createElement('button');
      clear.type = 'button';
      clear.className = 'object-tree-icon tree-clear';
      clear.textContent = '×';
      clear.title = 'Usuń przypisanie materiału · ' + object.name;
      clear.setAttribute('aria-label', clear.title);
      clear.onclick = () => assign(object, null);
      label.append(badge, clear);
    }
    if (hasSurface) {
      label.ondragover = event => {
        if (!event.dataTransfer.types.includes(materialType)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        label.classList.add('material-target');
      };
      label.ondragleave = event => {
        if (!label.contains(event.relatedTarget)) label.classList.remove('material-target');
      };
      label.ondrop = event => {
        label.classList.remove('material-target');
        event.preventDefault();
        const id = event.dataTransfer.getData(materialType);
        const record = libraryRecord(id);
        if (record && acceptsMaterial(object, record)) assign(object, id);
      };
    }
    entry.append(label);
    if (children.length) entry.append(branch);
    rows.set(key, { object, visibility, label, name, disclosure, setExpanded, badge, clear });
    return entry;
  }

  function reveal(object) {
    for (const { object: entry, name } of rows.values()) {
      if (entry !== object) continue;
      for (let node = name.parentElement; node && node !== container; node = node.parentElement) {
        if (node.hidden && node.tagName === 'UL') node.previousElementSibling.querySelector('.object-tree-disclosure').click();
      }
      return name;
    }
  }

  return {
    collapseAll() {
      for (const { setExpanded } of rows.values()) setExpanded?.(false);
      if (!anchor) return;
      let branch = anchor.closest('ul');
      while (branch !== container) {
        anchor = branch.previousElementSibling.querySelector('.object-tree-name');
        branch = anchor.closest('ul');
      }
      anchor.focus();
    },
    rebuild(roots, reset = false) {
      closeMenu();
      const previousFocus = [...rows].find(([, row]) => [row.name, row.visibility, row.disclosure].includes(document.activeElement));
      const control = previousFocus && Object.keys(previousFocus[1]).find((name) => previousFocus[1][name] === document.activeElement);
      const anchorKey = !reset && [...rows].find(([, row]) => row.name === anchor)?.[0];
      if (reset) expansion.clear();
      rows.clear();
      container.replaceChildren(...roots.map(({ object, key }) => buildNode(object, key, true)));
      anchor = rows.get(anchorKey)?.name;
      for (const key of expansion.keys()) if (!rows.has(key)) expansion.delete(key);
      refreshVisibility();
      refreshMaterials();
      if (previousFocus && !reset) rows.get(previousFocus[0])?.[control]?.focus();
    },
    update(objects) {
      closeMenu();
      selected = new Set(objects);
      refreshVisibility();
      refreshMaterials();
    },
    reveal(object) {
      reveal(object)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    },
    focus(object) {
      const name = reveal(object);
      if (!name) return;
      anchor = name;
      name.focus();
    }
  };
}
