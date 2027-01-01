import { drawFrontOpeningMarks } from './front-opening-marks.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { cameraChoices, details, finishes, fitCamera, layouts, makeCamera, resizeProjection, types } from './view-cameras.mjs';
import { drawColors, displayScene, drawProjection, shownWall, syncPositions } from './view-materials.js';
import { setupViewSplitters } from './view-splitters.js';
import { furnitureViewTargets, wallsHiddenFrom } from './wall-cutaway.mjs';

function field(bar, name) {
  const label = document.createElement('label');
  const select = document.createElement('select');
  select.setAttribute('aria-label', name);
  label.append(name, select);
  bar.append(label);
  return select;
}

function options(select, choices, preferred) {
  select.replaceChildren(...choices.map(([id, label]) => new Option(label, id)));
  if (choices.some(([id]) => id === preferred)) select.value = preferred;
  select.title = select.selectedOptions[0].text;
}

const defaults = [
  ['orbit', 'orbit', 'color'], ['plan', 'north', 'wire'],
  ['plan', 'east', 'dashed'], ['axon', 'se', 'texture']
];

function makeView(grid, index, scene, getRoom, bounds, bind, tools, activate, maximizeView, viewOptions, getTargets) {
  const panel = document.createElement('section');
  panel.className = 'view';
  panel.id = 'cameraView' + (index + 1);
  panel.setAttribute('aria-label', 'Widok ' + (index + 1));
  const bar = document.createElement('div');
  bar.className = 'view-bar';
  const type = field(bar, 'Widok');
  const direction = field(bar, 'Kamera');
  const detail = field(bar, 'Wyświetlanie');
  detail.setAttribute('aria-description', 'W trybie Druciany + ukryte zasłonięte krawędzie są rysowane przerywaną linią.');
  const fit = document.createElement('button');
  fit.type = 'button';
  fit.title = 'Dopasuj widok';
  fit.setAttribute('aria-label', fit.title);
  fit.textContent = '⛶';
  const maximize = document.createElement('button');
  maximize.type = 'button';
  maximize.title = 'Zmaksymalizuj widok';
  maximize.setAttribute('aria-label', maximize.title);
  maximize.textContent = '⤢';
  bar.append(fit, maximize);
  const surface = document.createElement('div');
  surface.className = 'view-surface';
  const note = document.createElement('div');
  note.className = 'view-note';
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-label', 'Scena ' + (index + 1));
  surface.append(canvas, note);
  panel.append(bar, surface);
  grid.append(panel);
  const [initial, preferred, finish] = defaults[index];
  const view = {
    number: index + 1, canvas, panel, type: initial, direction: preferred, detail: finish, ...viewOptions,
    hiddenWalls: new Set(),
    shows: wall => shownWall(view, wall)
  };
  options(type, Object.entries(types), initial);
  let display, sample, loading, failure;
  renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
    const log = gl.getProgramInfoLog(program) || gl.getShaderInfoLog(fragment) || gl.getShaderInfoLog(vertex);
    console.error(log);
    if (view.detail === 'photo') {
      failure = new Error('Błąd kompilacji programu GPU.');
      changed = true;
    }
  };
  let width = 0, height = 0;
  let changed = true, moved = false, complete = false, redraw = false;
  const settings = new Map();

  function resize() {
    if (panel.hidden) return;
    const w = Math.max(1, surface.clientWidth), h = Math.max(1, surface.clientHeight);
    if (w === width && h === height) return;
    width = w;
    height = h;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    if (view.camera) resizeProjection(view.camera, w / h, view.controls.target);
    changed = true;
  }

  function frame() {
    resize();
    fitCamera(view.camera, view.controls.target, bounds(), width / height);
    view.controls.update();
    changed = true;
  }

  function installCamera() {
    view.controls?.dispose();
    failure = null;
    view.direction = direction.value;
    direction.title = direction.selectedOptions[0].text;
    view.camera = makeCamera(view.type, view.direction, getRoom());
    const controls = new OrbitControls(view.camera, canvas);
    view.controls = controls;
    controls.enableRotate = view.type === 'orbit';
    controls.enableDamping = controls.enableRotate;
    if (controls.enableRotate) controls.maxPolarAngle = Math.PI / 2 - 0.01;
    else controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
    controls.minDistance = 1;
    controls.maxDistance = 55000;
    controls.minZoom = 0.02;
    controls.maxZoom = 500;
    controls.addEventListener('change', () => { changed = true; });
    frame();
    if (view.active) tools.activate(view);
    display = null;
  }

  function configure(cameraId, detailId) {
    view.type = type.value;
    type.title = types[view.type];
    options(direction, cameraChoices(view.type, getRoom()), cameraId);
    options(detail, details(view.type).map(id => [id, finishes[id]]), detailId);
    view.detail = detail.value;
    installCamera();
  }

  type.onchange = () => {
    settings.set(view.type, [view.direction, view.detail]);
    configure(...(settings.get(type.value) ?? []));
  };
  direction.onchange = installCamera;
  detail.onchange = () => {
    view.detail = detail.value;
    detail.title = finishes[view.detail];
    display = null;
    failure = null;
    changed = true;
  };
  fit.onclick = frame;
  maximize.onclick = () => { if (maximizeView(view)) fit.focus({ preventScroll: true }); };
  resize();
  configure(!getRoom() && preferred === 'east' ? 'side' : preferred, finish);
  canvas.addEventListener('pointerenter', () => activate(view));
  canvas.addEventListener('pointerdown', () => activate(view), { capture:true });
  bar.addEventListener('focusin', () => activate(view));
  bind(view);
  new ResizeObserver(resize).observe(surface);

  function photo() {
    if (!loading) {
      loading = import('./photo-view.js').then(({ createPhotoView }) => {
        sample = createPhotoView(renderer);
      }).catch(error => {
        failure = error;
        loading = null;
        changed = true;
        console.error(error);
      });
    }
    if (!sample) return 'Ładowanie silnika…';
    const count = sample(display.scene, view.camera, changed);
    complete = count >= 128;
    return count ? 'Próbki: ' + count : 'Obliczanie światła…';
  }

  function render(dragging) {
    if (panel.hidden) return;
    if (view.controls.enabled) view.controls.update();
    if (changed || moved) {
      const { hiddenWalls } = view;
      const next = view.autoHideWalls && view.type !== 'plan' ? wallsHiddenFrom(getRoom(), view.camera, getTargets) : new Set();
      if (hiddenWalls.size !== next.size || [...next].some(wall => !hiddenWalls.has(wall))) {
        view.hiddenWalls = next;
        display = null;
        changed = true;
      }
    }
    if (changed) tools.dimensions.draw(view);
    const isPhoto = view.detail === 'photo';
    const accumulating = isPhoto && !complete && !failure && display?.objects.length;
    if (!changed && !moved && !accumulating && !redraw) return;
    if (isPhoto && moved && !dragging) display = null;
    if (changed) complete = false;
    let message = '';
    if (view.detail === 'color' && view.type !== 'plan') {
      drawColors(renderer, scene, view.camera, undefined, view.wallsXray, view.hiddenWalls);
    } else {
      if (!display) display = displayScene(scene, view, getRoom());
      else if (moved) syncPositions(display);
      if (isPhoto && !dragging && display.objects.length && !failure) {
        try {
          message = photo();
        } catch (error) {
          failure = error;
          console.error(error);
          renderer.setRenderTarget(null);
          renderer.autoClear = true;
        }
      }
      if (!isPhoto || dragging || !sample || failure || !display.objects.length) {
        drawProjection(renderer, display, view);
      }
      if (isPhoto && failure) message = 'Fotorealistyka niedostępna · podgląd tekstur. ' + failure.message;
      if (isPhoto && !display.objects.length) message = 'Dodaj pomieszczenie lub szafkę.';
    }
    renderer.autoClear = false;
    try {
      if (view.frontOpenings) drawFrontOpeningMarks(renderer, scene, view.camera, isPhoto && !!sample && !failure && !dragging);
      if (!isPhoto) renderer.render(tools.annotations, view.camera);
      if (view.active) renderer.render(tools.gizmos, view.camera);
      if (tools.preview.children.length) renderer.render(tools.preview, view.camera);
    } finally {
      renderer.autoClear = true;
    }
    redraw = false;
    if (note.textContent !== message) note.textContent = message;
    moved = changed = false;
  }

  return {
    view, render, frame,
    redraw() { redraw = true; },
    refresh() { display = null; changed = true; },
    move() { moved = true; },
    show(visible, split) {
      panel.hidden = !visible;
      maximize.hidden = !split;
      if (visible) { resize(); changed = true; }
    },
    roomChanged() {
      if (view.type === 'plan') {
        const fallback = getRoom() ? { front: 'north', side: 'east' } : { east: 'side', west: 'side' };
        const id = fallback[view.direction] ?? view.direction;
        configure(id, view.detail);
      }
      display = null;
      changed = true;
    }
  };
}

export function setupViews(scene, getRoom, bounds, bind, tools) {
  const { dragging } = tools;
  let active, targets;
  const viewOptions = { wallsXray: true, frontOpenings: false, autoHideWalls: false };
  const getTargets = () => targets ??= furnitureViewTargets(tools.cutawayObjects());
  function activate(view) {
    if (active === view || dragging()) return;
    if (active) active.active = false;
    active = view;
    active.active = true;
    tools.activate(view);
    for (const pane of views) pane.redraw();
  }
  const grid = document.getElementById('viewGrid');
  const buttons = document.querySelectorAll('[data-layout]');
  const views = [];
  const splitters = setupViewSplitters(grid, dragging);
  function maximizeView(view) { return layout(1, view); }
  function layout(count, single = active) {
    if (!layouts.includes(count) || dragging() || splitters.resizing) return false;
    grid.dataset.count = count;
    splitters.layout(count);
    while (views.length < count) {
      views.push(makeView(grid, views.length, scene, getRoom, bounds, bind, tools, activate, maximizeView, viewOptions, getTargets));
    }
    const shown = count === 1 ? [views.find(pane => pane.view === single) ?? views[0]] : views.slice(0, count);
    for (const pane of views) if (!shown.includes(pane)) pane.show(false, count > 1);
    for (const pane of shown) pane.show(true, count > 1);
    if (count === 1 || !active || active.panel.hidden) activate(shown[0].view);
    for (const button of buttons) button.setAttribute('aria-pressed', Number(button.dataset.layout) === count);
    return true;
  }
  for (const button of buttons) button.onclick = () => layout(Number(button.dataset.layout));
  layout(1);
  window.addEventListener('cubi-finishes', () => {
    for (const pane of views) {
      if (['color','texture','photo'].includes(pane.view.detail)) pane.refresh();
    }
  });
  function animate() {
    requestAnimationFrame(animate);
    tools.update();
    const interacting = dragging() || splitters.resizing;
    for (const view of views) view.render(interacting);
  }
  requestAnimationFrame(animate);
  return {
    get active() { return active; },
    activate,
    setFrontOpenings(enabled) {
      viewOptions.frontOpenings = enabled;
      for (const pane of views) {
        pane.view.frontOpenings = enabled;
        pane.redraw();
      }
    },
    setWallsXray(enabled) {
      viewOptions.wallsXray = enabled;
      for (const pane of views) {
        pane.view.wallsXray = enabled;
        pane.refresh();
      }
    },
    setAutoHideWalls(enabled) {
      viewOptions.autoHideWalls = enabled;
      for (const pane of views) {
        pane.view.autoHideWalls = enabled;
        pane.refresh();
      }
    },
    roomChanged: () => views.forEach(view => view.roomChanged()),
    frame: () => views.forEach(view => view.frame()),
    refresh() {
      targets = undefined;
      views.forEach(view => view.refresh());
    },
    redraw: () => views.forEach(view => view.redraw()),
    move() {
      targets = undefined;
      views.forEach(view => view.move());
    }
  };
}
