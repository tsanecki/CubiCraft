import test from 'node:test';
import { createCountertop, disposeCountertop } from "../src/countertop.js";
import { defaultCountertop } from "../src/scene-object-data.mjs";
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createRoom, disposeRoom } from '../src/room.js';
import { cameraChoices, details, fitCamera, layouts, makeCamera, resizeProjection, viewZoom } from '../src/view-cameras.mjs';
import { surfaceSlot, displayScene, drawColors, drawProjection, shownWall, syncPositions } from '../src/view-materials.js';
import { furnitureViewTargets, wallsHiddenFrom } from '../src/wall-cutaway.mjs';
import { previewFinish } from '../src/view-library.js';
import { catalogAssets, defaultMaterials } from '../src/material-data.mjs';
import { createCabinet, disposeCabinet } from '../src/cabinet.js';
import { defaultCabinet } from '../src/project-data.mjs';

const dimensions = { length: 500, width: 350, height: 270, wallThickness: 10, floorThickness: 8 };
const v = (...args) => new THREE.Vector3(...args);

test('layouts and rendering choices match projection type', () => {
  assert.deepEqual(layouts, [1, 3, 4]);
  for (const type of ['orbit', 'axon']) assert.deepEqual(details(type), ['color', 'texture', 'photo']);
  assert.deepEqual(details('plan'), ['wire', 'dashed', 'color', 'texture']);
  assert.deepEqual(cameraChoices('plan', null).map(([id]) => id), ['front', 'side', 'top']);
});

test('each wall provides an independent inward-facing elevation, even when hidden', () => {
  const room = createRoom(dimensions, ['north']);
  const choices = cameraChoices('plan', room);
  assert.equal(choices.length, 5);
  for (const wall of room.walls) {
    const camera = makeCamera('plan', wall.id, room);
    assert.ok(camera.isOrthographicCamera);
    const { x, z } = wall.mesh.position;
    assert.ok(camera.getWorldDirection(v()).distanceTo(v(x, 0, z).normalize()) < 1e-8);
    camera.zoom = 3;
    assert.equal(wall.camera.zoom, 1);
    assert.equal(makeCamera('plan', wall.id, room).zoom, 1);
    assert.deepEqual(room.walls.filter(w => shownWall({type:'plan', direction:wall.id}, w)), [wall]);
  }
  disposeRoom(room);
});

test('fit and resize contain the complete room from every direction', () => {
  const room = createRoom(dimensions);
  const bounds = new THREE.Box3().setFromObject(room.group);
  for (const type of ['orbit', 'axon', 'plan']) {
    for (const [id] of cameraChoices(type, room)) {
      const camera = makeCamera(type, id, room);
      const target = v();
      fitCamera(camera, target, bounds, 1.6);
      for (const aspect of [1.6, 0.45, 2.2]) {
        resizeProjection(camera, aspect, target);
        for (const x of [bounds.min.x, bounds.max.x]) {
          for (const y of [bounds.min.y, bounds.max.y]) {
            for (const z of [bounds.min.z, bounds.max.z]) {
              const point = v(x, y, z).project(camera);
              assert.ok(Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) <= 1, id);
            }
          }
        }
      }
    }
  }
  disposeRoom(room);
});

test('label zoom follows perspective dolly and orthographic magnification relative to framing', () => {
  const bounds = new THREE.Box3(v(-50, 0, -20), v(50, 80, 20));
  for (const [type, id] of [['orbit', 'orbit'], ['axon', 'se'], ['plan', 'front']]) {
    const camera = makeCamera(type, id);
    const target = v();
    const expectZoom = expected => assert.ok(Math.abs(viewZoom(camera, target) - expected) < 1e-8, type);
    fitCamera(camera, target, bounds, 1.6);
    expectZoom(1);
    if (camera.isPerspectiveCamera) {
      camera.position.sub(target).multiplyScalar(0.5).add(target);
    } else {
      camera.zoom = 2;
      camera.updateProjectionMatrix();
    }
    expectZoom(2);
    resizeProjection(camera, 0.6, target);
    expectZoom(2);
    fitCamera(camera, target, bounds, 0.6);
    expectZoom(1);
  }
});

test('wire passes draw only occluded dashes and keep project data intact', () => {
  const room = createRoom(dimensions);
  const cabinet = createCabinet(defaultCabinet());
  const scene = new THREE.Scene();
  scene.add(room.group, cabinet.group);
  const view = { type:'plan', direction:'north', detail:'dashed',
    camera:makeCamera('plan','north',room), canvas:{clientHeight:400} };
  const display = displayScene(scene, view, room);
  const calls = [];
  const renderer = {autoClear:true, render(s) { calls.push(s.overrideMaterial?.depthFunc); }};
  drawProjection(renderer, display, view);
  assert.deepEqual(calls, [undefined, THREE.GreaterDepth, THREE.LessEqualDepth]);
  assert.ok(renderer.autoClear);
  calls.length = 0;
  drawProjection(renderer, display, {...view, detail:'wire'});
  assert.deepEqual(calls, [undefined, THREE.LessEqualDepth]);
  const mesh = display.objects.find(item => item.object.parent === cabinet.frontGroup);
  assert.ok(mesh);
  const before = mesh.mesh.matrix.elements[12];
  cabinet.group.position.x += 38;
  syncPositions(display);
  assert.equal(mesh.edges.matrix.elements[12], before + 38);
  const finish = previewFinish(defaultMaterials()[0], { naturalWidth: 400, naturalHeight: 200 });
  const textured = displayScene(scene, {...view, detail:'texture'}, room, () => finish);
  assert.ok(textured.objects.every(item => item.mesh.material.map?.isTexture));
  assert.ok(textured.objects.every(item => !item.object.material.map));
  assert.ok(room.walls.every(wall => wall.mesh.visible));
  cabinet.frontGroup.visible = false;
  assert.ok(!displayScene(scene, view, room).objects.some(item => item.object === mesh.object));
  disposeCabinet(cabinet);
  disposeRoom(room);
});

test('3D cutaway leaves the back walls and respects explicitly hidden objects in every render mode', () => {
  const room = createRoom(dimensions, ['west']);
  const scene = new THREE.Scene();
  scene.add(room.group);
  for (const type of ['orbit','axon']) {
    const camera = makeCamera(type, type === 'orbit' ? 'orbit' : 'se', room);
    fitCamera(camera, v(), new THREE.Box3().setFromObject(room.group), 1);
    const hiddenWalls = wallsHiddenFrom(room, camera, () => []);
    assert.deepEqual([...hiddenWalls].map(wall => wall.id), ['east', 'south']);
    const renderer = { render(source) {
      assert.deepEqual(room.walls.filter(wall => wall.mesh.visible).map(wall => wall.id), ['north']);
      assert.equal(source, scene);
    } };
    drawColors(renderer, scene, camera, () => null, true, hiddenWalls);
    for (const detail of ['texture', 'photo']) {
      const result = displayScene(scene, { type, camera, detail, hiddenWalls }, room);
      assert.deepEqual(result.objects.map(item => item.object.name), ['Podłoga', 'Ściana północna']);
    }
    const uncut = displayScene(scene, { type, camera, detail: 'photo' }, room);
    assert.equal(uncut.objects.length, 4);
    assert.deepEqual(room.walls.filter(wall => !wall.mesh.visible).map(wall => wall.id), ['west']);
  }
  disposeRoom(room);
});

test('an interior camera cuts away walls across a recess only when they block visible furniture', () => {
  const outline = [[0, 0], [400, 0], [400, 150], [150, 150], [150, 400], [0, 400]];
  const room = createRoom(dimensions, [], outline);
  const camera = makeCamera('orbit', 'orbit', room);
  const cabinet = createCabinet(defaultCabinet());
  cabinet.group.position.set(-125, 0, 100);
  const hidden = () => [...wallsHiddenFrom(room, camera, () => furnitureViewTargets([cabinet.group]))].map(wall => wall.id);
  try {
    camera.position.set(100, 120, -100);
    camera.lookAt(-125, 40, 100);
    assert.deepEqual(hidden(), ['edge3', 'edge4']);
    cabinet.group.visible = false;
    assert.deepEqual(hidden(), []);
    cabinet.group.visible = true;
    camera.position.set(-125, 120, 25);
    camera.lookAt(-125, 40, 100);
    assert.deepEqual(hidden(), []);
  } finally {
    disposeCabinet(cabinet);
    disposeRoom(room);
  }
});

test('library preview covers all five surface categories including countertops', () => {
  const room = createRoom(dimensions);
  const cabinet = createCabinet(defaultCabinet());
  const top = createCountertop(defaultCountertop());
  const scene = new THREE.Scene();
  scene.add(room.group, cabinet.group, top.group);
  const slots = new Set();
  scene.traverse(object => { if (object.isMesh) slots.add(surfaceSlot(object)); });
  assert.deepEqual(slots, new Set(['body', 'front', 'floor', 'wall', 'worktop']));
  assert.equal(surfaceSlot(top.group.children[0]), 'worktop');
  assert.equal(surfaceSlot(cabinet.frontGroup.children[0]), 'front');
  disposeCountertop(top);
  disposeCabinet(cabinet);
  disposeRoom(room);
});

test('preview respects library scale, opacity and offline catalog color', () => {
  const record = defaultMaterials()[0];
  record.transparency = 25;
  Object.assign(record.texture, { widthMm: 600, heightMm: 400 });
  const image = { naturalWidth: 1000, naturalHeight: 500 };
  const finish = previewFinish(record, image);
  assert.equal(finish.map.image, image);
  assert.deepEqual(finish.map.repeat.toArray(), [10 / 600, 10 / 400]);
  assert.equal(finish.opacity, 0.75);
  const offline = previewFinish(record, null);
  assert.equal(offline.map, null);
  assert.ok(offline.color.equals(new THREE.Color(catalogAssets[record.texture.catalogId].fallback)));
  finish.map.dispose();
});

test('textured 3D views outline each visible front even without a gap, but photo views do not', () => {
  const data = defaultCabinet();
  data.front.sizes = ['*', '*'];
  data.front.innerGap = 0;
  const cabinet = createCabinet(data);
  const scene = new THREE.Scene();
  scene.add(cabinet.group);
  const lookup = () => null;
  try {
    for (const type of ['orbit', 'axon']) {
      const view = { type, detail: 'texture' };
      const display = displayScene(scene, view, null, lookup);
      const fronts = display.objects.filter(item => surfaceSlot(item.object) === 'front');
      assert.equal(fronts.length, 2);
      assert.ok(fronts.every(item => item.edges?.isLineSegments));
      assert.equal(display.lines.children.length, 2);
      assert.ok(display.objects.filter(item => surfaceSlot(item.object) !== 'front').every(item => !item.edges));

      const photo = displayScene(scene, { ...view, detail: 'photo' }, null, lookup);
      assert.equal(photo.lines.children.length, 0);
    }
    cabinet.frontGroup.children[0].visible = false;
    const display = displayScene(scene, { type: 'orbit', detail: 'texture' }, null, lookup);
    assert.equal(display.lines.children.length, 1);
  } finally {
    disposeCabinet(cabinet);
  }
});

test('REHAU board finish changes render roughness without modifying the source material', () => {
  const cabinet = createCabinet(defaultCabinet());
  const scene = new THREE.Scene();
  scene.add(cabinet.group);
  const front = cabinet.frontGroup.children[0];
  const sourceRoughness = front.material.roughness;
  const [gloss, matt] = ['boards-rehau-1644l', 'boards-rehau-2262l'].map(id =>
    previewFinish(defaultMaterials().find(record => record.id === id), null));
  const view = { type: 'orbit', detail: 'photo' };
  try {
    for (const finish of [gloss, matt, null]) {
      const shown = displayScene(scene, view, null, slot => slot === 'front' ? finish : null);
      const rendered = shown.objects.find(({ object }) => object === front).mesh;
      assert.equal(rendered.material.roughness, finish?.roughness ?? sourceRoughness);
      assert.equal(front.material.roughness, sourceRoughness);
    }
  } finally {
    disposeCabinet(cabinet);
  }
});

test('photo finish passes metallic reflection and glass transmission to the renderer', () => {
  const scene = new THREE.Scene();
  const stock = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.15, side: THREE.DoubleSide });
  const object = new THREE.Mesh(new THREE.BoxGeometry(), stock);
  object.userData.materialId = 'assigned';
  scene.add(object);
  const materials = defaultMaterials();
  const finish = id => previewFinish(materials.find(record => record.id === id), null);
  const display = (surface, detail = 'photo') =>
    displayScene(scene, { type: 'orbit', detail }, null, () => surface).objects[0].mesh.material;
  const glass = finish('other-smoked-glass');
  try {
    const reflected = display(finish('other-mirror'));
    assert.equal(reflected.metalness, 1);
    assert.equal(reflected.roughness, 0.01);
    assert.equal(reflected.opacity, 1);

    const clear = display({ ...glass, specularIntensity: 0.45, ior: 1.6 });
    assert.ok(clear.isMeshPhysicalMaterial);
    assert.equal(clear.side, stock.side);
    assert.equal(clear.transmission, 1);
    assert.equal(clear.specularIntensity, 0.45);
    assert.equal(clear.ior, 1.6);
    assert.equal(clear.metalness, 0);
    assert.equal(clear.opacity, 1);
    assert.equal(clear.transparent, false);

    const raster = display(glass, 'texture');
    assert.equal(raster.opacity, glass.opacity);
    assert.equal(raster.transparent, true);
    assert.equal(raster.metalness, stock.metalness);
    assert.equal(display({ ...glass, transmission: 0 }).opacity, glass.opacity);
    const legacy = display({ color: new THREE.Color('white'), opacity: 1 });
    assert.equal(legacy.roughness, stock.roughness);
    assert.equal(legacy.metalness, stock.metalness);
    assert.equal(stock.metalness, 0.15);
    assert.equal(stock.opacity, 1);
  } finally {
    object.geometry.dispose();
    stock.dispose();
  }
});
