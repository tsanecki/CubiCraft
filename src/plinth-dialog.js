export function setupPlinthDialog(dialog) {
  const form = dialog.querySelector('form');
  const field = name => form.elements.namedItem(name);
  const error = form.querySelector('[data-error]');
  let submit;

  function report(message = '') {
    error.textContent = message;
    error.hidden = !message;
  }

  for (const button of dialog.querySelectorAll('[data-cancel]')) button.onclick = () => dialog.close();
  form.addEventListener('input', () => report());
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!dialog.open || dialog.inert) return;
    const message = submit({ height: field('height').valueAsNumber / 10, setback: field('setback').valueAsNumber / 10 });
    if (message) report(message);
    else dialog.close();
  });

  return (cabinet, onSave) => {
    submit = onSave;
    dialog.querySelector('[data-plinth-cabinet]').textContent = cabinet.group.name;
    const heightLimit = cabinet.data.legHeight * 10;
    field('height').max = heightLimit;
    field('height').value = Math.min(heightLimit, Math.max(1, Number((heightLimit - 5).toFixed(6))));
    field('setback').max = (cabinet.data.dimensions.depth - cabinet.data.boardThickness) * 10;
    field('setback').value = 70;
    report();
    dialog.showModal();
  };
}
