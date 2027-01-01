import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import * as THREE from 'three';
import { createCabinet, disposeCabinet } from '../src/cabinet.js';
import { ledMount, planLed } from '../src/led-layout.js';
import { defaultLight, lightError } from '../src/light-data.mjs';
import { defaultCabinet } from '../src/project-data.mjs';
import projectFile from '../src/project-file.js';
import { createSceneLight } from '../src/scene-light.js';
import { disposeSceneObject } from '../src/scene-nodes.js';
import { displayScene, syncPositions } from '../src/view-materials.js';

test('listwa biegnie pod sąsiednimi szafkami i kończy się przed przeszkodą lub przerwą', () => {
  const cabinets = [0, 60, 120].map(x => {
    const data = defaultCabinet();
    return createCabinet({ ...data, position: { x, y: 145, z: 0 } });
  });
  const cabinetMeshes = ({ group }) => {
    group.updateMatrixWorld(true);
    const meshes = [];
    group.traverseVisible(mesh => { if (mesh.isMesh) meshes.push(mesh); });
    return meshes;
  };
  const [first, second, third] = cabinets.map(cabinetMeshes);
  const ray = new THREE.Raycaster(new THREE.Vector3(0, 100, 8), new THREE.Vector3(0, 1, 0));
  const hit = ray.intersectObjects(first, false)[0];
  const mount = ledMount(hit, cabinets[0].group);
  const settings = { width: 1.5, inset: null, across: false };
  const obstacle = new THREE.Mesh(new THREE.BoxGeometry(2, 15, 8), new THREE.MeshBasicMaterial());
  obstacle.position.set(44, 140, 8);
  try {
    const run = planLed(mount, [...first, ...second, ...third], settings);
    assert.ok(run.dimensions.length > 179.9);
    assert.equal(run.position.y, 144.2);
    assert.equal(run.position.z, 8);
    assert.ok(planLed(mount, [...first, ...third], settings).dimensions.length < 60);
    const shortened = planLed(mount, [...first, ...second, ...third, obstacle], settings);
    assert.ok(shortened.position.x + shortened.dimensions.length / 2 < 43);
    assert.ok(shortened.dimensions.length > 72.9);
    cabinets[1].group.position.y += 1;
    assert.ok(planLed(mount, [...first, ...cabinetMeshes(cabinets[1]), ...third], settings).dimensions.length < 60);
    const led = createSceneLight({ ...defaultLight('led'), ...run });
    try {
      cabinets[0].group.position.x += 20;
      assert.equal(led.group.parent, null);
      assert.equal(led.group.position.x, run.position.x);
    } finally { disposeSceneObject(led); }
  } finally {
    obstacle.geometry.dispose();
    obstacle.material.dispose();
    for (const cabinet of cabinets) disposeCabinet(cabinet);
  }
});

test('światła i listwy zapisują się w jednostce pliku CUBI wraz z oświetleniem otoczenia', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'cubicraft-lights-'));
  try {
    const path = join(dir, 'lights.cubi');
    const records = ['point', 'spot', 'directional', 'led'].map(defaultLight);
    records[3].dimensions.length = 97.31;
    records[3].position = { x: 45.92, y: 151.35, z: -30.4 };
    records[3].displayName = 'Listwa nad blatem';
    records.push({ type: 'group', name: 'Oświetlenie zabudowy', visible: true, members: [1, 3] },
      { type: 'lighting', ambient: 0.35 });
    await projectFile.writeProject(path, records, 'm');
    assert.deepEqual(await projectFile.readProject(path), records);
    assert.ok(lightError({ ...records[0], power: -1 }));
    assert.ok(lightError({ ...records[1], softness: 101 }));
    await assert.rejects(projectFile.writeProject(path, [...records, { type: 'lighting', ambient: 0.5 }], 'mm'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('fotorealistyka dziedziczy położenie, kierunek, zasilanie i ustawienia otoczenia', () => {
  const scene = new THREE.Scene();
  scene.userData.ambient = 0;
  const source = new THREE.DirectionalLight();
  source.userData.defaultSceneLight = true;
  scene.add(source);
  const group = new THREE.Group();
  group.position.set(60, 20, -40);
  group.rotation.z = Math.PI / 2;
  scene.add(group);
  const spot = createSceneLight(defaultLight('spot'));
  const led = createSceneLight(defaultLight('led'));
  const disabled = createSceneLight({ ...defaultLight('point'), enabled: false });
  group.add(spot.group, led.group, disabled.group);
  const display = displayScene(scene, { type: 'orbit', detail: 'photo' }, null);
  try {
    assert.equal(display.scene.userData.ambient, 0);
    assert.equal(display.lights.some(({ light }) => light.isDirectionalLight), false);
    assert.equal(display.lights.some(({ light }) => light.isPointLight), false);
    assert.equal(display.objects.length, 1);
    const copy = display.lights.find(({ light }) => light.isSpotLight).light;
    assert.ok(copy.target.position.distanceTo(spot.light.target.getWorldPosition(new THREE.Vector3())) < 1e-8);
    const area = display.lights.find(({ light }) => light.isRectAreaLight).light;
    assert.equal(area.width, led.data.dimensions.length);
    assert.ok(area.position.distanceTo(led.light.getWorldPosition(new THREE.Vector3())) < 1e-8);
    group.position.x += 50;
    syncPositions(display);
    assert.ok(area.position.distanceTo(led.light.getWorldPosition(new THREE.Vector3())) < 1e-8);
    assert.ok(copy.target.position.distanceTo(spot.light.target.getWorldPosition(new THREE.Vector3())) < 1e-8);
  } finally {
    for (const item of [spot, led, disabled]) disposeSceneObject(item);
  }
});
