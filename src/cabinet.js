import * as THREE from 'three';
import { tandemParts } from './tandem.mjs';
import { antaroParts } from './antaro.mjs';
import { cabinetLegLayout, cabinetMeasures, cabinetMembers, divisionParts, frontLayout, insetOpening, interiorBounds, overlayBackBounds, shelfPanels } from './project-data.mjs';
import { panelProfile, sideProfile } from './cabinet-profile.mjs';
import { sceneNode } from './scene-nodes.js';

export function createCabinet(data) {
  const { dimensions, boardThickness, front: facade, legHeight, position, top, bottom, joints, floorSides } = data;
  const { width, height } = dimensions;
  const measures = cabinetMeasures(data);
  const { bodyDepth, bodyHeight, innerWidth, rear, frontZ, frontInnerZ } = measures;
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

  function addBox(parent, key, name, material, sizeX, sizeY, sizeZ, x, y, z) {
    const geometry = new THREE.BoxGeometry(sizeX, sizeY, sizeZ);
    return addMesh(parent, key, name, material, geometry, x, y, z);
  }

  function addMesh(parent, key, name, material, geometry, x, y, z, outline = true) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    if (material === board || material === front || material === backMaterial) {
      const boardKey = key ?? parent.userData.sceneNode.key;
      let axis = 'y';
      if (material === front || material === backMaterial || /\/(back|front)$/.test(boardKey)) axis = 'z';
      else if (/^body\/(left|right)$|\/side\/(left|right)$/.test(boardKey)) axis = 'x';
      else if (/^body\/(top|bottom)\//.test(boardKey)) {
        const [, end, index] = boardKey.split('/');
        const member = data[end];
        if (member.type === 'rail' && member[index === '0' ? 'front' : 'rear'].orientation === 'vertical') axis = 'z';
      }
      mesh.userData.board = { key: boardKey, axis };
    }
    if (outline) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry), edges));
    parent.add(key ? sceneNode(mesh, key) : mesh);
    return mesh;
  }

  function addProfile(parent, key, name, profile, rearZ, forwardZ, outline = true) {
    const shape = new THREE.Shape(profile.map(([x, y]) => new THREE.Vector2(x, y)));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: forwardZ - rearZ, bevelEnabled: false });
    addMesh(parent, key, name, board, geometry, 0, 0, rearZ, outline);
  }

  const uppers = cabinetMembers(top, boardThickness, measures);
  const lowers = cabinetMembers(bottom, boardThickness, measures);
  const memberEdges = [...uppers, ...lowers].flatMap((member) => [member.rear, member.front]);
  const stops = [...new Set([rear, ...memberEdges])].sort((a, b) => a - b);
  const slices = [];
  for (let i = 1; i < stops.length; i++) {
    const start = stops[i - 1];
    const end = stops[i];
    const middle = (start + end) / 2;
    const heights = {
      top: uppers.find((member) => middle > member.rear && middle < member.front)?.height ?? 0,
      bottom: lowers.find((member) => middle > member.rear && middle < member.front)?.height ?? 0
    };
    const previous = slices.at(-1);
    if (previous?.heights.top === heights.top && previous.heights.bottom === heights.bottom) {
      previous.end = end;
    } else {
      slices.push({ start, end, heights });
    }
  }

  for (const [side, name, toFloor] of [
    ['Left', 'Lewy bok', floorSides.left],
    ['Right', 'Prawy bok', floorSides.right]
  ]) {
    const sideNode = addGroup(body, 'body/' + side.toLowerCase(), name, { section: 'layout' });
    for (const { start, end, heights } of slices) {
      const profile = sideProfile(width, height, legHeight, boardThickness, heights, joints, side, toFloor);
      addProfile(sideNode, null, name, profile, start, end, slices.length === 1);
    }
  }

  for (const [end, name, y, members] of [
    ['bottom', 'Wieniec dolny', legHeight, lowers],
    ['top', 'Wieniec górny', height, uppers]
  ]) {
    const key = 'body/' + end;
    const crown = addGroup(body, key, name, { section: 'crowns' });
    for (const [index, member] of members.entries()) {
      const profile = panelProfile(width, y, boardThickness, member.height, joints, end);
      addProfile(crown, key + '/' + index, member.name.trim().replace(/^— /, '') || 'Pełny wieniec', profile, member.rear, member.front);
    }
  }

  let frontCount = 0;
  function addFronts(parent, division) {
    for (const cell of division.cells) {
      if (!cell) continue;
      if (cell.type === 'frontDivision') {
        const child = addGroup(parent, 'fronts/division/' + cell.id, 'Podział Frontu', { section: 'front', frontId: cell.id });
        addFronts(child, cell);
      } else {
        const mesh = addBox(parent, 'fronts/' + cell.id, 'Front ' + ++frontCount, front,
          cell.width, cell.height, facade.thickness, cell.x, cell.y, frontInnerZ + facade.thickness / 2);
        Object.assign(mesh.userData.sceneNode, { section: 'front', frontId: cell.id });
      }
    }
  }
  addFronts(frontGroup, layout);
  if (!frontCount) front.dispose();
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

  function addEquipment(parent, key, items, bounds, itemPath) {
    const [item] = items;
    if (!item) return;
    if (item.type === 'shelves') {
      const shelves = addGroup(parent, key, 'Półki', { itemPath });
      for (const [index, panel] of shelfPanels(bounds, item).entries()) {
        addBox(shelves, key + '/shelf/' + index, 'Półka ' + (index + 1), board,
          panel.width, item.thickness, panel.depth, panel.x, panel.y, panel.z);
      }
    } else if (item.type === 'tandem') {
      const parts = tandemParts(bounds, item);
      if (!parts) return;
      const drawer = addGroup(parent, key, 'Blum TANDEM', { itemPath });
      const materials = { board,
        steel: new THREE.MeshStandardMaterial({ color: 0x92999f, metalness: 0.65, roughness: 0.35 }),
        orange: new THREE.MeshStandardMaterial({ color: 0xef7900, roughness: 0.6 }) };
      for (const part of parts) addBox(drawer, key + '/' + part.key, part.name, materials[part.material], ...part.size, ...part.center);
    } else if (item.type === 'antaro') {
      const parts = antaroParts(bounds, item);
      if (!parts) return;
      const drawer = addGroup(parent, key, 'TANDEMBOX antaro ' + item.height, { itemPath });
      const materials = { board, white: new THREE.MeshStandardMaterial({ color: 0xf0efea, roughness: 0.45 }),
        steel: new THREE.MeshStandardMaterial({ color: 0x92999f, metalness: 0.65, roughness: 0.35 }),
        cap: new THREE.MeshStandardMaterial({ color: 0xb9b9b5, roughness: 0.6 }) };
      for (const part of parts) addBox(drawer, key + '/' + part.key, part.name, materials[part.material], ...part.size, ...part.center);
    } else if (item.type === 'division') {
      const division = addGroup(parent, key, 'Podział wnętrza', { itemPath });
      const parts = divisionParts(bounds, item);
      parts.forEach((part, index) => {
        if (index < parts.length - 1) drawDivisionLine(division, key + '/line/' + index, part, item.axis);
        const cellKey = key + '/cell/' + index;
        const cell = addGroup(division, cellKey, 'Część ' + (index + 1));
        addEquipment(cell, cellKey + '/item', item.cells[index], part, [...itemPath, index]);
      });
    }
  }

  if (data.interior.items.length) {
    const interior = addGroup(group, 'interior', 'Wnętrze', { section: 'interior' });
    addEquipment(interior, 'interior/item', data.interior.items, interiorBounds(data), []);
  }

  const { back } = data;
  if (back.type === 'overlay') {
    const { left, right } = back.margins;
    const { bottom, top } = overlayBackBounds(height, legHeight, back);
    addBox(body, 'body/back', 'Plecy', backMaterial, width - left - right, top - bottom, back.thickness,
      (left - right) / 2, (top + bottom) / 2, rear - back.thickness / 2);
  } else if (back.type === 'inset') {
    const opening = insetOpening(uppers, lowers, boardThickness);
    const backHeight = bodyHeight - opening.top - opening.bottom;
    addBox(body, 'body/back', 'Plecy', backMaterial, innerWidth, backHeight, back.thickness,
      0, legHeight + opening.bottom + backHeight / 2, rear + back.thickness / 2);
  } else {
    backMaterial.dispose();
  }
  const backNode = body.children.find((child) => child.userData.sceneNode.key === 'body/back');
  if (backNode) backNode.userData.sceneNode.section = 'back';

  if (legHeight > 0) {
    const { radius, sideX, rearZ: legRear, frontZ: legFront } = cabinetLegLayout(data, measures);
    const geometry = new THREE.CylinderGeometry(radius, radius, legHeight, 12);
    const legs = addGroup(group, 'legs', 'Nóżki', { section: 'legs' });
    for (const x of [-sideX, sideX]) {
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

export function disposeCabinet({ group }) {
  group.removeFromParent();
  const resources = new Set();
  group.traverse(({ geometry, material }) => {
    if (geometry) resources.add(geometry);
    if (material) resources.add(material);
  });
  for (const resource of resources) resource.dispose();
}
