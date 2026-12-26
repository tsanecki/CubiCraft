import { cornerNames, jointTypes, frontBounds, frontLayout, overlayBackBounds } from './project-data.mjs';
import { sideProfile, panelProfile } from './cabinet-profile.mjs';

const svgNs = 'http://www.w3.org/2000/svg';
const thickness = 12;
const width = 196;
const jointLabels = {
  side: 'Bok zasłania wieniec',
  panel: 'Wieniec zasłania bok',
  miter: 'Połączenie pod kątem 45°'
};
const locations = ['Górny lewy', 'Górny prawy', 'Dolny lewy', 'Dolny prawy'];

function element(name, attributes) {
  const node = document.createElementNS(svgNs, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

function draw(svg, { joints, heights, floorSides }, { top, bottom, origin, showTop }) {
  const polygon = (points, part) => element('polygon', {
    class: 'diagram-' + part,
    points: points.map(([x, y]) => [170 + x, origin - y].join(',')).join(' ')
  });
  svg.replaceChildren();
  if (!showTop) {
    svg.append(element('line', { class: 'diagram-floor', x1: 48, x2: 292, y1: origin, y2: origin }));
    if (bottom > 0) {
      for (const x of [98, 230]) {
        svg.append(element('rect', { class: 'diagram-leg', x, y: origin - bottom, width: 12, height: bottom }));
      }
    }
  }
  for (const side of ['Left', 'Right']) {
    svg.append(polygon(sideProfile(width, top, bottom, thickness, heights, joints, side,
      !showTop && floorSides[side.toLowerCase()]), 'side'));
  }
  svg.append(polygon(panelProfile(width, bottom, thickness, heights.bottom, joints, 'bottom'), 'panel'));
  if (showTop) svg.append(polygon(panelProfile(width, top, thickness, heights.top, joints, 'top'), 'panel'));
}

function drawSide(svg, { height, depth, legHeight, legLayout, floorSides, front, back, canExtendBack }) {
  const floor = 108;
  const top = 14;
  const bodyBottom = legHeight > 0 ? Math.min(87, top + (floor - top) * (1 - legHeight / height)) : floor;
  const y = (level) => level < legHeight
    ? floor - level / legHeight * (floor - bodyBottom)
    : bodyBottom - (level - legHeight) / (height - legHeight) * (bodyBottom - top);
  const rect = (part, x, upper, width, lower) => element('rect', {
    class: 'diagram-' + part, x, y: upper, width, height: Math.max(0, lower - upper)
  });
  const label = (name, x) => {
    const text = element('text', { class: 'diagram-caption', x, y: 123, 'text-anchor': 'middle' });
    text.textContent = name;
    return text;
  };
  const clampedY = (value, fallback) => Number.isFinite(value)
    ? y(Math.max(0, Math.min(height, value))) : fallback;
  function drawFacing(part, x, bounds, extendedBounds, canExtend) {
    const upper = clampedY(bounds.top, top);
    const lower = clampedY(bounds.bottom, bodyBottom);
    const extendedLower = clampedY(extendedBounds.bottom, floor);
    const group = element('g', canExtend ? { ['data-' + part + '-toggle']: '' } : {});
    if (canExtend) {
      group.append(element('rect', { x: x - 8, y: top, width: 34, height: floor - top, fill: 'transparent' }));
      if (extendedLower > lower) group.append(rect(part + '-extension', x, lower, 11, extendedLower));
    }
    group.append(rect(part, x, upper, 11, lower));
    svg.append(group);
  }
  svg.replaceChildren(
    element('line', { class: 'diagram-floor', x1: 43, x2: 297, y1: floor, y2: floor }),
    label('Front', 69), label('Tył', 271)
  );
  const gap = front.bodyGap > 0 ? Math.max(2, Math.min(163, 184 * front.bodyGap / depth)) : 0;
  const sideLeft = 78 + gap;
  const sideWidth = 262 - sideLeft;
  const { bodyDepth, radius, insets } = legLayout;
  if (legHeight > 0 && radius > 0 && Number.isFinite(insets.front + insets.rear)) {
    const scale = sideWidth / bodyDepth;
    const legWidth = 2 * radius * scale;
    svg.append(rect('leg', sideLeft + insets.front * scale, bodyBottom, legWidth, floor),
      rect('leg', 262 - insets.rear * scale - legWidth, bodyBottom, legWidth, floor));
  }
  svg.append(rect('side', sideLeft, top, sideWidth, floorSides.right ? floor : bodyBottom));
  drawFacing('front', 67, frontBounds(height, legHeight, front),
    frontBounds(height, legHeight, { ...front, toFloor: true }), legHeight > 0);
  if (back.type === 'inset') {
    svg.append(rect('back', 250, top + 8, 8, bodyBottom - 8));
  } else if (back.type === 'overlay') {
    drawFacing('back', 262, overlayBackBounds(height, legHeight, back),
      overlayBackBounds(height, legHeight, { ...back, toFloor: true }), canExtendBack);
  }
}

// Render actual leaf rectangles (including negative margins and empty cells).
function drawFronts(svg, { width, height, legHeight, front }) {
  svg.replaceChildren();
  const layout = Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0
    ? frontLayout({ dimensions: { width, height }, legHeight, front }) : null;
  if (!layout) {
    const message = element('text', { class: 'diagram-caption', x: 170, y: 113, 'text-anchor': 'middle' });
    message.textContent = 'Nieprawidłowe wymiary lub podział frontów';
    svg.append(message);
    return;
  }
  const panels = [];
  function collect(division) {
    for (const cell of division.cells) {
      if (!cell) continue;
      if (cell.type === 'frontDivision') collect(cell);
      else panels.push(cell);
    }
  }
  collect(layout);
  let left = -width / 2, right = width / 2, bottom = 0, top = height;
  for (const panel of panels) {
    left = Math.min(left, panel.x - panel.width / 2);
    right = Math.max(right, panel.x + panel.width / 2);
    bottom = Math.min(bottom, panel.y - panel.height / 2);
    top = Math.max(top, panel.y + panel.height / 2);
  }
  const scale = Math.min(308 / (right - left), 194 / (top - bottom));
  const x = value => 170 + (value - (left + right) / 2) * scale;
  const y = value => 113 - (value - (bottom + top) / 2) * scale;
  svg.append(element('rect', {
    class: 'diagram-front-body', x: x(-width / 2), y: y(height),
    width: width * scale, height: (height - legHeight) * scale
  }));
  for (const panel of panels) {
    svg.append(element('rect', {
      class: 'diagram-front diagram-front-leaf', x: x(panel.x - panel.width / 2),
      y: y(panel.y + panel.height / 2), width: panel.width * scale, height: panel.height * scale
    }));
  }
}

export function setupCabinetDiagrams({ layout, fronts, legs, side }, onJoint) {
  const shapes = element('g', { 'aria-hidden': 'true' });
  layout.append(shapes);
  const controls = cornerNames.map((name, index) => {
    const x = index % 2 === 0 ? 59 : 281;
    const y = index < 2 ? 26 : 198;
    const control = element('g', { class: 'diagram-control', role: 'button', tabindex: 0, 'data-corner': name });
    const label = element('title', {});
    control.append(label,
      element('rect', { x: index % 2 === 0 ? 46 : 253, y: y - 15, width: 41, height: 30, fill: 'transparent' }),
      element('circle', { cx: x, cy: y, r: 10 }));
    control.addEventListener('click', () => onJoint(name));
    control.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onJoint(name);
      }
    });
    layout.append(control);
    return { control, label };
  });

  return ({ joints, floorSides, legHeight, legLayout, verticalFrontRails, width, height, depth, front, back, canExtendBack }) => {
    const heights = {
      top: verticalFrontRails.top ? 28 : thickness,
      bottom: verticalFrontRails.bottom ? 28 : thickness
    };
    draw(shapes, { joints, heights, floorSides }, { top: 198, bottom: 30, origin: 224, showTop: true });
    cornerNames.forEach((name, index) => {
      const current = joints[name];
      const next = jointTypes[(jointTypes.indexOf(current) + 1) % jointTypes.length];
      const label = locations[index] + '. ' + jointLabels[current] + '. Przełącz na: ' + jointLabels[next] + '.';
      controls[index].control.setAttribute('aria-label', label);
      controls[index].label.textContent = label;
    });
    draw(legs, { joints, heights: { top: 0, bottom: heights.bottom }, floorSides },
      { top: 83, bottom: legHeight > 0 ? 39 : 0, origin: 108, showTop: false });
    drawFronts(fronts, { width, height, legHeight, front });
    drawSide(side, { height, depth, legHeight, legLayout, floorSides, front, back, canExtendBack });
  };
}
