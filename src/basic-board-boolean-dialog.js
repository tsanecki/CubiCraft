import { basicBoardError } from './scene-object-data.mjs';
import { booleanBoardError, booleanBoardOutline, captureBooleanTool } from './solid-machining.mjs';

const names = { subtract: 'Odjęcie', intersect: 'Część wspólna' };

export function setupBoardBoolean(dialog, { readBoard, commitManual, renderPreview, validDimensions,
  validate = data => basicBoardError(data) || booleanBoardError(data),
  projectOutline = data => data.booleanMachining?.length ? booleanBoardOutline(data) : []
}) {
  const editor = dialog.querySelector('[data-boolean-editor]');
  const find = name => editor.querySelector('[data-boolean-' + name + ']');
  const mode = find('mode'), tool = find('tool'), list = find('list'), add = find('add'), error = find('error');
  let operations = [], sources = [], rendered;

  function report(message = '') {
    error.textContent = message;
    error.hidden = !message;
  }

  function renderList() {
    list.replaceChildren(...operations.map((operation, index) => {
      const row = document.createElement('li');
      const label = names[operation.mode] + ' · ' + operation.label;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'outline-button';
      remove.textContent = 'Usuń';
      remove.setAttribute('aria-label', 'Usuń operację ' + (index + 1) + ' · ' + label);
      remove.onclick = () => {
        operations = operations.filter((_, i) => i !== index);
        report();
        renderList();
        renderPreview();
        (list.children[Math.min(index, list.children.length - 1)]?.querySelector('button') ?? mode).focus();
      };
      row.append(label, remove);
      return row;
    }));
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
    load(saved, candidates) {
      operations = saved ?? [];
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
    outline(dimensions, machining) {
      const key = [dimensions.length, dimensions.width, dimensions.thickness].join('/');
      if (rendered?.key !== key || rendered.operations !== operations || rendered.machining !== machining) {
        const data = { ...readBoard(), dimensions, machining };
        let outline = [];
        try { outline = projectOutline(data); }
        catch { /* The machining can be corrected before saving. */ }
        rendered = { key, operations, machining, outline };
      }
      return rendered.outline;
    }
  };
}
