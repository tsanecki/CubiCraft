import { fixedLength } from './length-units.mjs';
import { displayLength, readLength } from './display-units.js';
import { appendRoomWall, closeRoomOutline, outlineBounds } from './room-outline.mjs';

const directions = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const dimensionNames = ['height', 'wallThickness', 'floorThickness'];

export function setupRoomDialog(dialog, onSave) {
  const form = dialog.querySelector('form');
  const field = name => form.elements.namedItem(name);
  const rectangle = dialog.querySelector('[data-rectangle]');
  const editor = dialog.querySelector('[data-outline-editor]');
  const svg = editor.querySelector('svg');
  const path = svg.querySelector('[data-outline-path]');
  const startPoint = svg.querySelector('[data-start-point]');
  const endPoint = svg.querySelector('[data-end-point]');
  const directionButtons = [...editor.querySelectorAll('[data-direction]')];
  const addAngle = editor.querySelector('[data-add-angle]');
  const closeOutline = editor.querySelector('[data-close-outline]');
  const undo = editor.querySelector('[data-undo-wall]');
  const status = editor.querySelector('[data-outline-status]');
  const error = form.querySelector('[data-room-error]');
  const save = form.querySelector('[type=submit]');
  const isOutline = () => field('shape').value === 'outline';
  let draft, history;

  function report(message = '') {
    error.textContent = message;
    error.hidden = !message;
  }

  function render() {
    const drawing = isOutline();
    rectangle.hidden = drawing;
    for (const input of rectangle.querySelectorAll('input')) input.disabled = drawing;
    editor.hidden = !drawing;
    save.disabled = drawing && !draft.closed;
    if (!drawing) {
      for (const input of editor.querySelectorAll('input')) input.disabled = true;
      return;
    }

    const { points, closed, trimmed } = draft;
    const { left, length, top, width } = outlineBounds(points);
    const scale = Math.min(580 / Math.max(length, 1), 200 / Math.max(width, 1));
    const display = points.map(([x, z]) => [
      320 + (x - left - length / 2) * scale, 130 + (z - top - width / 2) * scale
    ]);
    path.setAttribute('d', 'M' + display.map(point => point.join(' ')).join(' L') + (closed ? ' Z' : ''));
    path.setAttribute('fill', closed ? '#203653' : 'none');
    for (const [marker, point] of [[startPoint, display[0]], [endPoint, display.at(-1)]]) {
      marker.setAttribute('cx', point[0]);
      marker.setAttribute('cy', point[1]);
    }
    endPoint.setAttribute('visibility', closed || points.length === 1 ? 'hidden' : 'visible');
    for (const control of [...directionButtons, addAngle, field('wallLength'), field('wallAngle')]) {
      control.disabled = closed;
    }
    closeOutline.disabled = closed || points.length < 3;
    undo.disabled = points.length < 2;
    status.textContent = closed
      ? 'Obrys zamknięty. Liczba ścian: ' + points.length + (trimmed ? '. Początkowy fragment poza obrysem pominięto.' : '.')
      : 'Dodane ściany: ' + (points.length - 1) + '.';
  }

  function apply(result) {
    if (result.error) {
      report(result.error);
      return;
    }
    history.push(draft);
    draft = result;
    report();
    render();
  }

  function addWall(direction) {
    const input = field('wallLength');
    const length = readLength(input);
    if (!input.reportValidity() || !Number.isFinite(length)) {
      report('Podaj długość ściany.');
      input.focus();
      return;
    }
    const last = draft.points.at(-1);
    const end = last.map((value, i) => fixedLength(value + direction[i] * length));
    apply(appendRoomWall(draft.points, end));
  }

  for (const button of directionButtons) button.onclick = () => addWall(directions[button.dataset.direction]);
  addAngle.onclick = () => {
    const angle = field('wallAngle');
    if (!angle.reportValidity() || !Number.isFinite(angle.valueAsNumber)) {
      report('Podaj kąt kierunku ściany.');
      angle.focus();
      return;
    }
    const radians = (angle.valueAsNumber % 360) * Math.PI / 180;
    addWall([Math.cos(radians), -Math.sin(radians)]);
  };
  closeOutline.onclick = () => apply(closeRoomOutline(draft.points));
  undo.onclick = () => {
    draft = history.pop() ?? { points: draft.closed ? draft.points : draft.points.slice(0, -1), closed: false };
    report();
    render();
  };
  field('shape').addEventListener('change', () => { report(); render(); });
  form.addEventListener('input', () => report());
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!dialog.open || dialog.inert || (isOutline() && !draft.closed)) return;
    const names = isOutline() ? dimensionNames : ['length', 'width', ...dimensionNames];
    const dimensions = Object.fromEntries(names.map(name => [name, readLength(field(name))]));
    const problem = onSave({ dimensions, ...(isOutline() && { outline: draft.points }) });
    if (problem) return report(problem);
    dialog.close();
  });
  for (const id of ['closeModalButton', 'cancelModalButton']) {
    dialog.querySelector('#' + id).onclick = () => dialog.close();
  }

  return room => {
    form.reset();
    field('shape').value = room?.outline ? 'outline' : 'rectangle';
    history = [];
    draft = { points: room?.outline ?? [[0, 0]], closed: Boolean(room?.outline) };
    for (const [name, value] of Object.entries(room?.dimensions ?? {})) field(name).value = displayLength(value);
    dialog.querySelector('h2').textContent = room ? 'Edytuj pomieszczenie' : 'Nowe pomieszczenie';
    save.textContent = room ? 'Zapisz wymiary' : 'Utwórz pomieszczenie';
    report();
    render();
    dialog.showModal();
  };
}
