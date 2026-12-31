export function setupViewSplitters(grid, isDragging) {
  const ratios = { 3: { column: 0.5, row: 0.5 }, 4: { column: 0.5, row: 0.5 } };
  let count = 1, gesture;

  function makeDivider(axis, orientation, coordinate, size, minimum, keys, label) {
    const element = document.createElement('div');
    element.className = 'view-divider';
    element.dataset.axis = axis;
    element.hidden = true;
    element.tabIndex = 0;
    element.setAttribute('role', 'separator');
    element.setAttribute('aria-orientation', orientation);
    element.setAttribute('aria-label', label);
    grid.append(element);

    function limits() {
      const available = Math.max(1, grid[size] - element[size]);
      const min = Math.min(0.5, minimum / available);
      return { available, min, max: 1 - min };
    }
    const clamp = (ratio, { min, max }) => Math.max(min, Math.min(max, ratio));

    function render() {
      if (count === 1) return;
      const range = limits();
      const ratio = clamp(ratios[count][axis], range);
      grid.style.setProperty(`--view-${axis}-first`, `${ratio}fr`);
      grid.style.setProperty(`--view-${axis}-second`, `${1 - ratio}fr`);
      element.setAttribute('aria-valuemin', Math.round(range.min * 100));
      element.setAttribute('aria-valuemax', Math.round(range.max * 100));
      element.setAttribute('aria-valuenow', Math.round(ratio * 100));
    }

    element.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || gesture || isDragging()) return;
      element.setPointerCapture(event.pointerId);
      if (!element.hasPointerCapture(event.pointerId)) return;
      const range = limits();
      const start = event[coordinate];
      const ratio = clamp(ratios[count][axis], range);
      gesture = { element, id: event.pointerId, start, ratio };
      element.focus({ preventScroll: true });
    });
    element.addEventListener('pointermove', event => {
      if (gesture?.element !== element || gesture.id !== event.pointerId) return;
      const range = limits();
      ratios[count][axis] = clamp(gesture.ratio + (event[coordinate] - gesture.start) / range.available, range);
      render();
    });
    element.addEventListener('lostpointercapture', event => {
      if (gesture?.id === event.pointerId) gesture = null;
    });
    element.addEventListener('keydown', event => {
      if (gesture || isDragging() || ![...keys, 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const range = limits();
      const ratio = clamp(ratios[count][axis], range);
      const next = event.key === 'Home' ? range.min : event.key === 'End' ? range.max
        : ratio + (event.key === keys[0] ? -0.05 : 0.05);
      ratios[count][axis] = clamp(next, range);
      render();
    });
    return { element, render };
  }

  const column = makeDivider('column', 'vertical', 'clientX', 'clientWidth', 190, ['ArrowLeft', 'ArrowRight'], 'Szerokość widoków');
  const row = makeDivider('row', 'horizontal', 'clientY', 'clientHeight', 140, ['ArrowUp', 'ArrowDown'], 'Wysokość widoków');
  const render = () => { column.render(); row.render(); };
  new ResizeObserver(render).observe(grid);

  return {
    layout(next) {
      count = next;
      column.element.hidden = row.element.hidden = count === 1;
      column.element.setAttribute('aria-controls', count === 4 ? 'cameraView1 cameraView3' : 'cameraView1');
      row.element.setAttribute('aria-controls', count === 4 ? 'cameraView1 cameraView2' : 'cameraView2');
      render();
    },
    get resizing() { return Boolean(gesture); }
  };
}
