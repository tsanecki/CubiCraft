import { basicBoardError } from './scene-object-data.mjs';
import { booleanBoardError, booleanBoardOutline, captureBooleanTool } from './solid-machining.mjs';

const names = { subtract: 'Odjęcie', intersect: 'Część wspólna' };

export function booleanOperationRow(label, onRemove) {
  const row = document.createElement('li');
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'outline-button';
  remove.textContent = 'Usuń';
  remove.setAttribute('aria-label', 'Usuń obróbkę · ' + label);
  remove.onclick = onRemove;
  row.append(label, remove);
  return row;
}

export function fittingOperationLabel(cut) {
  return 'Odjęcie po wsadzeniu · ' + cut.label;
}

export function setupBoardBoolean(dialog, { readBoard, commitManual, renderPreview, validDimensions,
  validate = data => basicBoardError(data) || booleanBoardError(data),
  projectOutline = data => data.booleanMachining?.length ? booleanBoardOutline(data) : []
}) {
  const editor = dialog.querySelector('[data-boolean-editor]');
  const find = name => editor.querySelector('[data-boolean-' + name + ']');
  const mode = find('mode'), tool = find('tool'), list = find('list'), add = find('add'), error = find('error');
  let operations = [], fits = [], removed = new Set(), sources = [], rendered;

  function report(message = '') {
    error.textContent = message;
    error.hidden = !message;
  }

  function renderList() {
    function update(index) {
      report();
      renderList();
      renderPreview();
      (list.children[Math.min(index, list.children.length - 1)]?.querySelector('button') ?? mode).focus();
    }
    const manualRows = operations.map((operation, index) => booleanOperationRow(
      names[operation.mode] + ' · ' + operation.label, () => {
        operations = operations.filter((_, i) => i !== index);
        update(index);
      }));
    const fittingRows = fits.filter(({ index }) => !removed.has(index)).map(({ cut, index }, row) =>
      booleanOperationRow(fittingOperationLabel(cut), () => {
        removed = new Set([...removed, index]);
        update(operations.length + row);
      }));
    list.replaceChildren(...manualRows, ...fittingRows);
  }

  add.onclick = () => {
    if (!validDimensions() || !commitManual()) return;
    const source = sources[Number(tool.value)];
    if (!source) return;
    const board = readBoard();
    const operation = captureBooleanTool(board, source.data, mode.value, source.group.name);
    const candidate = { ...board, booleanMachining: [...operations, operation] };
    const message = validate(candidate);
    report(message);
    if (message) return;
    operations = candidate.booleanMachining;
    renderList();
    renderPreview();
  };

  return {
    load(saved, candidates, fittedOperations = []) {
      operations = saved ?? [];
      fits = fittedOperations;
      removed = new Set();
      rendered = undefined;
      sources = candidates ?? [];
      editor.hidden = !candidates;
      mode.value = 'subtract';
      tool.replaceChildren(...(sources.length ? sources.map((source, i) => new Option(source.group.name, i))
        : [new Option('Brak dostępnych obiektów', '')]));
      tool.disabled = add.disabled = !sources.length;
      find('hint').textContent = sources.length
        ? 'Ustaw obiekty tak, aby się przecinały. Obróbka zapamięta bryłę i położenie drugiego obiektu. Zielona linia pokazuje obrys wyniku.'
        : 'Wstaw drugą płytę podstawową lub kształt i ustaw go tak, aby przecinał tę płytę.';
      report();
      renderList();
    },
    values: () => operations,
    removedFittings: () => removed,
    outline(dimensions, machining) {
      const key = [dimensions.length, dimensions.width, dimensions.thickness].join('/');
      if (rendered?.key !== key || rendered.operations !== operations || rendered.machining !== machining || rendered.removed !== removed) {
        const data = { ...readBoard(), dimensions, machining };
        let outline = [];
        try { outline = projectOutline(data, fits.filter(({ index }) => !removed.has(index)).map(({ cut }) => cut)); }
        catch { /* The machining can be corrected before saving. */ }
        rendered = { key, operations, machining, removed, outline };
      }
      return rendered.outline;
    }
  };
}
