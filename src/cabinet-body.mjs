import * as THREE from 'three';
import { cabinetCrownMembers, cabinetMeasures, cabinetPostBounds, frontLayout, groovedBackLayout, insetOpening, overlayBackBounds } from './project-data.mjs';
import { panelProfile, sideProfile } from './cabinet-profile.mjs';

export function cabinetBodyBoards(data, measures = cabinetMeasures(data)) {
  const { dimensions: { width, height }, boardThickness, legHeight, joints, floorSides, back } = data;
  const { innerWidth, innerX, leftThickness, rightThickness, backRearZ, backFrontZ, rear, frontZ } = measures;
  const uppers = cabinetCrownMembers(data, 'top', measures);
  const lowers = cabinetCrownMembers(data, 'bottom', measures);
  const groovedBack = back.type === 'grooved' ? groovedBackLayout(data, measures, uppers, lowers) : undefined;
  const memberEdges = [...uppers, ...lowers].flatMap(member => [member.rear, member.front]);
  const stops = [...new Set([rear, frontZ, ...memberEdges])].sort((a, b) => a - b);
  const slices = [];
  for (let i = 1; i < stops.length; i++) {
    const start = stops[i - 1], end = stops[i];
    const middle = (start + end) / 2;
    const heights = {
      top: uppers.find(member => middle > member.rear && middle < member.front)?.height ?? 0,
      bottom: lowers.find(member => middle > member.rear && middle < member.front)?.height ?? 0
    };
    const previous = slices.at(-1);
    if (previous?.heights.top === heights.top && previous.heights.bottom === heights.bottom) previous.end = end;
    else slices.push({ start, end, heights });
  }

  const boards = [];
  for (const [side, name, thickness, toFloor] of [
    ['Left', 'Lewy bok', leftThickness, floorSides.left],
    ['Right', 'Prawy bok', rightThickness, floorSides.right]
  ]) {
    const edge = side.toLowerCase();
    const key = 'body/' + edge;
    const profiles = slices.map(({ start, end, heights }) => ({
      points: sideProfile(width, height, legHeight, thickness, heights, joints, side, toFloor), start, end
    }));
    const backGroove = groovedBack?.depths[edge] > 0 ? groovedBack.cut : undefined;
    boards.push({ key, sceneKey: key, name, axis: 'x', profiles, backGroove });
  }

  for (const [end, y, members] of [['bottom', legHeight, lowers], ['top', height, uppers]]) {
    const parentKey = 'body/' + end;
    for (const member of members) {
      const sceneKey = parentKey + (member.rail === 'rear' ? '/1' : '/0');
      const key = member.rail ? sceneKey : parentKey;
      const name = member.name.trim().replace(/^— /, '') || 'Pełny wieniec';
      const points = panelProfile(width, y, leftThickness, member.height, joints, end, rightThickness);
      const profiles = [{ points, start: member.rear, end: member.front }];
      boards.push({
        key, sceneKey, parentKey, name, axis: member.vertical ? 'z' : 'y', profiles,
        backGroove: member.rail !== 'front' && groovedBack?.depths[end] > 0 ? groovedBack.cut : undefined
      });
    }
  }

  if (back.type !== 'none') {
    let left, right, bottom, top;
    const start = backRearZ, end = backFrontZ;
    if (back.type === 'overlay') {
      ({ bottom, top } = overlayBackBounds(height, legHeight, back));
      left = -width / 2 + back.margins.left;
      right = width / 2 - back.margins.right;
    } else if (groovedBack) {
      ({ left, right, bottom, top } = groovedBack.panel);
    } else {
      const opening = insetOpening(uppers, lowers, boardThickness);
      left = innerX - innerWidth / 2;
      right = innerX + innerWidth / 2;
      bottom = legHeight + opening.bottom;
      top = height - opening.top;
    }
    const key = 'body/back';
    const points = [[left, bottom], [right, bottom], [right, top], [left, top]];
    boards.push({ key, sceneKey: key, name: 'Plecy', axis: 'z', box: true, profiles: [{ points, start, end }] });
  }
  const post = cabinetPostBounds(data, measures);
  if (post) {
    const { left, right, bottom, top, rear, front } = post;
    const key = 'body/post';
    boards.push({ key, sceneKey: key, name: 'Słupek montażowy', axis: 'x',
      profiles: [{ points: [[left, bottom], [right, bottom], [right, top], [left, top]], start: rear, end: front }] });
  }
  return boards;
}

export function cabinetFrontBoards(data, layout = frontLayout(data), measures = cabinetMeasures(data)) {
  const boards = [];
  function collect(division) {
    for (const cell of division.cells) {
      if (!cell) continue;
      if (cell.type === 'frontDivision') {
        collect(cell);
        continue;
      }
      // Purchased fronts are assemblies, not board stock for machining or cutting.
      if (cell.type === 'customFront') continue;
      const key = 'fronts/' + cell.id;
      const thickness = data.frontBoards?.[key]?.thickness ?? data.front.thickness;
      const start = data.front.inset ? measures.frontZ - thickness : measures.frontInnerZ;
      const left = cell.x - cell.width / 2, right = cell.x + cell.width / 2;
      const bottom = cell.y - cell.height / 2, top = cell.y + cell.height / 2;
      const points = [[left, bottom], [right, bottom], [right, top], [left, top]];
      boards.push({
        key, sceneKey: key, name: 'Front ' + (boards.length + 1), axis: 'z', box: true,
        profiles: [{ points, start, end: start + thickness }]
      });
    }
  }
  collect(layout);
  return boards;
}

export function cabinetBoardStock(board) {
  const bounds = new THREE.Box3();
  for (const { points, start, end } of board.profiles) {
    for (const [x, y] of points) {
      bounds.expandByPoint(new THREE.Vector3(x, y, start));
      bounds.expandByPoint(new THREE.Vector3(x, y, end));
    }
  }
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const frame = new THREE.Matrix4();
  const x = new THREE.Vector3(1, 0, 0), y = new THREE.Vector3(0, 1, 0), z = new THREE.Vector3(0, 0, 1);
  let length = size.x, width = size.z;
  if (board.axis === 'x') {
    frame.makeBasis(z, x, y);
    length = size.z;
    width = size.y;
  } else if (board.axis === 'z') {
    frame.makeBasis(x, z, y.negate());
    width = size.y;
  }
  center[board.axis] = bounds.min[board.axis];
  frame.setPosition(center);
  return { frame, size, dimensions: { length, width, thickness: size[board.axis] } };
}
