import { displayLength, readLength } from './display-units.js';
import { frontOpeningDirections } from './project-data.mjs';
import { setupFrontHingeFields } from './front-hinge-dialog.js';
import { withGrainRotation } from './board-grain.mjs';
import { basicBoardError, defaultBasicBoard } from './scene-object-data.mjs';
import { setupBoardMachining } from './basic-board-machining-dialog.js';
import { setupBoardBoolean } from './basic-board-boolean-dialog.js';
import { booleanBoardError, booleanBoardOutline } from './solid-machining.mjs';

export function setupBasicBoardDialog(dialog) {
  const form = dialog.querySelector('form');
  const field = name => form.elements.namedItem(name);
  const message = form.querySelector('[data-error]');
  const fields = ['length', 'width', 'thickness'];
  const override = field('overrideThickness');
  const grain = field('rotateGrain');
  const opening = field('frontOpening');
  for (const [value, label] of frontOpeningDirections) opening.add(new Option(label, value));
  const hinge = setupFrontHingeFields(opening);
  const thicknessInput = field('thickness');
  let original, save, part;
  const noAutomaticMachining = [];
  const machining = setupBoardMachining(dialog, readDimensions,
    (dimensions, operations) => boolean.outline(dimensions, operations),
    () => part?.automaticMachining?.(thicknessOverride()) ?? noAutomaticMachining);
  const boolean = setupBoardBoolean(dialog, {
    readBoard, commitManual: machining.commit, renderPreview: machining.renderPreview,
    validDimensions: () => fields.every(name => field(name).reportValidity()),
    validate,
    projectOutline: (data, cuts) => part ? part.outline(data, thicknessOverride(), cuts)
      : (data.booleanMachining?.length || cuts.length) && !basicBoardError(data) ? booleanBoardOutline(data, cuts) : []
  });

  function thicknessOverride() {
    if (!part || !override.checked) return undefined;
    return readLength(thicknessInput);
  }

  function validate(data) {
    return part ? part.validate(data, thicknessOverride()) : basicBoardError(data) || booleanBoardError(data);
  }

  function readDimensions() {
    if (part) return part.stock(thicknessOverride())?.dimensions
      ?? { ...original.dimensions, thickness: readLength(thicknessInput) };
    return Object.fromEntries(fields.map(name => [name, readLength(field(name))]));
  }

  function report(error = '') {
    message.textContent = error;
    message.hidden = !error;
  }

  function readBoard() {
    const data = { ...original, dimensions: readDimensions(), ...part?.stock(thicknessOverride())?.pose };
    const operations = machining.values();
    if (operations.length) data.machining = operations;
    else delete data.machining;
    const solidOperations = boolean.values();
    if (solidOperations.length) data.booleanMachining = solidOperations;
    else delete data.booleanMachining;
    return part ? data : withGrainRotation(data, 'panel', grain.checked);
  }

  for (const button of dialog.querySelectorAll('[data-cancel]')) button.onclick = () => dialog.close();
  form.addEventListener('input', event => {
    report();
    if (part && event.target === thicknessInput) override.checked = true;
    if (part && event.target === override) {
      thicknessInput.value = displayLength(part.inheritedThickness);
    }
    if (event.target === override || fields.some(name => event.target === field(name))) {
      if (part) showStockSize();
      machining.renderPreview();
    }
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!dialog.open || dialog.inert) return;
    if (part?.readOnly) { dialog.close(); return; }
    if (!machining.commit()) return;
    const data = readBoard();
    const error = validate(data) || save(data, thicknessOverride(), boolean.removedFittings(), grain.checked, opening.disabled ? undefined : opening.value, hinge.read());
    if (error) report(error);
    else dialog.close();
  });

  function showStockSize() {
    const { length, width } = readDimensions();
    field('length').value = displayLength(length);
    field('width').value = displayLength(width);
  }

  return (onSave, data, sources, bodyPart, fittedOperations) => {
    part = bodyPart;
    original = data ?? defaultBasicBoard();
    save = onSave;
    const readOnly = Boolean(part?.readOnly);
    dialog.querySelector('h2').textContent = part
      ? (readOnly ? 'Obróbki stolarskie · ' : 'Edytuj płytę · ') + part.name
      : data ? 'Edytuj płytę podstawową' : 'Nowa płyta podstawowa';
    const submit = form.querySelector('[type=submit]');
    submit.textContent = data ? 'Zapisz zmiany' : 'Wstaw płytę';
    submit.hidden = submit.disabled = readOnly;
    form.querySelector('[data-cancel]').textContent = readOnly ? 'Zamknij' : 'Anuluj';
    override.closest('label').hidden = !part || readOnly;
    override.checked = !readOnly && part?.thickness !== undefined;
    thicknessInput.readOnly = grain.disabled = readOnly;
    opening.disabled = opening.closest('label').hidden = !part?.isFront;
    opening.value = original.opening ?? '';
    hinge.load(original.hinge);
    grain.checked = part ? part.grainRotated : Boolean(original.rotatedGrain?.includes('panel'));
    field('length').readOnly = field('width').readOnly = Boolean(part);
    for (const name of fields) field(name).value = displayLength(original.dimensions[name]);
    if (part) thicknessInput.value = displayLength(part.thickness ?? part.inheritedThickness);
    boolean.load(original.booleanMachining, sources, fittedOperations);
    machining.load(original.machining, readOnly);
    report();
    dialog.showModal();
  };
}
