import { automaticMachiningLabel } from './automatic-machining-label.mjs';
import { displayLength, formatLength, modelLength, readLength } from './display-units.js';
import { boardMachining, machiningNames, operationOutlines, operationError, rectanglePoints, isEdgeFace, faceDimensions } from './board-machining.mjs';

import { mergeRunnerOperations } from './runner-machining.mjs';
import { setupBoardPreviewNavigation } from './board-preview-navigation.js';

const svgNs = 'http://www.w3.org/2000/svg';
const pathData = (ring, project, close = true) => 'M' + ring.map(vertex => project(vertex).join(' ')).join(' L') + (close ? ' Z' : '');

export function setupBoardMachining(dialog, readDimensions, booleanOutline, readAutomatic = () => []) {
  const panel = dialog.querySelector('.board-machining');
  const find = name => panel.querySelector('[data-' + name + ']');
  const face = find('machining-face'), shape = find('machining-type'), mode = find('machining-mode');
  const edit = find('machining-edit'), points = find('machining-points'), list = find('machining-list');
  const error = find('machining-error'), svg = panel.querySelector('svg');
  const resetPreview = setupBoardPreviewNavigation(svg, find('machining-zoom-in'), find('machining-zoom-out'), find('machining-fit'));
  const surface = find('machining-surface'), targets = find('machining-targets'), draftPreview = find('machining-draft');
  const dimensionsPreview = find('machining-dimensions'), hint = find('machining-hint');
  const outline = find('boolean-outline'), booleanClip = find('boolean-clip');
  const values = Object.fromEntries([...edit.querySelectorAll('[data-machining-value]')]
    .map(input => [input.dataset.machiningValue, input]));
  const groups = [...edit.querySelectorAll('[data-machining-group]')];
  // Only manual operations are editable and returned by values().
  let operations = [], active, previousFace = 'A', renderedSurface, readOnly = false, autoTab = false;
  let selectedAutomatic = null;
  const manualTab = find('machining-manual'), automaticTab = find('machining-auto');
  const booleanPanel = dialog.querySelector('[data-boolean-editor]');
  let booleanAvailable = false;
  function updateTabs() {
    manualTab.setAttribute('aria-pressed', String(!autoTab));
    automaticTab.setAttribute('aria-pressed', String(autoTab));
    find('add-cut').hidden = readOnly || autoTab;
    find('add-cut').textContent = isEdgeFace(face.value) ? '+ Otwór czołowy' : '+ Wycięcie';
    find('add-groove').hidden = readOnly || autoTab || isEdgeFace(face.value);
    booleanPanel.hidden = autoTab || !booleanAvailable;
  }
  function switchTab(next) {
    if (!commit()) return;
    if (next !== autoTab) selectedAutomatic = null;
    autoTab = next;
    if (next) {
      const automatic = readAutomatic();
      const nextFace = automatic.some(op => op.face === face.value) ? face.value : automatic[0]?.face ?? 'A';
      if (nextFace !== face.value) {
        face.value = previousFace = nextFace;
        resetPreview();
      }
    }
    refresh();
  }
  manualTab.onclick = () => switchTab(false);
  automaticTab.onclick = () => switchTab(true);

  function report(message = '') {
    error.textContent = message;
    error.hidden = !message;
  }

  function pointList() {
    const text = points.value.trim();
    return text ? text.split(/\r?\n/).filter(line => line.trim()).map(line =>
      line.trim().split(/\s+/).map(value => modelLength(Number(value.replace(',', '.'))))) : [];
  }

  function writePoints(vertices = []) {
    points.value = vertices.map(vertex => vertex.map(value => displayLength(value)).join(' ')).join('\n');
  }

  function readOperation() {
    const number = name => readLength(values[name]);
    const type = isEdgeFace(face.value) ? 'circle' : active.type;
    const base = { type, face: face.value, depth: mode.value === 'through' ? null : number('depth') };
    const position = [number('x'), number('z')];
    if (type === 'circle') return { ...base, center: position, diameter: number('diameter') };
    if (type === 'rectangle') return { ...base, corner: position, width: number('width'), height: number('height') };
    if (type === 'polygon') return { ...base, points: pointList() };
    const count = values.count.valueAsNumber;
    return { ...base, start: position, end: [number('endX'), number('endZ')],
      width: number('grooveWidth'), count, spacing: count === 1 ? 0 : number('spacing') };
  }

  function previewTransform(dimensions) {
    dimensions = faceDimensions(dimensions, face.value);
    const length = dimensions.length > 0 ? dimensions.length : 60;
    const width = dimensions.width > 0 ? dimensions.width : 60;
    const scale = Math.min(570 / length, 210 / width);
    const left = (640 - scale * length) / 2, top = (260 - scale * width) / 2;
    const reverse = face.value === 'B';
    return {
      left, top, length: scale * length, width: scale * width,
      project: ([x, z]) => [left + scale * (reverse ? length - x : x), top + scale * z],
      unproject: ({ x, y }) => {
        const boardX = (x - left) / scale;
        return [reverse ? length - boardX : boardX, (y - top) / scale];
      }
    };
  }

  function drawPath(parent, data, attributes) {
    const path = document.createElementNS(svgNs, 'path');
    path.setAttribute('d', data);
    for (const [key, value] of Object.entries(attributes)) path.setAttribute(key, value);
    parent.append(path);
  }

  function renderSurface(dimensions, transform, automatic) {
    const key = [dimensions.length, dimensions.width, dimensions.thickness, face.value, active?.index, autoTab].join('/');
    if (renderedSurface?.key === key && renderedSurface.operations === operations
      && renderedSurface.automatic === automatic) return;
    renderedSurface = { key, operations, automatic };
    const edge = isEdgeFace(face.value);
    const { length, width, thickness } = faceDimensions(dimensions, face.value);
    const { left, top, length: screenLength, width: screenWidth, project } = transform;
    const stock = find('stock-clip');
    for (const [key, value] of Object.entries({ x: left, y: top, width: screenLength, height: screenWidth })) {
      stock.setAttribute(key, value);
    }
    let layers;
    const saved = autoTab ? automatic : operations.filter((_, index) => index !== active?.index);
    if (!edge && saved.length && [length, width, thickness].every(value => value > 0)) {
      try { ({ layers } = boardMachining(dimensions, saved)); }
      catch { /* Keep the editable outlines if the current dimensions cannot be rendered. */ }
    }
    surface.replaceChildren();
    targets.replaceChildren();
    if (layers) {
      // Draw the deepest cross-section first. The nearer layers cover it wherever material remains.
      const topFace = face.value === 'A';
      for (const { from, to, solid } of topFace ? layers : layers.slice().reverse()) {
        if (!solid.length) continue;
        const depth = topFace ? thickness - to : from;
        drawPath(surface, solid.flat().map(ring => pathData(ring, project)).join(' '), {
          fill: depth ? '#316985' : '#3c3028', stroke: depth ? '#91c6fa' : '#ddba91',
          'fill-rule': 'evenodd', 'stroke-width': 1.5
        });
      }
    } else {
      drawPath(surface, pathData(rectanglePoints(0, 0, length > 0 ? length : 60, width > 0 ? width : 60), project),
        { fill: '#3c3028', stroke: '#ddba91', 'stroke-width': 1.5 });
    }
    if (!autoTab) operations.forEach((op, index) => {
      if (op.face !== face.value || index === active?.index) return;
      for (const ring of operationOutlines(op)) {
        drawPath(targets, pathData(ring, project), {
          fill: layers ? 'transparent' : '#316985', 'data-operation-index': index
        });
      }
    });
    if (autoTab) automatic.filter(op => op.face === face.value).forEach((op, index) => {
      for (const ring of operationOutlines(op)) {
        drawPath(targets, pathData(ring, project), {
          fill: '#316985', stroke: '#70f5d0', 'stroke-width': 1, 'pointer-events': 'none'
        });
      }
      // A screen-sized crosshair identifies the true centre of each hole.
      const [x, y] = project(op.center);
      drawPath(targets, `M${x - 4} ${y} H${x + 4} M${x} ${y - 4} V${y + 4}`, {
        fill: 'none', stroke: '#70f5d0', 'stroke-width': 1, 'pointer-events': 'none'
      });
      const label = document.createElementNS(svgNs, 'text');
      label.setAttribute('x', x + 5);
      label.setAttribute('y', y - 5);
      label.setAttribute('fill', '#70f5d0');
      label.setAttribute('font-size', '10');
      label.setAttribute('pointer-events', 'none');
      label.textContent = String(index + 1);
      targets.append(label);
    });
  }

  function renderPreview() {
    const dimensions = readDimensions();
    const automatic = readAutomatic();
    const transform = previewTransform(dimensions);
    const { project } = transform;
    renderSurface(dimensions, transform, automatic);
    refreshList(automatic, dimensions, transform);
    updateTabs();
    const rings = isEdgeFace(face.value) || autoTab ? [] : booleanOutline(dimensions, operations);
    const path = rings?.map(ring => pathData(ring, project)).join('') ?? '';
    outline.setAttribute('d', path);
    booleanClip.setAttribute('d', path);
    if (path || rings === null) surface.setAttribute('clip-path', 'url(#boardBooleanStock)');
    else surface.removeAttribute('clip-path');
    const [x0, y0] = project([0, 0]);
    const origin = find('machining-origin');
    origin.setAttribute('cx', x0);
    origin.setAttribute('cy', y0);
    draftPreview.replaceChildren();
    if (active) {
      const operation = readOperation();
      for (const ring of operationOutlines(operation)) {
        const valid = ring.filter(vertex => vertex.length === 2 && vertex.every(Number.isFinite));
        if (!valid.length) continue;
        const open = operation.type === 'polygon' && !active.closed;
        drawPath(draftPreview, pathData(valid, project, !open), {
          class: 'machining-draft', fill: open ? 'none' : operation.depth === null ? '#152031' : '#316985'
        });
        if (open) {
          for (const vertex of valid) {
            const [x, y] = project(vertex);
            const marker = document.createElementNS(svgNs, 'circle');
            marker.setAttribute('cx', x);
            marker.setAttribute('cy', y);
            marker.setAttribute('r', 3);
            marker.setAttribute('fill', '#ffd283');
            draftPreview.append(marker);
          }
        }
      }
    }

    if (autoTab) return;
    hint.textContent = !active ? (isEdgeFace(face.value) ? 'X: od początku krawędzi, Z: od powierzchni B.' : 'Zielona kropka oznacza X = 0, Z = 0 na obu stronach.')
      : active.type === 'groove' ? (active.next === 'start' ? 'Wskaż początek rowka.' : 'Wskaż koniec rowka.')
      : active.type === 'polygon' ? (active.closed ? 'Obrys jest zamknięty.' : 'Wskaż kolejne punkty obrysu.')
      : active.type === 'circle' ? 'Wskaż środek otworu.' : 'Wskaż narożnik wycięcia.';
  }

  function renderAutomaticDimensions(operation, dimensions, transform) {
    dimensionsPreview.replaceChildren();
    if (!autoTab) return;
    if (!operation) {
      hint.textContent = 'Wybierz otwór z listy, aby zobaczyć jego odległości od krawędzi.';
      return;
    }

    const { length, width } = faceDimensions(dimensions, operation.face);
    const [centerX, centerZ] = operation.center;
    const { left, top, length: screenLength, width: screenWidth, project } = transform;
    const [x, y] = project(operation.center);
    const right = left + screenLength, bottom = top + screenWidth;
    const reverse = operation.face === 'B';
    const distances = [reverse ? length - centerX : centerX, reverse ? centerX : length - centerX,
      centerZ, width - centerZ].map(value => formatLength(value));

    drawPath(dimensionsPreview, `M${left} ${y} H${right} M${x} ${top} V${bottom}`, {
      fill: 'none', stroke: 'currentColor', 'stroke-width': 1, 'stroke-dasharray': '4 2'
    });
    const marker = document.createElementNS(svgNs, 'circle');
    marker.setAttribute('cx', x);
    marker.setAttribute('cy', y);
    marker.setAttribute('r', 5);
    marker.setAttribute('fill', '#111827');
    marker.setAttribute('stroke', 'currentColor');
    marker.setAttribute('stroke-width', 2);
    dimensionsPreview.append(marker);

    const horizontalY = screenWidth < 18 ? (top + bottom) / 2 + 4
      : Math.max(top + 12, Math.min(bottom - 4, y - 6));
    const verticalX = Math.max(48, Math.min(592, x));
    const labels = [
      [Math.max(8, Math.min(left + 5, x - 68)), horizontalY, 'start'],
      [Math.min(632, Math.max(right - 5, x + 68)), horizontalY, 'end'],
      [verticalX, top - 7, 'middle'],
      [verticalX, bottom + 15, 'middle']
    ];
    labels.forEach(([labelX, labelY, anchor], index) => {
      const label = document.createElementNS(svgNs, 'text');
      label.setAttribute('x', labelX);
      label.setAttribute('y', labelY);
      label.setAttribute('text-anchor', anchor);
      label.textContent = distances[index];
      dimensionsPreview.append(label);
    });

    hint.textContent = 'Odległości do środka od krawędzi w podglądzie · lewa ' + distances[0]
      + ' · prawa ' + distances[1] + ' · górna ' + distances[2] + ' · dolna ' + distances[3] + '.';
  }

  function showFields(container, visible) {
    container.hidden = !visible;
    for (const input of container.querySelectorAll('input, select, textarea')) input.disabled = !visible;
  }

  function refreshFields() {
    showFields(edit, Boolean(active));
    if (!active) return;
    const { type, index } = active;
    const count = values.count.valueAsNumber;
    find('machining-title').textContent = machiningNames[type];
    showFields(find('machining-shapes'), type !== 'groove' && !isEdgeFace(face.value));
    showFields(find('machining-depth-field'), mode.value === 'blind');
    for (const group of groups) {
      const kind = group.dataset.machiningGroup;
      showFields(group, kind === type || (kind === 'position' && type !== 'polygon'));
    }
    showFields(find('machining-spacing'), type === 'groove' && count > 1);
    find('machining-remove').hidden = index >= operations.length;
    const location = type === 'circle' ? 'Środek' : type === 'rectangle' ? 'Narożnik' : 'Początek';
    find('machining-x').textContent = location + ' X';
    find('machining-z').textContent = location + ' Z';
  }

  function refreshList(automatic, dimensions, transform) {
    list.replaceChildren();
    for (const option of face.options) {
      const count = automatic.filter(op => op.face === option.value).length;
      const label = { A: 'A · góra', B: 'B · spód', X0: 'Czoło X = 0', X1: 'Czoło X = L', Z0: 'Czoło Z = 0', Z1: 'Czoło Z = W' }[option.value];
      option.textContent = autoTab ? label + ' (' + count + ')' : label;
    }
    if (!autoTab) operations.forEach((operation, index) => {
      if (operation.face !== face.value) return;
      const row = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'outline-button';
      const label = operation.type === 'groove' && operation.count > 1 ? 'Rowki × ' + operation.count : machiningNames[operation.type];
      const depth = operation.depth === null ? 'na wylot' : formatLength(operation.depth);
      button.textContent = label + ' · ' + depth;
      button.setAttribute('aria-pressed', String(active?.index === index));
      button.onclick = () => open(index);
      row.append(button);
      list.append(row);
    });
    const visibleAutomatic = autoTab ? automatic.filter(op => op.face === face.value) : [];
    if (!visibleAutomatic[selectedAutomatic]) selectedAutomatic = null;
    renderAutomaticDimensions(visibleAutomatic[selectedAutomatic], dimensions, transform);
    visibleAutomatic.forEach((op, index) => {
      const row = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'outline-button runner-machining-row';
      button.textContent = automaticMachiningLabel(op) + ' ' + (index + 1) + ' · Ø' + formatLength(op.diameter)
        + ' · X: ' + formatLength(op.center[0]) + ' · Z: ' + formatLength(op.center[1])
        + (isEdgeFace(op.face) ? '' : ' · od końca X: ' + formatLength(dimensions.length - op.center[0]))
        + ' · ' + (op.depth === null ? 'na wylot' : 'gł. ' + formatLength(op.depth));
      button.setAttribute('aria-pressed', String(selectedAutomatic === index));
      button.onclick = () => {
        list.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
        selectedAutomatic = index;
        button.setAttribute('aria-pressed', 'true');
        renderAutomaticDimensions(op, dimensions, transform);
      };
      row.append(button);
      list.append(row);
    });
  }

  function refresh() {
    refreshFields();
    renderPreview();
  }

  function commit() {
    if (!active) return true;
    const operation = readOperation();
    const draft = operations.slice();
    draft[active.index] = operation;
    let message;
    try { message = boardMachining(readDimensions(), mergeRunnerOperations({ machining: draft }, readAutomatic()).machining).error; }
    catch { message = 'Nie udało się obliczyć obróbki. Sprawdź wymiary oraz położenie wycięcia.'; }
    if (message) {
      report(message);
      error.scrollIntoView({ block: 'nearest' });
      return false;
    }
    operations = draft;
    active = null;
    report();
    refresh();
    return true;
  }

  function open(index, newType) {
    if (readOnly || autoTab || (active?.index === index && !newType)) return;
    if (!commit()) return;
    if (newType) index = operations.length;
    const operation = operations[index];
    const type = operation?.type ?? newType;
    const { length, width, thickness } = faceDimensions(readDimensions(), face.value);
    active = { index, type, closed: Boolean(operation?.points), next: 'start' };
    shape.value = type === 'groove' ? 'circle' : type;
    mode.value = (operation ? operation.depth === null : type !== 'groove' && !isEdgeFace(face.value)) ? 'through' : 'blind';
    const start = operation?.center ?? operation?.corner ?? operation?.start ?? [length / 4, width / 2];
    const end = operation?.end ?? [length * 3 / 4, width / 2];
    const initial = {
      x: start[0], z: start[1], endX: end[0], endZ: end[1],
      diameter: Math.min(isEdgeFace(face.value) ? 0.8 : 3.5, length / 2, width / 2),
      width: Math.min(5, length / 2), height: Math.min(5, width / 2),
      grooveWidth: Math.min(0.6, width / 2),
      depth: operation?.depth ?? thickness / 3, spacing: 2
    };
    if (operation?.type === 'circle') initial.diameter = operation.diameter;
    if (operation?.type === 'rectangle') {
      initial.width = operation.width;
      initial.height = operation.height;
    }
    if (operation?.type === 'groove') {
      initial.grooveWidth = operation.width;
      if (operation.count > 1) initial.spacing = operation.spacing;
    }
    for (const [name, value] of Object.entries(initial)) values[name].value = displayLength(value);
    values.count.value = operation?.count ?? 1;
    writePoints(operation?.points);
    report();
    refresh();
  }

  face.onchange = () => {
    const selected = face.value;
    face.value = previousFace;
    if (!commit()) return;
    if (selected !== previousFace) {
      selectedAutomatic = null;
      resetPreview();
    }
    face.value = previousFace = selected;
    refresh();
  };
  find('add-cut').onclick = () => open(operations.length, 'circle');
  find('add-groove').onclick = () => open(operations.length, 'groove');
  find('machining-apply').onclick = commit;
  find('machining-cancel').onclick = () => { active = null; report(); refresh(); };
  find('machining-remove').onclick = () => {
    operations = operations.filter((_, index) => index !== active.index);
    active = null;
    report();
    refresh();
  };
  find('machining-undo').onclick = () => {
    writePoints(pointList().slice(0, -1));
    active.closed = false;
    report();
    renderPreview();
  };
  find('machining-clear').onclick = () => { writePoints(); active.closed = false; report(); renderPreview(); };
  find('machining-close').onclick = () => {
    const message = operationError(readOperation(), readDimensions().thickness);
    if (message) return report(message);
    active.closed = true;
    report();
    renderPreview();
  };
  edit.addEventListener('input', event => {
    if (!active) return;
    if (event.target === shape) active.type = shape.value;
    if (event.target === points) active.closed = false;
    report();
    refreshFields();
    renderPreview();
  });
  svg.addEventListener('click', event => {
    if (!active) {
      const item = event.target.closest('[data-operation-index]');
      if (item) open(Number(item.dataset.operationIndex));
      return;
    }
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const [x, z] = previewTransform(readDimensions()).unproject(new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()))
      .map(value => Math.round(value * 100) / 100);
    if (active.type === 'polygon') {
      if (active.closed) return;
      writePoints([...pointList(), [x, z]]);
    } else if (active.type === 'groove' && active.next === 'end') {
      values.endX.value = displayLength(x);
      values.endZ.value = displayLength(z);
      active.next = 'start';
    } else {
      values.x.value = displayLength(x);
      values.z.value = displayLength(z);
      active.next = 'end';
    }
    report();
    renderPreview();
  });

  return {
    load(saved, viewOnly = false) {
      operations = saved?.slice() ?? [];
      active = null;
      selectedAutomatic = null;
      resetPreview();
      readOnly = viewOnly;
      booleanAvailable = !booleanPanel.hidden;
      autoTab = readOnly || readAutomatic().length > 0;
      face.value = previousFace = autoTab ? readAutomatic()[0]?.face ?? 'A' : 'A';
      report();
      refresh();
    },
    commit,
    values: () => operations,
    renderPreview
  };
}
