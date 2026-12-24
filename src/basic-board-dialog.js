import { displayLength, readLength } from './display-units.js';
import { basicBoardError, defaultBasicBoard } from './scene-object-data.mjs';
import { setupBoardMachining } from './basic-board-machining-dialog.js';
import { setupBoardBoolean } from './basic-board-boolean-dialog.js';
import { booleanBoardError } from './solid-machining.mjs';

export function setupBasicBoardDialog(dialog) {
  const form = dialog.querySelector('form');
  const field = name => form.elements.namedItem(name);
  const message = form.querySelector('[data-error]');
  const fields = ['length', 'width', 'thickness'];
  let original, save;
  const machining = setupBoardMachining(dialog, readDimensions, (dimensions, operations) => boolean.outline(dimensions, operations));
  const boolean = setupBoardBoolean(dialog, {
    readBoard, commitManual: machining.commit, renderPreview: machining.renderPreview,
    validDimensions: () => fields.every(name => field(name).reportValidity())
  });

  function readDimensions() {
    return Object.fromEntries(fields.map(name => [name, readLength(field(name))]));
  }

  function report(error = '') {
    message.textContent = error;
    message.hidden = !error;
  }

  function readBoard() {
    const data = { ...original, dimensions: readDimensions() };
    const operations = machining.values();
    if (operations.length) data.machining = operations;
    else delete data.machining;
    const solidOperations = boolean.values();
    if (solidOperations.length) data.booleanMachining = solidOperations;
    else delete data.booleanMachining;
    return data;
  }

  for (const button of dialog.querySelectorAll('[data-cancel]')) button.onclick = () => dialog.close();
  form.addEventListener('input', event => {
    report();
    if (fields.some(name => event.target === field(name))) machining.renderPreview();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!dialog.open || dialog.inert) return;
    if (!machining.commit()) return;
    const data = readBoard();
    const error = basicBoardError(data) || booleanBoardError(data) || save(data);
    if (error) report(error);
    else dialog.close();
  });

  return (onSave, data, sources) => {
    original = data ?? defaultBasicBoard();
    save = onSave;
    dialog.querySelector('h2').textContent = data ? 'Edytuj płytę podstawową' : 'Nowa płyta podstawowa';
    form.querySelector('[type=submit]').textContent = data ? 'Zapisz zmiany' : 'Wstaw płytę';
    for (const name of fields) field(name).value = displayLength(original.dimensions[name]);
    boolean.load(original.booleanMachining, sources);
    machining.load(original.machining);
    report();
    dialog.showModal();
  };
}
