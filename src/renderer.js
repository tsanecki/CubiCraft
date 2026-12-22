import * as THREE from 'three';
import { collectCutList } from './cut-list.mjs';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createCountertop, disposeCountertop } from './countertop.js';
import { setupCountertopDialog } from './countertop-dialog.js';
import { setupEdgeBanding } from './edge-banding.js';
import { setupRotationTool } from './rotation-tool.js';
import { createCabinet, disposeCabinet } from './cabinet.js';
import { setupCabinetDialog } from './cabinet-dialog.js';
import { cabinetMeasures, cabinetPositionLimit, equipmentAt, withEquipment } from './project-data.mjs';
import { setupEquipmentDialogs } from './cabinet-interior-dialog.js';
import { setupObjectTree } from './object-tree.js';
import { applyHiddenSceneParts, hiddenSceneParts, visibleInScene } from './scene-nodes.js';
import { createRoom, disposeRoom, highlightWall } from './room.js';

const viewport = document.getElementById('viewport');

try {
  initialize(new THREE.WebGLRenderer({ antialias: true }));
} catch (error) {
  document.getElementById('viewportError').classList.remove('hidden');
  console.error(error);
}

function initialize(renderer) {
  const byId = (id) => document.getElementById(id);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x111827);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 30000);

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  viewport.appendChild(renderer.domElement);
  const canvas = renderer.domElement;
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI / 2 - 0.01;
  controls.minDistance = 1;
  controls.maxDistance = 18000;

  scene.add(new THREE.HemisphereLight(0xd9e6ff, 0x556278, 2));
  const keyLight = new THREE.DirectionalLight(0xffffff, 2);
  keyLight.position.set(300, 800, 400);
  scene.add(keyLight);

  const grid = new THREE.GridHelper(4000, 80, 0x40536e, 0x26354c);
  grid.position.y = -0.25;
  const axes = new THREE.AxesHelper(190);
  axes.setColors(new THREE.Color(0xff7777), new THREE.Color(0x79dba0), new THREE.Color(0x79aaff));
  axes.position.y = 0.25;
  scene.add(grid, axes);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const selectionBox = new THREE.BoxHelper(undefined, 0x80baff);
  selectionBox.visible = false;
  selectionBox.material.depthTest = false;
  selectionBox.renderOrder = 10;
  scene.add(selectionBox);
  const form = byId('roomForm');
  const dialog = byId('roomModal');
  const cabinetDialog = byId('cabinetModal');
  const shelfDialog = byId('cabinetShelfModal');
  const countertopDialog = byId('countertopModal');
  const showCountertopDialog = setupCountertopDialog(countertopDialog);
  const divisionDialogs = () => [...document.querySelectorAll('dialog[data-division-editor]')];
  const editEquipment = setupEquipmentDialogs(shelfDialog);
  const objectTree = setupObjectTree(byId('objectTree'), {
    select: inspectObject,
    edit: editSceneObject,
    toggle: toggleObject,
    canEdit: (object) => Boolean(editTarget(object))
  });
  const workspace = document.querySelector('.workspace');
  const fileActions = window.cubicraft;
  const numberFormat = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 3 });
  const dimensionFields = [
    ['length', 'roomLengthValue'],
    ['width', 'roomWidthValue'],
    ['height', 'roomHeightValue'],
    ['wallThickness', 'roomWallThicknessValue'],
    ['floorThickness', 'roomFloorThicknessValue']
  ];
  let room = null;
  const cabinets = [];
  const countertops = [];
  const sceneItems = () => [...cabinets, ...countertops];
  let selectedWall = null;
  let selectedCabinet = null;
  let selectedCountertop = null;
  const selectedMovable = () => selectedCabinet ?? selectedCountertop;
  let selectedObject = null;
  let press = null;
  let projectName = '';
  let savedScene = '[]';
  let fileActionPending = false;
  const rotationTool = setupRotationTool({
    scene, camera, canvas, controls,
    selectButton: byId('selectTool'), moveButton: byId('moveTool'), rotateButton: byId('rotateTool'),
    hint: byId('rotateHint'), moveHint: byId('moveHint'), panel: byId('transformPanel'),
    layer: byId('cornerLayer'), getItems: sceneItems,
    canSwitch: () => !fileActionPending && !editorsOpen(),
    onChange: () => {
      if (selectionBox.visible) selectionBox.update();
      renderMovablePosition();
      updateProjectTitle();
    }
  });

  function resize() {
    const width = Math.max(1, viewport.clientWidth);
    const height = Math.max(1, viewport.clientHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  }

  resize();
  new ResizeObserver(resize).observe(viewport);

  function resetView() {
    controls.target.set(0, 40, 0);
    camera.position.set(530, 405, 620);
    controls.update();
  }

  function frameScene() {
    const bounds = new THREE.Box3();
    if (room) bounds.expandByObject(room.group);
    for (const item of sceneItems()) bounds.expandByObject(item.group);
    if (bounds.isEmpty()) {
      resetView();
      return;
    }
    const sphere = bounds.getBoundingSphere(new THREE.Sphere());
    const halfVerticalFov = THREE.MathUtils.degToRad(camera.fov / 2);
    const halfHorizontalFov = Math.atan(Math.tan(halfVerticalFov) * camera.aspect);
    const distance = Math.min(controls.maxDistance,
      sphere.radius / Math.sin(Math.min(halfVerticalFov, halfHorizontalFov)) * 1.1);

    controls.target.copy(sphere.center);
    camera.position.copy(sphere.center).addScaledVector(
      new THREE.Vector3(1, 0.85, 1.2).normalize(),
      distance
    );
    controls.update();
  }

  function showRoomDialog() {
    if (editorsOpen() || fileActionPending) return;
    form.reset();
    if (room) {
      for (const [name] of dimensionFields) {
        form.elements.namedItem(name).value = room.dimensions[name];
      }
    }
    byId('roomModalTitle').textContent = room ? 'Edytuj pomieszczenie' : 'Nowe pomieszczenie';
    byId('saveRoomButton').textContent = room ? 'Zapisz wymiary' : 'Utwórz pomieszczenie';
    dialog.showModal();
  }

  const edgeBanding = setupEdgeBanding({ scene, items: sceneItems,
    panel: byId('edgeBandingPanel'), onChange: updateProjectTitle });

  function renderInspector() {
    const movable = selectedMovable();
    byId('emptyPanel').classList.toggle('hidden', Boolean(room || sceneItems().length));
    byId('roomPanel').classList.toggle('hidden', !room || Boolean(selectedWall || movable));
    byId('wallPanel').classList.toggle('hidden', selectedWall === null);
    byId('hideWallButton').disabled = Boolean(selectedWall && !selectedWall.mesh.visible);
    byId('cabinetPanel').classList.toggle('hidden', selectedCabinet === null);
    byId('countertopPanel').classList.toggle('hidden', selectedCountertop === null);
    byId('panelTitle').textContent = movable?.group.name ?? selectedWall?.name ?? (room ? 'Pomieszczenie' : 'Scena');
    byId('sceneStatus').textContent = sceneItems().length
      ? 'Szafki: ' + cabinets.length + ' · Blaty: ' + countertops.length
      : room ? 'Pomieszczenie utworzone' : 'Pusta scena';
    updateProjectTitle();

    const badge = byId('selectionBadge');
    badge.classList.toggle('hidden', !selectedObject);
    badge.textContent = selectedObject?.name ?? '';
    if (selectedCabinet) {
      const { width, height, depth } = selectedCabinet.data.dimensions;
      const size = [width, height, depth].map((value) => numberFormat.format(value));
      byId('cabinetSize').textContent = size.join(' × ') + ' cm';
      byId('cabinetBodyDepth').textContent = cm(cabinetMeasures(selectedCabinet.data).bodyDepth);
      renderMovablePosition();
      const interiorButton = byId('toggleCabinetFronts');
      interiorButton.classList.toggle('hidden', !selectedCabinet.data.interior.items.length);
      interiorButton.setAttribute('aria-pressed', !selectedCabinet.frontGroup.visible);
    } else if (selectedCountertop) {
      const { length, depth, thickness, frontRadius } = selectedCountertop.data.dimensions;
      byId('countertopSize').textContent = [length, depth].map(v => numberFormat.format(v)).join(' × ') + ' cm';
      byId('countertopThickness').textContent = numberFormat.format(thickness * 10) + ' mm';
      byId('countertopRadius').textContent = numberFormat.format(frontRadius * 10) + ' mm';
      renderMovablePosition();
    } else if (selectedWall) {
      const { height, wallThickness } = room.dimensions;
      const size = [selectedWall.span, height, wallThickness].map((value) => numberFormat.format(value));
      byId('wallPanelSize').textContent = size.join(' × ') + ' cm';
    } else if (room) {
      for (const [name, id] of dimensionFields) {
        byId(id).textContent = numberFormat.format(room.dimensions[name]) + ' cm';
      }
    }
    byId('objectTreePanel').classList.toggle('hidden', !room && !sceneItems().length);
    objectTree.update(selectedObject);
    rotationTool.select(movable);
    edgeBanding.select(movable, selectedObject);
  }

  function cm(value) {
    return numberFormat.format(value) + ' cm';
  }

  const positionAxes = ['x', 'y', 'z'];
  const positionField = (prefix, axis) => byId(prefix + 'Position' + axis.toUpperCase());

  function renderMovablePosition() {
    const item = selectedMovable();
    if (!item) return;
    for (const axis of positionAxes) {
      positionField(item.data.type, axis).value = item.data.position[axis];
    }
  }

  function commitPosition(prefix, axis) {
    const item = selectedMovable();
    if (item?.data.type !== prefix || fileActionPending || editorsOpen()) return;
    const input = positionField(prefix, axis);
    if (!input.validity.valid || !Number.isFinite(input.valueAsNumber)) {
      input.value = item.data.position[axis];
      return;
    }
    item.data.position = { ...item.data.position, [axis]: input.valueAsNumber };
    const { x, y, z } = item.data.position;
    item.group.position.set(x, y, z);
    item.group.updateMatrixWorld(true);
    if (selectionBox.visible) selectionBox.update();
    rotationTool.refreshFields();
    rotationTool.update();
    updateProjectTitle();
  }

  for (const prefix of ['cabinet', 'countertop']) {
    for (const axis of positionAxes) {
      const input = positionField(prefix, axis);
      input.min = axis === 'y' ? 0 : -cabinetPositionLimit;
      input.max = cabinetPositionLimit;
      input.addEventListener('change', () => commitPosition(prefix, axis));
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === 'Escape') {
          event.preventDefault();
          const item = selectedMovable();
          if (event.key === 'Escape' && item?.data.type === prefix) {
            input.value = item.data.position[axis];
          } else {
            commitPosition(prefix, axis);
          }
          input.blur();
        }
      });
    }
    byId(prefix + 'PositionForm').addEventListener('submit', (event) => event.preventDefault());
  }

  function sceneRoot(object) {
    let root = object;
    while (root?.parent && root.parent !== scene) root = root.parent;
    return root;
  }

  function refreshSelectionBox() {
    selectionBox.visible = false;
    if (!selectedMovable() || !selectedObject || !visibleInScene(selectedObject)) return;
    selectedObject.traverseVisible((object) => {
      if (object.geometry) selectionBox.visible = true;
    });
    if (selectionBox.visible) selectionBox.setFromObject(selectedObject);
  }

  function inspectObject(object) {
    if (selectedWall) highlightWall(selectedWall, false);
    selectedObject = object;
    selectedWall = room?.walls.find(({ mesh }) => mesh === object) ?? null;
    if (selectedWall) highlightWall(selectedWall, true);
    const root = sceneRoot(object);
    selectedCabinet = cabinets.find(({ group }) => group === root) ?? null;
    selectedCountertop = countertops.find(({ group }) => group === root) ?? null;
    refreshSelectionBox();
    renderInspector();
  }

  function rebuildTree(reset = false) {
    const roots = [
      ...cabinets.map(({ group }, index) => ({ object: group, key: 'cabinet-' + index })),
      ...countertops.map(({ group }, index) => ({ object: group, key: 'countertop-' + index }))
    ];
    if (room) roots.unshift({ object: room.group, key: 'room' });
    objectTree.rebuild(roots, reset);
  }

  function toggleObject(object) {
    object.visible = !object.visible;
    refreshSelectionBox();
    renderInspector();
  }

  function hiddenWalls() {
    return room?.walls.filter(({ mesh }) => !mesh.visible).map(({ id }) => id);
  }

  function hiddenRoomParts() {
    return room ? hiddenSceneParts(room.group, (key) => key.startsWith('walls/')) : [];
  }

  function cabinetData(cabinet) {
    return { ...cabinet.data, hiddenParts: hiddenSceneParts(cabinet.group) };
  }

  function getSceneObjects() {
    const objects = sceneItems().map(cabinetData);
    if (room) objects.unshift({
      type: 'room', dimensions: room.dimensions, hiddenWalls: hiddenWalls(), hiddenParts: hiddenRoomParts()
    });
    return objects;
  }

  function hasUnsavedChanges() {
    return JSON.stringify(getSceneObjects()) !== savedScene;
  }

  function updateProjectTitle() {
    const name = projectName || 'Projekt bez nazwy';
    document.title = `${hasUnsavedChanges() ? '* ' : ''}${name} — CubiCraft`;
  }

  function setRoom(object) {
    const nextRoom = object ? createRoom(object.dimensions, object.hiddenWalls) : null;
    if (room) disposeRoom(room);
    room = nextRoom;
    selectedWall = null;
    if (room) {
      applyHiddenSceneParts(room.group, object.hiddenParts);
      scene.add(room.group);
    }
  }

  function addCabinet(data) {
    const cabinet = createCabinet(data);
    cabinet.group.name = 'Szafka ' + (cabinets.length + 1);
    applyHiddenSceneParts(cabinet.group, data.hiddenParts);
    cabinets.push(cabinet);
    scene.add(cabinet.group);
    return cabinet;
  }

  function addCountertop(data) {
    const item = createCountertop(data);
    item.group.name = 'Blat ' + (countertops.length + 1);
    applyHiddenSceneParts(item.group, data.hiddenParts);
    countertops.push(item);
    scene.add(item.group);
    return item;
  }

  function replaceCountertop(item, data) {
    const replacement = createCountertop(data);
    replacement.group.name = item.group.name;
    applyHiddenSceneParts(replacement.group, data.hiddenParts);
    rotationTool.select(null);
    disposeCountertop(item);
    Object.assign(item, replacement);
    scene.add(item.group);
    rebuildTree();
    inspectObject(item.group);
  }

  function replaceCabinet(cabinet, data) {
    const key = selectedObject?.userData.sceneNode?.key;
    const replacement = createCabinet(data);
    replacement.group.name = cabinet.group.name;
    applyHiddenSceneParts(replacement.group, data.hiddenParts);
    rotationTool.select(null);
    disposeCabinet(cabinet);
    Object.assign(cabinet, replacement);
    scene.add(cabinet.group);
    rebuildTree();
    let selection = cabinet.group;
    cabinet.group.traverse((object) => {
      if (object.userData.sceneNode?.key === key) selection = object;
    });
    inspectObject(selection);
  }

  function editorsOpen() {
    return dialog.open || cabinetDialog.open || countertopDialog.open || shelfDialog.open
      || Boolean(document.querySelector('dialog[data-material-editor][open]'))
      || rotationTool.dragging || divisionDialogs().some((editor) => editor.open);
  }

  function editCabinet(cabinet, section, object = cabinet.group) {
    if (editorsOpen() || fileActionPending) return;
    inspectObject(object);
    showCabinetDialog((data) => replaceCabinet(cabinet, data), cabinetData(cabinet), section);
  }

  function editTarget(object) {
    for (let node = object; node && node !== scene; node = node.parent) {
      const properties = node.userData.sceneNode;
      if (properties?.itemPath || properties?.section || properties?.wallId || properties?.key === 'root') {
        return properties;
      }
    }
    return null;
  }

  function editSceneObject(object) {
    if (editorsOpen() || fileActionPending) return;
    const target = editTarget(object);
    if (!target) return;
    const root = sceneRoot(object);
    if (room?.group === root) {
      inspectObject(object);
      showRoomDialog();
      return;
    }
    const countertop = countertops.find(({ group }) => group === root);
    if (countertop) {
      inspectObject(countertop.group);
      showCountertopDialog((data) => replaceCountertop(countertop, data), cabinetData(countertop));
      return;
    }
    const cabinet = cabinets.find(({ group }) => group === root);
    if (!cabinet) return;
    if (!target.itemPath) {
      editCabinet(cabinet, target.section, object);
      return;
    }
    inspectObject(object);
    const data = cabinetData(cabinet);
    const { item, bounds } = equipmentAt(data, target.itemPath);
    editEquipment(item.type, item, bounds, data.boardThickness, (updated) => {
      replaceCabinet(cabinet, withEquipment(data, target.itemPath, updated));
    });
  }

  // New items are initially unrotated. Existing items may be rotated:
  // use their world bounding boxes rather than their original dimensions.
  function placeNewObject(data, width, height, depth) {
    const { y, z } = data.position;
    const clearance = 5;
    const row = sceneItems().map(({ group }) => new THREE.Box3().setFromObject(group))
      .filter(box => !box.isEmpty() && box.min.z < z + depth / 2 && box.max.z > z - depth / 2
        && box.min.y < y + height && box.max.y > y)
      .sort((a, b) => a.min.x - b.min.x);
    let x = data.position.x;
    for (const box of row) {
      if (x + width / 2 + clearance <= box.min.x) break;
      if (x - width / 2 - clearance < box.max.x) x = box.max.x + width / 2 + clearance;
    }
    if (x > cabinetPositionLimit) return 'Zwolnij miejsce w środkowym rzędzie sceny.';
    data.position = { ...data.position, x };
    return '';
  }

  function insertCabinet(data) {
    const { width, height, depth } = data.dimensions;
    const error = placeNewObject(data, width, height, depth);
    if (error) return error;
    const cabinet = addCabinet(data);
    frameScene();
    rebuildTree();
    inspectObject(cabinet.group);
  }

  function insertCountertop(data) {
    const { length, thickness, depth } = data.dimensions;
    const error = placeNewObject(data, length, thickness, depth);
    if (error) return error;
    const item = addCountertop(data);
    frameScene();
    rebuildTree();
    inspectObject(item.group);
  }

  function replaceScene(objects) {
    rotationTool.select(null);
    for (const cabinet of cabinets) disposeCabinet(cabinet);
    for (const item of countertops) disposeCountertop(item);
    cabinets.length = 0;
    countertops.length = 0;
    selectedObject = null;
    selectedCabinet = null;
    selectedCountertop = null;
    selectionBox.visible = false;
    setRoom(objects.find(({ type }) => type === 'room'));
    for (const object of objects) {
      if (object.type === 'cabinet') addCabinet(object);
      if (object.type === 'countertop') addCountertop(object);
    }
    dialog.close();
    shelfDialog.close();
    for (const editor of divisionDialogs().reverse()) editor.close();
    cabinetDialog.close();
    countertopDialog.close();
    rebuildTree(true);
    frameScene();
    renderInspector();
  }

  function setSavedScene(name) {
    projectName = name;
    savedScene = JSON.stringify(getSceneObjects());
    updateProjectTitle();
  }

  function runFileAction(action) {
    return async () => {
      if (fileActionPending || rotationTool.dragging || document.querySelector('dialog[data-material-editor][open]')) return;
      fileActionPending = true;
      workspace.inert = true;
      dialog.inert = true;
      cabinetDialog.inert = true;
      countertopDialog.inert = true;
      shelfDialog.inert = true;
      const editors = divisionDialogs();
      for (const editor of editors) editor.inert = true;
      try {
        await action();
      } finally {
        for (const editor of editors) editor.inert = false;
        shelfDialog.inert = false;
        cabinetDialog.inert = false;
        countertopDialog.inert = false;
        dialog.inert = false;
        workspace.inert = false;
        fileActionPending = false;
      }
    };
  }

  async function newProject() {
    if (hasUnsavedChanges() && !await fileActions.confirmDiscard()) return;
    await fileActions.resetProjectPath();
    replaceScene([]);
    setSavedScene('');
  }

  async function openProject() {
    if (hasUnsavedChanges() && !await fileActions.confirmDiscard()) return;
    const result = await fileActions.openProject();
    if (!result) return;
    replaceScene(result.objects);
    setSavedScene(result.name);
  }

  async function saveProject(saveAs) {
    const name = await fileActions.saveProject(getSceneObjects(), saveAs);
    if (name) setSavedScene(name);
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (fileActionPending) return;
    const dimensions = Object.fromEntries(dimensionFields.map(([name]) => [
      name, form.elements.namedItem(name).valueAsNumber
    ]));
    setRoom({ dimensions, hiddenWalls: hiddenWalls(), hiddenParts: hiddenRoomParts() });
    dialog.close();
    frameScene();
    rebuildTree();
    inspectObject(room.group);
  });

  for (const id of ['emptyRoomButton', 'editRoomButton']) {
    byId(id).addEventListener('click', showRoomDialog);
  }
  for (const id of ['closeModalButton', 'cancelModalButton']) {
    byId(id).addEventListener('click', () => dialog.close());
  }
  byId('hideWallButton').addEventListener('click', () => {
    if (selectedWall?.mesh.visible) toggleObject(selectedWall.mesh);
    objectTree.focus(selectedObject);
  });
  byId('roomPanelButton').addEventListener('click', () => {
    inspectObject(room.group);
    byId('editRoomButton').focus();
  });
  byId('leaveCabinetButton').addEventListener('click', () => {
    const cabinet = selectedCabinet;
    inspectObject(null);
    if (cabinet) objectTree.focus(cabinet.group);
  });
  byId('toggleCabinetFronts').addEventListener('click', () => {
    if (selectedCabinet) toggleObject(selectedCabinet.frontGroup);
  });
  byId('editCountertopButton').addEventListener('click', () => {
    if (selectedCountertop) editSceneObject(selectedCountertop.group);
  });
  byId('leaveCountertopButton').addEventListener('click', () => {
    const item = selectedCountertop;
    inspectObject(null);
    if (item) objectTree.focus(item.group);
  });
  const showCabinetDialog = setupCabinetDialog(cabinetDialog, editEquipment);
  fileActions.onMenu('menu:new', runFileAction(newProject));
  fileActions.onMenu('menu:open', runFileAction(openProject));
  fileActions.onMenu('menu:save', runFileAction(() => saveProject(false)));
  fileActions.onMenu('menu:save-as', runFileAction(() => saveProject(true)));
  fileActions.onMenu('menu:cut-list', runFileAction(async () => {
    try {
      await fileActions.exportCutList(collectCutList(sceneItems()));
    } catch (error) {
      console.error(error);
      window.alert('Nie udało się przygotować rozkroju płyt: ' + error.message);
    }
  }));
  fileActions.onMenu('menu:room', showRoomDialog);
  fileActions.onMenu('menu:unbanded', value => edgeBanding.setEnabled(value));
  fileActions.onMenu('menu:cabinet', () => {
    if (!editorsOpen() && !fileActionPending) showCabinetDialog(insertCabinet);
  });
  fileActions.onMenu('menu:countertop', () => {
    if (!editorsOpen() && !fileActionPending) showCountertopDialog(insertCountertop);
  });

  function pointRayAt(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.set(
      (event.clientX - rect.left) / rect.width * 2 - 1,
      1 - (event.clientY - rect.top) / rect.height * 2
    );
    raycaster.setFromCamera(pointer, camera);
  }

  function pickCabinet(event) {
    pointRayAt(event);
    const meshes = [];
    for (const { group } of sceneItems()) {
      group.traverseVisible((object) => { if (object.isMesh) meshes.push(object); });
    }
    const hit = raycaster.intersectObjects(meshes, false)[0];
    if (!hit) return null;
    return {
      cabinet: sceneItems().find(({ group }) => sceneRoot(hit.object) === group),
      point: hit.point
    };
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || fileActionPending || editorsOpen()) return;
    if (rotationTool.pickHandle(event)) {
      event.stopImmediatePropagation();
      return;
    }
    const hit = pickCabinet(event);
    if (hit) {
      inspectObject(hit.cabinet.group);
      event.stopImmediatePropagation();
    } else {
      press = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }
  }, { capture: true });

  canvas.addEventListener('dblclick', (event) => {
    if (rotationTool.active) return;
    const hit = pickCabinet(event);
    if (hit) editSceneObject(hit.cabinet.group);
  });

  canvas.addEventListener('pointermove', (event) => {
    if (rotationTool.move(event)) return;
    if (press?.id === event.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 5) {
      press = null;
    }
  });

  canvas.addEventListener('pointerup', (event) => {
    if (rotationTool.finishPointer(event)) return;
    if (press?.id !== event.pointerId) return;
    press = null;
    pointRayAt(event);
    const visibleWalls = room?.walls.filter(({ mesh }) => visibleInScene(mesh)) ?? [];
    const hit = raycaster.intersectObjects(visibleWalls.map(({ mesh }) => mesh), false)[0];
    inspectObject(hit?.object ?? null);
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, (event) => {
      rotationTool.finishPointer(event);
      if (press?.id === event.pointerId) press = null;
    });
  }

  resetView();
  updateProjectTitle();
  renderer.setAnimationLoop(() => {
    if (!rotationTool.dragging) controls.update();
    rotationTool.update();
    edgeBanding.update();
    renderer.render(scene, camera);
  });
}
