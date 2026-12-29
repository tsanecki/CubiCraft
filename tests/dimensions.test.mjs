import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import * as THREE from 'three';
import { dimensionDefaults, dimensionDisplayLabel, dimensionLabel, validStyle, validDimension,
  angleRadians, initialStyles, dimensionInView, makeAngle, makeDimension } from '../src/dimension-data.mjs';
import { angleProjection, dimensionAxis, dimensionProjection, offsetAt, pickDimension, projectPoint } from '../src/dimension-pick.js';
import { validateProject } from '../src/project-data.mjs';
import { defaultCountertop } from '../src/scene-object-data.mjs';
import files from '../src/project-file.js';

const measurement = {type:'dimension', a:[-30, 0, 0], b:[30, 0, 0]};
test('dimension style and conversion from cm', () => {
  assert.ok(validStyle(dimensionDefaults));
  assert.equal(dimensionLabel(measurement, dimensionDefaults.unit), '600 mm');
  assert.equal(dimensionLabel(measurement, 'cm'), '60 cm');
  assert.equal(dimensionLabel(measurement, 'm'), '0,6 m');
  assert.equal(dimensionLabel(measurement, 'mm', false), '600');
  assert.equal(dimensionLabel(measurement, 'cm', false), '60');
  assert.equal(dimensionLabel(measurement, 'm', false), '0,6');
  assert.equal(dimensionLabel({a:[0,0,0], b:[2,3,6]}, 'mm'), '70 mm');
  for (const bad of [{side:'up'}, {width:NaN}, {font:0}, {tip:'bad'}, {unit:'km'}, {line:'bad'}]) {
    assert.equal(validStyle({...dimensionDefaults,...bad}), false);
  }
});

function frontView() {
  const camera = new THREE.OrthographicCamera(-50,50,50,-50,0.1,1000);
  camera.position.z = 100;
  return {camera, type:'plan', canvas:{ clientWidth:500, clientHeight:500 },
    controls:{ target:new THREE.Vector3() }};
}

test('corner snapping uses screen pixels, closest depth and the selected elevation plane', () => {
  const view = frontView();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(60,40,20));
  mesh.updateMatrixWorld(true);
  const a = pickDimension(view, [mesh], {x:104, y:153});
  assert.equal(a.snapped, true);
  assert.deepEqual(a.point.toArray(), [-30,20,10]);
  const free = pickDimension(view, [mesh], {x:104, y:153}, a.point, false);
  assert.equal(free.snapped, false);
  assert.ok(Math.abs(free.point.x + 29.2) < 1e-8);
  mesh.position.z = -20;
  mesh.updateMatrixWorld(true);
  const b = pickDimension(view, [mesh], {x:399, y:150}, a.point);
  assert.equal(b.point.distanceTo(a.point), 60);
  const spatial = pickDimension({...view,type:'axon'}, [mesh], {x:399,y:150}, a.point);
  assert.equal(spatial.point.distanceTo(a.point), Math.sqrt(4000));
  const empty = pickDimension(view, [], {x:250,y:250});
  assert.equal(empty.snapped, false);
  assert.ok(empty.point.length() < 1e-8);
});

test('perspective snap tracks the transformed point and viewport zoom', () => {
  const view = frontView();
  view.type = 'orbit';
  view.camera = new THREE.PerspectiveCamera(45,1,0.1,500);
  view.camera.position.set(80,90,120);
  view.camera.lookAt(0,0,0);
  view.camera.updateMatrixWorld(true);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(50,30,40));
  mesh.rotation.y = Math.PI / 6;
  mesh.position.x = -12;
  mesh.updateMatrixWorld(true);
  const world = mesh.localToWorld(new THREE.Vector3(25,15,20));
  for (const zoom of [1, 1.4]) {
    view.camera.zoom = zoom;
    view.camera.updateProjectionMatrix();
    const p = projectPoint(world, view.camera, 500, 500);
    const result = pickDimension(view, [mesh], {x:p.x + 2, y:p.y});
    assert.ok(result.snapped && result.point.distanceTo(world) < 1e-8);
  }
});

test('picking a projected edge returns both endpoints and keeps corners and free points available', () => {
  const view = frontView();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(60, 40, 20));
  mesh.updateMatrixWorld(true);
  const cursor = { x: 250, y: 154 };
  const hit = pickDimension(view, [mesh], cursor);
  assert.deepEqual(hit.edge.map(point => point.toArray()).sort((a, b) => a[0] - b[0]),
    [[-30, 20, 10], [30, 20, 10]]);
  const corner = pickDimension(view, [mesh], { x: 104, y: 153 });
  assert.deepEqual(corner.point.toArray(), [-30, 20, 10]);
  assert.equal(corner.edge, undefined);
  assert.equal(pickDimension(view, [mesh], cursor, corner.point).edge, undefined);
  assert.equal(pickDimension(view, [mesh], cursor, null, false).edge, undefined);
});

test('picking a receding edge follows the transformed segment in perspective', () => {
  const view = frontView();
  view.type = 'orbit';
  view.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
  view.camera.position.set(65, 75, 120);
  view.camera.lookAt(0, 0, 0);
  view.camera.updateMatrixWorld(true);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(50, 30, 40));
  mesh.rotation.y = Math.PI / 6;
  mesh.updateMatrixWorld(true);
  const start = mesh.localToWorld(new THREE.Vector3(-25, 15, 20));
  const end = mesh.localToWorld(new THREE.Vector3(25, 15, 20));
  const middle = start.clone().lerp(end, 0.35);
  const hit = pickDimension(view, [mesh], projectPoint(middle, view.camera, 500, 500));
  assert.ok(hit.point.distanceTo(middle) < 1e-8);
  assert.ok(hit.edge.some(point => point.distanceTo(start) < 1e-8));
  assert.ok(hit.edge.some(point => point.distanceTo(end) < 1e-8));
});

test('covered edges are available in dashed elevations and visible guide lines have measurable endpoints', () => {
  const view = frontView();
  const back = new THREE.Mesh(new THREE.BoxGeometry(20, 10, 10));
  const front = new THREE.Mesh(new THREE.BoxGeometry(60, 40, 10));
  front.position.z = 20;
  front.updateMatrixWorld(true);
  const cursor = { x: 250, y: 225 };
  assert.equal(pickDimension(view, [front, back], cursor).edge, undefined);
  view.detail = 'dashed';
  assert.equal(pickDimension(view, [front, back], cursor).edge[0].y, 5);

  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-20, 0, 0), new THREE.Vector3(20, 0, 0)
  ]));
  const hit = pickDimension(view, [], { x: 250, y: 250 }, null, true, [line]);
  assert.deepEqual(hit.edge.map(point => point.toArray()), [[-20, 0, 0], [20, 0, 0]]);
});

test('CUBI 17 rejects malformed measurements, older versions cannot include them', () => {
  const check = (d, version = 17) => validateProject({format:'cubicraft', version, objects:[d]});
  assert.throws(() => check(measurement,16));
  for (const bad of [{a:[1,2]}, {b:measurement.a}, {a:[1,2,NaN]}, {b:[0,'1',2]}, {materials:{}}, {extra:true}]) {
    assert.ok(!validDimension({...measurement,...bad}));
    assert.throws(() => check({...measurement,...bad}));
  }
});

test('CUBI roundtrip with dimensions preserves materials and both countertop radii', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cubi-measures-'));
  t.after(() => rm(dir, {recursive:true, force:true}));
  const file = join(dir, 'test.cubi');
  const top = defaultCountertop();
  top.materials = { board: 'solid-white' };
  top.dimensions.bottomRadius = 0.6;
  const objects = [top, defaultCountertop(), measurement];
  await files.writeProject(file, objects);
  const json = new TextDecoder().decode(unzipSync(await readFile(file))['project.json']);
  assert.equal(JSON.parse(json).version, 30);
  assert.deepEqual(await files.readProject(file), objects);
});

test('a hidden corner is available only in the dashed elevation', () => {
  const view = frontView();
  const back = new THREE.Mesh(new THREE.BoxGeometry(10,10,10));
  const front = new THREE.Mesh(new THREE.BoxGeometry(60,40,10));
  front.position.z = 20;
  front.updateMatrixWorld(true);
  const cursor = { x: 275, y: 225 };
  assert.equal(pickDimension(view, [front, back], cursor).snapped, false);
  view.detail = 'dashed';
  assert.equal(pickDimension(view, [front, back], cursor).snapped, true);
});

test('named styles keep a snapshot per measurement and respect pane number', () => {
  const styles = initialStyles({...dimensionDefaults, font:23});
  assert.equal(styles.length, 3);
  assert.equal(styles[0].font, 23);
  const local = makeDimension(measurement.a, measurement.b, styles[0], 2);
  const global = makeDimension(measurement.a, measurement.b, styles[1], null);
  styles[0].font = 12;
  assert.equal(local.style.font, 23);
  for (const n of [1,2,3,4]) {
    assert.equal(dimensionInView(local, n), n === 2);
    assert.ok(dimensionInView(global, n));
    assert.ok(dimensionInView(measurement, n));
  }
});

test('reject invalid scopes, styles and new attributes in legacy projects', () => {
  const item = makeDimension(measurement.a, measurement.b, initialStyles()[2], 4);
  const check = (d, version = 19) => validateProject({ format:'cubicraft', version, objects:[d] });
  assert.throws(() => check(item,17));
  for (const view of [-1,0,1.5,5,'1',undefined]) assert.throws(() => check({...item,view}));
  for (const invalid of [{name:''}, {name:'a'.repeat(49)}, {extra:true}, {font:0}, {tip:'bad'}]) {
    assert.throws(() => check({...item,style:{...item.style,...invalid}}));
  }
});

test('CUBI stores both local and global dimensions with independent styles', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cubi-styles-'));
  t.after(() => rm(dir, {recursive:true, force:true}));
  const file = join(dir, 'styles.cubi');
  const top = defaultCountertop();
  top.materials = { board:'solid-white' };
  // This fixture represents styles written before extension lines existed.
  const styles = initialStyles().map(({ extension, ...legacy }) => legacy);
  const objects = [top, makeDimension(measurement.a, measurement.b, styles[1], 3),
    makeDimension(measurement.a, measurement.b, styles[2], null)];
  await files.writeProject(file, objects);
  const json = new TextDecoder().decode(unzipSync(await readFile(file))['project.json']);
  assert.equal(JSON.parse(json).version, 30);
  assert.deepEqual(await files.readProject(file), objects);
});

test('offset follows only the perpendicular motion for either side and endpoint order', () => {
  const first = {x: 10, y: 30}, last = {x: 40, y: 70};
  const p = {first, last, scale: 2};
  assert.equal(offsetAt(p, {x: 10, y: 30}), 0);
  assert.equal(offsetAt(p, {x: 70, y: 110}), 0);
  assert.equal(offsetAt(p, {x: -6, y: 42}), 10);
  assert.equal(offsetAt(p, {x: 24, y: 82}), 10);
  assert.equal(offsetAt(p, {x: 56, y: 58}), -10);
  assert.equal(offsetAt({first:last,last:first,scale:2}, {x: 24, y: 82}), -10);
});

test('a linear dimension chooses one visible axis and keeps both actual anchor points', () => {
  const view = frontView();
  const a = new THREE.Vector3(-15, -20, 0), b = new THREE.Vector3(15, 20, 0);
  const free = makeDimension(a.toArray(), b.toArray(), initialStyles()[0], 1);
  const axis = dimensionAxis(view, a, b);
  assert.deepEqual(axis, [0, 1, 0]);
  const linear = { ...free, axis };
  assert.equal(dimensionLabel(linear, 'cm'), '40 cm');
  assert.equal(dimensionLabel(free, 'cm'), '50 cm');
  const projected = dimensionProjection(view, linear);
  assert.equal(projected.first.x, projected.last.x);
  assert.equal(projected.anchors[1].x, 325);
  assert.equal(projected.anchors[1].y, projected.last.y);

  view.camera.rotateZ(Math.PI / 2);
  const rolledAxis = dimensionAxis(view, a, b);
  assert.ok(new THREE.Vector3().fromArray(rolledAxis).distanceTo(new THREE.Vector3(0, 1, 0)) < 1e-10);
  assert.equal(dimensionAxis(view, a, a.clone().add(new THREE.Vector3(0, 0, 15))), null);
});

test('CUBI preserves the direction of an axial dimension independently of length units', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cubi-axis-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'axis.cubi');
  const [style] = initialStyles();
  const free = makeDimension([0, 0, 0], [3, 4, 0], style, null);
  const linear = { ...free, axis: [0, 1, 0], offsetCm: 2.5 };
  await files.writeProject(path, [linear, free], 'mm');
  const raw = JSON.parse(new TextDecoder().decode(unzipSync(await readFile(path))['project.json']));
  assert.equal(raw.version, 42);
  assert.deepEqual(raw.objects[0].axis, [0, 1, 0]);
  assert.deepEqual(await files.readProject(path), [linear, free]);
  assert.throws(() => validateProject({ ...raw, version: 41 }));
  for (const axis of [[0, 2, 0], [0, 0, 1], [1, 0], null]) {
    assert.ok(!validDimension({ ...linear, axis }));
  }
});

test('angular dimensions report true angles and project the chosen interior or exterior arc', () => {
  const [style] = initialStyles();
  const item = makeAngle([0, 0, 0], [20, 0, 0], [0, 20, 0], style, 1, false);
  assert.ok(validDimension(item));
  assert.equal(dimensionLabel(item, 'mm'), '90°');
  const exterior = { ...item, angle: { ...item.angle, exterior: true } };
  assert.equal(dimensionLabel(exterior, 'cm'), '270°');
  assert.equal(dimensionLabel(exterior, 'm', false), '270');
  assert.equal(angleRadians({ ...item, b: [20, 20, 0] }), Math.PI / 4);
  assert.equal(angleRadians({ ...item, b: [-20, 0, 0] }), Math.PI);
  assert.ok(!validDimension({ ...item, a: item.angle.vertex }));

  const inside = angleProjection(frontView(), item);
  const outside = angleProjection(frontView(), exterior);
  assert.deepEqual(inside.arc[0], outside.arc[0]);
  assert.ok(Math.abs(inside.arc.at(-1).x - outside.arc.at(-1).x) < 1e-8);
  assert.ok(Math.abs(inside.arc.at(-1).y - outside.arc.at(-1).y) < 1e-8);
  assert.ok(inside.arc.every(point => point.x >= inside.center.x && point.y <= inside.center.y));
  assert.ok(outside.arc.some(point => point.x < outside.center.x && point.y > outside.center.y));
  assert.ok(angleProjection(frontView(), { ...item, b: [-20, 0, 0] }));
});

test('an angle arm can snap to an edge in the plane of the chosen vertex', () => {
  const view = frontView();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(60, 40, 20));
  mesh.updateMatrixWorld(true);
  const start = new THREE.Vector3(-30, 20, 15);
  const hit = pickDimension(view, [mesh], { x: 250, y: 154 }, start, true, [], true);
  assert.ok(hit.snapped);
  assert.ok(hit.point.distanceTo(new THREE.Vector3(0, 20, 15)) < 1e-8);
  assert.equal(hit.edge, undefined);
});

test('CUBI converts angular anchor coordinates while preserving the choice of exterior angle', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cubi-angle-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'angle.cubi');
  const [style] = initialStyles();
  const item = makeAngle([10, 5, 0], [30, 5, 0], [10, 25, 0], style, null, true);
  await files.writeProject(path, [item], 'mm');
  const raw = JSON.parse(new TextDecoder().decode(unzipSync(await readFile(path))['project.json']));
  assert.equal(raw.version, 43);
  assert.deepEqual(raw.objects[0].angle, { vertex: [100, 50, 0], exterior: true });
  assert.deepEqual(await files.readProject(path), [item]);
  assert.throws(() => validateProject({ ...raw, version: 42 }));
  assert.ok(!validDimension({ ...item, offsetCm: 3 }));
  assert.ok(!validDimension({ ...item, angle: { ...item.angle, exterior: 'true' } }));
});

test('orthographic and perspective offsets scale with zoom, keeping the measured length', () => {
  for (const perspective of [false,true]) {
    const view = frontView();
    if (perspective) {
      view.camera = new THREE.PerspectiveCamera(60,1,0.1,1000);
      view.camera.position.z = 100;
    }
    const before = dimensionProjection(view, measurement);
    const offsetCm = offsetAt(before, { x: 250, y: 200 });
    assert.ok(Math.abs(offsetCm * before.scale + 50) < 1e-8);
    view.camera.zoom = 2;
    view.camera.updateProjectionMatrix();
    const after = dimensionProjection(view, measurement);
    assert.ok(Math.abs(offsetCm * after.scale + 100) < 1e-8);
    assert.equal(dimensionLabel({...measurement,offsetCm},'mm'), '600 mm');
    assert.equal(dimensionProjection(view, {a:[0,0,0], b:[0,0,1]}), null);
  }
});

test('CUBI stores extension patterns and signed offsets, including previous measurements', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cubi-offset-'));
  t.after(() => rm(dir, {recursive:true, force:true}));
  const file = join(dir, 'offset.cubi');
  const [style] = initialStyles();
  const objects = ['solid','dash','dot','chain'].map((extension, i) => ({
    ...makeDimension(measurement.a, measurement.b, {...style, extension}, i === 0 ? null : i),
    offsetCm: (i - 1) * 2.5
  }));
  const { extension, ...legacy } = style;
  objects.push(makeDimension(measurement.a, measurement.b, legacy, null));
  await files.writeProject(file, objects);
  const json = new TextDecoder().decode(unzipSync(await readFile(file))['project.json']);
  assert.equal(JSON.parse(json).version, 30);
  assert.deepEqual(await files.readProject(file), objects);
  assert.throws(() => validateProject({format:'cubicraft',version:18,objects}));
  for (const offsetCm of [NaN, Infinity, '0', 100001, null]) {
    assert.equal(validDimension({...objects[0], offsetCm}), false);
  }
  assert.equal(validDimension({...objects[0],style:{...style, extension:'bad'}}), false);
  assert.equal(validStyle(legacy), true);
  assert.equal(initialStyles(legacy)[0].extension, 'solid');
});

test('CUBI persists hidden units alongside older styles and materials', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cubi-units-'));
  t.after(() => rm(dir, {recursive:true, force:true}));
  const file = join(dir, 'units.cubi');
  const top = defaultCountertop();
  top.materials = { board: 'solid-white' };
  const [style] = initialStyles();
  const hidden = makeDimension(measurement.a, measurement.b, { ...style, unit: 'm', showUnit: false }, null);
  const visible = makeDimension(measurement.a, measurement.b, style, 2);
  const objects = [top, hidden, visible];
  await files.writeProject(file, objects);
  const json = new TextDecoder().decode(unzipSync(await readFile(file))['project.json']);
  assert.equal(JSON.parse(json).version, 30);
  const reloaded = await files.readProject(file);
  assert.deepEqual(reloaded, objects);
  assert.equal(dimensionLabel(reloaded[1], reloaded[1].style.unit, reloaded[1].style.showUnit), '0,6');
  assert.equal(Object.hasOwn(visible.style, 'showUnit'), false);
  assert.throws(() => validateProject({ format: 'cubicraft', version: 19, objects }));
  for (const showUnit of [null, 0, 'false', undefined]) {
    assert.equal(validDimension({ ...hidden, style: { ...hidden.style, showUnit } }), false);
  }
});

test('CUBI preserves numeric and free-text overrides with their independent styles', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cubi-labels-'));
  t.after(() => rm(dir, {recursive:true, force:true}));
  const file = join(dir, 'labels.cubi');
  const [standard, architectural] = initialStyles();
  const automatic = makeDimension(measurement.a, measurement.b, standard, null);
  const numeric = { ...automatic, labelOverride: '0' };
  const custom = {
    ...makeDimension(measurement.a, measurement.b, { ...architectural, showUnit: false }, 4),
    offsetCm: -12,
    labelOverride: 'Do sprawdzenia'
  };
  const objects = [numeric, custom, automatic];
  await files.writeProject(file, objects);
  const json = new TextDecoder().decode(unzipSync(await readFile(file))['project.json']);
  assert.equal(JSON.parse(json).version, 30);
  const loaded = await files.readProject(file);
  assert.deepEqual(loaded, objects);
  assert.deepEqual(loaded.map(item => dimensionDisplayLabel(item)), ['0', 'Do sprawdzenia', '600 mm']);
  assert.equal(dimensionLabel(loaded[1], loaded[1].style.unit), '60 cm');
  assert.throws(() => validateProject({ format: 'cubicraft', version: 20, objects }));
  for (const labelOverride of ['', ' ', '120\nmm', 'x'.repeat(121), 0, null]) {
    assert.equal(validDimension({ ...numeric, labelOverride }), false);
  }
  assert.equal(validDimension({ ...measurement, labelOverride: '600' }), false);
});
