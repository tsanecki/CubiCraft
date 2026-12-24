import { lengthUnit } from './display-units.js';
import { dimensionInView, dimensionLabel, makeDimension, validDimension } from './dimension-data.mjs';
import { dimensionAt, drawDimension, svgNode } from './dimension-drawing.js';
import { dimensionProjection, offsetAt, pickDimension, projectPoint } from './dimension-pick.js';
import { setupStyles } from './dimension-styles.js';
import { viewZoom } from './view-cameras.mjs';

export function setupDimensions({ scene, getRoom, changed, canUse }) {
  const hint = document.getElementById('dimensionHint');
  const inspector = document.getElementById('dimensionInspector');
  const measuredValue = inspector.querySelector('[data-dimension-value]');
  const styleName = inspector.querySelector('[data-dimension-style]');
  const scope = inspector.querySelector('[data-dimension-view]');
  const layers = new Map();
  const panel = document.getElementById('dimensionPanel');
  const local = document.getElementById('dimensionLocal');
  let items = [], active = false, start = null, origin = null, hover = null;
  let pending = null, editing = null, secondClick = null, selected = null;
  const settings = setupStyles(document.getElementById('settingsModal'),
    document.getElementById('dimensionStyle'), refresh);
  local.onchange = refresh;
  document.getElementById('editDimensionStyles').onclick = () => {
    if (canUse()) settings.open();
  };

  function renderItem(view, layer, item, preview = false) {
    const p = dimensionProjection(view, item);
    if (p) return drawDimension(layer, p.first, p.last, item, item.style, {
      highlight: preview || item === selected,
      shift: (item.offsetCm ?? 0) * p.scale,
      zoom: viewZoom(view.camera, view.controls.target)
    });
  }

  function draw(view) {
    const { saved, live, drawings } = layers.get(view);
    saved.replaceChildren();
    live.replaceChildren();
    drawings.length = 0;
    if (view.panel.hidden || (!items.length && !hover && !start)) return;
    for (const item of items) {
      if (item === editing || !dimensionInView(item, view.number)) continue;
      const drawing = renderItem(view, saved, item);
      if (drawing) drawings.push({ ...drawing, item });
    }
    if (active && hover?.view === view) pick(view, hover.cursor);
    else drawPreview(view);
  }

  function drawPreview(view) {
    const layer = layers.get(view).live;
    layer.replaceChildren();
    if (!active || view.panel.hidden) return;
    if (pending) {
      if (dimensionInView(pending, view.number)) renderItem(view, layer, pending, true);
      return;
    }
    if (start && local.checked && view !== origin) return;
    const { camera, canvas } = view;
    const project = p => projectPoint(p, camera, canvas.clientWidth, canvas.clientHeight);
    const a = start && project(start);
    if (a) layer.append(svgNode('circle', {cx: a.x, cy: a.y, r: 3, fill: '#70f5d0'}));
    if (hover?.view !== view) return;
    const b = project(hover.point);
    if (!b) return;
    if (a) drawDimension(layer, a, b, { a: start.toArray(), b: hover.point.toArray() }, settings.style, {
      highlight: true,
      zoom: viewZoom(camera, view.controls.target)
    });
    if (hover.snapped) layer.append(svgNode('rect', {
      x: b.x - 5, y: b.y - 5, width: 10, height: 10, fill: '#11273d',
      stroke: '#70f5d0', 'stroke-width': 2
    }));
  }

  function refresh() {
    for (const view of layers.keys()) draw(view);
  }

  function select(item) {
    selected = item;
    inspector.classList.toggle('hidden', !item);
    if (item) {
      measuredValue.textContent = dimensionLabel(item, lengthUnit());
      styleName.textContent = item.style.name;
      scope.textContent = item.view ? 'Widok ' + item.view : 'Wszystkie widoki';
    }
    refresh();
  }

  function edit(item) {
    if (!items.includes(item) || !canUse()) return;
    if (start || pending) reset();
    settings.openForDimension(item, (style, text) => {
      const updated = { ...item, style: makeDimension(item.a, item.b, style, item.view).style };
      if (text) updated.labelOverride = text;
      else delete updated.labelOverride;
      if (!validDimension(updated)) return;
      Object.assign(item, updated);
      if (!text) delete item.labelOverride;
      changed(item);
    });
  }

  inspector.querySelector('[data-dimension-edit]').onclick = () => edit(selected);
  inspector.querySelector('[data-dimension-offset]').onclick = () => {
    if (!selected || !canUse()) return;
    if (!active) document.getElementById('dimensionTool').click();
    reset();
    beginPlacement(selected, selected);
  };
  function remove(item) {
    const index = items.indexOf(item);
    if (index < 0 || !canUse()) return false;
    if (item === editing) reset();
    items.splice(index, 1);
    changed(null);
    return true;
  }
  inspector.querySelector('[data-dimension-remove]').onclick = () => remove(selected);

  function setLocked(value) {
    local.disabled = document.getElementById('dimensionStyle').disabled = value;
    document.getElementById('editDimensionStyles').disabled = value;
  }

  function reset() {
    const restore = editing;
    start = origin = hover = pending = editing = secondClick = null;
    setLocked(false);
    hint.textContent = 'Wskaż pierwszy punkt · Alt wyłącza przyciąganie · Esc kończy wymiarowanie';
    for (const view of layers.keys()) {
      if (restore) draw(view);
      else drawPreview(view);
    }
  }

  function beginPlacement(item, original = null) {
    editing = original;
    pending = { ...item, offsetCm: item.offsetCm ?? 0 };
    hover = null;
    setLocked(true);
    const where = item.view ? ' w widoku ' + item.view : '';
    hint.textContent = 'Odsuń strzałkę' + where + ' · Kliknij lub naciśnij Enter, aby zatwierdzić · Esc anuluje';
    for (const view of layers.keys()) draw(view);
  }

  function place(view, event) {
    if (!dimensionInView(pending, view.number)) return false;
    const p = dimensionProjection(view, pending);
    if (!p) return false;
    const rect = view.canvas.getBoundingClientRect();
    const cursor = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    // A snapped point can be several pixels away from the actual click.
    if (secondClick?.view === view && Math.hypot(event.clientX - secondClick.x,
        event.clientY - secondClick.y) < 3) return true;
    secondClick = null;
    pending.offsetCm = offsetAt(p, cursor);
    for (const pane of layers.keys()) drawPreview(pane);
    return true;
  }

  function commit() {
    if (!pending || !validDimension(pending)) return;
    const item = editing ?? pending;
    if (editing) editing.offsetCm = pending.offsetCm;
    else items.push(item);
    reset();
    changed(item);
  }

  window.addEventListener('keydown', event => {
    if (event.key === 'Enter' && pending && canUse() && !event.repeat
      && !event.target.closest?.('input, textarea, select, dialog, [contenteditable]')) {
      event.preventDefault();
      commit();
    }
  });

  function pick(view, event) {
    const rect = view.canvas.getBoundingClientRect();
    const meshes = [];
    const hidden = new Set(getRoom()?.walls.filter(w => !view.shows(w)).map(w => w.mesh));
    scene.updateMatrixWorld(true);
    scene.traverseVisible(node => { if (node.isMesh && !hidden.has(node)) meshes.push(node); });
    const result = pickDimension(view, meshes,
      { x: event.clientX - rect.left, y: event.clientY - rect.top }, start, !event.altKey);
    const { clientX, clientY, altKey } = event;
    hover = result && { view, ...result, cursor: {clientX, clientY, altKey} };
    drawPreview(view);
  }

  function bind(view) {
    const { canvas } = view;
    canvas.tabIndex = -1;
    const svg = svgNode('svg', { class: 'dimension-layer', 'aria-hidden': 'true' });
    const saved = svgNode('g'), live = svgNode('g');
    svg.append(saved, live);
    canvas.parentElement.append(svg);
    const pane = { saved, live, drawings: [], pressedDimension: null };
    layers.set(view, pane);
    canvas.addEventListener('pointermove', event => {
      if (!active || event.buttons || !canUse()) return;
      if (pending) place(view, event);
      else pick(view, event);
    });
    canvas.addEventListener('pointerleave', () => {
      if (hover?.view === view) { hover = null; drawPreview(view); }
    });
    canvas.addEventListener('pointerdown', event => {
      if (!active || event.button !== 0 || !event.isPrimary) return;
      event.stopImmediatePropagation();
      event.preventDefault();
      if (!canUse()) return;
      canvas.focus({ preventScroll: true });
      // Reserve clicks on completed dimensions when the measurement tool is idle.
      pane.pressedDimension = !start && !pending && !event.altKey
        ? dimensionAt(pane.drawings, event.clientX, event.clientY) : null;
      if (pane.pressedDimension) return;
      if (pending) {
        if (place(view, event)) commit();
        return;
      }
      if (start && local.checked && view !== origin) {
        if (origin.panel.hidden) reset();
        else {
          hint.textContent = 'Wskaż drugi punkt w widoku ' + origin.number + ' · Esc anuluje';
          return;
        }
      }
      pick(view, event);
      if (!hover) return;
      if (!start) {
        start = hover.point.clone();
        origin = view;
        hint.textContent = 'Wskaż drugi punkt · Alt wyłącza przyciąganie · Esc anuluje';
        for (const pane of layers.keys()) drawPreview(pane);
        return;
      }
      const item = makeDimension(start.toArray(), hover.point.toArray(), settings.style,
        local.checked ? origin.number : null);
      if (!validDimension(item)) return;
      secondClick = { view, x: event.clientX, y: event.clientY };
      beginPlacement(item);
    }, { capture: true });
  }

  return {
    bind, draw, edit, remove, select,
    pickSaved(view, event) {
      if (view.panel.hidden || (active && (start || pending))) return;
      const { drawings, pressedDimension } = layers.get(view);
      const item = dimensionAt(drawings, event.clientX, event.clientY);
      return !active || item === pressedDimension ? item : undefined;
    },
    openSettings: settings.open,
    get objects() { return items; },
    replace(objects) {
      items = objects.filter(o => o.type === 'dimension').map(item =>
        item.style ? item : makeDimension(item.a, item.b, settings.legacy, null));
      reset();
      select(null);
    },
    setActive(value) {
      active = value;
      panel.classList.toggle('hidden', !active);
      hint.classList.toggle('hidden', !active);
      document.getElementById('viewport').classList.toggle('measuring', active);
      reset();
    },
    cancel() {
      if (!start && !pending) return false;
      reset();
      return true;
    }
  };
}
