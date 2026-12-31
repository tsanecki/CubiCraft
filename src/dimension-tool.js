import { fixedLength } from './length-units.mjs';
import { lengthUnit } from './display-units.js';
import { dimensionInView, dimensionLabel, makeAngle, makeDimension, validAngleArm, validDimension } from './dimension-data.mjs';
import { dimensionAt, drawAngle, drawDimension, svgNode } from './dimension-drawing.js';
import { angleProjection, dimensionAxis, dimensionProjection, offsetAt, pickDimension, projectPoint } from './dimension-pick.js';
import { setupStyles } from './dimension-styles.js';
import { viewZoom } from './view-cameras.mjs';

const placementThreshold = 3;
const seriesKeys = ' · Enter kończy wymiarowanie · Esc anuluje';

export function setupDimensions({ scene, getRoom, changed, canUse, historyDepth }) {
  const hint = document.getElementById('dimensionHint');
  const inspector = document.getElementById('dimensionInspector');
  const measuredValue = inspector.querySelector('[data-dimension-value]');
  const styleName = inspector.querySelector('[data-dimension-style]');
  const scope = inspector.querySelector('[data-dimension-view]');
  const offsetButton = inspector.querySelector('[data-dimension-offset]');
  const selectedAngleOptions = inspector.querySelector('[data-selected-angle]');
  const selectedExterior = selectedAngleOptions.querySelector('input');
  const layers = new Map();
  const panel = document.getElementById('dimensionPanel');
  const local = document.getElementById('dimensionLocal');
  const angleOptions = document.getElementById('angleDimensionOptions');
  const exterior = document.getElementById('dimensionExterior');
  let items = [], mode = null, start = null, firstArm = null, origin = null, hover = null;
  let series = [], seriesPlacement = null;
  let pending = null, editing = null, placementClick = null, edgeDrag = null, selected = null;
  const settings = setupStyles(document.getElementById('settingsModal'),
    document.getElementById('dimensionStyle'), refresh, historyDepth);
  local.onchange = refresh;
  exterior.onchange = refresh;
  document.getElementById('editDimensionStyles').onclick = () => {
    if (canUse()) settings.open();
  };

  function renderItem(view, layer, item, preview = false) {
    const zoom = viewZoom(view.camera, view.controls.target);
    const highlight = preview || item === selected;
    if (item.angle) {
      const projection = angleProjection(view, item);
      return projection && drawAngle(layer, projection, item, { zoom, highlight });
    }
    const p = dimensionProjection(view, item);
    if (p) return drawDimension(layer, p.first, p.last, item, item.style, {
      anchors: p.anchors, highlight, zoom, shift: (item.offsetCm ?? 0) * p.scale
    });
  }

  function draw(view) {
    const { saved, live, drawings } = layers.get(view);
    saved.replaceChildren();
    live.replaceChildren();
    drawings.length = 0;
    if (view.panel.hidden || (!items.length && !hover && !start && !pending)) return;
    for (const item of items) {
      if (item === editing || !dimensionInView(item, view.number)) continue;
      const drawing = renderItem(view, saved, item);
      if (drawing) drawings.push({ ...drawing, item });
    }
    if (mode && hover?.view === view) pick(view, hover.cursor);
    else drawPreview(view);
  }

  function drawPreview(view) {
    const layer = layers.get(view).live;
    layer.replaceChildren();
    if (!mode || view.panel.hidden) return;
    if (pending) {
      if (dimensionInView(pending, view.number)) renderItem(view, layer, pending, true);
      return;
    }
    if (start && local.checked && view !== origin) return;
    for (const item of series) {
      if (dimensionInView(item, view.number)) renderItem(view, layer, item, true);
    }
    const { camera, canvas } = view;
    const project = p => projectPoint(p, camera, canvas.clientWidth, canvas.clientHeight);
    if (mode === 'angle') {
      drawAnglePreview(view, layer, project);
      return;
    }
    const a = start && project(start);
    if (a) layer.append(svgNode('circle', {cx: a.x, cy: a.y, r: 3, fill: '#70f5d0'}));
    if (hover?.view !== view) return;
    if (hover.edge) {
      const [first, last] = hover.edge.map(project);
      if (first && last) {
        layer.append(svgNode('line', {
          x1: first.x, y1: first.y, x2: last.x, y2: last.y,
          stroke: '#70f5d0', 'stroke-width': 3, 'stroke-linecap': 'round'
        }));
        for (const point of [first, last]) {
          layer.append(svgNode('circle', { cx: point.x, cy: point.y, r: 3, fill: '#70f5d0' }));
        }
      }
      return;
    }
    const b = project(hover.point);
    if (!b) return;
    if (a) {
      const item = measurement(start, hover.point, view, origin);
      if (item && series.length) {
        if (seriesPlacement) offsetSeriesItem(item, seriesPlacement);
        const draft = svgNode('g', { opacity: 0.75 });
        renderItem(view, draft, item, true);
        layer.append(draft);
      } else if (item) renderItem(view, layer, item, true);
    }
    if (hover.snapped) drawSnap(layer, b);
  }

  function drawSnap(layer, point) {
    layer.append(svgNode('rect', {
      x: point.x - 5, y: point.y - 5, width: 10, height: 10, fill: '#11273d',
      stroke: '#70f5d0', 'stroke-width': 2
    }));
  }

  function drawAnglePreview(view, layer, project) {
    const cursor = hover?.view === view ? hover : null;
    const point = cursor && project(cursor.point);
    const vertex = start && project(start);
    const item = firstArm && cursor && angularMeasurement(cursor.point);
    if (item) renderItem(view, layer, item, true);
    else if (vertex) {
      const arm = firstArm ? project(firstArm) : point;
      if (arm) layer.append(svgNode('line', {
        x1: vertex.x, y1: vertex.y, x2: arm.x, y2: arm.y, stroke: '#70f5d0', 'stroke-width': 1.5
      }));
    }
    if (vertex) layer.append(svgNode('circle', { cx: vertex.x, cy: vertex.y, r: 3, fill: '#70f5d0' }));
    if (point && cursor.snapped) drawSnap(layer, point);
  }

  function refresh() {
    for (const view of layers.keys()) draw(view);
  }

  function select(item) {
    selected = item;
    inspector.classList.toggle('hidden', !item);
    selectedAngleOptions.hidden = !item?.angle;
    offsetButton.hidden = Boolean(item?.angle);
    selectedExterior.checked = item?.angle?.exterior ?? false;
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
  selectedExterior.onchange = () => {
    if (!selected?.angle || !canUse()) return;
    selected.angle.exterior = selectedExterior.checked;
    changed(selected);
  };
  function offset(item) {
    if (!items.includes(item) || item.angle || !canUse()) return;
    if (!mode) document.getElementById('dimensionTool').click();
    reset();
    beginPlacement(item, item);
  }
  offsetButton.onclick = () => offset(selected);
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
    const drag = edgeDrag;
    start = firstArm = origin = hover = pending = editing = placementClick = edgeDrag = null;
    series = [];
    seriesPlacement = null;
    if (drag?.view.canvas.hasPointerCapture(drag.id)) drag.view.canvas.releasePointerCapture(drag.id);
    setLocked(false);
    const name = mode === 'free' ? 'Wymiar dowolny' : 'Wymiar osiowy';
    hint.textContent = mode === 'angle' ? 'Wymiar kąta · Wskaż narożnik · Alt wyłącza przyciąganie'
      : mode === 'series' ? 'Wymiar seryjny · Wskaż pierwszy punkt' + seriesKeys
      : name + ' · Wskaż punkt lub przeciągnij krawędź · Alt wyłącza przyciąganie';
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

  function measurement(a, b, view, scopeView) {
    const item = makeDimension(a.toArray(), b.toArray(), settings.style, local.checked ? scopeView.number : null);
    if (mode === 'axis' || mode === 'series') {
      item.axis = series[0]?.axis ?? dimensionAxis(view, a, b);
      if (!item.axis) return null;
    }
    return validDimension(item) ? item : null;
  }

  function beginMeasurement(a, b, view, event, scopeView = view) {
    const item = measurement(a, b, view, scopeView);
    if (!item) return false;
    placementClick = { view, x: event.clientX, y: event.clientY };
    beginPlacement(item);
    return true;
  }

  function angularMeasurement(point) {
    const item = makeAngle(start.toArray(), firstArm.toArray(), point.toArray(), settings.style,
      local.checked ? origin.number : null, exterior.checked);
    return validDimension(item) ? item : null;
  }

  function chooseAnglePoint(view, point) {
    if (!start) {
      start = point.clone();
      origin = view;
      hint.textContent = 'Wskaż pierwsze ramię · Esc anuluje';
    } else if (!firstArm) {
      if (!validAngleArm(start.toArray(), point.toArray())) return;
      firstArm = point.clone();
      hint.textContent = 'Wskaż drugie ramię · Esc anuluje';
    } else {
      const item = angularMeasurement(point);
      if (!item) return;
      items.push(item);
      reset();
      changed(item);
      return;
    }
    for (const pane of layers.keys()) drawPreview(pane);
  }

  function chooseSeriesPoint(view, point, event) {
    if (!start) {
      start = point.clone();
      origin = view;
      hint.textContent = 'Wskaż drugi punkt' + seriesKeys;
    } else {
      const item = measurement(start, point, view, origin);
      if (!item) return;
      if (seriesPlacement) offsetSeriesItem(item, seriesPlacement);
      if (!series.length) placementClick = { view, x: event.clientX, y: event.clientY };
      series.push(item);
      start = point.clone();
      setLocked(true);
      hint.textContent = 'Kliknij kolejny punkt lub przesuń kursor, aby odsunąć wymiary' + seriesKeys;
    }
    for (const pane of layers.keys()) drawPreview(pane);
  }

  function offsetSeriesItem(item, { view, cursor }) {
    const projection = dimensionProjection(view, item);
    if (projection) item.offsetCm = fixedLength(offsetAt(projection, cursor));
  }

  function placeSeries(view, event) {
    if (atPlacementClick(view, event)) return;
    placementClick = null;
    const rect = view.canvas.getBoundingClientRect();
    seriesPlacement = { view, cursor: { x: event.clientX - rect.left, y: event.clientY - rect.top } };
    // Measure each offset from the same cursor so parallel segments share a dimension line.
    for (const item of series) offsetSeriesItem(item, seriesPlacement);
  }

  function atPlacementClick(view, event) {
    return placementClick?.view === view && Math.hypot(event.clientX - placementClick.x,
      event.clientY - placementClick.y) < placementThreshold;
  }

  function place(view, event) {
    if (!dimensionInView(pending, view.number)) return false;
    const p = dimensionProjection(view, pending);
    if (!p) return false;
    const rect = view.canvas.getBoundingClientRect();
    const cursor = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    // A snapped point can be several pixels away from the actual click.
    if (atPlacementClick(view, event)) return true;
    placementClick = null;
    pending.offsetCm = fixedLength(offsetAt(p, cursor));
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
    if (event.key === 'Enter' && (pending || series.length) && canUse() && !event.repeat
      && !event.target.closest?.('input, textarea, select, dialog, [contenteditable]')) {
      event.preventDefault();
      if (pending) commit();
      else {
        const last = series.at(-1);
        items.push(...series);
        reset();
        changed(last);
      }
    }
  });

  function pick(view, event) {
    const rect = view.canvas.getBoundingClientRect();
    const meshes = [], lines = [];
    const hidden = new Set();
    for (const wall of getRoom()?.walls ?? []) {
      if (!view.shows(wall)) wall.mesh.traverse(node => hidden.add(node));
    }
    scene.updateMatrixWorld(true);
    scene.traverseVisible(node => {
      if (node.isMesh && !hidden.has(node)) meshes.push(node);
      else if (node.isLine && node.userData.sceneNode && view.type !== 'plan' && view.detail === 'color') lines.push(node);
    });
    const result = pickDimension(view, meshes,
      { x: event.clientX - rect.left, y: event.clientY - rect.top }, start, !event.altKey, lines,
      mode === 'angle' || mode === 'series' ? Boolean(start) : !start);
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
      if (!mode || !canUse()) return;
      if (event.buttons && (edgeDrag?.id !== event.pointerId || edgeDrag.view !== view)) return;
      if (pending) {
        place(view, event);
        return;
      }
      const placingSeries = series.length && dimensionInView(series[0], view.number);
      if (placingSeries) placeSeries(view, event);
      pick(view, event);
      if (placingSeries) {
        for (const pane of layers.keys()) if (pane !== view) drawPreview(pane);
      }
    });
    canvas.addEventListener('pointerleave', () => {
      if (hover?.view === view) { hover = null; drawPreview(view); }
    });
    canvas.addEventListener('pointerdown', event => {
      if (!mode || event.button !== 0 || !event.isPrimary) return;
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
          const target = mode === 'angle' ? (firstArm ? 'drugie ramię' : 'pierwsze ramię')
            : mode === 'series' && series.length ? 'kolejny punkt' : 'drugi punkt';
          hint.textContent = 'Wskaż ' + target + ' w widoku ' + origin.number
            + (mode === 'series' ? seriesKeys : ' · Esc anuluje');
          return;
        }
      }
      pick(view, event);
      if (!hover) return;
      if (mode === 'angle') {
        chooseAnglePoint(view, hover.point);
        return;
      }
      if (mode === 'series') {
        chooseSeriesPoint(view, hover.point, event);
        return;
      }
      if (hover.edge) {
        if (beginMeasurement(...hover.edge, view, event)) {
          edgeDrag = { view, id: event.pointerId, x: event.clientX, y: event.clientY };
          if (event.isTrusted) canvas.setPointerCapture(event.pointerId);
        }
        return;
      }
      if (!start) {
        start = hover.point.clone();
        origin = view;
        hint.textContent = 'Wskaż drugi punkt · Alt wyłącza przyciąganie · Esc anuluje';
        for (const pane of layers.keys()) drawPreview(pane);
        return;
      }
      beginMeasurement(start, hover.point, view, event, origin);
    }, { capture: true });

    canvas.addEventListener('pointerup', event => {
      if (edgeDrag?.view !== view || edgeDrag.id !== event.pointerId || event.button !== 0) return;
      const drag = edgeDrag;
      edgeDrag = null;
      if (pending && canUse() && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) >= placementThreshold
        && place(view, event)) commit();
    });
    for (const type of ['pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(type, event => {
        if (edgeDrag?.view === view && edgeDrag.id === event.pointerId) reset();
      });
    }
  }

  return {
    bind, draw, edit, remove, select, offset,
    pickSaved(view, event) {
      if (view.panel.hidden || (mode && (start || pending))) return;
      const { drawings, pressedDimension } = layers.get(view);
      const item = dimensionAt(drawings, event.clientX, event.clientY);
      return !mode || item === pressedDimension ? item : undefined;
    },
    openSettings: settings.open,
    get objects() { return items; },
    replace(objects) {
      items = objects.filter(o => o.type === 'dimension').map(item =>
        item.style ? item : makeDimension(item.a, item.b, settings.legacy, null));
      reset();
      select(null);
    },
    setMode(value) {
      mode = value;
      panel.classList.toggle('hidden', !mode);
      angleOptions.hidden = mode !== 'angle';
      hint.classList.toggle('hidden', !mode);
      document.getElementById('viewport').classList.toggle('measuring', Boolean(mode));
      reset();
    },
    cancel() {
      if (!start && !pending) return false;
      reset();
      return true;
    }
  };
}
