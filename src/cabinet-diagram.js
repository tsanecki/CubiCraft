import { cabinetCrownMembers, cabinetPostBounds, cornerNames, jointTypes, frontBounds, frontLayout, groovedBackLayout, overlayBackBounds } from './project-data.mjs';
import { customFrontProfile, fluteArchTop } from './custom-fronts.mjs';
import { milledRecesses } from './milled-fronts.mjs';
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
  if (heights.bottom) svg.append(polygon(panelProfile(width, bottom, thickness, heights.bottom, joints, 'bottom'), 'panel'));
  if (showTop && heights.top) svg.append(polygon(panelProfile(width, top, thickness, heights.top, joints, 'top'), 'panel'));
}

function drawSide(svg, { cabinet, measures, legLayout, floorSides, canExtendFront, canExtendBack }) {
  const { dimensions: { height, depth }, legHeight, front, back } = cabinet;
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
  function drawFacing(part, x, bounds, extendedBounds, canExtend, facingWidth = 11) {
    const upper = clampedY(bounds.top, top);
    const lower = clampedY(bounds.bottom, bodyBottom);
    const extendedLower = clampedY(extendedBounds.bottom, floor);
    const group = element('g', canExtend ? { ['data-' + part + '-toggle']: '' } : {});
    if (canExtend) {
      group.append(element('rect', { x: x - 8, y: top, width: 34, height: floor - top, fill: 'transparent' }));
      if (extendedLower > lower) group.append(rect(part + '-extension', x, lower, facingWidth, extendedLower));
    }
    group.append(rect(part, x, upper, facingWidth, lower));
    svg.append(group);
  }
  svg.replaceChildren(
    element('line', { class: 'diagram-floor', x1: 43, x2: 297, y1: floor, y2: floor }),
    label('Front', 69), label('Tył', 271)
  );
  const gap = front.bodyGap > 0 ? Math.max(2, Math.min(163, 184 * front.bodyGap / depth)) : 0;
  const sideLeft = front.inset ? 67 : 78 + gap;
  const sideWidth = 262 - sideLeft;
  const scale = sideWidth / measures.bodyDepth;
  const x = z => 262 - (z - measures.rear) * scale;
  const { radius, frontZ, rearZ } = legLayout;
  if (legHeight > 0 && radius > 0 && Number.isFinite(frontZ + rearZ)) {
    svg.append(rect('leg', x(frontZ + radius), bodyBottom, 2 * radius * scale, floor),
      rect('leg', x(rearZ + radius), bodyBottom, 2 * radius * scale, floor));
  }
  svg.append(rect('side', sideLeft, top, sideWidth, floorSides.right ? floor : bodyBottom));
  const grooved = back.type === 'grooved';
  const uppers = cabinetCrownMembers(cabinet, 'top', measures);
  const lowers = cabinetCrownMembers(cabinet, 'bottom', measures);
  const validScale = Number.isFinite(scale) && scale > 0;
  if ((front.inset || grooved || cabinet.top.type === 'rail' || cabinet.bottom.type === 'rail') && validScale) {
    for (const [end, members] of [['top', uppers], ['bottom', lowers]]) {
      for (const member of members) {
        const upper = end === 'top' ? height : legHeight + member.height;
        const lower = end === 'top' ? height - member.height : legHeight;
        svg.append(rect('panel', x(member.front), clampedY(upper, top),
          (member.front - member.rear) * scale, clampedY(lower, bodyBottom)));
      }
    }
  }
  const facingWidth = front.inset && Number.isFinite(scale) && scale > 0
    ? Math.max(1, Math.min(sideWidth, front.thickness * scale)) : 11;
  drawFacing('front', 67, frontBounds(cabinet),
    frontBounds({ ...cabinet, front: { ...front, toFloor: true } }), canExtendFront, facingWidth);
  if (back.type === 'inset') {
    svg.append(rect('back', 250, top + 8, 8, bodyBottom - 8));
  } else if (back.type === 'overlay') {
    drawFacing('back', 262, overlayBackBounds(height, legHeight, back),
      overlayBackBounds(height, legHeight, { ...back, toFloor: true }), canExtendBack);
  } else if (grooved && validScale) {
    const { cut, panel } = groovedBackLayout(cabinet, measures, uppers, lowers);
    if (!Object.values(panel).every(Number.isFinite) || panel.end > measures.frontZ) return;
    const facingWidth = Math.max(1, (panel.end - panel.start) * scale);
    const left = x(panel.start) - facingWidth;
    svg.append(
      rect('back-groove', left, clampedY(cut.top, top), facingWidth, clampedY(cut.bottom, bodyBottom)),
      rect('back', left, clampedY(panel.top, top), facingWidth, clampedY(panel.bottom, bodyBottom))
    );
  }
}

// Render actual leaf rectangles (including negative margins and empty cells).
function drawFronts(svg, cabinet) {
  const { dimensions: { width, height }, legHeight } = cabinet;
  svg.replaceChildren();
  const layout = Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0
    ? frontLayout(cabinet) : null;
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
    if (panel.type === 'customFront') {
      const profile = customFrontProfile(panel.profile);
      if (profile.kind === 'alu') {
        const edge = profile.face;
        svg.append(element('rect', { x: x(panel.x-panel.width/2+edge), y: y(panel.y+panel.height/2-edge),
          width: (panel.width-2*edge)*scale, height: (panel.height-2*edge)*scale,
          fill: '#b4d3de', 'fill-opacity': '0.65', stroke: '#626970' }));
      } else if (profile.kind === 'milled') {
        for (const recess of milledRecesses(profile,panel.width,panel.height)) {
          for (const [contour,fill] of [[recess.outer,'#9b826b'],[recess.inner,'#b8a087']]) {
            const d = 'M '+contour.map(([px,py])=>`${x(panel.x-panel.width/2+px)} ${y(panel.y-panel.height/2+py)}`).join(' L ')+' Z';
            svg.append(element('path',{d,fill,stroke:'#887361','stroke-width':'.5'}));
          }
        }
      } else {
        const span = panel.width - 2*profile.border;
        const count = Math.max(1, Math.min(200, Math.round(span/profile.pitch)));
        for (let i=0; i<count; i++) {
          const localX = profile.border+(i+.5)*span/count;
          const px = x(panel.x-panel.width/2+localX);
          const top = fluteArchTop(profile, panel.width, panel.height, localX);
          svg.append(element('line', { x1: px, x2: px,
            y1: y(panel.y-panel.height/2+top), y2: y(panel.y-panel.height/2+profile.border),
            stroke: '#887361', 'stroke-width': '.6' }));
        }
      }
    }
  }
}

export function setupCabinetDiagrams({ layout, fronts, legs, side, backPreview }, onJoint) {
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

  return ({ cabinet, measures, joints, floorSides, legLayout, canExtendFront, canExtendBack }) => {
    const height = panel => {
      if (panel.type === 'full') return thickness;
      if (panel.front.enabled === false) return 0;
      return panel.front.orientation === 'vertical' ? 28 : thickness;
    };
    const heights = { top: height(cabinet.top), bottom: height(cabinet.bottom) };
    draw(shapes, { joints, heights, floorSides }, { top: 198, bottom: 30, origin: 224, showTop: true });
    const post = cabinetPostBounds(cabinet, measures);
    if (post) {
      // The layout diagram uses schematic sides; scale the post within their clear span.
      const span = width - 2 * thickness;
      const left = measures.innerX - measures.innerWidth / 2;
      shapes.append(element('rect', {
        class: 'diagram-panel',
        x: 170 - width / 2 + thickness + (post.left - left) / measures.innerWidth * span,
        y: 26 + heights.top,
        width: (post.right - post.left) / measures.innerWidth * span,
        height: 168 - heights.top - heights.bottom
      }));
    }
    cornerNames.forEach((name, index) => {
      const current = joints[name];
      const next = jointTypes[(jointTypes.indexOf(current) + 1) % jointTypes.length];
      const label = locations[index] + '. ' + jointLabels[current] + '. Przełącz na: ' + jointLabels[next] + '.';
      controls[index].control.setAttribute('aria-label', label);
      controls[index].label.textContent = label;
    });
    draw(legs, { joints, heights: { top: 0, bottom: heights.bottom }, floorSides },
      { top: 83, bottom: cabinet.legHeight > 0 ? 39 : 0, origin: 108, showTop: false });
    drawFronts(fronts, cabinet);
    drawSide(side, { cabinet, measures, legLayout, floorSides, canExtendFront, canExtendBack });
    drawSide(backPreview, { cabinet, measures, legLayout, floorSides });
  };
}
