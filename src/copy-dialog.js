import { displayLength, readLength } from './display-units.js';
import { createGhost } from './object-copy.js';

const directions = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

export function showCopyDialog(dialog, overlay, redraw, plan) {
  const ghost = createGhost(plan.groups);
  overlay.add(ghost.group);
  const distance = dialog.querySelector('input');
  const error = dialog.querySelector('[data-error]');
  const confirm = dialog.querySelector('[data-confirm]');
  const arrows = dialog.querySelectorAll('[data-arrow]');
  const controller = new AbortController();
  const options = { signal: controller.signal };
  let direction = 'ArrowRight';
  let placement;
  let automatic = Boolean(plan.fitAxis);

  function choose(key) {
    direction = key;
    if (automatic) distance.value = displayLength(directions[key][0] ? plan.width : plan.height);
    refresh();
  }

  function refresh() {
    const [x, y] = directions[direction];
    const step = readLength(distance);
    for (const button of arrows) button.setAttribute('aria-pressed', button.dataset.arrow === direction);
    const valid = Number.isFinite(step) && step > 0;
    placement = plan.place(x * (valid ? step : 0), y * (valid ? step : 0));
    const problem = valid ? placement.error : 'Podaj dodatnie przesunięcie.';
    ghost.update(placement.delta, Boolean(problem));
    error.hidden = !problem;
    error.textContent = problem;
    confirm.disabled = Boolean(problem);
    redraw();
  }

  // The dialog's close event can arrive after the next paste has already begun.
  function finish(committed) {
    controller.abort();
    ghost.dispose();
    dialog.close();
    plan.finish(committed);
    redraw();
  }

  function accept() {
    if (confirm.disabled || !dialog.open || controller.signal.aborted) return;
    const problem = placement.commit();
    if (problem) {
      error.hidden = false;
      error.textContent = problem;
    } else finish(true);
  }

  dialog.querySelector('h2').textContent = plan.title;
  distance.value = displayLength(plan.width);
  distance.addEventListener('input', () => {
    automatic = false;
    refresh();
  }, options);
  for (const button of arrows) button.addEventListener('click', () => choose(button.dataset.arrow), options);
  dialog.querySelector('[data-adjoin]').addEventListener('click', () => {
    automatic = true;
    choose(direction);
  }, options);
  dialog.querySelector('[data-cancel]').addEventListener('click', () => finish(false), options);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    finish(false);
  }, options);
  confirm.addEventListener('click', accept, options);
  dialog.addEventListener('keydown', event => {
    if (Object.hasOwn(directions, event.key)) {
      event.preventDefault();
      choose(event.key);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (!event.repeat) accept();
    }
  }, options);
  refresh();
  dialog.showModal();
}
