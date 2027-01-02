import { builtInError, builtInPosition, checkBuiltInMesh } from './built-in-object.mjs';
import { cornerSystemFit } from './corner-system.mjs';
import { buildCornerSystem } from './corner-system-models.mjs';
import { externalMesh } from './external-object.js';
import * as THREE from 'three';
import { tandemParts } from './tandem.mjs';
import { moventoParts } from './movento.mjs';
import { ballBearingParts } from './ball-bearing-drawer.mjs';
import { collectRunnerDrawers, runnerPoints, runnerBoardOperations, sideStock, supportRunnerOperations, supportRunnerStockOperations, mergeRunnerOperations, runnerBoardDimensions, runnerBoardOperationCenter } from './runner-machining.mjs';
import { drawerCamOperations, drawerInnerFrontCamOperations, frontCamOperations } from './cam-machining.mjs';
import { tandemRearHookOperations, moventoRearHookOperations, antaroBackOperations } from './blum-machining.mjs';
import { antaroParts } from './antaro.mjs';
import { cabinetLegLayout, cabinetMeasures, divisionParts, frontLayout, interiorBounds, interiorPanel, shelfPanels } from './project-data.mjs';
import { cabinetBodyBoards, cabinetBoardStock, cabinetFrontBoards } from './cabinet-body.mjs';
import { cabinetBoardGeometry, runnerBoardGeometry } from './solid-machining.mjs';
import { frontOpeningMark } from './front-opening-marks.js';
import { sceneNode } from './scene-nodes.js';
import { customFrontProfile } from './custom-fronts.mjs';
import { flutedFrontGeometry } from './fluted-front-geometry.js';
import { milledFrontGeometry } from './milled-front-geometry.js';

export function createCabinet(data) {
  const { legHeight, position } = data;
  const measures = cabinetMeasures(data);
  const group = sceneNode(new THREE.Group(), 'root');
  function addGroup(parent, key, name, properties) {
    const child = sceneNode(new THREE.Group(), key, properties);
    child.name = name;
    parent.add(child);
    return child;
  }

  const body = addGroup(group, 'body', 'Korpus', { section: 'dimensions' });
  const layout = frontLayout(data);
  const frontGroup = addGroup(group, 'fronts', 'Podział Frontu', { section: 'front', frontId: layout.id });
  group.position.set(position.x, position.y, position.z);
  const { x, y, z, w } = data.rotation;
  group.quaternion.set(x, y, z, w);

  const board = new THREE.MeshStandardMaterial({ color: 0xc3a17b, roughness: 0.85 });
  const front = new THREE.MeshStandardMaterial({ color: 0x608782, roughness: 0.7 });
  const backMaterial = new THREE.MeshStandardMaterial({ color: 0xa18467, roughness: 0.9 });
  const leg = new THREE.MeshStandardMaterial({ color: 0x343d49, roughness: 0.75 });
  const edges = new THREE.LineBasicMaterial({ color: 0x35414b, transparent: true, opacity: 0.7 });

  function addBox(parent, key, name, material, sizeX, sizeY, sizeZ, x, y, z, part) {
    const geometry = new THREE.BoxGeometry(sizeX, sizeY, sizeZ);
    return addMesh(parent, key, name, material, geometry, x, y, z, true, part);
  }

  function addMesh(parent, key, name, material, geometry, x, y, z, outline = true, part) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    if (material === board || material === front || material === backMaterial) {
      const boardKey = key ?? parent.userData.sceneNode.key;
      let axis = 'y';
      if (material === front || material === backMaterial || /\/(back|front|innerFront)$/.test(boardKey)) axis = 'z';
      else if (/^body\/(left|right)$|\/side\/(left|right)$/.test(boardKey)) axis = 'x';
      mesh.userData.board = { key: boardKey, axis: part?.axis ?? axis,
        grainRotated: part?.grainRotated ?? data.rotatedGrain?.includes(part?.key ?? boardKey) };
    }
    if (outline) {
      // Ignore shallow tessellation seams, but retain the rims of drilled holes.
      const threshold = part?.runnerMachining?.length ? 20 : 1;
      mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, threshold), edges));
    }
    parent.add(key ? sceneNode(mesh, key) : mesh);
    return mesh;
  }

  const runnerDrawers = collectRunnerDrawers(data.interior.items, interiorBounds(data), divisionParts);

  function addCabinetBoard(part, parent, key, material = board) {
    const { name, profiles } = part;
    const manual = material === front ? data.frontBoards?.[part.key] : data.bodyBoards?.[part.key];
    const operations = mergeRunnerOperations(manual, part.runnerMachining);
    if (part.backGroove || operations?.machining?.length || operations?.booleanMachining?.length) {
      const stock = cabinetBoardStock(part);
      const geometry = cabinetBoardGeometry(part, operations, stock);
      const mesh = addMesh(parent, key, name, material, geometry, 0, 0, 0, true, part);
      mesh.userData.board.stockSize = stock.size;
      if (part.runnerMachining?.length) {
        mesh.userData.board.runnerMachining = part.runnerMachining;
        mesh.userData.board.runnerCenters = part.runnerMachining.map(op =>
          new THREE.Vector3(op.center[0] - stock.dimensions.length / 2,
            op.face === 'A' ? stock.dimensions.thickness : 0,
            op.center[1] - stock.dimensions.width / 2).applyMatrix4(stock.frame).toArray());
      }
      return mesh;
    }
    if (part.box) {
      const { frame, size } = cabinetBoardStock(part);
      const { x, y, z } = new THREE.Vector3().setFromMatrixPosition(frame);
      return addBox(parent, key, name, material, size.x, size.y, size.z, x, y, z + size.z / 2, part);
    }
    for (const { points, start, end } of profiles) {
      const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: end - start, bevelEnabled: false });
      addMesh(parent, key, name, material, geometry, 0, 0, start, profiles.length === 1, part);
    }
  }

  function addCustomFront(parent, cell) {
    const profile = customFrontProfile(cell.profile);
    const key = 'fronts/' + cell.id;
    const properties = { section: 'front', frontId: cell.id };
    if (profile.kind === 'fluted' || profile.kind === 'milled') {
      const material = new THREE.MeshStandardMaterial({ color: 0xc5ad92, roughness: 0.7 });
      const geometry = (profile.kind === 'milled' ? milledFrontGeometry : flutedFrontGeometry)(profile, cell.width, cell.height);
      const z = data.front.inset ? measures.frontZ : data.dimensions.depth / 2;
      const mesh = addMesh(parent, key, 'Front MDF – ' + profile.name, material,
        geometry, cell.x, cell.y, z, false);
      Object.assign(mesh.userData.sceneNode, properties);
      return;
    }
    const assembly = addGroup(parent, key, 'Front ALU – ' + profile.name, properties);
    const frame = addGroup(assembly, key + '/frame', 'Ramka ALU', properties);
    const alu = new THREE.MeshStandardMaterial({ color: 0x92999f, metalness: 0.65, roughness: 0.35 });
    const glass = new THREE.MeshStandardMaterial({ color: 0xa5c9d6, transparent: true,
      opacity: 0.38, depthWrite: false, roughness: 0.12 });
    const { width: w, height: h, x, y } = cell;
    const z = data.front.inset ? measures.frontZ : data.dimensions.depth / 2;
    // Two rectangular rings approximate the front lip and rear supporting profile.
    function ring(edge, depth, centerZ) {
      const pieces = [[w, edge, x, y+h/2-edge/2], [w, edge, x, y-h/2+edge/2],
        [edge, h-2*edge, x-w/2+edge/2, y], [edge, h-2*edge, x+w/2-edge/2, y]];
      for (const [a,b,c,d] of pieces) addBox(frame, null, 'Profil', alu, a,b,depth,c,d,centerZ);
    }
    const glassDepth = 0.4;
    const lip = 0.15;
    ring(profile.face, lip, z-lip/2);
    ring(profile.rear, profile.depth-lip-glassDepth, z-(profile.depth+lip+glassDepth)/2);
    // Glass extends behind the lip but stops before the rear support.
    const pane = addBox(assembly, key + '/glass', 'Szyba', glass,
      w-2*profile.face, h-2*profile.face, glassDepth, x,y,z-lip-glassDepth/2);
    Object.assign(pane.userData.sceneNode, properties);
    pane.userData.customFrontGlass = true;
  }

  const frontParts = new Map(cabinetFrontBoards(data, layout, measures).map(part => [part.key, part]));
  function addFronts(parent, division) {
    for (const cell of division.cells) {
      if (!cell) continue;
      if (cell.type === 'frontDivision') {
        const child = addGroup(parent, 'fronts/division/' + cell.id, 'Podział Frontu', { section: 'front', frontId: cell.id });
        addFronts(child, cell);
      } else if (cell.type === 'customFront') {
        addCustomFront(parent, cell);
      } else {
        const key = 'fronts/' + cell.id;
        const part = frontParts.get(key);
        part.runnerMachining = frontCamOperations(cabinetBoardStock(part), runnerDrawers);
        const mesh = addCabinetBoard(part, parent, key, front);
        const opening = data.frontBoards?.[key]?.opening;
        if (opening && opening !== 'fixed') {
          const mark = frontOpeningMark(part.profiles[0], opening);
          mark.position.copy(mesh.position).negate();
          mesh.add(mark);
        }
        Object.assign(mesh.userData.sceneNode, { section: 'front', frontId: cell.id, cabinetBoard: key });
      }
    }
  }

  const bodyParts = cabinetBodyBoards(data, measures);
  try {
    for (const part of bodyParts.filter(part => part.axis === 'x')) {
      const side = addGroup(body, part.sceneKey, part.name, { section: 'layout', cabinetBoard: part.key });
      if (part.key !== 'body/post') part.runnerMachining = supportRunnerStockOperations(cabinetBoardStock(part), runnerDrawers);
      addCabinetBoard(part, side, null);
    }

    for (const [end, name] of [['bottom', 'Wieniec dolny'], ['top', 'Wieniec górny']]) {
      const key = 'body/' + end;
      const parts = bodyParts.filter(part => part.parentKey === key);
      const crown = addGroup(body, key, name, { section: 'crowns', ...(data[end].type === 'full' && { cabinetBoard: key }) });
      for (const part of parts) {
        addCabinetBoard(part, crown, part.sceneKey);
        crown.children.at(-1).userData.sceneNode.cabinetBoard = part.key;
      }
    }

    const back = bodyParts.find(part => part.key === 'body/back');
    if (back) {
      const mesh = addCabinetBoard(back, body, back.sceneKey, backMaterial);
      Object.assign(mesh.userData.sceneNode, { section: 'back', cabinetBoard: back.key });
    }
    addFronts(frontGroup, layout);
  } catch (error) {
    disposeCabinet({ group }, [board, front, backMaterial, leg, edges]);
    throw error;
  }

  if (!frontParts.size) front.dispose();
  if (data.back.type === 'none') backMaterial.dispose();
  let divisionMaterial;
  function drawDivisionLine(parent, key, part, axis) {
    const { left, right, bottom, top, rear, front } = part;
    let corners;
    if (axis === 'horizontal') {
      corners = [[right, bottom, rear], [right, bottom, front], [right, top, front], [right, top, rear]];
    } else if (axis === 'vertical') {
      corners = [[left, bottom, rear], [right, bottom, rear], [right, bottom, front], [left, bottom, front]];
    } else {
      corners = [[left, bottom, rear], [right, bottom, rear], [right, top, rear], [left, top, rear]];
    }
    const geometry = new THREE.BufferGeometry().setFromPoints([...corners, corners[0]]
      .map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    divisionMaterial ??= new THREE.LineDashedMaterial({
      color: 0x7dbbff, transparent: true, opacity: 0.6, depthWrite: false, dashSize: 2, gapSize: 1.2
    });
    const line = new THREE.Line(geometry, divisionMaterial);
    line.name = 'Granica podziału wnętrza';
    line.computeLineDistances();
    parent.add(sceneNode(line, key));
  }

  function addRunnerBoard(parent, key, name, part, operations, axis = 'x') {
    const [x,y,z] = part.size;
    const size = { x,y,z };
    const dimensions = runnerBoardDimensions(size, axis);
    const descriptor = { key, name, axis, grainRotated: part.grainRotated, runnerMachining: operations };
    const geometry = runnerBoardGeometry(dimensions, operations, axis);
    const mesh = addMesh(parent, key, name, board, geometry, ...part.center, true, descriptor);
    mesh.userData.board.stockSize = size;
    mesh.userData.board.runnerMachining = operations;
    mesh.userData.board.runnerCenters = operations.map(op => runnerBoardOperationCenter(dimensions, axis, op));
    return mesh;
  }

  function addEquipment(parent, key, items, bounds, itemPath, divisionAxis) {
    const [item] = items;
    if (!item) return;
    if (item.type === 'cornerSystem') {
      const fit = cornerSystemFit(item, bounds);
      if (fit.error) throw new Error(fit.error);
      const system = addGroup(parent, key, fit.model.manufacturer + ' ' + fit.model.name, { itemPath, cornerSystem: true });
      system.userData.interiorOutline = true;
      buildCornerSystem(THREE, system, fit);
    } else if (item.type === 'libraryObject') {
      const error = builtInError(item, bounds);
      if (error) throw new Error(error);
      checkBuiltInMesh(item);
      const mesh = externalMesh(item.meshData, item.size);
      mesh.name = item.name;
      mesh.position.set(...builtInPosition(item, bounds));
      mesh.userData.interiorOutline = true;
      parent.add(sceneNode(mesh, key, { itemPath }));
    } else if (item.type === 'shelves') {
      const shelves = addGroup(parent, key, 'Półki', { itemPath });
      for (const [index, panel] of shelfPanels(bounds, item).entries()) {
        const mesh = addBox(shelves, key + '/shelf/' + index, 'Półka ' + (index + 1), board,
          panel.width, item.thickness, panel.depth, panel.x, panel.y, panel.z);
        mesh.userData.interiorOutline = true;
      }
    } else if (item.type === 'panel') {
      const panel = interiorPanel(bounds, item, divisionAxis);
      if (!panel) return;
      const operations = panel.axis === 'x' ? supportRunnerOperations(sideStock(panel), runnerDrawers) : [];
      const mesh = operations.length
        ? addRunnerBoard(parent, key + '/panel', 'Płyta', { ...panel, grainRotated: item.grainRotated }, operations)
        : addBox(parent, key + '/panel', 'Płyta', board, ...panel.size, ...panel.center,
          { axis: panel.axis, grainRotated: item.grainRotated });
      Object.assign(mesh.userData.sceneNode, { itemPath, interiorPanel: true });
      mesh.userData.interiorOutline = true;
    } else if (item.type === 'tandem' || item.type === 'movento' || item.type === 'ballBearing') {
      const isTandem = item.type === 'tandem';
      const parts = isTandem ? tandemParts(bounds, item) : item.type === 'movento' ? moventoParts(bounds,item) : ballBearingParts(bounds, item);
      if (!parts) return;
      const drawer = addGroup(parent, key, item.type === 'movento' ? (item.variant === 'tray' ? 'Blum MOVENTO – tacka' : 'Blum MOVENTO') : isTandem ? (item.variant === 'tray' ? 'Blum TANDEM – tacka' : 'Blum TANDEM') : 'Szuflada kulkowa GTV', { itemPath });
      drawer.userData.interiorOutline = true;
      const materials = { board, steel: new THREE.MeshStandardMaterial({ color: 0x92999f, metalness: 0.65, roughness: 0.35 }) };
      if (isTandem || item.type === 'movento') materials.orange = new THREE.MeshStandardMaterial({ color: 0xef7900, roughness: 0.6 });
      for (const part of parts) {
        if (part.shape === 'cam') {
          const [depth, diameter] = part.size;
          const geometry = new THREE.CylinderGeometry(diameter / 2, diameter / 2, depth, 16).rotateZ(Math.PI / 2);
          addMesh(drawer, key + '/' + part.key, part.name, materials.steel, geometry, ...part.center);
        } else if (part.material === 'board' && part.key.startsWith('side/')) {
          const face = part.key.endsWith('/left') ? 'B' : 'A';
          const operations = [...runnerBoardOperations(runnerPoints(bounds, item, 'drawer'), sideStock(part), face),
            ...drawerCamOperations(part, parts, item)];
          if (operations.length) addRunnerBoard(drawer, key + '/' + part.key, part.name, part, operations);
          else addBox(drawer, key + '/' + part.key, part.name, board, ...part.size, ...part.center);
        } else {
          const operations = part.key==='innerFront' ? drawerInnerFrontCamOperations(part,parts,item)
            : isTandem && item.variant !== 'tray' ? tandemRearHookOperations(part)
            : item.type === 'movento' ? moventoRearHookOperations(item, part) : [];
          if (operations.length) addRunnerBoard(drawer, key + '/' + part.key, part.name, part, operations, part.key==='innerFront'?'z':'y');
          else addBox(drawer, key + '/' + part.key, part.name, materials[part.material], ...part.size, ...part.center, part.key==='innerFront'?{axis:'z'}:undefined);
        }
      }
    } else if (item.type === 'antaro') {
      const parts = antaroParts(bounds, item);
      if (!parts) return;
      const drawer = addGroup(parent, key, 'TANDEMBOX antaro ' + item.height, { itemPath });
      drawer.userData.interiorOutline = true;
      const materials = { board, white: new THREE.MeshStandardMaterial({ color: 0xf0efea, roughness: 0.45 }),
        steel: new THREE.MeshStandardMaterial({ color: 0x92999f, metalness: 0.65, roughness: 0.35 }),
        cap: new THREE.MeshStandardMaterial({ color: 0xb9b9b5, roughness: 0.6 }) };
      for (const part of parts) {
        const operations = antaroBackOperations(item, part);
        if (operations.length) addRunnerBoard(drawer, key + '/' + part.key, part.name, part, operations, 'z');
        else addBox(drawer, key + '/' + part.key, part.name, materials[part.material], ...part.size, ...part.center);
      }
    } else if (item.type === 'division') {
      const division = addGroup(parent, key, 'Podział wnętrza', { itemPath });
      const parts = divisionParts(bounds, item);
      parts.forEach((part, index) => {
        if (index < parts.length - 1) drawDivisionLine(division, key + '/line/' + index, part, item.axis);
        const cellKey = key + '/cell/' + index;
        const cell = addGroup(division, cellKey, 'Część ' + (index + 1));
        addEquipment(cell, cellKey + '/item', item.cells[index], part, [...itemPath, index], item.axis);
      });
    }
  }

  if (data.interior.items.length) {
    const interior = addGroup(group, 'interior', 'Wnętrze', { section: 'interior' });
    try { addEquipment(interior, 'interior/item', data.interior.items, interiorBounds(data), []); }
    catch (error) { disposeCabinet({ group }, [board, front, backMaterial, leg, edges]); throw error; }
  }

  if (legHeight > 0) {
    const { radius, sideX, rearZ: legRear, frontZ: legFront } = cabinetLegLayout(data, measures);
    const geometry = new THREE.CylinderGeometry(radius, radius, legHeight, 12);
    const legs = addGroup(group, 'legs', 'Nóżki', { section: 'legs' });
    for (const x of [measures.innerX - sideX, measures.innerX + sideX]) {
      for (const z of [legRear, legFront]) {
        const mesh = new THREE.Mesh(geometry, leg);
        const index = legs.children.length;
        mesh.name = 'Nóżka ' + (index + 1);
        mesh.position.set(x, legHeight / 2, z);
        legs.add(sceneNode(mesh, 'legs/' + index));
      }
    }
  } else {
    leg.dispose();
  }

  return { data, group, frontGroup };
}

export function disposeCabinet({ group }, extraResources = []) {
  group.removeFromParent();
  const resources = new Set(extraResources);
  group.traverse(({ geometry, material }) => {
    if (geometry) resources.add(geometry);
    if (material) resources.add(material);
  });
  for (const resource of resources) resource.dispose();
}
