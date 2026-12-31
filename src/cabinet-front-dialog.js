import { displayLength, lengthUnit, readLength, readLengthList, syncLengthFields, writeLengthList } from './display-units.js';
import { defaultFrontGap, frontDivision, frontOpeningDirections, marginEdges } from './project-data.mjs';

const newId = () => crypto.randomUUID().replaceAll('-', '');
const types = { front: 'Front', frontDivision: 'Podział Frontu' };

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

  function editCell(item, onSave, targetId) {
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
    opening.value = boards['fronts/' + item.id]?.opening ?? '';
    let division = item.type === 'frontDivision' ? createDivision(item) : null;

    title.id = 'front-cell-title-' + newId();
    editor.setAttribute('aria-labelledby', title.id);
    title.textContent = item.type === 'frontDivision' ? 'Edytuj podział frontu' : 'Edytuj front';
    type.value = item.type;

    function render() {
      if (type.value === 'front') front ??= { type: 'front', id: newId() };
      if (type.value === 'frontDivision') division ??= createDivision(newDivision(front));
      frontHint.hidden = opening.disabled = opening.closest('label').hidden = type.value !== 'front';
      content.replaceChildren(...(type.value === 'frontDivision' ? [division.element] : []));
    }

    function saveOpening() {
      if (type.value !== 'front' || !front) return;
      const key = 'fronts/' + front.id;
      const settings = { ...boards[key] };
      if (opening.value) settings.opening = opening.value;
      else delete settings.opening;
      if (Object.keys(settings).length) boards[key] = settings;
      else delete boards[key];
    }

    opening.addEventListener('change', saveOpening);
    type.addEventListener('change', () => {
      render();
      if (type.value === 'front') opening.value = boards['fronts/' + front.id]?.opening ?? '';
    });
    for (const button of editor.querySelectorAll('[data-cancel]')) button.onclick = () => editor.close();
    editor.addEventListener('close', () => {
      if (!committed) boards = previousBoards;
      editor.remove();
    }, { once: true });
    form.onsubmit = event => {
      event.preventDefault();
      if (!editor.open || editor.inert) return;
      const current = type.value === 'frontDivision' ? division.read() : type.value === 'front' ? front : null;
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

  function createCell(item, index) {
    let current = item;
    const row = document.createElement('li');
    const name = document.createElement('span');
    const select = document.createElement('select');
    const edit = document.createElement('button');
    const fieldName = 'Pole ' + (index + 1);
    select.setAttribute('aria-label', 'Wstaw obiekt · ' + fieldName);
    select.append(new Option('Puste', ''), new Option(types.front, 'front'), new Option(types.frontDivision, 'frontDivision'));
    edit.type = 'button';
    edit.className = 'outline-button';
    edit.textContent = 'Edytuj';
    row.append(name, select, edit);

    function render() {
      name.textContent = current ? fieldName + ' · ' + types[current.type] : fieldName;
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
      }, targetId);
    }

    function add() {
      if (current || !select.value) return;
      current = select.value === 'front' ? { type: 'front', id: newId() } : newDivision(null);
      render();
      edit.focus();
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

  function createDivision(data) {
    const element = template.content.firstElementChild.cloneNode(true);
    syncLengthFields(element);
    const field = name => element.querySelector('[data-' + name + ']');
    const direction = field('direction');
    const sizes = field('sizes');
    const gap = field('gap');
    const list = field('cells');
    const sizesLabel = field('sizes-label');
    const margins = Object.fromEntries(marginEdges.map(edge => [edge, element.querySelector('[data-margin="' + edge + '"]')]));
    const cells = data.cells.map(createCell);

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
      if (list.children.length === spans.length) return;
      while (cells.length < spans.length) cells.push(createCell(null, cells.length));
      list.replaceChildren(...cells.slice(0, spans.length).map(cell => cell.row));
    }

    direction.addEventListener('change', updateDirection);
    sizes.addEventListener('input', updateCells);
    updateDirection();
    updateCells();
    return {
      element,
      focus(id) {
        if (id === data.id) {
          direction.focus();
        } else {
          cells.find(cell => contains(cell.read(), id))?.open(id);
        }
      },
      read() {
        const spans = readLengthList(sizes.value);
        return {
          type: 'frontDivision', id: data.id, direction: direction.value, sizes: spans,
          gap: readLength(gap),
          margins: Object.fromEntries(marginEdges.map(edge => [edge, readLength(margins[edge])])),
          cells: cells.slice(0, spans.length).map(cell => cell.read())
        };
      }
    };
  }

  return {
    load(front, frontBoards) {
      boards = { ...frontBoards };
      root = createDivision(frontDivision(front));
      container.replaceChildren(root.element);
    },
    read() { return root.read(); },
    readBoards() { return Object.keys(boards).length ? boards : undefined; },
    focus(id) { root.focus(id); }
  };
}
