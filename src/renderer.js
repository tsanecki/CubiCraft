import { builtInObjects, mapBuiltInObjects } from './built-in-object.mjs';
import { cornerSystemModel } from './corner-system-catalog.mjs';
import { cornerSystemRemovedPartsError } from './corner-system.mjs';
import { automaticMachiningLabel } from './automatic-machining-label.mjs';
import { addLengths, fixedLength, fixedSegments } from './length-units.mjs';
import { displayLength, formatLength, formatSize, lengthUnit, readLength, syncLengthFields } from './display-units.js';
import * as THREE from 'three';
import { collectCutList } from './cut-list.mjs';
import { withGrainRotation } from './board-grain.mjs';
import { setupDimensions } from './dimension-tool.js';
import { dimensionDisplayLabel } from './dimension-data.mjs';
import { setupViews } from './viewports.js';
import { createCountertop, disposeCountertop } from './countertop.js';
import { setupCountertopDialog } from './countertop-dialog.js';
import { createBasicBoard } from './basic-board.js';
import { setupBasicBoardDialog } from './basic-board-dialog.js';
import { booleanOperationRow, fittingOperationLabel } from './basic-board-boolean-dialog.js';
import { createBasicShape } from './basic-shape.js';
import { setupBasicShapeDialog } from './basic-shape-dialog.js';
import { createExternalObject } from './external-object.js';
import { setupExternalObjectDialog } from './external-object-dialog.js';
import { setupObjectLibrary } from './object-library.js';
import { modelable, showScaleDialog, booleanModel, scaledModel } from './object-modeling.js';
import { maxExternalProjectBytes } from './external-mesh-data.mjs';
import { applyFittedCuts, canFitObject, fitObject, fittedBoardKeys, fittingBoardKey, withoutFittings } from './furniture-fitting.js';
import { basicShapeNames, identityRotation, maxPlinthSegment, plinthError, validObjectDisplayName } from './scene-object-data.mjs';
import { createPlinth } from './plinth.js';
import { planPlinth } from './plinth-layout.mjs';
import { setupPlinthDialog } from './plinth-dialog.js';
import { defaultLight, ledHeight, lightNames, validAmbient } from './light-data.mjs';
import { createSceneLight } from './scene-light.js';
import { setupLightDialog } from './light-dialog.js';
import { ledMount, planLed } from './led-layout.js';
import { setupEdgeBanding } from './edge-banding.js';
import { setupRotationTool } from './rotation-tool.js';
import { createSelectionTransform, writeItemPose } from './selection-transform.mjs';
import { lowestSceneY } from './scene-height.mjs';
import { createCabinet, disposeCabinet } from './cabinet.js';
import { createInteriorSelectionOutlines } from './interior-selection-outline.js';
import { cabinetBodyBoards, cabinetBoardStock, cabinetFrontBoards } from './cabinet-body.mjs';
import { cabinetBoardMachiningError, cabinetBoardOutline } from './solid-machining.mjs';
import { setupCabinetDialog } from './cabinet-dialog.js';
import { bodyBoardThickness, cabinetIssue, cabinetMeasures, cabinetPositionLimit, divisionParts, equipmentAt, interiorBounds, withEquipment } from './project-data.mjs';
import { frontCamOperations } from './cam-machining.mjs';
import { collectRunnerDrawers, mergeRunnerOperations, supportRunnerStockOperations, runnerBoardDimensions } from './runner-machining.mjs';
import { setupEquipmentDialogs } from './cabinet-interior-dialog.js';
import { acceptsMaterial, assignMaterial, assignments, restoreMaterials } from './material-assignments.js';
import { cabinetMaterialsWithoutBoards } from './cabinet-library-data.mjs';
import { bindMaterialDrop, endMaterialDrag } from './material-drop.mjs';
import { libraryRecord } from './view-library.js';
import { objectTreeKey, setupObjectTree } from './object-tree.js';
import { applyHiddenSceneParts, disposeSceneObject, hiddenSceneParts, removeSceneParts, sceneNode, visibleInScene } from './scene-nodes.js';
import { createRoom, disposeRoom, highlightWall } from './room.js';
import { setupWallOpeningDialog } from './wall-opening-dialog.js';
import { createWallOpening, openingBox, pickRoomPart } from './wall-opening-geometry.js';
import { defaultWallOpening, openingKey, roomOpeningsError, wallOpeningError, wallOpeningSpan } from './wall-openings.mjs';
import { setupRoomDialog } from './room-dialog.js';
import { matchOutlineWalls, outlineBounds } from './room-outline.mjs';
import { planWallPlacement } from './wall-placement.mjs';
import { planAlignment, planDistribution } from './object-alignment.mjs';
import { copyDelta, copyLayout, copyPosition, copyPositionError, copyRecords, prepareCopies } from './object-copy.js';
import { showCopyDialog } from './copy-dialog.js';
import { createProjectHistory, defaultHistoryDepth, validHistoryDepth } from './project-history.mjs';

const historyDepthKey = 'cubicraft.history-depth';

function loadHistoryDepth() {
  try {
    const stored = JSON.parse(localStorage.getItem(historyDepthKey));
    if (validHistoryDepth(stored)) return stored;
  } catch { /* Use the default when preferences are unavailable. */ }
  return defaultHistoryDepth;
}

try {
  initialize();
} catch (error) {
  document.getElementById('viewportError').classList.remove('hidden');
  console.error(error);
}

function initialize() {
  const byId = (id) => document.getElementById(id);
  syncLengthFields(document);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x111827);
  const annotations = new THREE.Scene();
  const interiorSelectionOutlines = createInteriorSelectionOutlines(annotations);
  const gizmos = new THREE.Scene();
  const preview = new THREE.Scene();
  const copyDialog = byId('copyModal');
  let clipboard = null;

  scene.add(new THREE.HemisphereLight(0xd9e6ff, 0x556278, 2));
  const keyLight = new THREE.DirectionalLight(0xffffff, 2);
  keyLight.position.set(300, 800, 400);
  keyLight.userData.defaultSceneLight = true;
  scene.add(keyLight);

  const grid = new THREE.GridHelper(4000, 80, 0x40536e, 0x26354c);
  grid.position.y = -0.25;
  const axes = new THREE.AxesHelper(190);
  axes.setColors(new THREE.Color(0xff7777), new THREE.Color(0x79dba0), new THREE.Color(0x79aaff));
  axes.position.y = 0.25;
  scene.add(grid, axes);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const selectionBoxes = [];
  const hoverMeshes = new THREE.Group();
  const hoverMaterial = new THREE.MeshBasicMaterial({
    color: 0xffc46d, transparent: true, opacity: 0.32, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
  });
  const hoverOpening = new THREE.Box3Helper(new THREE.Box3(), 0xffc46d);
  hoverOpening.material.depthTest = false;
  hoverOpening.visible = false;
  gizmos.add(hoverMeshes, hoverOpening);
  let hoveredPart = null, pendingPartHover = null, materialHoverView = null;
  const dialog = byId('roomModal');
  const openRoomDialog = setupRoomDialog(dialog, saveRoom);
  const openingDialog = byId('openingModal');
  const showOpening = setupWallOpeningDialog(openingDialog, saveOpening, () => objectTree.focus(selectedObject));
  const cabinetDialog = byId('cabinetModal');
  const shelfDialog = byId('cabinetShelfModal');
  const interiorPanelDialog = byId('interiorPanelModal');
  const countertopDialog = byId('countertopModal');
  const showCountertopDialog = setupCountertopDialog(countertopDialog);
  const basicBoardDialog = byId('basicBoardModal');
  const showBasicBoardDialog = setupBasicBoardDialog(basicBoardDialog);
  const boardGrainDialog = byId('boardGrainModal');
  for (const button of boardGrainDialog.querySelectorAll('[data-cancel]')) button.onclick = () => boardGrainDialog.close();
  const basicShapeDialog = byId('basicShapeModal');
  const showBasicShapeDialog = setupBasicShapeDialog(basicShapeDialog);
  const externalObjectDialog = byId('externalObjectModal');
  const showExternalObjectDialog = setupExternalObjectDialog(externalObjectDialog);
  const plinthDialog = byId('plinthModal');
  const showPlinthDialog = setupPlinthDialog(plinthDialog);
  const lightDialog = byId('lightModal');
  const showLightDialog = setupLightDialog(lightDialog);
  const lightingDialog = byId('lightingModal');
  const wallPlacementDialog = byId('wallPlacementModal');
  const plinthPickHint = byId('plinthPickHint');
  const ledPickHint = byId('ledPickHint');
  const nestedCabinetDialogs = () => [...document.querySelectorAll('dialog[data-division-editor], dialog[data-front-cell-editor], dialog[data-built-in-object-editor]')];
  const editEquipment = setupEquipmentDialogs(shelfDialog, interiorPanelDialog, window.cubicraft);
  const objectTree = setupObjectTree(byId('objectTree'), {
    assign: setObjectMaterial,
    select(object, { range, toggle, shift }) {
      if (fileActionPending || editorsOpen()) return;
      if (isPickingLed()) return;
      if (!isPickingPlinth()) {
        if (toggle || shift) selectWithModifier(object, range, toggle);
        else inspectObject(object);
        return;
      }
      const cabinet = cabinets.find(({ group }) => group === sceneRoot(object));
      if (cabinet?.data.legHeight > 0) promptForPlinth(cabinet);
    },
    edit: editSceneObject,
    toggle: toggleObject,
    canEdit: canEditSceneObject,
    contextActions: objectContextActions
  });
  function setupDock(toggle, label) {
    const panel = toggle.closest('aside');
    const content = byId(toggle.getAttribute('aria-controls'));
    toggle.onclick = () => {
      const collapsed = panel.classList.toggle('collapsed');
      content.hidden = panel.querySelector('h2').hidden = collapsed;
      panel.querySelector('.material-library-vertical').hidden = !collapsed;
      toggle.setAttribute('aria-expanded', String(!collapsed));
      toggle.title = (collapsed ? 'Rozwiń ' : 'Zwiń ') + label;
      toggle.setAttribute('aria-label', toggle.title);
    };
  }
  setupDock(byId('inspectorToggle'), 'inspektor');
  setupDock(byId('alignmentToggle'), 'panel Wyrównaj i Rozmieść');
  const workspace = document.querySelector('.workspace');
  const fileActions = window.cubicraft;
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
  const basicBoards = [];
  const basicShapes = [];
  const externalObjects = [];
  const plinths = [];
  const lights = [];
  let cabinetNumber = 0;
  let countertopNumber = 0;
  let basicBoardNumber = 0;
  let basicShapeNumber = 0;
  let externalObjectNumber = 0;
  let plinthNumber = 0;
  let lightNumber = 0;
  let groupNumber = 0;
  const sceneItems = () => [...cabinets, ...countertops, ...basicBoards, ...basicShapes, ...externalObjects, ...plinths, ...lights];
  const furniture = () => [...cabinets, ...countertops, ...basicBoards, ...plinths];
  const furnitureFactories = { cabinet: createCabinet, countertop: createCountertop, basicBoard: createBasicBoard, plinth: createPlinth };
  const addItem = { cabinet: addCabinet, countertop: addCountertop, plinth: addPlinth, basicBoard: addBasicBoard,
    basicShape: addBasicShape, externalObject: addExternalObject, light: addLight };
  const fitHint = byId('fitObjectHint');
  const fitDialog = byId('fitObjectModal');
  const fittedCutsDialog = byId('fittedCutsModal');
  let pickingFitObject = false;
  let selectedWall = null;
  const selectedOpening = () => {
    const id = selectedObject?.userData?.sceneNode?.wallOpeningId;
    return id && room?.wallOpenings.find(entry => entry.id === id);
  };
  let selectedCabinet = null;
  let selectedCountertop = null;
  let selectedBasicBoard = null;
  let selectedPlinth = null;
  let selectedBasicShape = null;
  let selectedExternalObject = null;
  let selectedLight = null;
  const selectedMovable = () => selectedCabinet ?? selectedCountertop ?? selectedBasicBoard ?? selectedBasicShape ?? selectedExternalObject ?? selectedPlinth ?? selectedLight;
  let selectedObject = null;
  let selectedUnits = [];
  let collective = null;
  let rotationTool;
  let projectName = '';
  let savedScene = '[]';
  const history = createProjectHistory({ key: savedScene }, loadHistoryDepth());
  let historyMenuState;
  let replacingScene = false;
  let fileActionPending = false;
  let closeAfterFileAction = false;
  const settingsDialog = byId('settingsModal');
  const renameButton = byId('renameObject');
  const renameForm = byId('renameObjectForm');
  const renameInput = byId('objectDisplayName');
  let renameTarget = null;
  const dimensions = setupDimensions({
    scene, getRoom: () => room,
    changed(item) {
      rebuildTree();
      inspectObject(item);
    },
    historyDepth: { get: () => history.depth, set: setHistoryDepth },
    canUse: () => !fileActionPending && !editorsOpen()
  });
  function sceneBounds() {
    const bounds = new THREE.Box3();
    if (room) bounds.expandByObject(room.group);
    for (const item of sceneItems()) bounds.expandByObject(item.group);
    return bounds;
  }

  function showRoomDialog() {
    if (editorsOpen() || fileActionPending) return;
    openRoomDialog(room);
  }

  const edgeBanding = setupEdgeBanding({ scene: annotations, items: sceneItems,
    panel: byId('edgeBandingPanel'), onChange: () => { updateProjectTitle(); views.redraw(); } });

  function selectedRenameTarget() {
    if (!selectedObject || selectedUnits.length > 1) return null;
    return selectedObject === room?.group || selectedObject === selectedMovable()?.group || isObjectGroup(selectedObject)
      ? selectedObject : null;
  }

  function closeRename() {
    renameTarget = null;
    renameForm.hidden = true;
    renameButton.setAttribute('aria-expanded', 'false');
    renameInput.setCustomValidity('');
  }

  renameButton.addEventListener('click', () => {
    if (renameTarget) closeRename();
    else openRename();
  });

  function openRename() {
    if (fileActionPending || editorsOpen()) return;
    renameTarget = selectedRenameTarget();
    if (!renameTarget) return;
    renameInput.value = renameTarget.name;
    renameForm.hidden = false;
    renameButton.setAttribute('aria-expanded', 'true');
    renameInput.focus();
    renameInput.select();
  }

  renameInput.addEventListener('input', () => renameInput.setCustomValidity(''));
  renameForm.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    closeRename();
    renameButton.focus();
  });
  renameForm.addEventListener('submit', event => {
    event.preventDefault();
    if (!renameTarget || renameTarget !== selectedRenameTarget() || fileActionPending || editorsOpen()) return;
    const name = renameInput.value.trim();
    if (!validObjectDisplayName(name)) {
      renameInput.setCustomValidity('Wpisz nazwę obiektu o długości do 255 znaków.');
      renameInput.reportValidity();
      return;
    }
    if (name !== renameTarget.name) {
      if (isObjectGroup(renameTarget)) renameTarget.name = name;
      else applyDisplayName(renameTarget, name);
      rebuildTree();
      renderInspector();
    }
    closeRename();
    renameButton.focus();
  });

  function renderInspector() {
    const movable = selectedMovable();
    const dimension = selectedObject?.type === 'dimension' ? selectedObject : null;
    const hasObjects = room || sceneItems().length || dimensions.objects.length;
    byId('emptyPanel').classList.toggle('hidden', Boolean(hasObjects));
    const opening = selectedOpening();
    byId('roomPanel').classList.toggle('hidden', !room || Boolean(selectedWall || opening || movable || dimension || collective));
    byId('openingPanel').classList.toggle('hidden', !opening);
    if (opening) {
      byId('parentWallButton').textContent = '← ' + selectedObject.parent.name;
      byId('openingSize').textContent = formatSize([opening.width, opening.height]);
      byId('openingOffset').textContent = formatLength(opening.offset);
      byId('openingSill').textContent = formatLength(opening.sill);
    }
    byId('wallPanel').classList.toggle('hidden', selectedWall === null);
    byId('hideWallButton').disabled = Boolean(selectedWall && !selectedWall.mesh.visible);
    byId('cabinetPanel').classList.toggle('hidden', selectedCabinet === null);
    byId('countertopPanel').classList.toggle('hidden', selectedCountertop === null);
    byId('basicBoardPanel').classList.toggle('hidden', selectedBasicBoard === null);
    byId('basicShapePanel').classList.toggle('hidden', selectedBasicShape === null);
    byId('externalObjectPanel').classList.toggle('hidden', selectedExternalObject === null);
    byId('plinthPanel').classList.toggle('hidden', selectedPlinth === null);
    byId('lightPanel').classList.toggle('hidden', selectedLight === null);
    byId('editFittedCuts').hidden = !movable?.fittedCuts?.length;
    byId('selectionPositionForm').classList.toggle('hidden', !collective);
    byId('alignmentPanel').hidden = selectedUnits.length < 2;
    byId('distributionHint').hidden = selectedUnits.length >= 3;
    for (const button of distributionButtons) button.disabled = selectedUnits.length < 3;
    renderAlignmentReference();
    const measureTitle = dimension?.angle ? 'Kąt' : 'Wymiar';
    byId('panelTitle').textContent = dimension ? measureTitle :
      collective || opening ? selectionLabel() : movable?.group.name ?? selectedWall?.name ?? room?.group.name ?? 'Scena';
    const nameTarget = selectedRenameTarget();
    renameButton.hidden = !nameTarget;
    if (renameTarget && renameTarget !== nameTarget) closeRename();
    byId('sceneStatus').textContent = sceneItems().length
      ? 'Szafki: ' + cabinets.length + ' · Blaty: ' + countertops.length
        + (basicBoards.length ? ' · Płyty: ' + basicBoards.length : '') + (plinths.length ? ' · Cokoły: ' + plinths.length : '')
        + (basicShapes.length ? ' · Kształty: ' + basicShapes.length : '')
        + (lights.length ? ' · Światła: ' + lights.length : '')
        + (externalObjects.length ? ' · Importowane: ' + externalObjects.length : '')
      : room ? 'Pomieszczenie utworzone' : dimensions.objects.length ? 'Wymiary: ' + dimensions.objects.length : 'Pusta scena';
    updateProjectTitle();

    const badge = byId('selectionBadge');
    badge.classList.toggle('hidden', !selectedObject);
    badge.textContent = dimension ? measureTitle + ' · ' + dimensionDisplayLabel(dimension, { ...dimension.style, unit: lengthUnit() }) : selectionLabel();
    if (selectedCabinet) {
      const { width, height, depth } = selectedCabinet.data.dimensions;
      byId('cabinetSize').textContent = formatSize([width, height, depth]);
      byId('cabinetBodyDepth').textContent = formatLength(cabinetMeasures(selectedCabinet.data).bodyDepth);
      renderMovablePosition();
      const interiorButton = byId('toggleCabinetFronts');
      interiorButton.classList.toggle('hidden', !selectedCabinet.data.interior.items.length || !selectedCabinet.frontGroup.parent);
      interiorButton.setAttribute('aria-pressed', !selectedCabinet.frontGroup.visible);
    } else if (selectedCountertop) {
      const { length, depth, thickness, topRadius, bottomRadius } = selectedCountertop.data.dimensions;
      byId('countertopSize').textContent = formatSize([length, depth]);
      byId('countertopThickness').textContent = formatLength(thickness);
      byId('countertopTopRadius').textContent = formatLength(topRadius);
      byId('countertopBottomRadius').textContent = formatLength(bottomRadius);
      renderMovablePosition();
    } else if (selectedBasicBoard) {
      const { length, width, thickness } = selectedBasicBoard.data.dimensions;
      byId('basicBoardLength').textContent = formatLength(length);
      byId('basicBoardWidth').textContent = formatLength(width);
      byId('basicBoardThickness').textContent = formatLength(thickness);
      renderMovablePosition();
    } else if (selectedBasicShape) {
      const { shape, dimensions: { length, width, height, diameter } } = selectedBasicShape.data;
      byId('basicShapeSize').textContent = shape === 'box'
        ? formatSize([length, width, height])
        : '⌀ ' + formatLength(diameter) + (height ? ' × ' + formatLength(height) : '');
      renderMovablePosition();
    } else if (selectedExternalObject) {
      const { length, height, width } = selectedExternalObject.dimensions;
      byId('externalObjectSize').textContent = formatSize([length, height, width]);
      renderMovablePosition();
    } else if (selectedPlinth) {
      const { dimensions: { length, height }, segments } = selectedPlinth.data;
      byId('plinthLength').textContent = formatLength(length);
      byId('plinthHeight').textContent = formatLength(height);
      byId('plinthSegments').textContent = segments.length;
      renderMovablePosition();
    } else if (selectedLight) {
      const { enabled, power, kelvin, kind, dimensions } = selectedLight.data;
      byId('lightEnabled').checked = enabled;
      byId('lightPower').textContent = power + ' ' + (kind === 'led' ? 'lm/m' : kind === 'directional' ? 'lx' : 'lm');
      byId('lightKelvin').textContent = kelvin + ' K';
      byId('lightLengthRow').hidden = kind !== 'led';
      byId('lightLength').textContent = dimensions ? formatLength(dimensions.length) : '';
      renderMovablePosition();
    } else if (collective) {
      renderMovablePosition();
    } else if (selectedWall) {
      const { height, wallThickness } = room.dimensions;
      byId('wallPanelSize').textContent = formatSize([wallOpeningSpan(room.dimensions, room.outline, selectedWall.id), height, wallThickness]);
    } else if (room) {
      const bounds = room.outline ? outlineBounds(room.outline) : room.dimensions;
      const displayedDimensions = { ...room.dimensions, length: bounds.length, width: bounds.width };
      for (const [name, id] of dimensionFields) {
        byId(id).textContent = formatLength(displayedDimensions[name]);
      }
    }
    byId('objectTreePanel').classList.toggle('hidden', !hasObjects);
    byId('materialDropHint').hidden = !room && !sceneItems().length;
    updateObjectMenu();
    objectTree.update(selectedUnits.length ? selectedUnits : selectedObject ? [selectedObject] : []);
    dimensions.select(dimension);
    rotationTool.select(collective ?? movable);
    edgeBanding.select(movable, dimension ? null : selectedObject);
  }

  const positionAxes = ['x', 'y', 'z'];
  const positionField = (prefix, axis) => byId(prefix + 'Position' + axis.toUpperCase());
  let useLowestPoint = false;

  function heightOffset(item) {
    if (!useLowestPoint) return 0;
    const lowest = lowestSceneY(item.members?.map(member => member.group) ?? [item.group]);
    return Number.isFinite(lowest) ? lowest - item.data.position.y : 0;
  }

  function renderMovablePosition() {
    const item = collective ?? selectedMovable();
    if (!item) return;
    const { type, position } = item.data;
    const offset = heightOffset(item);
    const y = positionField(type, 'y');
    let lowestOrigin = position.y;
    let highestOrigin = position.y;
    for (const member of item.members ?? []) {
      lowestOrigin = Math.min(lowestOrigin, member.data.position.y);
      highestOrigin = Math.max(highestOrigin, member.data.position.y);
    }
    const lowestLabel = item.members ? 'Najniższy punkt zaznaczenia' : 'Najniższy punkt obiektu';
    const reference = useLowestPoint ? lowestLabel : 'Punkt osi obrotu';
    const button = y.form.querySelector('[data-height-reference]');
    button.textContent = useLowestPoint ? '⤓' : '⊙';
    button.setAttribute('aria-pressed', String(useLowestPoint));
    button.title = reference + ' · przełącz odniesienie wysokości';
    y.setAttribute('aria-description', reference);
    y.min = displayLength(position.y - lowestOrigin + offset);
    y.max = displayLength(cabinetPositionLimit - (highestOrigin - position.y) + offset);
    y.value = displayLength(position.y + offset);
    positionField(type, 'x').value = displayLength(position.x);
    positionField(type, 'z').value = displayLength(position.z);
  }

  function commitPosition(prefix, axis) {
    const item = collective ?? selectedMovable();
    if (item?.data.type !== prefix || fileActionPending || editorsOpen()) return;
    const input = positionField(prefix, axis);
    if (!input.validity.valid || !Number.isFinite(input.valueAsNumber)) {
      renderMovablePosition();
      return;
    }
    const offset = axis === 'y' ? heightOffset(item) : 0;
    const displayed = displayLength(item.data.position[axis] + offset);
    if (input.valueAsNumber === displayed) return;
    const value = fixedLength(readLength(input) - offset);
    item.group.position[axis] = axis === 'y' ? THREE.MathUtils.clamp(value, 0, cabinetPositionLimit) : value;
    if (item === collective) {
      if (!item.apply()) item.group.position[axis] = item.data.position[axis];
    } else {
      item.data.position = { ...item.data.position, [axis]: item.group.position[axis] };
      item.group.updateMatrixWorld(true);
    }
    renderMovablePosition();
    refreshSelectionBoxes();
    rotationTool.refreshFields();
    rotationTool.update();
    views.move();
    updateProjectTitle();
  }

  function setPositionLimits(input, axis) {
    input.min = displayLength(axis === 'y' ? 0 : -cabinetPositionLimit);
    input.max = displayLength(cabinetPositionLimit);
  }
  const positionPrefixes = ['cabinet', 'countertop', 'basicBoard', 'basicShape', 'externalObject', 'plinth', 'light', 'selection'];
  for (const prefix of positionPrefixes) {
    for (const axis of positionAxes) {
      const input = positionField(prefix, axis);
      setPositionLimits(input, axis);
      input.addEventListener('change', () => commitPosition(prefix, axis));
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === 'Escape') {
          event.preventDefault();
          if (event.key === 'Escape') renderMovablePosition();
          else commitPosition(prefix, axis);
          input.blur();
        }
      });
    }
    const form = byId(prefix + 'PositionForm');
    form.addEventListener('submit', event => event.preventDefault());
    form.querySelector('[data-height-reference]').addEventListener('click', () => {
      if (fileActionPending || editorsOpen()) return;
      useLowestPoint = !useLowestPoint;
      renderMovablePosition();
    });
  }

  function sceneRoot(object) {
    let root = object;
    while (root?.parent && root.parent !== scene && !isObjectGroup(root.parent)) root = root.parent;
    return root;
  }

  function isObjectGroup(object) {
    return Boolean(object?.userData?.objectGroup);
  }

  function selectionLabel() {
    return selectedUnits.length > 1 ? 'Zaznaczone obiekty · ' + selectedUnits.length : selectedObject?.name ?? '';
  }

  function refreshSelectionBoxes() {
    const objects = selectedUnits.length ? selectedUnits : (selectedMovable() || selectedOpening()) ? [selectedObject] : [];
    for (const [index, object] of objects.entries()) {
      if (!selectionBoxes[index]) {
        const helper = new THREE.Box3Helper(new THREE.Box3(), 0x80baff);
        helper.material.depthTest = false;
        helper.renderOrder = 10;
        annotations.add(helper);
        selectionBoxes.push(helper);
      }
      const helper = selectionBoxes[index];
      helper.box.makeEmpty();
      if (visibleInScene(object)) {
        object.updateWorldMatrix(true, true);
        const opening = selectedOpening();
        if (opening) helper.box.copy(openingBox(opening, room.dimensions.wallThickness)).applyMatrix4(object.matrixWorld);
        object.traverseVisible(node => {
          if (!node.geometry) return;
          if (!node.geometry.boundingBox) node.geometry.computeBoundingBox();
          helper.box.union(node.geometry.boundingBox.clone().applyMatrix4(node.matrixWorld));
        });
      }
      helper.visible = !helper.box.isEmpty();
    }
    for (const helper of selectionBoxes.slice(objects.length)) helper.visible = false;
    const roots = selectedCabinet ? [selectedCabinet.group] : cabinets
      .filter(({ group }) => selectedUnits.some(unit => containsObject(unit, group)))
      .map(({ group }) => group);
    interiorSelectionOutlines.setCabinets(roots);
  }

  function inspectObject(object, units = isObjectGroup(object) ? [object] : []) {
    if (selectedWall) highlightWall(selectedWall, false);
    selectedObject = object;
    selectedUnits = units;
    const isCollective = units.length > 1 || isObjectGroup(object);
    collective = isCollective ? createSelectionTransform(sceneItems().filter(({ group }) =>
      units.some(unit => containsObject(unit, group)))) : null;
    selectedWall = room?.walls.find(({ mesh }) => mesh === object) ?? null;
    if (selectedWall) highlightWall(selectedWall, true);
    const root = isCollective ? null : sceneRoot(object);
    selectedCabinet = cabinets.find(({ group }) => group === root) ?? null;
    selectedCountertop = countertops.find(({ group }) => group === root) ?? null;
    selectedBasicBoard = basicBoards.find(({ group }) => group === root) ?? null;
    selectedBasicShape = basicShapes.find(({ group }) => group === root) ?? null;
    selectedExternalObject = externalObjects.find(({ group }) => group === root) ?? null;
    selectedPlinth = plinths.find(({ group }) => group === root) ?? null;
    selectedLight = lights.find(({ group }) => group === root) ?? null;
    refreshSelectionBoxes();
    views.refresh();
    renderInspector();
  }

  function containsObject(parent, object) {
    for (let node = object; node; node = node.parent) if (node === parent) return true;
    return false;
  }

  function inspectUnits(units) {
    inspectObject(units.at(-1) ?? null, units);
  }

  function selectWithModifier(object, range = [], extendRange = false) {
    const root = sceneRoot(object);
    const movable = new Set(sceneItems().map(item => item.group));
    const selectable = node => isObjectGroup(node) || movable.has(node);
    if (!selectable(root)) return;
    const current = sceneRoot(selectedObject);
    const units = selectedUnits.length ? [...selectedUnits] : selectable(current) ? [current] : [];
    if (range.length) {
      const candidates = [sceneRoot(range[0]), ...range, sceneRoot(range.at(-1))].filter(selectable);
      const merged = [...new Set(extendRange ? [...units, ...candidates] : candidates)];
      inspectUnits(merged.filter(unit => !merged.some(other => other !== unit && containsObject(other, unit))));
    } else if (units.includes(root)) {
      inspectUnits(units.filter(unit => unit !== root));
    } else {
      inspectUnits([...units.filter(unit => !containsObject(unit, root) && !containsObject(root, unit)), root]);
    }
  }

  function rebuildTree(reset = false) {
    const roots = [
      ...[...sceneItems().map(item => item.group), ...scene.children.filter(isObjectGroup)]
        .filter(object => object.parent === scene)
        .map(object => ({ object, key: objectTreeKey(object) })),
      ...dimensions.objects.map((object, index) => ({ object, key: 'dimension-' + index }))
    ];
    if (room) roots.unshift({ object: room.group, key: 'room' });
    objectTree.rebuild(roots, reset);
  }

  function toggleObject(object) {
    setObjectsVisible([object], !object.visible);
  }

  function setObjectsVisible(objects, visible) {
    if (fileActionPending || editorsOpen()) return;
    for (const object of objects) object.visible = visible;
    refreshSelectionBoxes();
    views.refresh();
    renderInspector();
  }

  // Only inspector roots/parts are affected; leave scene helpers alone.
  function setInspectorVisibility(target = null) {
    if (fileActionPending || editorsOpen()) return;
    const roots = [...sceneItems().map(item => item.group), ...scene.children.filter(isObjectGroup)]
      .filter(object => object.parent === scene);
    if (room) roots.unshift(room.group);
    const ancestors = new Set();
    if (target) {
      for (let node = target.parent; node && node !== scene; node = node.parent) ancestors.add(node);
    }
    function visit(node, inside = false) {
      const keep = inside || node === target;
      node.visible = !target || keep || ancestors.has(node);
      for (const child of node.children) {
        if (child.userData.sceneNode || isObjectGroup(child)) visit(child, keep);
      }
    }
    for (const root of roots) visit(root);
    refreshSelectionBoxes();
    views.refresh();
    renderInspector();
  }

  function setObjectMaterial(object, id) {
    if (fileActionPending || editorsOpen()) return;
    assignMaterial(object, id);
    views.refresh();
    renderInspector();
  }

  function canEditSceneObject(object) {
    return object.type === 'dimension' || Boolean(editTarget(object));
  }

  function objectContextActions(object) {
    if (fileActionPending || editorsOpen() || isPickingPlinth() || isPickingLed() || pickingFitObject) return [];
    if (object !== selectedObject && !selectedUnits.includes(object)) inspectObject(object);
    const multiple = selectedUnits.length > 1;
    const selected = multiple ? selectedUnits : [object];
    const movable = selectedMovable();
    const movableRoot = object === movable?.group;
    const fronts = movableRoot && selectedCabinet?.data.interior.items.length && selectedCabinet.frontGroup;
    const dimension = object.type === 'dimension';
    const actions = [];
    function add(available, label, run, shortcut) {
      if (available) actions.push({ label, shortcut, run() {
        if (!fileActionPending && !editorsOpen()) run();
      } });
    }

    add(!multiple && canEditSceneObject(object), 'Edytuj…', () => editSceneObject(object), 'F2');
    const operands = selected.map(root => sceneItems().find(item => item.group === root));
    add(!multiple && movableRoot && modelable(movable), 'Skaluj…', () => {
      try { showScaleDialog(movable, record => commitScaledObject(movable, record)); }
      catch (error) { window.alert(error.message); }
    });
    const pair = operands.length === 2 && operands.every(modelable);
    if (pair) {
      add(true, 'Odejmij: '+operands[0].group.name+' − '+operands[1].group.name,
        () => runObjectBoolean(operands, 'subtract'));
      add(true, 'Część wspólna', () => runObjectBoolean(operands, 'intersect'));
    }
    const runnerBoard = !multiple && interiorRunnerBoard(object);
    add(runnerBoard, runnerBoard?.userData.board.runnerMachining.some(op => automaticMachiningLabel(op) === 'Blum')
      ? 'Obróbki stolarskie Blum…' : 'Obróbki stolarskie GTV…', () => editRunnerBoard(runnerBoard));
    add(runnerBoard && /\/side\/(left|right)$/.test(runnerBoard.userData.board.key), 'Edytuj usłojenie…', () => {
      const cabinet = cabinets.find(({ group }) => group === sceneRoot(runnerBoard));
      if (cabinet) editBoardGrain(cabinet, runnerBoard, runnerBoard.userData.board.key);
    });
    add(canCopy(), 'Kopiuj', copySelection, 'Ctrl+C');
    add(canPaste(), 'Wklej…', pasteSelection, 'Ctrl+V');
    add(canCopy(), 'Duplikuj…', duplicateSelection, 'Ctrl+D');
    add(!multiple && movableRoot && movable?.data.type === 'cabinet', 'Wstaw do biblioteki…', () => {
      // Capture the same parametric data and mesh assets as project save/copy.
      const source = structuredClone({ ...sceneItemData(movable), ...assignments(movable.group),
        ...removedPartsData(movable), ...(movable.fittedCuts?.length && { fittedCuts: movable.fittedCuts }) });
      const withoutBoards = cabinetMaterialsWithoutBoards(movable.group);
      addLibraryEntry.saveCabinet(movable.group.name, (name, keepBoards) => {
        const record = { ...source, displayName: name };
        if (!keepBoards) {
          delete record.materials;
          if (Object.keys(withoutBoards).length) record.materials = withoutBoards;
        }
        return record;
      });
    });
    add(selectedWall, 'Dodaj otwór…', () => addOpening('opening'));
    add(selectedWall, 'Dodaj drzwi…', () => addOpening('door'));
    add(selectedWall, 'Dodaj okno…', () => addOpening('window'));
    add(dimension && !object.angle, 'Odsuń wymiar', () => dimensions.offset(object));
    add(!multiple && selectedRenameTarget(), 'Zmień nazwę…', openRename);
    add(!dimension && selected.some(unit => unit.visible), multiple ? 'Ukryj zaznaczenie' : 'Ukryj',
      () => setObjectsVisible(selected, false));
    add(!dimension && selected.some(unit => !unit.visible), multiple ? 'Pokaż zaznaczenie' : 'Pokaż',
      () => setObjectsVisible(selected, true));
    add(true, 'Pokaż wszystkie obiekty', () => setInspectorVisibility());
    add(!dimension && !multiple, 'Pokaż solo', () => setInspectorVisibility(object));
    add(multiple, 'Grupuj', groupSelection, 'Ctrl+G');
    add(selectedUnits.some(isObjectGroup), 'Rozgrupuj', ungroupSelection, 'Ctrl+Shift+G');
    add(room?.walls.length && (collective || movableRoot), 'Wstaw na ścianę…', showWallPlacement);
    add(movableRoot && canFitObject(movable) && furniture().length, 'Wsadź obiekt…', startFit);
    add(movableRoot && selectedCabinet?.data.legHeight > 0, 'Wstaw cokół…', startPlinth);
    add(fronts?.parent, fronts?.visible ? 'Ukryj fronty' : 'Pokaż fronty', () => toggleObject(fronts));
    add(movableRoot && movable.fittedCuts?.length, 'Obróbki boolowskie po wsadzeniu…', editFittedCuts);
    add(!multiple && object.userData?.materialId, 'Usuń przypisanie materiału', () => setObjectMaterial(object, null));
    add(dimension || collective || movableRoot || selectedCabinet || selectedPlinth || sceneRoot(object) === room?.group,
      multiple ? 'Usuń zaznaczenie' : 'Usuń', deleteSelectedObject, 'Delete');
    add(true, 'Zwiń całe drzewo', () => objectTree.collapseAll());
    return actions;
  }

  function updateObjectMenu() {
    fileActions.updateObjectMenu(selectedUnits.length >= 2, selectedUnits.some(isObjectGroup),
      Boolean(room?.walls.length && (selectedMovable() || collective)), canCopy(), canPaste());
  }

  function canCopy() {
    return Boolean(selectedObject && (selectedOpening() || collective || selectedObject === selectedMovable()?.group));
  }

  function pasteWall() {
    return selectedWall ?? wallFor(selectedOpening() || clipboard?.opening);
  }

  function canPaste() {
    return Boolean(clipboard && (!clipboard.opening || pasteWall()));
  }

  function snapshot() {
    const opening = selectedOpening();
    if (opening) return { opening: { ...opening }, materialId: selectedObject.userData.materialId };
    const roots = selectedUnits.length ? selectedUnits : [selectedObject];
    const nodes = [];
    const records = getSceneObjects(true, nodes);
    const indices = nodes.flatMap(({ group }, i) => roots.some(root => containsObject(root, group)) ? [i] : []);
    return { records: copyRecords(records, indices) };
  }

  function copySelection() {
    if (!canCopy()) return;
    clipboard = snapshot();
    updateObjectMenu();
  }

  function pasteSelection() {
    if (!canPaste()) return;
    if (!clipboard.opening) return previewObjects(clipboard.records, 'Wklej obiekty');
    const wall = pasteWall();
    const entry = { ...clipboard.opening, wallId: wall.id, id: freshId() };
    const span = wallOpeningSpan(room.dimensions, room.outline, wall.id);
    // Keep the original position on another wall, or suggest an adjacent free slot.
    for (const shift of [0, entry.width, -entry.width]) {
      const candidate = { ...entry, offset: addLengths(entry.offset, shift) };
      if (!wallOpeningError(candidate, span, room.dimensions.height, room.wallOpenings)) {
        entry.offset = candidate.offset;
        break;
      }
    }
    showOpening(room, wall, entry, clipboard.materialId);
  }

  function duplicateSelection() {
    if (!canCopy() || editorsOpen() || fileActionPending) return;
    const { opening, materialId, records } = snapshot();
    if (!opening) return previewObjects(records, 'Duplikuj');
    const { frame } = wallFor(opening);
    const span = wallOpeningSpan(room.dimensions, room.outline, opening.wallId);
    const { height, wallThickness } = room.dimensions;
    const entry = { ...opening, id: freshId() };
    const group = createWallOpening(entry, frame, new THREE.Vector3(), wallThickness, '');
    if (entry.type === 'opening') {
      const box = new THREE.BoxGeometry(entry.width, entry.height, wallThickness);
      box.translate(entry.width / 2, entry.height / 2, -wallThickness / 2);
      const volume = new THREE.Mesh(box);
      volume.add(new THREE.LineSegments(new THREE.EdgesGeometry(box)));
      group.add(volume);
    }
    showCopyDialog(copyDialog, preview, views.redraw, {
      title: 'Duplikuj', groups: [group], width: entry.width, height: entry.height,
      place(x, y) {
        const candidate = { ...entry, offset: addLengths(entry.offset, x), sill: addLengths(entry.sill, y) };
        const delta = frame.along.clone().multiplyScalar(x);
        delta.y = y;
        return { delta, error: wallOpeningError(candidate, span, height, room.wallOpenings),
          commit: () => saveOpening(candidate, materialId) };
      },
      finish() {
        disposeSceneObject({ group });
        objectTree.focus(selectedObject);
      }
    });
  }

  function previewObjects(records, title) {
    let prepared;
    try {
      prepared = prepareCopies(records, getSceneObjects(true), {
        ...furnitureFactories, basicShape: createBasicShape, externalObject: createExternalObject, light: createSceneLight
      });
    } catch (error) {
      window.alert(error.message);
      return;
    }
    const { items, copies } = prepared;
    const layout = copyLayout([...items.values()], views.active, room);
    function finish(committed) {
      if (!committed) for (const item of items.values()) disposeSceneObject(item);
      objectTree.focus(selectedObject);
    }
    if (!Number.isFinite(layout.width) || !Number.isFinite(layout.height)) {
      finish(false);
      window.alert('Zaznaczenie nie zawiera geometrii do powielenia.');
      return;
    }
    function insert(delta) {
      const nodes = [];
      for (const record of copies) {
        if (record.type === 'group') {
          const group = addObjectGroup(record.name, record.visible);
          group.add(...record.members.map(index => nodes[index]));
          nodes.push(group);
        } else {
          const item = items.get(record);
          item.group.position.copy(copyPosition(item.group.position, delta));
          writeItemPose(item);
          addItem[record.type](item.data, item);
          applyDisplayName(item.group, record.displayName);
          nodes.push(item.group);
        }
      }
      rebuildTree();
      inspectUnits(nodes.filter(node => node.parent === scene));
    }

    showCopyDialog(copyDialog, preview, views.redraw, {
      title, ...layout, finish,
      place(x, y) {
        const delta = copyDelta(layout, x, y);
        return { delta, error: copyPositionError(items.values(), delta), commit: () => insert(delta) };
      }
    });
  }

  function addObjectGroup(name, visible = true, parent = scene) {
    const group = sceneNode(new THREE.Group(), 'group');
    group.userData.objectGroup = true;
    group.name = name;
    group.visible = visible;
    parent.add(group);
    return group;
  }

  function pruneEmptyGroups(parent) {
    while (isObjectGroup(parent) && !parent.children.length) {
      const empty = parent;
      parent = empty.parent;
      empty.removeFromParent();
    }
  }

  function reparentObject(object, parent, sharedParent) {
    const previous = object.parent;
    for (let node = previous; node !== sharedParent; node = node.parent) {
      if (!node.visible) object.visible = false;
    }
    // Group containers keep identity transforms, so the member's pose stays in scene coordinates.
    parent.add(object);
    pruneEmptyGroups(previous);
  }

  function groupSelection() {
    if (selectedUnits.length < 2 || fileActionPending || editorsOpen()) return;
    let parent = selectedUnits[0].parent;
    while (!selectedUnits.every(unit => containsObject(parent, unit))) parent = parent.parent;
    const group = addObjectGroup('Grupa ' + ++groupNumber, true, parent);
    for (const unit of selectedUnits) reparentObject(unit, group, parent);
    rebuildTree();
    inspectObject(group);
    objectTree.focus(group);
  }

  function ungroupSelection() {
    if (!selectedUnits.some(isObjectGroup) || fileActionPending || editorsOpen()) return;
    const units = selectedUnits.flatMap(unit => {
      if (!isObjectGroup(unit)) return [unit];
      const children = [...unit.children];
      const parent = unit.parent;
      for (const child of children) reparentObject(child, parent, parent);
      return children;
    });
    rebuildTree();
    inspectUnits(units);
    objectTree.focus(units.at(-1));
  }

  const wallPlacementForm = wallPlacementDialog.querySelector('form');
  const wallGap = wallPlacementForm.elements.namedItem('gap');
  const wallPlacementError = wallPlacementForm.querySelector('[data-error]');
  for (const button of wallPlacementDialog.querySelectorAll('[data-cancel]')) {
    button.addEventListener('click', () => wallPlacementDialog.close());
  }
  wallGap.addEventListener('input', () => { wallPlacementError.hidden = true; });

  function showWallPlacement() {
    if (editorsOpen() || fileActionPending || !room?.walls.length || !(collective || selectedMovable())) return;
    setPlinthPickHint();
    setFitHint();
    wallPlacementError.hidden = true;
    wallPlacementDialog.showModal();
    wallGap.select();
  }

  function unitsWithMembers(units) {
    const byRoot = new Map(sceneItems().map(item => [item.group, item]));
    return units.map(unit => {
      const members = [];
      unit.traverse(node => {
        const item = byRoot.get(node);
        if (item) members.push(item);
      });
      return { unit, members };
    });
  }

  function applyPlacements(placements) {
    for (const { item, position } of placements) {
      item.group.position.copy(position);
      writeItemPose(item);
    }
    inspectObject(selectedObject, selectedUnits);
  }

  let alignmentView;
  const distributionButtons = byId('alignmentPanel').querySelectorAll('[data-distribute]');
  const alignmentReference = byId('alignmentReference');
  const alignmentError = byId('alignmentError');
  function renderAlignmentReference() {
    alignmentError.hidden = true;
    const name = byId('alignmentName');
    const target = alignmentReference.value === 'first' ? selectedUnits[0]
      : alignmentReference.value === 'last' ? selectedUnits.at(-1) : null;
    name.hidden = !target;
    name.textContent = target?.name ?? '';
  }
  alignmentReference.addEventListener('change', renderAlignmentReference);
  byId('alignmentContent').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.disabled || selectedUnits.length < 2 || fileActionPending || editorsOpen()
      || isPickingPlinth() || isPickingLed() || pickingFitObject) return;
    const { align, distribute, axis } = button.dataset;
    const units = unitsWithMembers(selectedUnits);
    const camera = alignmentView && !alignmentView.panel.hidden ? alignmentView.camera : views.active.camera;
    const plan = align ? planAlignment(units, align, alignmentReference.value, camera)
      : planDistribution(units, axis, distribute, camera);
    alignmentError.hidden = !plan.error;
    alignmentError.textContent = plan.error ?? '';
    if (plan.placements?.length) applyPlacements(plan.placements);
  });

  wallPlacementForm.addEventListener('submit', event => {
    event.preventDefault();
    if (!wallPlacementDialog.open || fileActionPending) return;
    const movable = selectedMovable();
    const units = selectedUnits.length ? selectedUnits : movable ? [movable.group] : [];
    if (!units.length || !room?.walls.length) return;
    const placements = [];
    const gap = readLength(wallGap);
    for (const { unit, members } of unitsWithMembers(units)) {
      const plan = planWallPlacement(members.map(item => item.group), room, gap);
      if (plan.error) {
        wallPlacementError.textContent = 'Nie można ustawić „' + unit.name + '”. ' + plan.error;
        wallPlacementError.hidden = false;
        return;
      }
      members.forEach((item, index) => placements.push({ item, position: plan.positions[index] }));
    }
    wallPlacementDialog.close();
    applyPlacements(placements);
  });

  function deleteSceneItems(items) {
    const lists = { cabinet: cabinets, countertop: countertops, basicBoard: basicBoards, basicShape: basicShapes,
      externalObject: externalObjects, plinth: plinths, light: lights };
    for (const item of items) {
      const list = lists[item.data.type];
      const parent = item.group.parent;
      list.splice(list.indexOf(item), 1);
      disposeSceneObject(item);
      pruneEmptyGroups(parent);
    }
  }

  function deleteSelectedObject() {
    if (!selectedObject) return false;
    if (selectedObject.type === 'dimension') return dimensions.remove(selectedObject);
    const opening = selectedOpening();
    if (opening) {
      const problem = changeOpenings(room.wallOpenings.filter(entry => entry !== opening), opening.wallId);
      if (problem) window.alert(problem);
      return !problem;
    }
    const node = selectedObject.userData?.sceneNode;
    if (selectedCabinet && node?.key === 'body/post' && selectedCabinet.data.post) {
      const { post, ...data } = sceneItemData(selectedCabinet);
      const error = replaceCabinet(selectedCabinet, data);
      if (error) window.alert(error);
      return !error;
    }
    if (selectedCabinet && node?.cornerSystem) {
      const data = withEquipment(sceneItemData(selectedCabinet), node.itemPath, null);
      data.hiddenParts = data.hiddenParts.filter(key => key !== node.key && !key.startsWith(node.key + '/'));
      const error = replaceCabinet(selectedCabinet, data);
      if (error) window.alert(error);
      return !error;
    }
    if (selectedCabinet && node?.interiorPanel) {
      const { key, itemPath } = node;
      const cuts = new Set(boardFittings(selectedCabinet, key).map(({ index }) => index));
      const data = withEquipment(sceneItemData(selectedCabinet), itemPath, null);
      const error = replaceCabinet(selectedCabinet, data, editedBoardFittings(selectedCabinet, key, cuts));
      if (error) window.alert(error);
      return !error;
    }
    const root = sceneRoot(selectedObject);
    if (collective) {
      rotationTool.select(null);
      deleteSceneItems(collective.members);
    } else if (root === room?.group && selectedObject === root) {
      setRoom(null);
    } else {
      const item = selectedMovable();
      const assembly = root === room?.group ? room : selectedCabinet ?? selectedPlinth;
      if (assembly && selectedObject !== root) {
        const key = selectedObject.userData.sceneNode.key;
        if (selectedWall) {
          highlightWall(selectedWall, false);
          selectedWall = null;
        }
        const removed = [...(assembly.removedParts ?? []), key].sort();
        const cornerError = cornerSystemRemovedPartsError(assembly.data, removed);
        if (cornerError) { window.alert(cornerError); return false; }
        applyRemovedParts(assembly, removed);
        if (assembly === room) views.roomChanged();
      } else if (item) {
        rotationTool.select(null);
        deleteSceneItems([item]);
      } else {
        return false;
      }
    }

    rebuildTree();
    inspectObject(null);
    return true;
  }

  function applyRemovedParts(item, keys) {
    item.removedParts = keys;
    removeSceneParts(item.group, keys);
    if (item === room) {
      room.walls = room.walls.filter(wall => wall.mesh.parent === room.group);
      room.wallOpenings = room.wallOpenings.filter(entry => room.walls.some(wall => wall.id === entry.wallId));
    }
  }

  function removedPartsData(item) {
    return item.removedParts?.length ? { removedParts: item.removedParts } : {};
  }

  function hiddenWalls() {
    return room?.walls.filter(({ mesh }) => !mesh.visible).map(({ id }) => id);
  }

  function hiddenRoomParts() {
    return room ? hiddenSceneParts(room.group, key => /^walls\/[^/]+$/.test(key)) : [];
  }

  function sceneItemData(item) {
    return { ...item.data, hiddenParts: hiddenSceneParts(item.group) };
  }

  function applyDisplayName(object, displayName) {
    if (!displayName) return;
    object.name = displayName;
    object.userData.displayName = displayName;
  }

  function displayNameData(object) {
    const displayName = object?.userData.displayName;
    return displayName ? { displayName } : {};
  }

  function restoreObjectIdentity(source, destination, defaultName = source.name) {
    destination.userData.treeKey = objectTreeKey(source);
    destination.name = defaultName;
    applyDisplayName(destination, source.userData.displayName);
  }

  function roomData() {
    return {
      type: 'room', dimensions: room.dimensions, hiddenWalls: hiddenWalls(), hiddenParts: hiddenRoomParts(),
      ...(room.outline && { outline: room.outline }), ...assignments(room.group), ...removedPartsData(room),
      ...(room.wallOpenings.length && { wallOpenings: room.wallOpenings }), ...displayNameData(room.group)
    };
  }

  function getSceneObjects(includeMeshes = false, historyNodes) {
    const items = sceneItems();
    if (historyNodes) historyNodes.push(...items);
    const objects = items.map(item => ({
      ...sceneItemData(item), ...assignments(item.group), ...removedPartsData(item),
      ...displayNameData(item.group),
      ...(includeMeshes && item.bytes && { meshData: item.bytes }),
      ...(item.fittedCuts?.length && {
        fittedCuts: includeMeshes ? item.fittedCuts : item.fittedCuts.map(({ tool: { meshData, ...tool }, ...cut }) => ({ ...cut, tool }))
      })
    })).map(record => includeMeshes ? record : mapBuiltInObjects(record, ({ meshData, ...item }) => item));
    if (room) {
      historyNodes?.unshift(room);
      objects.unshift(roomData());
    }
    const indices = new Map(items.map(({ group }, index) => [group, index + Number(Boolean(room))]));
    function appendGroup(group) {
      const members = group.children.map(child => isObjectGroup(child) ? appendGroup(child) : indices.get(child));
      const index = objects.length;
      objects.push({ type: 'group', name: group.name, visible: group.visible, members });
      historyNodes?.push({ group });
      return index;
    }
    for (const group of scene.children.filter(isObjectGroup)) appendGroup(group);
    const ambient = scene.userData.ambient ?? 1;
    return objects.concat(dimensions.objects, ambient === 1 ? [] : [{ type: 'lighting', ambient }]);
  }

  function hasUnsavedChanges() {
    return JSON.stringify(getSceneObjects()) !== savedScene;
  }

  function captureHistoryState(key, nodes) {
    const assets = new Map();
    const identity = nodes.map(({ group, number, bytes, data, fittedCuts }) => {
      // Imported mesh bytes are immutable and can be shared across history steps.
      if (bytes) assets.set(data.assetId, bytes);
      for (const item of builtInObjects(data)) assets.set(item.assetId, item.meshData);
      for (const { tool } of fittedCuts ?? []) {
        if (tool.meshData) assets.set(tool.assetId, tool.meshData);
      }
      return { name: group.name, treeKey: objectTreeKey(group), number };
    });
    return { key, assets, identity,
      counters: [cabinetNumber, countertopNumber, basicBoardNumber, basicShapeNumber, externalObjectNumber, plinthNumber, groupNumber, lightNumber] };
  }

  function updateHistoryMenu() {
    const state = Number(history.canUndo) + 2 * Number(history.canRedo);
    if (state === historyMenuState) return;
    historyMenuState = state;
    fileActions.updateEditMenu(history.canUndo, history.canRedo);
  }

  function setHistoryDepth(depth) {
    if (!validHistoryDepth(depth)) return;
    history.setDepth(depth);
    try { localStorage.setItem(historyDepthKey, JSON.stringify(depth)); }
    catch { /* Session only. */ }
    updateHistoryMenu();
  }

  function updateProjectTitle() {
    const nodes = [];
    const key = JSON.stringify(getSceneObjects(false, nodes));
    if (!replacingScene && !rotationTool?.dragging) {
      history.record(key, () => captureHistoryState(key, nodes));
      updateHistoryMenu();
    }
    const name = projectName || 'Projekt bez nazwy';
    document.title = `${key !== savedScene ? '* ' : ''}${name} — CubiCraft`;
  }

  function buildRoom(object) {
    return object ? createRoom(object.dimensions, object.hiddenWalls, object.outline, object.wallOpenings) : null;
  }

  function setRoom(object, notifyViews = true, nextRoom = buildRoom(object)) {
    if (room && nextRoom && !notifyViews) nextRoom.group.userData.treeKey = objectTreeKey(room.group);
    if (room) disposeRoom(room);
    room = nextRoom;
    selectedWall = null;
    if (room) {
      applyDisplayName(room.group, object.displayName);
      applyHiddenSceneParts(room.group, object.hiddenParts);
      restoreMaterials(room.group, object.materials);
      applyRemovedParts(room, object.removedParts);
      scene.add(room.group);
    }
    if (notifyViews) views.roomChanged();
  }

  function addCabinet(data, prepared) {
    const cabinet = prepared ?? createCabinet(data);
    cabinet.group.name = 'Szafka ' + ++cabinetNumber;
    applyHiddenSceneParts(cabinet.group, data.hiddenParts);
    cabinets.push(cabinet);
    scene.add(cabinet.group);
    return cabinet;
  }

  function addCountertop(data, prepared) {
    const item = prepared ?? createCountertop(data);
    item.group.name = 'Blat ' + ++countertopNumber;
    applyHiddenSceneParts(item.group, data.hiddenParts);
    countertops.push(item);
    scene.add(item.group);
    return item;
  }

  function addPlinth(data, prepared) {
    const item = prepared ?? createPlinth(data);
    item.group.name = 'Cokół ' + ++plinthNumber;
    applyHiddenSceneParts(item.group, data.hiddenParts);
    plinths.push(item);
    scene.add(item.group);
    return item;
  }

  function addLight(data, prepared) {
    const item = prepared ?? createSceneLight(data);
    item.group.name = lightNames[data.kind] + ' ' + ++lightNumber;
    applyHiddenSceneParts(item.group, data.hiddenParts);
    lights.push(item);
    scene.add(item.group);
    return item;
  }

  function insertLight(data) {
    const item = addLight(data);
    if (sceneItems().length === 1 && !room) views.frame();
    rebuildTree();
    inspectIndividualPart(item.group);
  }

  function editLight(item) {
    inspectObject(item.group);
    showLightDialog(sceneItemData(item), data => replacePanel(item, data, createSceneLight, item.group.name));
  }

  byId('lightEnabled').addEventListener('change', event => {
    if (!selectedLight || editorsOpen() || fileActionPending) return;
    const enabled = event.target.checked;
    const item = selectedLight;
    const error = replacePanel(item, { ...sceneItemData(item), enabled }, createSceneLight, item.group.name);
    if (error) {
      event.target.checked = item.data.enabled;
      window.alert(error);
    }
  });
  byId('editLightButton').addEventListener('click', () => {
    if (selectedLight && !editorsOpen() && !fileActionPending) editLight(selectedLight);
  });

  function addBasicBoard(data, prepared) {
    const item = prepared ?? createBasicBoard(data);
    item.group.name = 'Płyta podstawowa ' + ++basicBoardNumber;
    applyHiddenSceneParts(item.group, data.hiddenParts);
    basicBoards.push(item);
    scene.add(item.group);
    return item;
  }

  function projectMeshBytes(excluded) {
    const assets = new Map();
    for (const item of sceneItems()) {
      if (item === excluded) continue;
      if (item.bytes) assets.set(item.data.assetId, item.bytes.byteLength);
      for (const device of builtInObjects(item.data)) assets.set(device.assetId, device.meshData.byteLength);
      for (const { tool } of item.fittedCuts ?? []) if (tool.meshData) assets.set(tool.assetId, tool.meshData.byteLength);
    }
    return [...assets.values()].reduce((sum, size) => sum + size, 0);
  }

  function checkCabinetMeshBudget(data, replaced) {
    let used = projectMeshBytes(replaced);
    for (const device of builtInObjects(data)) used += device.meshData?.byteLength ?? 0;
    for (const { tool } of replaced?.fittedCuts ?? []) if (tool.meshData) used += tool.meshData.byteLength;
    if (used > maxExternalProjectBytes) return 'Siatki w projekcie przekraczają limit 64 MiB.';
  }

  function checkModelBudget(record, replaced) {
    const used = projectMeshBytes(replaced);
    if (used + record.bytes.byteLength > maxExternalProjectBytes) throw new Error('Siatki w projekcie przekraczają limit 64 MiB.');
  }

  function commitScaledObject(item, record) {
    if (!record.bytes) {
      record.data.hiddenParts = hiddenSceneParts(item.group);
      const error = replacePanel(item, record.data, record.data.type === 'basicBoard' ? createBasicBoard : createBasicShape, item.group.name);
      if (error) throw new Error(error);
    } else {
      checkModelBudget(record,item);
      const prepared = createExternalObject(record.data,record.bytes);
      restoreObjectIdentity(item.group,prepared.group,item.group.name);
      const name = item.group.name, parent = item.group.parent, visible = item.group.visible;
      rotationTool.select(null);
      const result = addExternalObject(record.data,prepared,record.bytes);
      if (parent !== scene) parent.attach(result.group);
      deleteSceneItems([item]);
      result.group.name = name;
      result.group.visible = visible;
      rebuildTree(); inspectObject(result.group);
    }
    updateProjectTitle();
  }

  function runObjectBoolean(operands, mode) {
    try {
      const record = booleanModel(...operands,mode);
      checkModelBudget(record);
      const prepared = createExternalObject(record.data,record.bytes);
      // Preserve source objects for editing, hide them to reveal the result.
      for (const item of operands) item.group.visible = false;
      const result = addExternalObject(record.data,prepared,record.bytes);
      rebuildTree(); inspectObject(result.group); updateProjectTitle();
    } catch (error) { window.alert(error.message); }
  }

  function addBasicShape(data, prepared) {
    const item = prepared ?? createBasicShape(data);
    item.number = ++basicShapeNumber;
    item.group.name = basicShapeNames[data.shape] + ' ' + item.number;
    applyHiddenSceneParts(item.group, data.hiddenParts);
    basicShapes.push(item);
    scene.add(item.group);
    return item;
  }

  function addExternalObject(data, prepared, bytes) {
    const item = prepared ?? createExternalObject(data, bytes);
    item.group.name = data.name + ' · ' + ++externalObjectNumber;
    applyHiddenSceneParts(item.group, data.hiddenParts);
    externalObjects.push(item);
    scene.add(item.group);
    return item;
  }

  function promptForPlinth(cabinet) {
    setPlinthPickHint();
    inspectObject(cabinet.group);
    showPlinthDialog(cabinet, settings => {
      const seed = { ...cabinet.data, ...removedPartsData(cabinet) };
      const row = cabinets.map(item => item === cabinet ? seed : { ...item.data, ...removedPartsData(item) });
      const { data, error } = planPlinth(seed, row,
        plinths.map(item => ({ ...item.data, ...removedPartsData(item) })),
        { ...settings, limitLabel: formatLength(maxPlinthSegment) });
      if (error) return error;
      // Compute intersections at full precision, then quantize the finished parts.
      data.segments = fixedSegments(data.segments);
      data.dimensions.length = fixedLength(data.dimensions.length);
      for (const axis of positionAxes) data.position[axis] = fixedLength(data.position[axis]);
      const problem = plinthError(data);
      if (problem) return problem;
      const item = addPlinth(data);
      rebuildTree();
      inspectObject(item.group);
    });
  }

  function setPlinthPickHint(message = '') {
    plinthPickHint.textContent = message;
    plinthPickHint.classList.toggle('hidden', !message);
  }

  function isPickingPlinth() {
    return !plinthPickHint.classList.contains('hidden');
  }

  function setLedPickHint(message = '') {
    ledPickHint.textContent = message;
    ledPickHint.classList.toggle('hidden', !message);
  }

  function isPickingLed() {
    return !ledPickHint.classList.contains('hidden');
  }

  function promptForLed(hit) {
    const mount = ledMount(hit, sceneRoot(hit.object));
    const meshes = [];
    for (const root of [...sceneItems().map(item => item.group), room?.group].filter(Boolean)) {
      if (visibleInScene(root)) root.traverseVisible(mesh => {
        if (mesh.isMesh && !mesh.userData.lightMarker) meshes.push(mesh);
      });
    }
    setLedPickHint();
    const guide = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
      new THREE.MeshBasicMaterial({ color: 0x70f5d0, transparent: true, opacity: 0.55, depthTest: false, depthWrite: false }));
    preview.add(guide);
    lightDialog.addEventListener('close', () => {
      disposeSceneObject({ group: guide });
      views.redraw();
    }, { once: true });
    let previousKey, plan;
    showLightDialog(defaultLight('led'), insertLight, settings => {
      const key = JSON.stringify(settings);
      if (key !== previousKey) {
        try { plan = planLed(mount, meshes, settings); }
        catch { plan = { error: 'Nie udało się wyznaczyć odcinka. Spróbuj wskazać inny punkt płyty.' }; }
        previousKey = key;
      }
      return plan;
    }, data => {
      guide.visible = Boolean(data);
      if (data) {
        const { position, rotation, dimensions } = data;
        guide.position.set(position.x, position.y, position.z);
        guide.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
        guide.scale.set(dimensions.length, ledHeight, dimensions.width);
      }
      views.redraw();
    });
  }

  function setFitHint(message = '', picking = false) {
    pickingFitObject = picking;
    fitHint.textContent = message;
    fitHint.classList.toggle('hidden', !message);
  }

  const fitForm = fitDialog.querySelector('form');
  const fitError = fitForm.querySelector('[data-error]');
  let fitSource;
  for (const modal of [fitDialog, fittedCutsDialog]) {
    for (const button of modal.querySelectorAll('[data-cancel]')) button.onclick = () => modal.close();
  }

  function showFitDialog(item) {
    setFitHint();
    fitSource = item;
    byId('fitSourceName').textContent = item.group.name;
    fitForm.elements.removeLooseFragments.checked = true;
    fitError.hidden = true;
    fitDialog.showModal();
  }

  fitForm.onsubmit = event => {
    event.preventDefault();
    if (!fitDialog.open || fileActionPending) return;
    try {
      const count = fitObject(fitSource, furniture(), { removeLooseFragments: fitForm.elements.removeLooseFragments.checked });
      fitDialog.close();
      if (count) rebuildTree();
      inspectObject(fitSource.group);
      setFitHint(count ? 'Wsadzono obiekt. Liczba obrobionych formatek: ' + count + '.'
        : 'Obiekt nie przecina żadnej formatki. Przesuń go w miejsce osadzenia.');
    } catch (error) {
      fitError.textContent = error.message;
      fitError.hidden = false;
    }
  };

  function boardFittings(item, key) {
    return (item.fittedCuts ?? []).flatMap((cut, index) =>
      fittedBoardKeys(item, cut, index).includes(key) ? [{ cut, index }] : []);
  }

  function editedBoardFittings(item, key, removed) {
    return removed.size ? withoutFittings(item, new Map([...removed].map(index => [index, new Set([key])]))) : item.fittedCuts;
  }

  byId('editFittedCuts').onclick = editFittedCuts;
  function editFittedCuts() {
    const item = selectedMovable();
    if (editorsOpen() || fileActionPending || !item?.fittedCuts?.length) return;
    const form = fittedCutsDialog.querySelector('form');
    const list = form.querySelector('ol');
    const message = form.querySelector('[data-error]');
    const save = form.querySelector('[type=submit]');
    const removed = new Map(), names = new Map();
    item.group.traverse(mesh => {
      if (mesh.userData.board) names.set(fittingBoardKey(mesh), mesh.name);
    });

    function render() {
      const rows = item.fittedCuts.flatMap((cut, index) => {
        const keys = fittedBoardKeys(item, cut, index);
        return (keys.length ? keys : [null]).filter(key => !removed.get(index)?.has(key)).map(key => {
          const label = fittingOperationLabel(cut) + (key ? ' · ' + (names.get(key) || key) : '');
          return booleanOperationRow(label, event => {
            const row = Array.from(list.children).indexOf(event.currentTarget.parentNode);
            if (!removed.has(index)) removed.set(index, new Set());
            removed.get(index).add(key);
            render();
            (list.children[Math.min(row, list.children.length - 1)]?.querySelector('button') ?? save).focus();
          });
        });
      });
      list.replaceChildren(...rows);
      form.querySelector('[data-empty]').hidden = rows.length > 0;
      save.disabled = !removed.size;
      message.hidden = true;
    }

    form.onsubmit = event => {
      event.preventDefault();
      if (fileActionPending || !removed.size) return;
      const data = sceneItemData(item);
      const cuts = withoutFittings(item, removed);
      const error = data.type === 'cabinet' ? replaceCabinet(item, data, cuts)
        : replacePanel(item, data, furnitureFactories[data.type], item.group.name, cuts);
      if (error) {
        message.textContent = error;
        message.hidden = false;
      } else fittedCutsDialog.close();
    };
    byId('fittedTargetName').textContent = item.group.name;
    render();
    fittedCutsDialog.showModal();
  }

  function restoreFittedCuts(item, cuts) {
    try { applyFittedCuts(item, cuts); }
    catch (error) {
      disposeSceneObject(item);
      throw error;
    }
  }

  function replacePanel(item, data, create, name, cuts = item.fittedCuts) {
    let replacement;
    try { replacement = create(data); }
    catch (error) { return error.message; }
    restoreObjectIdentity(item.group, replacement.group, name);
    applyHiddenSceneParts(replacement.group, data.hiddenParts);
    removeSceneParts(replacement.group, item.removedParts);
    try { restoreFittedCuts(replacement, cuts); }
    catch (error) { return error.message; }
    rotationTool.select(null);
    restoreMaterials(replacement.group, assignments(item.group).materials);
    const parent = item.group.parent;
    disposeSceneObject(item);
    Object.assign(item, replacement);
    parent.add(item.group);
    rebuildTree();
    inspectObject(item.group);
  }

  function replaceCabinet(cabinet, data, cuts = cabinet.fittedCuts) {
    const key = selectedObject?.userData.sceneNode?.key;
    if (cabinet.data.post && !Object.hasOwn(data, 'post')) {
      const postKey = 'body/post';
      const { [postKey]: discardedBoard, ...bodyBoards } = data.bodyBoards ?? {};
      const { [postKey]: discardedBanding, ...edgeBanding } = data.edgeBanding;
      data = withGrainRotation({ ...data, edgeBanding,
        hiddenParts: data.hiddenParts.filter(part => part !== postKey) }, postKey, false);
      if (Object.keys(bodyBoards).length) data.bodyBoards = bodyBoards;
      else delete data.bodyBoards;
      if (cuts === cabinet.fittedCuts) {
        const removed = new Set(boardFittings(cabinet, postKey).map(({ index }) => index));
        cuts = editedBoardFittings(cabinet, postKey, removed);
      }
    }
    const cornerError = cornerSystemRemovedPartsError(data, cabinet.removedParts);
    if (cornerError) return cornerError;
    let replacement;
    const issue = cabinetIssue(data);
    if (issue) return issue.message;
    const budget = checkCabinetMeshBudget(data, cabinet);
    if (budget) return budget;
    try { replacement = createCabinet(data); }
    catch (error) { return error.message; }
    restoreObjectIdentity(cabinet.group, replacement.group);
    applyHiddenSceneParts(replacement.group, data.hiddenParts);
    removeSceneParts(replacement.group, cabinet.removedParts);
    try { restoreFittedCuts(replacement, cuts); }
    catch (error) { return error.message; }
    rotationTool.select(null);
    restoreMaterials(replacement.group, assignments(cabinet.group).materials);
    const parent = cabinet.group.parent;
    disposeCabinet(cabinet);
    Object.assign(cabinet, replacement);
    parent.add(cabinet.group);
    rebuildTree();
    let selection = cabinet.group;
    cabinet.group.traverse((object) => {
      if (object.userData.sceneNode?.key === key) selection = object;
    });
    inspectObject(selection);
  }

  function editorsOpen() {
    return copyDialog.open || openingDialog.open || settingsDialog.open || dialog.open || cabinetDialog.open || countertopDialog.open
      || basicBoardDialog.open || boardGrainDialog.open || basicShapeDialog.open || externalObjectDialog.open
      || shelfDialog.open || interiorPanelDialog.open || plinthDialog.open || lightDialog.open || lightingDialog.open
      || wallPlacementDialog.open || fitDialog.open || fittedCutsDialog.open
      || Boolean(document.querySelector('dialog[data-material-editor][open], dialog[data-object-scale][open], dialog[data-object-metadata-editor][open]'))
      || rotationTool.dragging || nestedCabinetDialogs().some((editor) => editor.open);
  }

  function editCabinet(cabinet, section, object = cabinet.group) {
    if (editorsOpen() || fileActionPending) return;
    inspectObject(object);
    showCabinetDialog((data) => replaceCabinet(cabinet, data), sceneItemData(cabinet), section,
      object.userData.sceneNode?.frontId);
  }

  function editCabinetBoard(cabinet, object, key) {
    const data = sceneItemData(cabinet);
    const isFront = key.startsWith('fronts/');
    const field = isFront ? 'frontBoards' : 'bodyBoards';
    const listBoards = isFront ? cabinetFrontBoards : cabinetBodyBoards;
    const saved = data[field]?.[key];
    const inheritedThickness = isFront ? data.front.thickness : bodyBoardThickness({ ...data, bodyBoards: undefined }, key);
    cabinet.group.updateMatrixWorld(true);
    const world = cabinet.group.matrixWorld.clone();

    function withBoardSettings(settings) {
      const updated = { ...data };
      const boards = { ...data[field] };
      if (Object.keys(settings).length) boards[key] = settings;
      else delete boards[key];
      if (Object.keys(boards).length) updated[field] = boards;
      else delete updated[field];
      return updated;
    }

    let draft;
    function stock(thickness) {
      if (draft && Object.is(draft.thickness, thickness)) return draft;
      const updated = withBoardSettings(thickness === undefined ? {} : { thickness });
      const issue = cabinetIssue(updated);
      draft = { thickness, issue };
      if (issue) return draft;
      const part = listBoards(updated).find(board => board.key === key);
      const geometry = cabinetBoardStock(part);
      const matrix = world.clone().multiply(geometry.frame);
      draft.part = part;
      const drawers = collectRunnerDrawers(updated.interior.items, interiorBounds(updated), divisionParts);
      draft.automaticMachining = isFront ? frontCamOperations(geometry, drawers)
        : part.axis === 'x' && part.key !== 'body/post' ? supportRunnerStockOperations(geometry, drawers) : [];
      Object.assign(draft, geometry, {
        pose: {
          position: new THREE.Vector3().setFromMatrixPosition(matrix),
          rotation: new THREE.Quaternion().setFromRotationMatrix(matrix).normalize()
        }
      });
      return draft;
    }

    const initial = stock(saved?.thickness);
    if (initial.issue) return;
    inspectObject(object);
    showBasicBoardDialog(({ machining, booleanMachining }, thickness, removed, grainRotated, opening, hinge) => {
      const updated = withBoardSettings({
        ...(thickness !== undefined && { thickness }),
        ...(opening && { opening }),
        ...(hinge && { hinge }),
        ...(machining && { machining }),
        ...(booleanMachining && { booleanMachining })
      });
      return replaceCabinet(cabinet, withGrainRotation(updated, key, grainRotated), editedBoardFittings(cabinet, key, removed));
    }, { ...saved, dimensions: initial.dimensions }, [...basicBoards, ...basicShapes], {
      name: object.name,
      isFront,
      grainRotated: data.rotatedGrain?.includes(key) ?? false,
      thickness: saved?.thickness,
      inheritedThickness,
      stock,
      automaticMachining: thickness => stock(thickness).automaticMachining,
      validate(operations, thickness) {
        const current = stock(thickness);
        return current.issue?.message ?? cabinetBoardMachiningError(current.part,
          mergeRunnerOperations(operations, current.automaticMachining), current);
      },
      outline(operations, thickness, cuts) {
        const current = stock(thickness);
        return current.issue ? [] : cabinetBoardOutline(current.part,
          mergeRunnerOperations(operations, current.automaticMachining), current, cuts);
      }
    }, boardFittings(cabinet, key));
  }

  function interiorRunnerBoard(object) {
    const board = object?.userData?.board;
    return board?.key?.startsWith('interior/') && board.runnerMachining?.length ? object : null;
  }

  function editRunnerBoard(object) {
    const { stockSize, runnerMachining, grainRotated, axis } = object.userData.board;
    const dimensions = runnerBoardDimensions(stockSize, axis);
    inspectObject(object);
    showBasicBoardDialog(() => '', { dimensions }, undefined, {
      name: object.name, readOnly: true, grainRotated,
      inheritedThickness: dimensions.thickness,
      stock: () => ({ dimensions }),
      automaticMachining: () => runnerMachining,
      validate: () => '',
      outline: () => []
    });
  }

  function editBoardGrain(item, object, key) {
    inspectObject(object);
    const data = sceneItemData(item);
    const form = boardGrainDialog.querySelector('form');
    const grain = form.elements.namedItem('rotateGrain');
    const message = form.querySelector('[data-error]');
    byId('boardGrainTitle').textContent = 'Edytuj płytę · ' + object.name;
    grain.checked = Boolean(data.rotatedGrain?.includes(key));
    message.hidden = true;
    form.onsubmit = event => {
      event.preventDefault();
      if (!boardGrainDialog.open || boardGrainDialog.inert) return;
      const updated = withGrainRotation(data, key, grain.checked);
      const error = data.type === 'cabinet' ? replaceCabinet(item, updated)
        : replacePanel(item, updated, createPlinth, item.group.name);
      if (error) {
        message.textContent = error;
        message.hidden = false;
      } else boardGrainDialog.close();
    };
    boardGrainDialog.showModal();
  }

  function editTarget(object) {
    const root = sceneRoot(object);
    if (externalObjects.some(({ group }) => group === root)) return null;
    for (let node = object; node && node !== scene; node = node.parent) {
      const properties = node.userData.sceneNode;
      if (interiorRunnerBoard(node) && /\/side\/(left|right)$/.test(node.userData.board.key))
        return { runnerBoard: node };
      if (properties?.itemPath) return properties;
      const boardKey = node.userData.board?.key;
      if (boardKey && /^(?:interior|segments)\//.test(boardKey)) return { grainBoard: boardKey };
      if (node === root && plinths.some(({ group }) => group === root)) return null;
      if (properties?.cabinetBoard || properties?.section || properties?.wallOpeningId || properties?.wallId || properties?.key === 'root') {
        return properties;
      }
    }
    return null;
  }

  function editSceneObject(object) {
    if (editorsOpen() || fileActionPending) return;
    if (object.type === 'dimension') {
      inspectObject(object);
      dimensions.edit(object);
      return;
    }
    const target = editTarget(object);
    if (!target) return;
    const root = sceneRoot(object);
    const light = lights.find(({ group }) => group === root);
    if (light) { editLight(light); return; }
    if (target.runnerBoard) { editRunnerBoard(target.runnerBoard); return; }
    if (target.grainBoard) {
      const item = [...cabinets, ...plinths].find(({ group }) => group === root);
      if (item) editBoardGrain(item, object, target.grainBoard);
      return;
    }
    if (room?.group === root) {
      inspectObject(object);
      const opening = selectedOpening();
      if (opening) showOpening(room, wallFor(opening), opening);
      else showRoomDialog();
      return;
    }
    const countertop = countertops.find(({ group }) => group === root);
    if (countertop) {
      inspectObject(countertop.group);
      showCountertopDialog(data => replacePanel(countertop, data, createCountertop), sceneItemData(countertop));
      return;
    }
    const basicBoard = basicBoards.find(({ group }) => group === root);
    if (basicBoard) {
      inspectObject(basicBoard.group);
      const tools = [...basicBoards.filter(item => item !== basicBoard), ...basicShapes];
      showBasicBoardDialog((data, thickness, removed) => replacePanel(basicBoard, data, createBasicBoard,
        basicBoard.group.name, editedBoardFittings(basicBoard, 'panel', removed)),
      sceneItemData(basicBoard), tools, undefined, boardFittings(basicBoard, 'panel'));
      return;
    }
    const basicShape = basicShapes.find(({ group }) => group === root);
    if (basicShape) {
      inspectObject(basicShape.group);
      showBasicShapeDialog(data => replacePanel(basicShape, data, createBasicShape,
        basicShapeNames[data.shape] + ' ' + basicShape.number), sceneItemData(basicShape));
      return;
    }
    const cabinet = cabinets.find(({ group }) => group === root);
    if (!cabinet) return;
    if (target.cabinetBoard) {
      editCabinetBoard(cabinet, object, target.cabinetBoard);
      return;
    }
    if (!target.itemPath) {
      editCabinet(cabinet, target.section, object);
      return;
    }
    inspectObject(object);
    const data = sceneItemData(cabinet);
    const { item, bounds, divisionAxis } = equipmentAt(data, target.itemPath);
    editEquipment(item.type, item, bounds, data.boardThickness, (updated) => {
      return replaceCabinet(cabinet, withEquipment(data, target.itemPath, updated));
    }, divisionAxis);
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
    data.position = { ...data.position, x: fixedLength(x) };
    return '';
  }

  function insertCabinet(data) {
    const budget = checkCabinetMeshBudget(data);
    if (budget) return budget;
    const { width, height, depth } = data.dimensions;
    const error = placeNewObject(data, width, height, depth);
    if (error) return error;
    const cabinet = addCabinet(data);
    views.frame();
    rebuildTree();
    inspectObject(cabinet.group);
  }

  function insertCountertop(data) {
    const { length, thickness, depth } = data.dimensions;
    const error = placeNewObject(data, length, thickness, depth);
    if (error) return error;
    const item = addCountertop(data);
    views.frame();
    rebuildTree();
    inspectObject(item.group);
  }

  function insertBasicBoard(data) {
    const { length, width, thickness } = data.dimensions;
    const error = placeNewObject(data, length, thickness, width);
    if (error) return error;
    const item = addBasicBoard(data);
    views.frame();
    rebuildTree();
    inspectObject(item.group);
  }

  function insertBasicShape(data) {
    const { length, width, height, diameter } = data.dimensions;
    const error = placeNewObject(data, length ?? diameter, height ?? diameter, width ?? diameter);
    if (error) return error;
    const item = addBasicShape(data);
    views.frame();
    rebuildTree();
    inspectObject(item.group);
  }

  function insertExternalObject(data, bytes, ratio, materialId) {
    const usedBytes = projectMeshBytes();
    if (usedBytes + bytes.byteLength > maxExternalProjectBytes) return 'Siatki w projekcie przekraczają limit 64 MiB.';
    const error = placeNewObject(data, data.size * ratio.x, data.size * ratio.y, data.size * ratio.z);
    if (error) return error;
    const item = addExternalObject(data, undefined, bytes);
    if (materialId) assignMaterial(item.group, materialId);
    views.frame();
    rebuildTree();
    inspectObject(item.group);
  }

  function replaceScene(objects, state) {
    const previousRoot = state && selectedObject?.isObject3D ? objectTreeKey(sceneRoot(selectedObject)) : null;
    const previousPart = selectedObject?.userData?.sceneNode?.key;
    const previousUnits = selectedUnits.map(objectTreeKey);
    const roomRecord = objects.find(({ type }) => type === 'room');
    const roomLayout = item => JSON.stringify([item?.dimensions, item?.outline, item?.removedParts]);
    const roomChanged = !state || roomLayout(room) !== roomLayout(roomRecord);
    const prepared = new Map();
    let nextRoom;
    try {
      for (const record of objects) {
        const { fittedCuts, materials, removedParts, displayName, ...data } = record;
        if (!fittedCuts?.length && !data.bodyBoards && !data.frontBoards && builtInObjects(data).next().done) continue;
        const item = furnitureFactories[data.type](data);
        removeSceneParts(item.group, removedParts);
        restoreFittedCuts(item, fittedCuts);
        prepared.set(record, item);
      }
      // Wall cuts can fail. Keep the current project intact until the new geometry is ready.
      nextRoom = buildRoom(roomRecord);
    } catch (error) {
      for (const item of prepared.values()) disposeSceneObject(item);
      throw error;
    }
    rotationTool.select(null);
    for (const cabinet of cabinets) disposeCabinet(cabinet);
    for (const item of countertops) disposeCountertop(item);
    for (const item of basicBoards) disposeSceneObject(item);
    for (const item of basicShapes) disposeSceneObject(item);
    for (const item of externalObjects) disposeSceneObject(item);
    for (const item of plinths) disposeSceneObject(item);
    for (const item of lights) disposeSceneObject(item);
    for (const group of scene.children.filter(isObjectGroup)) group.removeFromParent();
    cabinets.length = 0;
    countertops.length = 0;
    basicBoards.length = 0;
    basicShapes.length = 0;
    externalObjects.length = 0;
    plinths.length = 0;
    lights.length = 0;
    cabinetNumber = countertopNumber = basicBoardNumber = basicShapeNumber = externalObjectNumber = plinthNumber = groupNumber = lightNumber = 0;
    selectedObject = null;
    selectedUnits = [];
    collective = null;
    selectedCabinet = null;
    selectedCountertop = null;
    selectedBasicBoard = null;
    selectedBasicShape = null;
    selectedExternalObject = null;
    selectedPlinth = null;
    selectedLight = null;
    scene.userData.ambient = objects.find(({ type }) => type === 'lighting')?.ambient ?? 1;
    refreshSelectionBoxes();
    setRoom(roomRecord, roomChanged, nextRoom);
    const nodes = [];
    for (const [index, record] of objects.entries()) {
      if (record.type === 'group') {
        const group = addObjectGroup(record.name, record.visible);
        if (state) group.userData.treeKey = state.identity[index].treeKey;
        const match = /^Grupa (\d{1,9})$/.exec(record.name);
        if (match) groupNumber = Math.max(groupNumber, Number(match[1]));
        group.add(...record.members.map(member => nodes[member]));
        nodes[index] = group;
        continue;
      }
      if (record === roomRecord) {
        if (state) room.group.userData.treeKey = state.identity[index].treeKey;
        nodes[index] = room.group;
        continue;
      }
      const { materials, removedParts, meshData, fittedCuts, displayName, ...object } = record;
      if (!Object.hasOwn(addItem, object.type)) continue;
      const item = addItem[object.type](object, prepared.get(record), meshData);
      applyDisplayName(item.group, displayName);
      restoreMaterials(item.group, materials);
      if (removedParts) applyRemovedParts(item, removedParts);
      if (state) {
        const { name, treeKey, number } = state.identity[index];
        item.group.name = name;
        item.group.userData.treeKey = treeKey;
        if (number !== undefined) item.number = number;
      }
      nodes[index] = item.group;
    }
    if (state) {
      [cabinetNumber, countertopNumber, basicBoardNumber, basicShapeNumber, externalObjectNumber, plinthNumber, groupNumber, lightNumber] = state.counters;
    }
    dialog.close();
    shelfDialog.close();
    interiorPanelDialog.close();
    for (const editor of nestedCabinetDialogs().reverse()) editor.close();
    cabinetDialog.close();
    countertopDialog.close();
    basicBoardDialog.close();
    boardGrainDialog.close();
    basicShapeDialog.close();
    externalObjectDialog.close();
    plinthDialog.close();
    lightDialog.close();
    lightingDialog.close();
    wallPlacementDialog.close();
    openingDialog.close();
    fitDialog.close();
    fittedCutsDialog.close();
    setPlinthPickHint();
    setLedPickHint();
    setFitHint();
    dimensions.replace(objects);
    rebuildTree(!state);
    if (!state) views.frame();
    else {
      views.refresh();
      const byKey = new Map(nodes.filter(Boolean).map(node => [objectTreeKey(node), node]));
      const units = previousUnits.map(key => byKey.get(key)).filter(Boolean);
      if (units.length) {
        inspectUnits(units);
        return;
      }
      const root = byKey.get(previousRoot);
      if (root) {
        let selection = root;
        root.traverse(node => { if (node.userData.sceneNode?.key === previousPart) selection = node; });
        inspectObject(selection);
        return;
      }
    }
    renderInspector();
  }

  function restoreScene(objects, state) {
    replacingScene = true;
    try { replaceScene(objects, state); }
    finally { replacingScene = false; }
  }

  function stepHistory(direction) {
    if (fileActionPending || editorsOpen()) return;
    try {
      history.step(direction, state => {
        const objects = JSON.parse(state.key);
        for (const object of objects) {
          if (object.type === 'externalObject') object.meshData = state.assets.get(object.assetId);
          for (const item of builtInObjects(object)) item.meshData = state.assets.get(item.assetId);
          for (const { tool } of object.fittedCuts ?? []) {
            if (tool.type === 'externalObject') tool.meshData = state.assets.get(tool.assetId);
          }
        }
        restoreScene(objects, state);
      });
    } catch (error) {
      window.alert('Nie udało się odtworzyć kroku historii. ' + error.message);
    }
    updateProjectTitle();
  }

  function setSavedScene(name, resetHistory = false) {
    projectName = name;
    const nodes = [];
    savedScene = JSON.stringify(getSceneObjects(false, nodes));
    if (resetHistory) history.reset(captureHistoryState(savedScene, nodes));
    updateProjectTitle();
  }

  function runFileAction(action, closing = false) {
    return async (...args) => {
      if (fileActionPending || (!closing && (copyDialog.open || settingsDialog.open || rotationTool.dragging
        || document.querySelector('dialog[data-material-editor][open], dialog[data-object-metadata-editor][open], dialog[data-built-in-object-editor][open]')))) return;
      fileActionPending = true;
      workspace.inert = true;
      dialog.inert = true;
      cabinetDialog.inert = true;
      countertopDialog.inert = true;
      basicBoardDialog.inert = true;
      boardGrainDialog.inert = true;
      basicShapeDialog.inert = true;
      externalObjectDialog.inert = true;
      plinthDialog.inert = true;
      shelfDialog.inert = true;
      interiorPanelDialog.inert = true;
      const editors = [...nestedCabinetDialogs(),
        ...document.querySelectorAll('#settingsModal[open], #openingModal[open], #wallPlacementModal[open], #fitObjectModal[open], #fittedCutsModal[open], #lightModal[open], #lightingModal[open], dialog[data-material-editor][open]')];
      for (const editor of editors) editor.inert = true;
      try {
        return await action(...args);
      } finally {
        for (const editor of editors) editor.inert = false;
        shelfDialog.inert = false;
        interiorPanelDialog.inert = false;
        cabinetDialog.inert = false;
        countertopDialog.inert = false;
        basicBoardDialog.inert = false;
        boardGrainDialog.inert = false;
        basicShapeDialog.inert = false;
        externalObjectDialog.inert = false;
        plinthDialog.inert = false;
        dialog.inert = false;
        workspace.inert = false;
        fileActionPending = false;
        if (closeAfterFileAction) {
          closeAfterFileAction = false;
          requestProjectClose();
        }
      }
    };
  }

  async function confirmProjectChanges(closing = false) {
    if (!hasUnsavedChanges()) return true;
    const decision = await fileActions.confirmChanges(closing);
    if (decision === 'save') return saveProject(false);
    return decision === 'discard';
  }

  const confirmClose = runFileAction(() => confirmProjectChanges(true), true);

  async function requestProjectClose() {
    if (fileActionPending) {
      closeAfterFileAction = true;
      return;
    }
    rotationTool.finish();
    let approved = false;
    try {
      approved = await confirmClose();
    } catch (error) {
      console.error(error);
    } finally {
      fileActions.finishClose(approved);
    }
  }

  async function newProject() {
    if (!await confirmProjectChanges()) return;
    await fileActions.resetProjectPath();
    restoreScene([]);
    setSavedScene('', true);
  }

  async function openProject(recentPath) {
    if (!await confirmProjectChanges()) return;
    const result = await fileActions.openProject(recentPath);
    if (!result) return;
    try {
      restoreScene(result.objects);
      await fileActions.finishOpenProject(true);
      setSavedScene(result.name, true);
    } catch (error) {
      await fileActions.finishOpenProject(false);
      window.alert('Nie udało się odtworzyć projektu. ' + error.message);
    }
  }

  async function saveProject(saveAs) {
    const name = await fileActions.saveProject(getSceneObjects(true), saveAs, lengthUnit());
    if (name) setSavedScene(name);
    return Boolean(name);
  }

  const wallFor = entry => room?.walls.find(wall => wall.id === entry.wallId);
  const freshId = () => crypto.randomUUID().replaceAll('-', '');

  function addOpening(type) {
    if (!selectedWall || editorsOpen() || fileActionPending) return;
    const span = wallOpeningSpan(room.dimensions, room.outline, selectedWall.id);
    showOpening(room, selectedWall, { ...defaultWallOpening(type, selectedWall.id, span, room.dimensions.height), id: freshId() });
  }

  function saveOpening(entry, materialId) {
    const entries = room.wallOpenings.slice();
    const index = entries.findIndex(item => item.id === entry.id);
    if (index < 0) entries.push(entry);
    else entries[index] = entry;
    return changeOpenings(entries, entry.wallId, entry, materialId);
  }

  function changeOpenings(wallOpenings, wallId, entry, materialId) {
    const data = { ...roomData(), wallOpenings };
    if (materialId) data.materials = { ...data.materials, [openingKey(entry)]: materialId };
    try { setRoom(data, false); }
    catch (error) { return error.message; }
    const wall = room.walls.find(item => item.id === wallId);
    const target = entry ? wall.mesh.children.find(node => node.userData.sceneNode?.wallOpeningId === entry.id) : wall.mesh;
    rebuildTree();
    inspectObject(target);
    if (!editorsOpen()) objectTree.focus(target);
  }

  for (const button of document.querySelectorAll('[data-opening]')) {
    button.onclick = () => addOpening(button.dataset.opening);
  }
  byId('editOpening').onclick = () => editSceneObject(selectedObject);
  byId('parentWallButton').onclick = () => inspectObject(selectedObject.parent);

  function saveRoom(settings) {
    let hidden = hiddenWalls();
    let hiddenParts = hiddenRoomParts();
    let wallOpenings = room?.wallOpenings ?? [];
    let removed = room?.removedParts;
    let { materials } = assignments(room?.group);
    if (room?.outline || settings.outline) {
      const walls = matchOutlineWalls(room?.outline, settings.outline);
      if (wallOpenings.some(entry => !walls.has(entry.wallId))) {
        return 'Zmiana obrysu usunęłaby ścianę z otworami. Najpierw usuń jej elementy.';
      }
      wallOpenings = wallOpenings.map(entry => ({ ...entry, wallId: walls.get(entry.wallId) }));
      function remap(key) {
        const [prefix, id, ...path] = key.split('/');
        if (prefix !== 'walls') return key;
        return walls.has(id) ? ['walls', walls.get(id), ...path].join('/') : null;
      }
      hiddenParts = hiddenParts.map(remap).filter(Boolean);
      hidden = (hidden ?? []).map(id => walls.get(id)).filter(Boolean);
      removed = removed?.map(remap).filter(Boolean).sort();
      if (materials) {
        materials = Object.fromEntries(Object.entries(materials).map(([key, id]) => [remap(key), id]).filter(([key]) => key));
      }
    }
    if (wallOpenings.length) {
      const error = roomOpeningsError(wallOpenings, settings.dimensions, settings.outline, removed);
      if (error) return error;
    }
    try {
      setRoom({ ...settings, hiddenWalls: hidden, hiddenParts, materials, removedParts: removed,
        wallOpenings, ...displayNameData(room?.group) });
    } catch (error) { return error.message; }
    views.frame();
    rebuildTree();
    inspectObject(room.group);
  }

  for (const id of ['emptyRoomButton', 'editRoomButton']) {
    byId(id).addEventListener('click', showRoomDialog);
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
    if (selectedCabinet?.frontGroup.parent) toggleObject(selectedCabinet.frontGroup);
  });
  byId('editCountertopButton').addEventListener('click', () => {
    if (selectedCountertop) editSceneObject(selectedCountertop.group);
  });
  byId('editBasicBoardButton').addEventListener('click', () => {
    if (selectedBasicBoard) editSceneObject(selectedBasicBoard.group);
  });
  byId('editBasicShapeButton').addEventListener('click', () => {
    if (selectedBasicShape) editSceneObject(selectedBasicShape.group);
  });
  byId('leaveCountertopButton').addEventListener('click', () => {
    const item = selectedCountertop;
    inspectObject(null);
    if (item) objectTree.focus(item.group);
  });
  const showCabinetDialog = setupCabinetDialog(cabinetDialog, editEquipment);
  fileActions.onMenu('menu:settings', () => {
    if (!editorsOpen() && !fileActionPending) dimensions.openSettings();
  });
  fileActions.onMenu('menu:new', runFileAction(newProject));
  fileActions.onMenu('menu:undo', () => stepHistory(-1));
  fileActions.onMenu('menu:redo', () => stepHistory(1));
  const openProjectAction = runFileAction(openProject);
  fileActions.onMenu('menu:open', openProjectAction);
  fileActions.onMenu('menu:open-recent', openProjectAction);
  fileActions.onMenu('menu:save', runFileAction(() => saveProject(false)));
  fileActions.onMenu('menu:save-as', runFileAction(() => saveProject(true)));
  fileActions.onMenu('menu:cut-list', runFileAction(async () => {
    try {
      const materials = await fileActions.listMaterials();
      await fileActions.exportCutList(collectCutList(sceneItems(), materials), lengthUnit());
    } catch (error) {
      console.error(error);
      window.alert('Nie udało się przygotować rozkroju płyt: ' + error.message);
    }
  }));
  fileActions.onMenu('menu:room', showRoomDialog);
  const copyActions = { c: copySelection, v: pasteSelection, d: duplicateSelection };
  function runCopyAction(action) {
    if (!fileActionPending && !editorsOpen() && !isPickingPlinth() && !isPickingLed() && !pickingFitObject) action();
  }
  fileActions.onMenu('menu:copy', () => runCopyAction(copySelection));
  fileActions.onMenu('menu:paste', () => runCopyAction(pasteSelection));
  fileActions.onMenu('menu:duplicate', () => runCopyAction(duplicateSelection));
  byId('duplicateOpening').onclick = () => runCopyAction(duplicateSelection);
  fileActions.onMenu('menu:group', groupSelection);
  fileActions.onMenu('menu:ungroup', ungroupSelection);
  fileActions.onMenu('menu:place-on-wall', showWallPlacement);
  fileActions.onMenu('menu:unbanded', value => { edgeBanding.setEnabled(value); views.redraw(); });
  fileActions.onMenu('menu:walls-xray', value => views.setWallsXray(value));
  fileActions.onMenu('menu:auto-hide-walls', value => {
    clearPartHover();
    views.setAutoHideWalls(value);
  });
  fileActions.onMenu('menu:front-openings', value => views.setFrontOpenings(value));
  fileActions.onMenu('menu:cabinet', () => {
    if (!editorsOpen() && !fileActionPending) showCabinetDialog(insertCabinet);
  });
  fileActions.onMenu('menu:countertop', () => {
    if (!editorsOpen() && !fileActionPending) showCountertopDialog(insertCountertop);
  });
  fileActions.onMenu('menu:basic-board', () => {
    if (!editorsOpen() && !fileActionPending) showBasicBoardDialog(insertBasicBoard);
  });
  fileActions.onMenu('menu:basic-shape', () => {
    if (!editorsOpen() && !fileActionPending) showBasicShapeDialog(insertBasicShape);
  });
  fileActions.onMenu('menu:external-object', async () => {
    if (editorsOpen() || fileActionPending) return;
    let source;
    await runFileAction(async () => { source = await fileActions.openExternalObject(); })();
    if (source) showExternalObjectDialog(source, insertExternalObject);
  });
  const addLibraryEntry = setupObjectLibrary(workspace, fileActions, {
    async add() {
      if (editorsOpen() || fileActionPending) return;
      let source;
      await runFileAction(async () => { source = await fileActions.openExternalObject(); })();
      if (!source) return;
      showExternalObjectDialog(source, async (data, bytes, _ratio, category) => {
        const saved = await fileActions.saveLibraryObject({ name: data.name, category, size: data.size }, bytes);
        if (!saved) return 'Nie udało się dodać modelu do biblioteki.';
        addLibraryEntry(saved);
      }, { library: true });
    },
    async insert(entry) {
      if (editorsOpen() || fileActionPending) return;
      if (entry.kind === 'cabinetLibrary') {
        let record;
        await runFileAction(async () => { record = await fileActions.readCabinetLibrary(entry.id); })();
        if (!record || record.type !== 'cabinet') return 'Nie można odczytać szafki z biblioteki.';
        previewObjects([record], 'Wstaw szafkę z biblioteki');
        return '';
      }
      if (cornerSystemModel(entry.id)) {
        if (!entry.builtIn) return 'Obiekt nie jest oznaczony jako do zabudowy.';
        if (!selectedCabinet) return 'Zaznacz szafkę narożną, aby wstawić system do jej wnętrza.';
        const cabinet = selectedCabinet;
        const data = sceneItemData(cabinet);
        if (data.interior.items.length) return 'Wnętrze jest zajęte. Edytuj lub usuń istniejące wyposażenie.';
        const item = { type: 'cornerSystem', modelId: entry.id, upperShelfHeight: 'auto' };
        return replaceCabinet(cabinet, withEquipment(data, [], item));
      }
      let error;
      await runFileAction(async () => {
        const model = entry.bytes ? entry : await fileActions.readLibraryObject(entry.id);
        if (!model) { error = 'Nie można odczytać modelu.'; return; }
        const [x, y, z] = model.dimensions.map(value => value / model.size);
        error = insertExternalObject({
          type: 'externalObject', name: entry.name, size: model.size,
          assetId: crypto.randomUUID().replaceAll('-', ''),
          position: { x: 0, y: 0, z: 0 }, rotation: identityRotation(), hiddenParts: []
        }, model.bytes, { x, y, z }, model.materialId);
      })();
      return error;
    }
  });
  fileActions.onMenu('menu:fit-object', startFit);
  function startFit() {
    if (editorsOpen() || fileActionPending) return;
    byId('selectTool').click();
    const item = selectedMovable();
    if (canFitObject(item)) showFitDialog(item);
    else setFitHint('Wskaż importowany obiekt lub kształt podstawowy na widoku · Esc anuluje', true);
  }
  fileActions.onMenu('menu:plinth', startPlinth);
  function startPlinth() {
    if (editorsOpen() || fileActionPending) return;
    if (!cabinets.some(({ data }) => data.legHeight > 0)) {
      window.alert('Aby wstawić cokół, dodaj szafkę z nóżkami.');
      return;
    }
    byId('selectTool').click();
    if (selectedCabinet?.data.legHeight > 0) promptForPlinth(selectedCabinet);
    else setPlinthPickHint('Wskaż szafkę z nóżkami · Esc anuluje');
  }
  fileActions.onMenu('menu:light', kind => {
    if (editorsOpen() || fileActionPending || !Object.hasOwn(lightNames, kind)) return;
    byId('selectTool').click();
    if (kind === 'led') {
      setLedPickHint('Wskaż powierzchnię płyty w miejscu montażu listwy LED · Esc anuluje');
      return;
    }
    const data = defaultLight(kind);
    const centre = sceneBounds().getCenter(new THREE.Vector3());
    data.position.x = fixedLength(THREE.MathUtils.clamp(centre.x, -cabinetPositionLimit, cabinetPositionLimit));
    data.position.z = fixedLength(THREE.MathUtils.clamp(centre.z, -cabinetPositionLimit, cabinetPositionLimit));
    showLightDialog(data, insertLight);
  });
  const lightingForm = lightingDialog.querySelector('form');
  const ambientInput = lightingForm.elements.namedItem('ambient');
  lightingDialog.querySelector('[data-cancel]').onclick = () => lightingDialog.close();
  lightingForm.addEventListener('submit', event => {
    event.preventDefault();
    if (lightingDialog.inert || !lightingDialog.open || fileActionPending) return;
    const ambient = ambientInput.valueAsNumber / 100;
    if (!validAmbient(ambient)) return;
    scene.userData.ambient = ambient;
    lightingDialog.close();
    views.refresh();
    updateProjectTitle();
  });
  fileActions.onMenu('menu:lighting', () => {
    if (editorsOpen() || fileActionPending) return;
    setPlinthPickHint();
    setLedPickHint();
    setFitHint();
    ambientInput.value = Math.round((scene.userData.ambient ?? 1) * 100);
    lightingDialog.showModal();
  });
  document.querySelector('.tool-palette').addEventListener('click', () => {
    setPlinthPickHint();
    setLedPickHint();
    setFitHint();
  });

  function pointRayAt(event, view) {
    const rect = view.canvas.getBoundingClientRect();
    pointer.set(
      (event.clientX - rect.left) / rect.width * 2 - 1,
      1 - (event.clientY - rect.top) / rect.height * 2
    );
    raycaster.setFromCamera(pointer, view.camera);
  }

  function pickSceneHit(event, view, items = sceneItems()) {
    pointRayAt(event, view);
    const meshes = [];
    for (const { group } of items) {
      if (visibleInScene(group)) group.traverseVisible(object => {
        if (object.isMesh && !(view.detail === 'photo' && object.userData.lightMarker)) meshes.push(object);
      });
    }
    const hit = raycaster.intersectObjects(meshes, false)[0];
    if (!hit) return null;
    const root = sceneRoot(hit.object);
    const item = items.find(({ group }) => root === group);
    return item ? { item, mesh: hit.object } : null;
  }

  function pickedScenePart({ mesh, item }) {
    // Some boards are rendered by child meshes that share one row in the inspector.
    while (mesh !== item.group && !mesh.userData.sceneNode) mesh = mesh.parent;
    return mesh;
  }

  function inspectIndividualPart(object) {
    inspectObject(object);
    if (!object) return;
    if (byId('inspectorContent').hidden) byId('inspectorToggle').click();
    objectTree.reveal(object);
  }

  function setPartHover(part, view) {
    if (part === hoveredPart) return;
    hoveredPart = part;
    hoverMeshes.clear();
    hoverOpening.visible = false;
    if (part) {
      hoverMaterial.depthTest = view.detail !== 'photo';
      part.updateWorldMatrix(true, true);
      part.traverseVisible(object => {
        if (!object.isMesh) return;
        const overlay = new THREE.Mesh(object.geometry, hoverMaterial);
        overlay.matrixAutoUpdate = false;
        overlay.matrix.copy(object.matrixWorld);
        hoverMeshes.add(overlay);
      });
      if (!hoverMeshes.children.length) {
        const opening = room?.wallOpenings.find(entry => entry.id === part.userData.sceneNode?.wallOpeningId);
        if (opening) {
          hoverOpening.box.copy(openingBox(opening, room.dimensions.wallThickness)).applyMatrix4(part.matrixWorld);
          hoverOpening.visible = true;
        }
      }
    }
    views?.redraw();
  }

  function clearPartHover() {
    pendingPartHover = null;
    setPartHover(null);
  }

  function canHoverPart() {
    return (rotationTool.individualSelection || isPickingLed()) && !fileActionPending && !editorsOpen()
      && !isPickingPlinth() && !pickingFitObject;
  }

  function updatePartHover() {
    if (materialHoverView) {
      if (!canDropMaterial(materialHoverView) || (hoveredPart &&
        (!containsObject(scene, hoveredPart) || !visibleInScene(hoveredPart)))) clearMaterialHover();
      return;
    }
    if (!pendingPartHover && !hoveredPart) return;
    if (!canHoverPart()) {
      clearPartHover();
      return;
    }
    if (!pendingPartHover) {
      if (!containsObject(scene, hoveredPart) || !visibleInScene(hoveredPart)) clearPartHover();
      return;
    }
    const { event, view } = pendingPartHover;
    pendingPartHover = null;
    if (isPickingLed() && view.active) {
      const hit = pickSurface(event, view);
      setPartHover(hit?.object.userData.board ? hit.object : null, view);
      return;
    }
    if (!view.active || dimensions.pickSaved(view, event)) {
      setPartHover(null);
      return;
    }
    const hit = pickSceneHit(event, view);
    setPartHover(hit ? pickedScenePart(hit) : pickRoomPart(raycaster, room, view.shows), view);
  }

  function canDropMaterial(view) {
    return !view.panel.hidden && !fileActionPending && !editorsOpen()
      && !rotationTool?.dragging && !isPickingPlinth() && !isPickingLed() && !pickingFitObject;
  }

  function pickSurface(event, view) {
    pointRayAt(event, view);
    const meshes = [];
    const add = root => {
      if (!visibleInScene(root)) return;
      root.updateWorldMatrix(true, true);
      root.traverseVisible(mesh => {
        if (mesh.isMesh && !(view.detail === 'photo' && mesh.userData.lightMarker)) meshes.push(mesh);
      });
    };
    for (const { group } of sceneItems()) add(group);
    if (room) {
      const floor = room.group.children.find(node => node.userData.sceneNode?.key === 'floor');
      if (floor) add(floor);
      for (const wall of room.walls) if (view.shows(wall)) add(wall.mesh);
    }
    // Include room and furniture in the same depth comparison; do not paint
    // a hidden object behind a visible, incompatible surface.
    return raycaster.intersectObjects(meshes, false)[0];
  }

  function pickMaterialTarget(event, view, id) {
    const record = libraryRecord(id);
    if (!record || !canDropMaterial(view)) return null;
    const hit = pickSurface(event, view);
    if (!hit || hit.object.userData.glazing) return null;
    let part = hit.object;
    while (part && !part.userData.sceneNode) part = part.parent;
    return part && acceptsMaterial(part, record) ? part : null;
  }

  function clearMaterialHover(view) {
    if (view && materialHoverView !== view) return;
    materialHoverView = null;
    clearPartHover();
  }

  function bindCanvas(view) {
    const { canvas } = view;
    // Crossing another canvas on the way to the dock should not change sides.
    for (const event of ['pointerdown', 'focusin', 'wheel', 'change']) {
      view.panel.addEventListener(event, () => { alignmentView = view; }, { capture: true, passive: true });
    }
    let press = null;
    if (!rotationTool) {
      rotationTool = setupRotationTool({
        scene: gizmos, camera: view.camera, canvas: view.canvas, controls: view.controls,
        dimensions, dimensionButton: byId('dimensionTool'),
        freeDimensionButton: byId('freeDimensionTool'), dimensionOptions: byId('dimensionToolOptions'),
        angleDimensionButton: byId('angleDimensionTool'),
        seriesDimensionButton: byId('seriesDimensionTool'),
        selectButton: byId('selectTool'), moveButton: byId('moveTool'), rotateButton: byId('rotateTool'),
        scaleButton: byId('scaleTool'), scaleHint: byId('scaleHint'),
        onScale: (item, factors, delta) => {
          const record = scaledModel(item, factors);
          const shift = delta.clone();
          if (record.bytes && item.group.parent) {
            item.group.parent.updateWorldMatrix(true, false);
            shift.applyMatrix3(new THREE.Matrix3().setFromMatrix4(item.group.parent.matrixWorld));
          }
          for (const axis of ['x','y','z']) record.data.position[axis] += shift[axis];
          if (!Object.values(record.data.position).every(Number.isFinite) || record.data.position.y < 0 ||
            Object.values(record.data.position).some(v => Math.abs(v) > 10000)) throw new Error('Położenie poza zakresem projektu.');
          commitScaledObject(item, record);
        },
        selectOptions: byId('selectToolOptions'),
        selectPartButton: byId('selectPartTool'), selectPartHint: byId('selectPartHint'),
        snapButtons: { corners: byId('snapCorners'), edges: byId('snapEdges'), surfaces: byId('snapSurfaces') },
        hint: byId('rotateHint'), moveHint: byId('moveHint'), panel: byId('transformPanel'),
        layer: byId('cornerLayer'), getItems: sceneItems,
        getRoom: () => room,
        canSwitch: () => !fileActionPending && !editorsOpen(),
        onRedraw: () => views?.redraw(),
        onChange: () => {
          refreshSelectionBoxes();
          views.move();
          renderMovablePosition();
          updateProjectTitle();
        }
      });
    }
    dimensions.bind(view);
    bindMaterialDrop(canvas, {
      pick: (event, id) => pickMaterialTarget(event, view, id),
      preview(part) {
        if (!canDropMaterial(view)) { clearMaterialHover(view); return; }
        views.activate(view);
        if (materialHoverView !== view) clearPartHover();
        materialHoverView = view;
        pendingPartHover = null;
        setPartHover(part, view);
      },
      clear: () => clearMaterialHover(view),
      assign: setObjectMaterial
    });
    canvas.addEventListener('pointerdown', (event) => {
      clearPartHover();
      if (!event.isPrimary || event.button !== 0 || fileActionPending || editorsOpen()) return;
      if (isPickingLed()) {
        const hit = pickSurface(event, view);
        if (hit?.object.userData.board && hit.face) promptForLed(hit);
        else setLedPickHint('Kliknij powierzchnię płyty · Esc anuluje');
        event.stopImmediatePropagation();
        return;
      }
      if (pickingFitObject) {
        const item = pickSceneHit(event, view)?.item;
        if (canFitObject(item)) showFitDialog(item);
        event.stopImmediatePropagation();
        return;
      }
      if (isPickingPlinth()) {
        const cabinet = pickSceneHit(event, view, cabinets)?.item;
        if (cabinet?.data.legHeight > 0) promptForPlinth(cabinet);
        event.stopImmediatePropagation();
        return;
      }
      if (!rotationTool.active && !event.shiftKey) {
        canvas.focus({ preventScroll: true });
        const dimension = dimensions.pickSaved(view, event);
        if (dimension) {
          inspectObject(dimension);
          event.stopImmediatePropagation();
          return;
        }
      }
      if (rotationTool.pickHandle(event)) {
        event.stopImmediatePropagation();
        return;
      }
      const hit = pickSceneHit(event, view);
      if (hit) {
        canvas.focus({ preventScroll: true });
        if (rotationTool.individualSelection && !event.shiftKey) {
          inspectIndividualPart(pickedScenePart(hit));
        } else {
          let object = hit.item.group;
          while (isObjectGroup(object.parent)) object = object.parent;
          if (event.shiftKey) selectWithModifier(object);
          else inspectObject(object);
        }
        event.stopImmediatePropagation();
      } else {
        press = { id: event.pointerId, x: event.clientX, y: event.clientY };
      }
    }, { capture: true });

    canvas.addEventListener('dblclick', (event) => {
      if (event.button !== 0 || event.shiftKey || fileActionPending || editorsOpen()) return;
      if (rotationTool.scaling) {
        const hit = pickSceneHit(event, view);
        if (hit && modelable(hit.item)) {
          const item = hit.item;
          inspectObject(item.group);
          try { showScaleDialog(item, record => commitScaledObject(item, record)); }
          catch (error) { window.alert(error.message); }
        }
        return;
      }
      const dimension = dimensions.pickSaved(view, event);
      if (dimension) {
        editSceneObject(dimension);
        return;
      }
      if (rotationTool.active) return;
      const hit = pickSceneHit(event, view);
      if (hit) editSceneObject(rotationTool.individualSelection ? pickedScenePart(hit) : hit.item.group);
      else {
        const part = pickRoomPart(raycaster, room, view.shows);
        if (part?.userData.sceneNode?.wallOpeningId) editSceneObject(part);
      }
    });

    function queuePartHover(event) {
      if (event.isPrimary && event.pointerType !== 'touch' && !event.buttons && !event.shiftKey && canHoverPart()) {
        pendingPartHover = { event, view };
      } else {
        clearPartHover();
      }
    }
    canvas.addEventListener('pointerenter', queuePartHover);
    canvas.addEventListener('pointermove', (event) => {
      if (rotationTool.move(event)) return;
      queuePartHover(event);
      if (press?.id === event.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 5) {
        press = null;
      }
    });

    canvas.addEventListener('pointerup', (event) => {
      if (rotationTool.finishPointer(event)) return;
      if (press?.id !== event.pointerId) return;
      press = null;
      if (event.shiftKey) return;
      pointRayAt(event, view);
      const part = pickRoomPart(raycaster, room, view.shows);
      if (rotationTool.individualSelection) inspectIndividualPart(part);
      else inspectObject(part);
    });
    canvas.addEventListener('pointerleave', clearPartHover);
    canvas.addEventListener('wheel', clearPartHover, { passive: true });
    for (const type of ['pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(type, (event) => {
        clearPartHover();
        rotationTool.finishPointer(event);
        if (press?.id === event.pointerId) press = null;
      });
    }

  }

  let views;
  views = setupViews(scene, () => room, sceneBounds, bindCanvas, {
    annotations, gizmos, dimensions, preview,
    cutawayObjects: () => [...furniture(), ...basicShapes, ...externalObjects].map(({ group }) => group),
    dragging: () => Boolean(rotationTool?.dragging),
    activate(view) {
      clearMaterialHover();
      rotationTool.useView(view);
    },
    update() {
      rotationTool.update();
      updatePartHover();
      if (interiorSelectionOutlines.sync()) views.redraw();
      if (edgeBanding.update()) views.redraw();
    }
  });
  function finishMaterialDrag() {
    endMaterialDrag();
    if (materialHoverView) clearMaterialHover();
  }
  window.addEventListener('dragend', finishMaterialDrag);
  window.addEventListener('drop', finishMaterialDrag);
  window.addEventListener('blur', () => { finishMaterialDrag(); clearPartHover(); });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && (isPickingPlinth() || isPickingLed() || pickingFitObject)) {
      setPlinthPickHint();
      setLedPickHint();
      clearPartHover();
      setFitHint();
      return;
    }
    const key = event.key.toLowerCase();
    // Focus can still be on the previous dialog's submit button before the next paint.
    const editingField = event.target?.closest?.('input, textarea, select, [contenteditable], dialog')
      && !event.target.closest('dialog:not([open])');
    if (!event.defaultPrevented && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey
      && Object.hasOwn(copyActions, key) && !editingField) {
      event.preventDefault();
      if (!event.repeat) runCopyAction(copyActions[key]);
      return;
    }
    if (!event.defaultPrevented && (event.ctrlKey || event.metaKey) && !event.altKey && key === 'g'
      && !editingField && !fileActionPending && !editorsOpen()) {
      event.preventDefault();
      if (!event.repeat) (event.shiftKey ? ungroupSelection : groupSelection)();
      return;
    }
    if (!event.defaultPrevented && (event.ctrlKey || event.metaKey) && !event.altKey && ['z', 'y'].includes(key)
      && !event.target?.closest?.('input:not([type="checkbox"]):not([type="radio"]), textarea, select, [contenteditable], dialog')) {
      event.preventDefault();
      stepHistory(key === 'y' || event.shiftKey ? 1 : -1);
      return;
    }
    if (event.key !== 'Delete' || event.defaultPrevented || event.repeat
      || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey
      || editingField || fileActionPending || editorsOpen()) return;
    if (deleteSelectedObject()) {
      setPlinthPickHint();
      event.preventDefault();
    }
  });
  document.addEventListener('cubi-length-unit', () => {
    for (const prefix of positionPrefixes) {
      for (const axis of positionAxes) setPositionLimits(positionField(prefix, axis), axis);
    }
    rebuildTree();
    renderInspector();
  });
  setSavedScene('', true);
  fileActions.onCloseRequest(requestProjectClose);
  fileActions.projectReady();
}
