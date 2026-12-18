import { visibleInScene } from './scene-nodes.js';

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

export function setupObjectTree(container, { select, edit, toggle, canEdit }) {
  const expansion = new Map();
  const rows = new Map();
  let selected;

  function refreshVisibility() {
    for (const { object, visibility, label, name } of rows.values()) {
      const inherited = object.visible && !visibleInScene(object);
      visibility.classList.toggle('tree-inherited', inherited);
      visibility.setAttribute('aria-pressed', !object.visible);
      const description = (object.visible ? 'Ukryj ' : 'Pokaż ') + object.name;
      visibility.setAttribute('aria-label', description);
      visibility.title = inherited ? description + ' · ukryty obiekt nadrzędny' : description;
      visibility.firstChild.firstChild.setAttribute('d', object.visible ? eye : eyeOff);
      label.classList.toggle('tree-object-hidden', !visibleInScene(object));
      name.setAttribute('aria-pressed', object === selected);
    }
  }

  function buildNode(object, prefix, root = false) {
    const node = object.userData.sceneNode;
    const key = prefix + ':' + node.key;
    const entry = document.createElement('li');
    const label = document.createElement('div');
    label.className = 'object-tree-row';
    const name = document.createElement('button');
    name.type = 'button';
    name.className = 'object-tree-name';
    name.textContent = object.name;
    name.title = object.name;
    name.addEventListener('click', () => select(object));
    if (canEdit(object)) {
      name.title += ' · Dwuklik lub F2, aby edytować';
      name.setAttribute('aria-keyshortcuts', 'F2');
      name.addEventListener('dblclick', () => edit(object));
      name.addEventListener('keydown', (event) => {
        if (event.key === 'F2') {
          event.preventDefault();
          edit(object);
        }
      });
    }

    const visibility = document.createElement('button');
    visibility.type = 'button';
    visibility.className = 'object-tree-icon';
    visibility.append(icon(eye));
    visibility.addEventListener('click', () => toggle(object));

    const children = object.children.filter((child) => child.userData.sceneNode);
    const branch = document.createElement('ul');
    let disclosure;
    if (children.length) {
      disclosure = document.createElement('button');
      disclosure.type = 'button';
      disclosure.className = 'object-tree-icon object-tree-disclosure';
      disclosure.append(icon('M9 5l7 7-7 7'));
      const setExpanded = (expanded) => {
        expansion.set(key, expanded);
        disclosure.setAttribute('aria-expanded', expanded);
        disclosure.setAttribute('aria-label', (expanded ? 'Zwiń ' : 'Rozwiń ') + object.name);
        branch.hidden = !expanded;
      };
      disclosure.addEventListener('click', () => setExpanded(branch.hidden));
      branch.append(...children.map((child) => buildNode(child, prefix)));
      setExpanded(expansion.get(key) ?? root);
    } else {
      disclosure = document.createElement('span');
    }
    label.append(disclosure, name, visibility);
    entry.append(label);
    if (children.length) entry.append(branch);
    rows.set(key, { object, visibility, label, name, disclosure });
    return entry;
  }

  return {
    rebuild(roots, reset = false) {
      const previousFocus = [...rows].find(([, row]) => [row.name, row.visibility, row.disclosure].includes(document.activeElement));
      const control = previousFocus && Object.keys(previousFocus[1]).find((name) => previousFocus[1][name] === document.activeElement);
      if (reset) expansion.clear();
      rows.clear();
      container.replaceChildren(...roots.map(({ object, key }) => buildNode(object, key, true)));
      for (const key of expansion.keys()) if (!rows.has(key)) expansion.delete(key);
      refreshVisibility();
      if (previousFocus && !reset) rows.get(previousFocus[0])?.[control]?.focus();
    },
    update(object) {
      selected = object;
      refreshVisibility();
    },
    focus(object) {
      for (const row of rows.values()) {
        if (row.object === object) row.name.focus();
      }
    }
  };
}
