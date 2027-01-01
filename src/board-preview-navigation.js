export function setupBoardPreviewNavigation(svg, zoomIn, zoomOut, fit) {
  const { width, height } = svg.viewBox.baseVal;
  const minZoom = 1, maxZoom = 16;
  let zoom = minZoom, left = 0, top = 0;
  let drag = null, dragged = false;

  function setView(nextZoom, x, y) {
    zoom = nextZoom;
    const viewWidth = width / zoom, viewHeight = height / zoom;
    left = Math.max(0, Math.min(width - viewWidth, x));
    top = Math.max(0, Math.min(height - viewHeight, y));
    svg.setAttribute('viewBox', [left, top, viewWidth, viewHeight].join(' '));
    zoomIn.disabled = zoom >= maxZoom;
    zoomOut.disabled = fit.disabled = zoom <= minZoom;
  }

  function zoomAt(factor, x, y) {
    const nextZoom = Math.max(minZoom, Math.min(maxZoom, zoom * factor));
    const ratio = zoom / nextZoom;
    setView(nextZoom, x - (x - left) * ratio, y - (y - top) * ratio);
  }

  function reset() {
    setView(minZoom, 0, 0);
  }

  zoomIn.onclick = () => zoomAt(1.5, left + width / (2 * zoom), top + height / (2 * zoom));
  zoomOut.onclick = () => zoomAt(1 / 1.5, left + width / (2 * zoom), top + height / (2 * zoom));
  fit.onclick = reset;
  svg.addEventListener('wheel', event => {
    const matrix = svg.getScreenCTM();
    if (!matrix || !event.deltaY) return;
    event.preventDefault();
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1);
    zoomAt(Math.exp(Math.max(-1, Math.min(1, -delta / 300))), x, y);
  }, { passive: false });

  svg.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button > 2) return;
    dragged = false;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    if (event.button !== 0) event.preventDefault();
  });
  svg.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!dragged && Math.hypot(dx, dy) < 4) return;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    if (!dragged) {
      dragged = true;
      svg.setPointerCapture(event.pointerId);
      svg.classList.add('is-panning');
    }
    setView(zoom, left - dx / matrix.a, top - dy / matrix.d);
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture']) {
    svg.addEventListener(type, event => {
      if (drag?.id !== event.pointerId || (type === 'pointerleave' && dragged)) return;
      drag = null;
      svg.classList.remove('is-panning');
    });
  }
  svg.addEventListener('click', event => {
    if (!dragged) return;
    dragged = false;
    event.stopImmediatePropagation();
  }, true);
  svg.addEventListener('contextmenu', event => event.preventDefault());
  reset();
  return reset;
}
