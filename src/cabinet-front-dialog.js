import { displayLength, lengthUnit, readLength, readLengthList, syncLengthFields, writeLengthList } from './display-units.js';
import { defaultFrontGap, frontDivision, frontDivisionParts, frontOpeningDirections, marginEdges } from './project-data.mjs';
import { customFrontCatalog, customFrontProfile, fluteArchTop } from './custom-fronts.mjs';
import { setupFrontHingeFields } from './front-hinge-dialog.js';
import { milledRecesses } from './milled-fronts.mjs';
import { createDivisionPreview } from './division-preview.js';

const newId = () => crypto.randomUUID().replaceAll('-', '');
const types = { front: 'Front', frontDivision: 'Podział Frontu', customFront: 'Front niestandardowy' };

// Local SVG thumbnails: no network access required in the Electron renderer.
function catalogPicker(selected, onPick) {
  const picker = document.createElement('div');
  const navigation = document.createElement('div');
  navigation.className = 'custom-front-navigation';
  const list = document.createElement('div');
  list.className = 'custom-front-catalog';
  picker.append(navigation, list);
  function folder(manufacturer, kind) {
    navigation.replaceChildren();
    list.replaceChildren();
    if (!manufacturer) {
      for (const name of new Set(customFrontCatalog.map(p => p.manufacturer))) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'outline-button';
        button.textContent = '📁 ' + name + ' (' + customFrontCatalog.filter(p => p.manufacturer === name).length + ')';
        button.onclick = () => folder(name);
        list.append(button);
      }
      return;
    }
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'outline-button';
    back.textContent = kind ? '← Kategorie' : '← Producenci';
    back.onclick = () => kind ? folder(manufacturer) : folder(null);
    const heading = document.createElement('strong');
    heading.textContent = manufacturer + (kind === 'milled' ? ' / Frezowane' : kind === 'fluted' ? ' / Ryflowane' : '');
    navigation.append(back, heading);
    if (manufacturer === 'Optifront' && !kind) {
      for (const [type,label] of [['fluted','Fronty ryflowane'],['milled','Fronty frezowane']]) {
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'outline-button';
        button.textContent = '📁 ' + label + ' (' + customFrontCatalog.filter(p => p.manufacturer === manufacturer && p.kind === type).length + ')';
        button.onclick = () => folder(manufacturer,type);
        list.append(button);
      }
      return;
    }
    for (const profile of customFrontCatalog.filter(p => p.manufacturer === manufacturer && (!kind || p.kind === kind))) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'outline-button';
      button.setAttribute('aria-pressed', String(profile.id === selected));
      const ns = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('viewBox', '0 0 100 120');
      svg.setAttribute('aria-hidden', 'true');
      const rect = (x, y, w, h, fill) => {
        const r = document.createElementNS(ns, 'rect');
        for (const [k,v] of Object.entries({ x, y, width: w, height: h, fill })) r.setAttribute(k, v);
        svg.append(r);
      };
      if (profile.kind === 'alu') {
        const edge = Math.max(0.7, profile.face * 3);
        rect(15, 5, 70, 110, '#626970');
        rect(15 + edge, 5 + edge, 70 - 2*edge, 110 - 2*edge, '#b4d3de');
      } else if (profile.kind === 'milled') {
        rect(15, 5, 70, 110, '#c5ad92');
        const scale = 70/60;
        for (const recess of milledRecesses(profile,60,110/scale)) {
          for (const [contour,fill,stroke] of [[recess.outer,'#9b826b','#887361'],[recess.inner,'#b8a087','#d9c4aa']]) {
            const path = document.createElementNS(ns,'path');
            path.setAttribute('d','M '+contour.map(([x,y])=>`${15+x*scale} ${115-y*scale}`).join(' L ')+' Z');
            path.setAttribute('fill',fill); path.setAttribute('stroke',stroke); path.setAttribute('stroke-width','.45');
            svg.append(path);
          }
        }
      } else {
        rect(15, 5, 70, 110, '#c5ad92');
        const scale = 70 / 60, height = 110 / scale;
        const margin = profile.border * scale;
        const count = Math.max(1, Math.round((60 - 2*profile.border)/profile.pitch));
        const step = (70 - 2*margin)/count;
        for (let i=0; i<count; i++) {
          const x = 15 + margin + (i+.5)*step;
          const top = px => 115 - scale*fluteArchTop(profile, 60, height, (px-15)/scale);
          const stripe = (left, width, fill) => {
            const right = left + width, bottom = 115-margin;
            const path = document.createElementNS(ns, 'path');
            const points = Array.from({length: 5}, (_, j) => left + j*width/4);
            path.setAttribute('d', 'M '+points.map(px => `${px} ${top(px)}`).join(' L ')
              + ` L ${right} ${bottom} L ${left} ${bottom} Z`);
            path.setAttribute('fill', fill);
            svg.append(path);
          };
          stripe(x-step*.18, step*.36, '#887361');
          stripe(x+step*.18, step*.12, '#e1cbb0');
        }
      }
      const title = document.createElement('strong');
      title.textContent = profile.name;
      const detail = document.createElement('small');
      detail.textContent = (profile.kind === 'alu' ? 'ALU · ' : 'MDF · ') + profile.depth * 10 + ' mm';
      button.append(svg, title, detail);
      button.onclick = () => {
        for (const sibling of list.children) sibling.setAttribute('aria-pressed', String(sibling === button));
        selected = profile.id;
        onPick(profile.id);
      };
      list.append(button);
    }
  }
  folder(null);
  return picker;
}

function newDivision(firstCell) {
  return {
    type: 'frontDivision', id: newId(), direction: 'horizontal', sizes: ['*', '*'], gap: defaultFrontGap,
    margins: { top: 0, bottom: 0, left: 0, right: 0 }, cells: [firstCell, null]
  };
}

function contains(item, id) {
  return item?.id === id || (item?.type === 'frontDivision' && item.cells.some(cell => contains(cell, id)));
}

export function setupCabinetFront(dialog) {
  const template = dialog.querySelector('#frontDivisionTemplate');
  const cellTemplate = document.getElementById('frontCellEditorTemplate');
  const container = dialog.querySelector('[data-front-editor]');
  let root, boards;

  function editCell(item, onSave, targetId, bounds) {
    const editor = cellTemplate.content.firstElementChild.cloneNode(true);
    const form = editor.querySelector('form');
    const title = editor.querySelector('h2');
    const type = editor.querySelector('[data-cell-type]');
    const content = editor.querySelector('[data-cell-content]');
    const frontHint = editor.querySelector('[data-front-hint]');
    const opening = form.elements.namedItem('frontOpening');
    for (const [value, label] of frontOpeningDirections) opening.add(new Option(label, value));
    const previousBoards = { ...boards };
    let committed = false;
    let front = item.type === 'front' ? item : null;
    let custom = item.type === 'customFront' ? { ...item } : null;
    opening.value = boards['fronts/' + item.id]?.opening ?? '';
    const hinge = setupFrontHingeFields(opening);
    hinge.load(boards['fronts/' + item.id]?.hinge);
    let division = item.type === 'frontDivision' ? createDivision(item, bounds) : null;

    title.id = 'front-cell-title-' + newId();
    editor.setAttribute('aria-labelledby', title.id);
    title.textContent = item.type === 'frontDivision' ? 'Edytuj podział frontu' : 'Edytuj front';
    type.value = item.type;

    function render() {
      if (type.value === 'front') front ??= { type: 'front', id: newId() };
      if (type.value === 'customFront') custom ??= { type: 'customFront', id: newId(), profile: customFrontCatalog[0].id };
      if (type.value === 'frontDivision') division ??= createDivision(newDivision(front ?? custom), bounds);
      frontHint.hidden = opening.disabled = opening.closest('label').hidden = type.value !== 'front';
      hinge.refresh();
      content.replaceChildren(...(type.value === 'frontDivision' ? [division.element]
        : type.value === 'customFront' ? [catalogPicker(custom.profile, id => { custom.profile = id; })] : []));
    }

    function saveOpening() {
      if (type.value !== 'front' || !front) return;
      const key = 'fronts/' + front.id;
      const settings = { ...boards[key] };
      if (opening.value) settings.opening = opening.value;
      else delete settings.opening;
      const spec = hinge.read();
      if (spec) settings.hinge = spec;
      else delete settings.hinge;
      if (Object.keys(settings).length) boards[key] = settings;
      else delete boards[key];
    }

    opening.addEventListener('change', saveOpening);
    hinge.element.addEventListener('change', saveOpening);
    type.addEventListener('change', () => {
      render();
      if (type.value === 'front') {
        opening.value = boards['fronts/' + front.id]?.opening ?? '';
        hinge.load(boards['fronts/' + front.id]?.hinge);
      }
    });
    for (const button of editor.querySelectorAll('[data-cancel]')) button.onclick = () => editor.close();
    editor.addEventListener('close', () => {
      if (!committed) boards = previousBoards;
      editor.remove();
    }, { once: true });
    form.onsubmit = event => {
      event.preventDefault();
      if (!editor.open || editor.inert) return;
      const current = type.value === 'frontDivision' ? division.read() : type.value === 'front' ? front
        : type.value === 'customFront' ? custom : null;
      saveOpening();
      committed = true;
      editor.close();
      onSave(current);
    };

    render();
    document.body.append(editor);
    editor.showModal();
    if (division) division.focus(targetId ?? item.id);
  }

  function createCell(item, index, getBounds) {
    let current = item;
    const row = document.createElement('li');
    const name = document.createElement('span');
    const select = document.createElement('select');
    const edit = document.createElement('button');
    const fieldName = 'Pole ' + (index + 1);
    select.setAttribute('aria-label', 'Wstaw obiekt · ' + fieldName);
    select.append(new Option('Puste', ''), new Option(types.front, 'front'), new Option(types.frontDivision, 'frontDivision'),
      new Option(types.customFront, 'customFront'));
    edit.type = 'button';
    edit.className = 'outline-button';
    edit.textContent = 'Edytuj';
    row.append(name, select, edit);

    function render() {
      name.textContent = current ? fieldName + ' · ' + types[current.type]
        + (current.type === 'customFront' ? ' · ' + customFrontProfile(current.profile).name : '') : fieldName;
      select.hidden = Boolean(current);
      select.value = '';
      edit.hidden = !current;
      if (current) edit.setAttribute('aria-label', 'Edytuj ' + types[current.type] + ' · ' + fieldName);
    }

    function open(targetId) {
      if (!current) return;
      editCell(current, updated => {
        current = updated;
        render();
        (current ? edit : select).focus();
        row.dispatchEvent(new Event('input', { bubbles: true }));
      }, targetId, getBounds(index));
    }

    function add() {
      if (current || !select.value) return;
      if (select.value === 'customFront') {
        select.value = '';
        editCell({ type: 'customFront', id: newId(), profile: customFrontCatalog[0].id }, updated => {
          current = updated;
          render();
          (current ? edit : select).focus();
          row.dispatchEvent(new Event('input', { bubbles: true }));
        }, undefined, getBounds(index));
        return;
      }
      current = select.value === 'front' ? { type: 'front', id: newId() } : newDivision(null);
      render();
      edit.focus();
      row.dispatchEvent(new Event('input', { bubbles: true }));
    }
    select.addEventListener('input', add);
    select.addEventListener('change', add);
    edit.onclick = () => open();
    render();
    return {
      row, open,
      read: () => current
    };
  }

  function createDivision(data, bounds) {
    const element = template.content.firstElementChild.cloneNode(true);
    syncLengthFields(element);
    const field = name => element.querySelector('[data-' + name + ']');
    const direction = field('direction');
    const sizes = field('sizes');
    const gap = field('gap');
    const list = field('cells');
    const sizesLabel = field('sizes-label');
    const margins = Object.fromEntries(marginEdges.map(edge => [edge, element.querySelector('[data-margin="' + edge + '"]')]));
    const picker = field('cell-picker');
    let selected = 0;
    const cells = data.cells.map((cell, index) => createCell(cell, index, getBounds));
    const preview = createDivisionPreview(field('division-preview'), selectCell);

    function getBounds(index) { return frontDivisionParts(bounds, read())?.[index]; }
    function selectCell(index) {
      selected = index;
      picker.selectedIndex = index;
      cells.forEach((cell, i) => { cell.row.hidden = i !== index; });
      preview.select(index);
    }
    function nestedParts(item, space) {
      if (item?.type !== 'frontDivision') return [];
      const parts = frontDivisionParts(space, item) ?? [];
      return parts.flatMap((part, i) => [part, ...nestedParts(item.cells[i], part)]);
    }
    function renderPreview() {
      const division = read();
      const parts = frontDivisionParts(bounds, division);
      preview.render({ bounds, parts, axis: division.direction, selected,
        labels: i => 'Pole ' + (i+1) + ' · ' + (types[cells[i]?.read()?.type] ?? 'Puste'),
        occupied: i => Boolean(cells[i]?.read()),
        shortLabel: i => types[cells[i]?.read()?.type] ?? 'Puste',
        nested: i => nestedParts(cells[i]?.read(), parts?.[i]) });
    }
    function read() {
      const spans = readLengthList(sizes.value);
      return {
        type: 'frontDivision', id: data.id, direction: direction.value, sizes: spans,
        gap: readLength(gap),
        margins: Object.fromEntries(marginEdges.map(edge => [edge, readLength(margins[edge])])),
        cells: cells.slice(0, spans.length).map(cell => cell.read())
      };
    }

    direction.value = data.direction;
    sizes.value = writeLengthList(data.sizes);
    gap.value = displayLength(data.gap);
    for (const edge of marginEdges) margins[edge].value = displayLength(data.margins[edge]);

    function updateDirection() {
      const horizontal = direction.value === 'horizontal';
      sizesLabel.textContent = horizontal ? 'Szerokości pól' : 'Wysokości pól';
    }

    function updateCells() {
      const spans = readLengthList(sizes.value);
      const valid = spans.every(span => span === '*' || (Number.isFinite(span) && span >= 0.001));
      sizes.setCustomValidity(valid ? '' : 'Podaj dodatnie wymiary pól w ' + lengthUnit() + ' lub gwiazdki, oddzielone przecinkami.');
      if (!valid) return;
      if (list.children.length !== spans.length) {
        while (cells.length < spans.length) cells.push(createCell(null, cells.length, getBounds));
        list.replaceChildren(...cells.slice(0, spans.length).map(cell => cell.row));
        picker.replaceChildren(...spans.map((_, i) => new Option('Pole ' + (i+1), String(i))));
      }
      selectCell(Math.min(selected, spans.length - 1));
    }

    direction.addEventListener('change', updateDirection);
    sizes.addEventListener('input', updateCells);
    picker.addEventListener('change', () => selectCell(picker.selectedIndex));
    element.addEventListener('input', event => { if (event.target !== picker) renderPreview(); });
    element.addEventListener('change', event => { if (event.target !== picker) renderPreview(); });
    updateDirection();
    updateCells();
    renderPreview();
    return {
      element,
      setBounds(value) { bounds = value; renderPreview(); },
      focus(id) {
        if (id === data.id) {
          direction.focus();
        } else {
          const index = cells.findIndex(cell => contains(cell.read(), id));
          if (index >= 0 && index < list.children.length) {
            selectCell(index);
            cells[index].open(id);
          }
        }
      },
      read
    };
  }

  return {
    load(front, frontBoards) {
      boards = { ...frontBoards };
      root = createDivision(frontDivision(front));
      container.replaceChildren(root.element);
    },
    setBounds(bounds) { root?.setBounds(bounds); },
    read() { return root.read(); },
    readBoards() { return Object.keys(boards).length ? boards : undefined; },
    focus(id) { root.focus(id); }
  };
}
