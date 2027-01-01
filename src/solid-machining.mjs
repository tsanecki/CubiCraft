import * as THREE from 'three';
import ManifoldModule from 'manifold-3d';
import { boardMachining, isEdgeFace, faceDimensions } from './board-machining.mjs';
import { boardOperationsError } from './scene-object-data.mjs';
import { cabinetBodyBoards, cabinetBoardStock, cabinetFrontBoards } from './cabinet-body.mjs';
import { countertopProfile } from './countertop-profile.mjs';
import { externalMeshFloats, meshChannels } from './external-mesh-data.mjs';

// Electron opens the renderer from file://, where fetch cannot read local WASM.
async function loadManifold() {
  if (typeof XMLHttpRequest === 'undefined') return ManifoldModule();
  const url = new URL('manifold.wasm', import.meta.resolve('manifold-3d'));
  const wasmBinary = await new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('GET', url.href);
    request.responseType = 'arraybuffer';
    request.onload = () => request.response ? resolve(request.response) : reject(new Error('Brak silnika geometrii 3D.'));
    request.onerror = () => reject(new Error('Nie udało się wczytać silnika geometrii 3D.'));
    request.send();
  });
  return ManifoldModule({ wasmBinary });
}

const wasm = await loadManifold();
wasm.setup();
const { CrossSection, Manifold, Mesh } = wasm;
const segments = 64;
const fittingMeshes = new WeakMap();

function withSolids(build) {
  const resources = [];
  const keep = resource => {
    resources.push(resource);
    return resource;
  };
  try { return build(keep); }
  finally {
    for (const resource of resources.reverse()) resource.delete();
  }
}

function shapeSolid({ shape, dimensions }, keep) {
  if (shape === 'box') {
    const { length, width, height } = dimensions;
    const box = keep(Manifold.cube([length, height, width], true));
    return keep(box.translate([0, height / 2, 0]));
  }
  const radius = dimensions.diameter / 2;
  if (shape === 'sphere') {
    const sphere = keep(Manifold.sphere(radius, segments));
    return keep(sphere.translate([0, radius, 0]));
  }
  const cylinder = keep(Manifold.cylinder(dimensions.height, radius, shape === 'cone' ? 0 : radius, segments));
  return keep(cylinder.rotate([-90, 0, 0]));
}

function stockSolid({ dimensions, machining }, keep) {
  const { length, width, thickness } = dimensions;
  if (!machining?.length) {
    const box = keep(Manifold.cube([length, thickness, width]));
    return keep(box.translate([-length / 2, 0, -width / 2]));
  }
  const { layers, error } = boardMachining(dimensions, machining);
  if (error) throw new Error(error);
  const slices = layers.filter(layer => layer.solid.length).map(({ from, to, solid }) => {
    const rings = solid.flat().map(ring => ring.slice(0, -1).map(([x, z]) => [x - length / 2, width / 2 - z]));
    const section = keep(new CrossSection(rings, 'EvenOdd'));
    const extruded = keep(section.extrude(to - from));
    const oriented = keep(extruded.rotate([-90, 0, 0]));
    return keep(oriented.translate([0, from, 0]));
  });
  let solid = slices.length === 1 ? slices[0] : keep(Manifold.union(slices));
  const edgeCuts = machining.filter(op => isEdgeFace(op.face));
  if (edgeCuts.length) {
    const cutters = edgeCuts.map(op => {
      const [u, v] = op.center;
      const depth = op.depth ?? faceDimensions(dimensions, op.face).thickness;
      const margin = 0.001;
      const r = op.diameter / 2;
      const cylinder = keep(Manifold.cylinder(depth + margin + (op.depth === null ? margin : 0), r, r, segments));
      const [rotation, origin] = {
        X0: [[0, 90, 0], [-length / 2 - margin, v, u - width / 2]],
        X1: [[0, -90, 0], [length / 2 + margin, v, u - width / 2]],
        Z0: [[0, 0, 0], [u - length / 2, v, -width / 2 - margin]],
        Z1: [[0, 180, 0], [u - length / 2, v, width / 2 + margin]]
      }[op.face];
      return keep(keep(cylinder.rotate(rotation)).translate(origin));
    });
    solid = keep(solid.subtract(keep(Manifold.union(cutters))));
    if (solid.status() !== 'NoError' || solid.volume() <= 0) throw new Error('Błąd wiercenia czołowego.');
    checkOnePiece(solid, keep);
  }
  return solid;
}

function pose({ position, rotation }) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(position.x, position.y, position.z),
    new THREE.Quaternion(rotation.x, rotation.y, rotation.z, rotation.w).normalize(),
    new THREE.Vector3(1, 1, 1)
  );
}

export function captureBooleanTool(board, source, mode, label) {
  const relative = pose(board).invert().multiply(pose(source));
  const position = new THREE.Vector3().setFromMatrixPosition(relative);
  const rotation = new THREE.Quaternion().setFromRotationMatrix(relative).normalize();
  const { type, dimensions, shape, machining, booleanMachining } = source;
  const tool = type === 'basicShape' ? { type, shape, dimensions }
    : { type, dimensions, ...(machining && { machining }), ...(booleanMachining && { booleanMachining }) };
  return {
    mode, label, position: { x: position.x, y: position.y, z: position.z },
    rotation: { x: rotation.x, y: rotation.y, z: rotation.z, w: rotation.w },
    tool: structuredClone(tool)
  };
}

function boardSolid(data, keep) {
  return applyBooleanMachining(stockSolid(data, keep), data.booleanMachining, keep);
}

function applyBooleanMachining(board, operations, keep) {
  for (const [index, operation] of (operations ?? []).entries()) {
    const source = operation.tool.type === 'basicShape' ? shapeSolid(operation.tool, keep) : boardSolid(operation.tool, keep);
    const positioned = keep(source.transform(pose(operation).elements));
    const [overlap, remainder] = board.split(positioned).map(keep);
    const label = `Obróbka boolowska ${index + 1} (${operation.label})`;
    if (overlap.status() !== 'NoError' || remainder.status() !== 'NoError') throw new Error(label + '. Błąd geometrii.');
    if (overlap.volume() <= 0) throw new Error(label + '. Bryły nie mają wspólnej objętości.');
    board = operation.mode === 'subtract' ? remainder : overlap;
    if (board.volume() <= 0) throw new Error(label + '. Operacja usunęłaby całą płytę.');
  }
  if (operations?.length) checkOnePiece(board, keep);
  return board;
}

function checkOnePiece(board, keep) {
  const parts = board.decompose().map(keep);
  // An enclosed cavity contributes a separate inward-facing shell with negative volume.
  if (parts.filter(part => part.volume() > 0).length !== 1) {
    throw new Error('Obróbki rozdzielają płytę na osobne części albo usuwają ją w całości.');
  }
}

export function booleanBoardError(data) {
  if (!data.booleanMachining?.length && !data.machining?.some(op => isEdgeFace(op.face))) return '';
  try {
    withSolids(keep => boardSolid(data, keep));
    return '';
  } catch (error) {
    return error.message || 'Nie udało się obliczyć obróbek boolowskich.';
  }
}

function boardOutline(board, { length, width }, keep) {
  const horizontal = keep(board.rotate([90, 0, 0]));
  const projection = keep(horizontal.project());
  return projection.toPolygons().map(ring => ring.map(([x, z]) => [x + length / 2, width / 2 - z]));
}

export function booleanBoardOutline(data, cuts = []) {
  return withSolids(keep => {
    const board = applyFittingToStock(boardSolid(data, keep), cuts, new THREE.Matrix4(), keep);
    return board.isEmpty() ? null : boardOutline(board, data.dimensions, keep);
  });
}

function cabinetBoardSolid(board, data, frame, keep) {
  const slices = board.profiles.map(({ points, start, end }, index) => {
    const next = board.profiles[index + 1];
    // Ensure adjacent profiles overlap despite roundoff at their shared Z plane.
    const overlap = next ? Math.min((next.end - next.start) / 2, 1e-7) : 0;
    const solid = extrudeRings([points], end - start + overlap, keep);
    return keep(solid.translate([0, 0, start]));
  });
  let stock = slices.length === 1 ? slices[0] : keep(Manifold.union(slices));
  if (board.backGroove) {
    const { left, right, bottom, top, start, end } = board.backGroove;
    const cutter = keep(Manifold.cube([right - left, top - bottom, end - start]));
    stock = keep(stock.subtract(keep(cutter.translate([left, bottom, start]))));
  }
  let part = keep(stock.transform(frame.clone().invert().elements));
  if (data.machining?.length) {
    const machined = keep(part.intersect(stockSolid(data, keep)));
    if (part.volume() - machined.volume() <= 1e-8) throw new Error('Obróbka nie zachodzi na płytę.');
    checkOnePiece(machined, keep);
    part = machined;
  }
  return applyBooleanMachining(part, data.booleanMachining, keep);
}

export function cabinetBoardMachiningError(board, operations, stock = cabinetBoardStock(board)) {
  const data = { ...operations, dimensions: stock.dimensions };
  const error = boardOperationsError(data);
  if (error) return error;
  if (!data.machining?.length && !data.booleanMachining?.length) return '';
  try {
    withSolids(keep => cabinetBoardSolid(board, data, stock.frame, keep));
    return '';
  } catch (error) {
    return error.message;
  }
}

export function cabinetBoardOutline(board, operations, stock, cuts = []) {
  const data = { ...operations, dimensions: stock.dimensions };
  return withSolids(keep => {
    const part = applyFittingToStock(cabinetBoardSolid(board, data, stock.frame, keep), cuts, stock.frame, keep);
    return part.isEmpty() ? null : boardOutline(part, data.dimensions, keep);
  });
}

export function cabinetBoardGeometry(board, operations, stock) {
  const data = { ...operations, dimensions: stock.dimensions };
  const error = boardOperationsError(data);
  if (error) throw new Error(error);
  return withSolids(keep => {
    const part = cabinetBoardSolid(board, data, stock.frame, keep);
    const solid = keep(part.transform(stock.frame.elements));
    const geometry = solidGeometry(solid, keep, 25);
    fittingMeshes.set(geometry, solid.getMesh());
    return geometry;
  });
}

export function validateCabinetBoardMachining(cabinet) {
  const settings = { ...cabinet.bodyBoards, ...cabinet.frontBoards };
  for (const board of [...cabinetBodyBoards(cabinet), ...cabinetFrontBoards(cabinet)]) {
    const operations = settings[board.key];
    if (!operations?.machining && !operations?.booleanMachining) continue;
    const error = cabinetBoardMachiningError(board, operations);
    if (error) throw new Error(board.name + '. ' + error);
  }
}

function solidGeometry(solid, keep, sharpAngle) {
  const withNormals = keep(solid.calculateNormals(0, sharpAngle));
  const mesh = withNormals.getMesh();
  const positions = [], normals = [], uvs = [];
  for (let i = 0; i < mesh.vertProperties.length; i += mesh.numProp) {
    const [x, y, z, nx, ny, nz] = mesh.vertProperties.subarray(i, i + 6);
    positions.push(x, y, z);
    normals.push(nx, ny, nz);
    uvs.push(Math.abs(nx) > 0.7 ? z : x, Math.abs(ny) > 0.7 ? z : y);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(new THREE.BufferAttribute(mesh.triVerts, 1));
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geometry;
}

export function wallGeometryWithOpenings(footprint, stockHeight, thickness, origin, frame, openings) {
  return withSolids(keep => {
    function prism(points, depth) {
      const section = keep(new CrossSection([points.map(([x, z]) => [x, -z])], 'EvenOdd'));
      const solid = keep(section.extrude(depth));
      return keep(solid.rotate([-90, 0, 0]));
    }
    const stock = prism(footprint, stockHeight);
    const cutters = openings.map(({ offset, sill, width, height }) => {
      // Extend the cutter through both faces and past touching bottom/top edges.
      const margin = 0.01;
      const point = (along, normal) => {
        const { x, z } = frame.start.clone().addScaledVector(frame.along, along).addScaledVector(frame.inward, normal);
        return [x, z];
      };
      const shape = [point(offset, margin), point(offset + width, margin),
        point(offset + width, -thickness - margin), point(offset, -thickness - margin)];
      const bottom = sill < 1e-7 ? -margin : sill;
      const top = sill + height > stockHeight - 1e-7 ? stockHeight + margin : sill + height;
      return keep(prism(shape, top - bottom).translate([0, bottom, 0]));
    });
    const result = keep(stock.subtract(keep(Manifold.union(cutters))));
    if (result.status() !== 'NoError') throw new Error('Nie można wykonać otworów w ścianie.');
    return solidGeometry(result, keep, 30).translate(-origin.x, -stockHeight / 2, -origin.z);
  });
}

export function booleanBoardGeometry(data) {
  return withSolids(keep => solidGeometry(boardSolid(data, keep), keep, 25))
    .translate(0, -data.dimensions.thickness / 2, 0);
}

// A rectangular drawer side needs no intersection with a second, coincident
// cabinet solid. Keep its geometry centred just like the original BoxGeometry.
export function runnerBoardGeometry(dimensions, machining, axis = 'x') {
  return withSolids(keep => {
    const stock = stockSolid({ dimensions, machining }, keep);
    const centered = keep(stock.translate([0, -dimensions.thickness / 2, 0]));
    const basis = axis === 'x' ? new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0))
      : axis === 'z' ? new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0),
        new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0)) : new THREE.Matrix4();
    const solid = keep(centered.transform(basis.elements));
    const geometry = solidGeometry(solid, keep, 25);
    fittingMeshes.set(geometry, solid.getMesh());
    return geometry;
  });
}

export function basicShapeGeometry(data) {
  return withSolids(keep => solidGeometry(shapeSolid(data, keep), keep, 30));
}

function fittingToolSolid(tool, keep) {
  if (tool.type === 'basicShape') return shapeSolid(tool, keep);
  const data = externalMeshFloats(tool.meshData);
  const vertices = data.subarray(0, data.length / meshChannels);
  const indices = Uint32Array.from({ length: vertices.length / 3 }, (_, i) => i);
  const mesh = new Mesh({ numProp: 3, vertProperties: vertices, triVerts: indices });
  mesh.merge();
  let solid;
  try {
    solid = keep(Manifold.ofMesh(mesh));
    if (solid.volume() < 0) {
      for (let i = 0; i < indices.length; i += 3) {
        const second = indices[i + 1];
        indices[i + 1] = indices[i + 2];
        indices[i + 2] = second;
      }
      solid = keep(Manifold.ofMesh(mesh));
    }
    if (!(solid.volume() > 0) || solid.status() !== 'NoError') throw new Error();
  } catch {
    throw new Error('Model musi być zamkniętą bryłą 3D, aby wyciąć jego kształt w meblach.');
  }
  return keep(solid.scale([tool.size, tool.size, tool.size]));
}

export function validateFittingTool(tool) {
  withSolids(keep => fittingToolSolid(tool, keep));
}

// The packed operands use the same normalized mesh format as imported models.
export function objectBooleanGeometry(a, b, mode) {
  if (!['subtract', 'intersect'].includes(mode)) throw new Error('Nieznana operacja.');
  return withSolids(keep => {
    const operand = model => {
      const solid = fittingToolSolid({ type: 'externalObject', meshData: model.bytes, size: model.span }, keep);
      return keep(solid.translate(model.origin.toArray()));
    };
    const left = operand(a), right = operand(b);
    const [intersection, difference] = left.split(right).map(keep);
    const result = mode === 'subtract' ? difference : intersection;
    if (result.status() !== 'NoError' || !(result.volume() > 0)) {
      throw new Error('Wynik operacji jest pusty lub nieprawidłowy.');
    }
    return solidGeometry(result, keep, 30);
  });
}

function extrudeRings(rings, depth, keep) {
  return keep(keep(new CrossSection(rings, 'EvenOdd')).extrude(depth));
}

function subtractFitting(board, tool, removeLooseFragments, keep) {
  const [overlap, remainder] = board.split(tool).map(keep);
  if (overlap.status() !== 'NoError' || remainder.status() !== 'NoError') throw new Error('Błąd geometrii.');
  if (!(overlap.volume() > 0)) return undefined;
  return removeLooseFragments && remainder.volume() > 0 ? keepLargestPiece(remainder, keep) : remainder;
}

function applyFittingToStock(board, cuts, frame, keep) {
  const inverse = frame.clone().invert();
  for (const cut of cuts) {
    if (board.isEmpty()) break;
    const cutter = fittingToolSolid(cut.tool, keep);
    const positioned = keep(cutter.transform(inverse.clone().multiply(pose(cut)).elements));
    board = subtractFitting(board, positioned, cut.removeLooseFragments, keep) ?? board;
  }
  return board;
}

function fittingBoardSolid(item, mesh, keep) {
  const { geometry } = mesh;
  if (fittingMeshes.has(geometry)) return keep(Manifold.ofMesh(fittingMeshes.get(geometry)));
  if (item.data.type === 'basicBoard') {
    const board = boardSolid(item.data, keep);
    return keep(board.translate([0, -item.data.dimensions.thickness / 2, 0]));
  }
  if (item.data.type === 'countertop') {
    const { dimensions } = item.data;
    const stock = extrudeRings([countertopProfile(dimensions)], dimensions.length, keep);
    return keep(keep(stock.rotate([0, -90, 0])).translate([dimensions.length / 2, 0, 0]));
  }
  const parameters = geometry.parameters;
  if (geometry.type === 'BoxGeometry') {
    return keep(Manifold.cube([parameters.width, parameters.height, parameters.depth], true));
  }
  if (geometry.type === 'ExtrudeGeometry' && parameters.options.bevelEnabled === false) {
    const shapes = Array.isArray(parameters.shapes) ? parameters.shapes : [parameters.shapes];
    const contours = shapes.flatMap(shape => {
      const { shape: outer, holes } = shape.extractPoints(parameters.options.curveSegments ?? 12);
      return [outer, ...holes].map(points => points.map(point => [point.x, point.y]));
    });
    return extrudeRings(contours, parameters.options.depth, keep);
  }
  throw new Error('Nie można odtworzyć pełnej bryły elementu „' + mesh.name + '”.');
}

export function withFittingTool(tool, use) {
  return withSolids(keepTool => {
    const cutter = fittingToolSolid(tool, keepTool);
    const { min, max } = cutter.boundingBox();
    const bounds = new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max));
    return use({
      bounds,
      subtract(item, meshes, matrix, removeLooseFragments) {
        return withSolids(keep => {
          const [mesh] = meshes;
          const inverse = mesh.matrixWorld.clone().invert();
          const parts = meshes.map(part => {
            const solid = fittingBoardSolid(item, part, keep);
            return part === mesh ? solid : keep(solid.transform(inverse.clone().multiply(part.matrixWorld).elements));
          });
          const current = parts.length === 1 ? parts[0] : keep(Manifold.union(parts));
          const localCutter = keep(cutter.transform(matrix.elements));
          let result;
          try { result = subtractFitting(current, localCutter, removeLooseFragments, keep); }
          catch {
            throw new Error('Nie udało się obrobić elementu „' + mesh.name + '” (' + item.group.name + ').');
          }
          if (!result) return undefined;
          if (!(result.volume() > 0)) return null;
          const geometry = solidGeometry(result, keep, 25);
          fittingMeshes.set(geometry, result.getMesh());
          return geometry;
        });
      }
    });
  });
}

function keepLargestPiece(solid, keep) {
  const pieces = solid.decompose().map(keep)
    .map(piece => ({ piece, volume: piece.volume() }))
    .filter(({ volume }) => volume > 0)
    .sort((a, b) => b.volume - a.volume);
  if (pieces.length < 2) return solid;
  // Subtract smaller outer shells from the original, preserving cavities in the retained piece.
  const result = keep(Manifold.difference([solid, ...pieces.slice(1).map(({ piece }) => piece)]));
  if (result.status() !== 'NoError') throw new Error('Nie udało się usunąć luźnych fragmentów.');
  return result;
}
