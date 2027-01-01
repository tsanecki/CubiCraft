import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { formatLength, formatSize, lengthUnit } from './display-units.js';
import { convertLength, fixedLength } from './length-units.mjs';
import { externalObjectError, identityRotation, minExternalObjectSize, scenePositionLimit } from './scene-object-data.mjs';
import { externalMesh, parseExternalObject } from './external-object.js';
import { fitCamera, resizeProjection } from './view-cameras.mjs';
import { objectCategories } from './object-library-data.mjs';

export function setupExternalObjectDialog(dialog) {
  const form = dialog.querySelector('form');
  const unit = form.elements.namedItem('unit'), scale = form.elements.namedItem('scale');
  const submit = form.querySelector('[type=submit]');
  const libraryFields = form.querySelector('[data-object-library-fields]');
  const { libraryName, libraryCategory } = form.elements;
  for (const [id, label] of Object.entries(objectCategories)) libraryCategory.add(new Option(label, id));
  const canvas = dialog.querySelector('canvas'), preview = canvas.parentElement;
  const name = dialog.querySelector('[data-model-name]'), dimensions = dialog.querySelector('[data-model-size]');
  const controlsPanel = dialog.querySelector('[data-model-controls]');
  const message = dialog.querySelector('[data-error]');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x111827);
  scene.add(new THREE.HemisphereLight(0xe4efff, 0x796f65, 2));
  const key = new THREE.DirectionalLight(0xffffff, 2);
  key.position.set(1, 3, 2);
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.001, 50);
  let renderer, controls, mesh, model, sourceName, save, toLibrary, submitting = false;

  function report(error = '') {
    message.textContent = error;
    message.hidden = !error;
  }

  function draw() {
    if (dialog.open && mesh) renderer?.render(scene, camera);
  }

  function sizePreview(fit = false) {
    if (!renderer || !mesh || !dialog.open) return;
    const width = Math.max(canvas.clientWidth, 1), height = Math.max(canvas.clientHeight, 1);
    renderer.setSize(width, height, false);
    if (fit) {
      fitCamera(camera, controls.target, mesh.geometry.boundingBox, width / height);
      controls.update();
    } else {
      resizeProjection(camera, width / height, controls.target);
    }
    draw();
  }

  new ResizeObserver(() => sizePreview()).observe(preview);

  function showPreview(bytes) {
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      controls = new OrbitControls(camera, canvas);
      controls.enablePan = false;
      controls.minDistance = 0.05;
      controls.maxDistance = 12;
      controls.addEventListener('change', draw);
    }
    mesh = externalMesh(bytes);
    scene.add(mesh);
    canvas.hidden = false;
    sizePreview(true);
  }

  function readSize() {
    const cmPerUnit = unit.value === 'file' ? convertLength(model.metersPerUnit, 'm', 'cm')
      : convertLength(1, unit.value, 'cm');
    return fixedLength(model.span * cmPerUnit * scale.valueAsNumber);
  }

  function update() {
    const size = readSize();
    const valid = size >= minExternalObjectSize && size <= scenePositionLimit;
    dimensions.textContent = valid ? formatSize(model.ratio.toArray().map(value => value * size)) : '—';
    submit.disabled = !valid || submitting;
    report(valid ? '' : 'Ustaw skalę tak, aby największy wymiar był pomiędzy '
      + formatLength(minExternalObjectSize) + ' a ' + formatLength(scenePositionLimit) + '.');
  }

  function clear() {
    if (mesh) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh = null;
    }
    model = null;
    canvas.hidden = true;
  }

  form.addEventListener('input', () => { if (model) update(); });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!dialog.open || dialog.inert || !model || submit.disabled) return;
    const data = {
      type: 'externalObject', name: toLibrary ? libraryName.value.trim() : sourceName, assetId: crypto.randomUUID().replaceAll('-', ''),
      size: readSize(), position: { x: 0, y: 0, z: 0 }, rotation: identityRotation(), hiddenParts: []
    };
    const invalid = externalObjectError(data);
    if (invalid) {
      report(invalid);
      return;
    }
    submitting = true;
    submit.disabled = true;
    try {
      const error = await save(data, model.bytes, model.ratio, toLibrary ? libraryCategory.value : undefined);
      if (error) report(error);
      else dialog.close();
    } catch (error) {
      report(error.message || 'Nie udało się zapisać modelu.');
    } finally {
      submitting = false;
      if (dialog.open) submit.disabled = false;
    }
  });
  for (const button of dialog.querySelectorAll('[data-cancel]')) button.onclick = () => { if (!submitting) dialog.close(); };
  dialog.addEventListener('cancel', event => { if (submitting) event.preventDefault(); });
  dialog.addEventListener('close', () => {
    if (!dialog.open) clear();
  });

  return (source, onSave, options = {}) => {
    clear();
    sourceName = source.name.replace(/[\x00-\x1f\x7f]/g, '').trim() || 'Obiekt';
    name.textContent = sourceName + ' · ' + source.format.toUpperCase();
    save = onSave;
    toLibrary = options.library === true;
    libraryFields.hidden = libraryName.disabled = libraryCategory.disabled = !toLibrary;
    libraryName.value = sourceName.slice(0, 255);
    if (toLibrary) libraryCategory.value = options.category ?? 'sinks';
    dialog.querySelector('h2').textContent = submit.textContent = toLibrary ? 'Dodaj do biblioteki' : 'Wstaw obiekt';
    controlsPanel.hidden = true;
    submit.disabled = true;
    report();
    dialog.showModal();
    try {
      model = parseExternalObject(source);
      const fileOption = unit.querySelector('[value=file]');
      fileOption.hidden = fileOption.disabled = model.metersPerUnit === null;
      if (model.metersPerUnit !== null) {
        fileOption.textContent = 'Z pliku DAE · 1 jednostka = ' + formatLength(model.metersPerUnit, 'm');
      }
      unit.value = model.metersPerUnit === null ? lengthUnit() : 'file';
      scale.value = 1;
      controlsPanel.hidden = false;
      update();
      showPreview(model.bytes);
    } catch (error) {
      clear();
      controlsPanel.hidden = true;
      submit.disabled = true;
      report('Nie udało się przygotować modelu. ' + (error.message || 'Sprawdź zawartość pliku.'));
    }
  };
}
