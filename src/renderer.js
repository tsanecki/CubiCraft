import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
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
  let selectedWall = null;
  let selectedCabinet = null;
  let selectedObject = null;
  let cabinetDrag = null;
  let press = null;
  let projectName = '';
  let savedScene = '[]';
  let fileActionPending = false;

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
    for (const cabinet of cabinets) bounds.expandByObject(cabinet.group);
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
    if (dialog.open || cabinetDialog.open || fileActionPending) return;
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

  function renderInspector() {
    const cabinetName = selectedCabinet?.group.name;
    byId('emptyPanel').classList.toggle('hidden', Boolean(room || cabinets.length));
    byId('roomPanel').classList.toggle('hidden', !room || Boolean(selectedWall || selectedCabinet));
    byId('wallPanel').classList.toggle('hidden', selectedWall === null);
    byId('hideWallButton').disabled = Boolean(selectedWall && !selectedWall.mesh.visible);
    byId('cabinetPanel').classList.toggle('hidden', selectedCabinet === null);
    byId('panelTitle').textContent = cabinetName ?? selectedWall?.name ?? (room ? 'Pomieszczenie' : 'Scena');
    byId('sceneStatus').textContent = cabinets.length
      ? 'Szafki w projekcie: ' + cabinets.length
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
      renderCabinetPosition();
      const interiorButton = byId('toggleCabinetFronts');
      interiorButton.classList.toggle('hidden', !selectedCabinet.data.interior.items.length);
      interiorButton.setAttribute('aria-pressed', !selectedCabinet.frontGroup.visible);
    } else if (selectedWall) {
      const { height, wallThickness } = room.dimensions;
      const size = [selectedWall.span, height, wallThickness].map((value) => numberFormat.format(value));
      byId('wallPanelSize').textContent = size.join(' × ') + ' cm';
    } else if (room) {
      for (const [name, id] of dimensionFields) {
        byId(id).textContent = numberFormat.format(room.dimensions[name]) + ' cm';
      }
    }
    byId('objectTreePanel').classList.toggle('hidden', !room && !cabinets.length);
    objectTree.update(selectedObject);
  }

  function cm(value) {
    return numberFormat.format(value) + ' cm';
  }

  function renderCabinetPosition() {
    const { x, z } = selectedCabinet.data.position;
    byId('cabinetPositionX').textContent = cm(x);
    byId('cabinetPositionZ').textContent = cm(z);
  }

  function sceneRoot(object) {
    let root = object;
    while (root?.parent && root.parent !== scene) root = root.parent;
    return root;
  }

  function refreshSelectionBox() {
    selectionBox.visible = false;
    if (!selectedCabinet || !selectedObject || !visibleInScene(selectedObject)) return;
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
    refreshSelectionBox();
    renderInspector();
  }

  function rebuildTree(reset = false) {
    const roots = cabinets.map(({ group }, index) => ({ object: group, key: 'cabinet-' + index }));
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
    const objects = cabinets.map(cabinetData);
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

  function replaceCabinet(cabinet, data) {
    const key = selectedObject?.userData.sceneNode?.key;
    const replacement = createCabinet(data);
    replacement.group.name = cabinet.group.name;
    applyHiddenSceneParts(replacement.group, data.hiddenParts);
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
    return dialog.open || cabinetDialog.open || shelfDialog.open || divisionDialogs().some((editor) => editor.open);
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

  function insertCabinet(data) {
    const { width, depth } = data.dimensions;
    const clearance = 5;
    const halfWidth = width / 2;
    const row = cabinets.filter(({ data }) => Math.abs(data.position.z) < (data.dimensions.depth + depth) / 2)
      .sort((a, b) => a.data.position.x - a.data.dimensions.width / 2 - (b.data.position.x - b.data.dimensions.width / 2));
    for (const { data: other } of row) {
      const left = other.position.x - other.dimensions.width / 2;
      const right = other.position.x + other.dimensions.width / 2;
      if (data.position.x + halfWidth + clearance <= left) break;
      if (data.position.x - halfWidth - clearance < right) data.position.x = right + halfWidth + clearance;
    }
    if (data.position.x > cabinetPositionLimit) return 'Zwolnij miejsce na szafkę w środkowym rzędzie sceny.';
    const cabinet = addCabinet(data);
    frameScene();
    rebuildTree();
    inspectObject(cabinet.group);
  }

  function replaceScene(objects) {
    for (const cabinet of cabinets) disposeCabinet(cabinet);
    cabinets.length = 0;
    selectedObject = null;
    selectedCabinet = null;
    selectionBox.visible = false;
    setRoom(objects.find(({ type }) => type === 'room'));
    for (const object of objects) {
      if (object.type === 'cabinet') addCabinet(object);
    }
    dialog.close();
    shelfDialog.close();
    for (const editor of divisionDialogs().reverse()) editor.close();
    cabinetDialog.close();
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
      if (fileActionPending) return;
      fileActionPending = true;
      finishCabinetDrag();
      workspace.inert = true;
      dialog.inert = true;
      cabinetDialog.inert = true;
      shelfDialog.inert = true;
      const editors = divisionDialogs();
      for (const editor of editors) editor.inert = true;
      try {
        await action();
      } finally {
        for (const editor of editors) editor.inert = false;
        shelfDialog.inert = false;
        cabinetDialog.inert = false;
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
  const showCabinetDialog = setupCabinetDialog(cabinetDialog, editEquipment);
  fileActions.onMenu('menu:new', runFileAction(newProject));
  fileActions.onMenu('menu:open', runFileAction(openProject));
  fileActions.onMenu('menu:save', runFileAction(() => saveProject(false)));
  fileActions.onMenu('menu:save-as', runFileAction(() => saveProject(true)));
  fileActions.onMenu('menu:room', showRoomDialog);
  fileActions.onMenu('menu:cabinet', () => {
    if (!dialog.open && !cabinetDialog.open && !fileActionPending) showCabinetDialog(insertCabinet);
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
    for (const { group } of cabinets) {
      group.traverseVisible((object) => { if (object.isMesh) meshes.push(object); });
    }
    const hit = raycaster.intersectObjects(meshes, false)[0];
    if (!hit) return null;
    return {
      cabinet: cabinets.find(({ group }) => sceneRoot(hit.object) === group),
      point: hit.point
    };
  }

  function finishCabinetDrag() {
    if (!cabinetDrag) return;
    const { pointerId } = cabinetDrag;
    cabinetDrag = null;
    if (canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
    canvas.classList.remove('dragging');
    controls.enabled = true;
    updateProjectTitle();
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || fileActionPending) return;
    const hit = pickCabinet(event);
    if (hit) {
      const { cabinet, point } = hit;
      inspectObject(cabinet.group);
      const { x, z } = cabinet.data.position;
      cabinetDrag = {
        cabinet,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        moved: false,
        plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -point.y),
        offsetX: x - point.x,
        offsetZ: z - point.z
      };
      controls.enabled = false;
      canvas.setPointerCapture(event.pointerId);
      canvas.classList.add('dragging');
      event.stopImmediatePropagation();
    } else {
      press = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }
  }, { capture: true });

  canvas.addEventListener('dblclick', (event) => {
    const hit = pickCabinet(event);
    if (hit) editCabinet(hit.cabinet);
  });

  const dragPoint = new THREE.Vector3();
  canvas.addEventListener('pointermove', (event) => {
    if (cabinetDrag?.pointerId === event.pointerId) {
      const { cabinet, plane, offsetX, offsetZ, startX, startY, moved } = cabinetDrag;
      if (!moved && Math.hypot(event.clientX - startX, event.clientY - startY) <= 5) return;
      cabinetDrag.moved = true;
      pointRayAt(event);
      if (!raycaster.ray.intersectPlane(plane, dragPoint)) return;
      const x = THREE.MathUtils.clamp(dragPoint.x + offsetX, -cabinetPositionLimit, cabinetPositionLimit);
      const z = THREE.MathUtils.clamp(dragPoint.z + offsetZ, -cabinetPositionLimit, cabinetPositionLimit);
      cabinet.data.position = { x, z };
      cabinet.group.position.set(x, 0, z);
      selectionBox.update();
      renderCabinetPosition();
    } else if (press?.id === event.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 5) {
      press = null;
    }
  });

  canvas.addEventListener('pointerup', (event) => {
    if (cabinetDrag?.pointerId === event.pointerId) {
      finishCabinetDrag();
      return;
    }
    if (press?.id !== event.pointerId) return;
    press = null;
    pointRayAt(event);
    const visibleWalls = room?.walls.filter(({ mesh }) => visibleInScene(mesh)) ?? [];
    const hit = raycaster.intersectObjects(visibleWalls.map(({ mesh }) => mesh), false)[0];
    inspectObject(hit?.object ?? null);
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, (event) => {
      if (cabinetDrag?.pointerId === event.pointerId) finishCabinetDrag();
      if (press?.id === event.pointerId) press = null;
    });
  }

  resetView();
  updateProjectTitle();
  renderer.setAnimationLoop(() => {
    if (!cabinetDrag) controls.update();
    renderer.render(scene, camera);
  });
}
