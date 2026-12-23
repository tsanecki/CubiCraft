import { cabinetIssue, cabinetLegLayout, defaultCabinet, jointTypes, marginEdges, railEnds } from './project-data.mjs';
import { setupCabinetFront } from './cabinet-front-dialog.js';
import { setupCabinetDiagrams } from './cabinet-diagram.js';
import { setupCabinetInterior } from './cabinet-interior-dialog.js';

const capital = (name) => name[0].toUpperCase() + name.slice(1);

export function setupCabinetDialog(dialog, editEquipment) {
  const form = dialog.querySelector('form');
  const errorMessage = dialog.querySelector('#cabinetError');
  const title = dialog.querySelector('#cabinetModalTitle');
  const submitButton = form.querySelector('button[type="submit"]');
  const sidePreview = dialog.querySelector('#cabinetSidePreview');
  const tabs = Array.from(dialog.querySelectorAll('[role="tab"]'));
  const field = (name) => form.elements.namedItem(name);
  const number = (name) => field(name).valueAsNumber;
  const value = (name) => field(name).value;
  let onSave;
  let original;
  let initialLegInsets;
  let draftJoints;
  const frontEditor = setupCabinetFront(dialog);
  const interiorEditor = setupCabinetInterior(dialog, { readCabinet, showIssue, editEquipment });

  const redraw = setupCabinetDiagrams({
    layout: dialog.querySelector('#cabinetLayoutPreview'),
    legs: dialog.querySelector('#cabinetLegsPreview'),
    side: sidePreview
  }, (name) => {
    draftJoints[name] = jointTypes[(jointTypes.indexOf(draftJoints[name]) + 1) % jointTypes.length];
    errorMessage.hidden = true;
    updateFields();
  });

  sidePreview.addEventListener('click', (event) => {
    if (event.target.closest('[data-front-toggle]')) field('floorFront').click();
    if (event.target.closest('[data-back-toggle]')) field('floorBack').click();
  });

  function selectSection(section, focus = false) {
    for (const tab of tabs) {
      const active = tab.dataset.section === section;
      tab.setAttribute('aria-selected', active);
      tab.tabIndex = active ? 0 : -1;
      dialog.querySelector('#' + tab.getAttribute('aria-controls')).hidden = !active;
      if (active && focus) tab.focus();
    }
  }

  function showIssue(issue) {
    errorMessage.hidden = !issue;
    if (!issue) return;
    if (issue.section) selectSection(issue.section, true);
    errorMessage.textContent = issue.message;
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectSection(tab.dataset.section, true));
    tab.addEventListener('keydown', (event) => {
      const keys = { ArrowUp: (index + tabs.length - 1) % tabs.length, ArrowDown: (index + 1) % tabs.length,
        Home: 0, End: tabs.length - 1 };
      if (!Object.hasOwn(keys, event.key)) return;
      event.preventDefault();
      selectSection(tabs[keys[event.key]].dataset.section, true);
    });
  });

  function showFields(container, show) {
    container.hidden = !show;
    for (const control of container.querySelectorAll('input, select')) control.disabled = !show;
  }

  function floorSides() {
    const enabled = (name) => !field(name).disabled && field(name).checked;
    return { left: enabled('floorLeft'), right: enabled('floorRight') };
  }

  function updateFields() {
    const withLegs = value('legs') === 'with';
    showFields(dialog.querySelector('#legHeightField'), withLegs);
    showFields(dialog.querySelector('#legInsetsFields'), withLegs);
    showFields(dialog.querySelector('#backThicknessField'), value('back') !== 'none');
    showFields(dialog.querySelector('#backMargins'), value('back') === 'overlay');
    for (const end of ['top', 'bottom']) {
      showFields(dialog.querySelector('[data-rails="' + end + '"]'), value(end) === 'rail');
    }
    for (const side of ['Left', 'Right']) {
      field('floor' + side).disabled = !withLegs || draftJoints['bottom' + side] !== 'side';
    }
    const canExtendBack = withLegs && value('back') === 'overlay';
    field('floorFront').disabled = !withLegs;
    field('floorBack').disabled = !canExtendBack;
    const height = Math.max(1, number('height') || 1);
    const depth = Math.max(1, number('depth') || 1);
    const legHeight = withLegs ? Math.min(height - 0.01, Math.max(0, number('legHeight') || 0)) : 0;
    const front = frontPanel();
    const back = backPanel();
    const legLayout = cabinetLegLayout({
      dimensions: { width: number('width'), height, depth },
      boardThickness: cm('boardThickness', original.boardThickness),
      front, back, legHeight, legInsets: readLegInsets()
    });
    redraw({
      joints: draftJoints,
      floorSides: floorSides(),
      legHeight,
      height,
      depth, front, back, legLayout,
      canExtendBack,
      verticalFrontRails: {
        top: value('top') === 'rail' && value('topFrontOrientation') === 'vertical',
        bottom: value('bottom') === 'rail' && value('bottomFrontOrientation') === 'vertical'
      }
    });
  }

  function cm(name, stored) {
    const millimeters = number(name);
    return stored !== undefined && millimeters === stored * 10 ? stored : millimeters / 10;
  }

  function readMargins(prefix, previous) {
    return Object.fromEntries(marginEdges.map((edge) => [edge, cm(prefix + capital(edge), previous?.[edge])]));
  }

  function panel(name) {
    if (value(name) === 'full') return { type: 'full' };
    return {
      type: 'rail',
      ...Object.fromEntries(railEnds.map((end) => [end, {
        orientation: value(name + capital(end) + 'Orientation'),
        width: number(name + capital(end) + 'Width')
      }]))
    };
  }

  function backPanel() {
    const type = value('back');
    if (type === 'none') return { type };
    const back = { type, thickness: cm('backThickness', original.back.thickness) };
    if (type === 'overlay') {
      back.margins = readMargins('backMargin', original.back.margins);
      back.toFloor = !field('floorBack').disabled && field('floorBack').checked;
    }
    return back;
  }

  function frontPanel() {
    return {
      thickness: cm('frontThickness', original.front.thickness),
      bodyGap: cm('frontBodyGap', original.front.bodyGap),
      division: frontEditor.read(),
      toFloor: !field('floorFront').disabled && field('floorFront').checked
    };
  }

  function readLegInsets() {
    if (value('legs') !== 'with') return original.legInsets;
    const front = cm('legInsetFront', initialLegInsets.front);
    const rear = cm('legInsetRear', initialLegInsets.rear);
    if (original.legHeight > 0 && !original.legInsets
      && front === initialLegInsets.front && rear === initialLegInsets.rear) return undefined;
    return { front, rear };
  }

  function readCabinet() {
    const legInsets = readLegInsets();
    return {
      type: 'cabinet',
      dimensions: { width: number('width'), height: number('height'), depth: number('depth') },
      boardThickness: cm('boardThickness', original.boardThickness),
      legHeight: value('legs') === 'with' ? number('legHeight') : 0,
      ...(legInsets && { legInsets }),
      floorSides: floorSides(),
      joints: { ...draftJoints },
      front: frontPanel(),
      top: panel('top'),
      bottom: panel('bottom'),
      back: backPanel(),
      interior: interiorEditor.read(),
      hiddenParts: original.hiddenParts,
      position: { ...original.position },
      rotation: { ...original.rotation },
      edgeBanding: { ...original.edgeBanding }
    };
  }

  form.addEventListener('input', () => {
    errorMessage.hidden = true;
    updateFields();
  });
  form.addEventListener('change', updateFields);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!dialog.open || dialog.inert) return;
    const invalid = Array.from(form.elements).find((element) => element.willValidate && !element.validity.valid);
    if (invalid) {
      selectSection(invalid.closest('[role="tabpanel"]').id.replace('cabinet-section-', ''));
      invalid.reportValidity();
      return;
    }
    const data = readCabinet();
    const issue = cabinetIssue(data);
    if (issue) {
      showIssue(issue);
      return;
    }
    const error = onSave(data);
    if (error) {
      showIssue({ message: error });
    } else {
      dialog.close();
    }
  });

  for (const id of ['closeCabinetModal', 'cancelCabinetModal']) {
    dialog.querySelector('#' + id).addEventListener('click', () => dialog.close());
  }

  function writeMargins(prefix, margins) {
    if (!margins) return;
    for (const edge of marginEdges) field(prefix + capital(edge)).value = margins[edge] * 10;
  }

  return (save, data, section = 'dimensions', frontId) => {
    onSave = save;
    original = data ?? defaultCabinet();
    initialLegInsets = cabinetLegLayout(original).insets;
    draftJoints = { ...original.joints };
    form.reset();
    interiorEditor.load(original.interior);
    frontEditor.load(original.front);
    title.textContent = data ? 'Edytuj szafkę' : 'Nowa szafka';
    submitButton.textContent = data ? 'Zapisz zmiany' : 'Wstaw szafkę';
    for (const [name, dimension] of Object.entries(original.dimensions)) field(name).value = dimension;
    field('boardThickness').value = original.boardThickness * 10;
    field('frontThickness').value = original.front.thickness * 10;
    field('frontBodyGap').value = original.front.bodyGap * 10;
    field('back').value = original.back.type;
    if (original.back.type !== 'none') field('backThickness').value = original.back.thickness * 10;
    writeMargins('backMargin', original.back.margins);
    field('legs').value = original.legHeight > 0 ? 'with' : 'none';
    if (original.legHeight > 0) field('legHeight').value = original.legHeight;
    field('legInsetFront').value = initialLegInsets.front * 10;
    field('legInsetRear').value = initialLegInsets.rear * 10;
    field('floorLeft').checked = original.floorSides.left;
    field('floorRight').checked = original.floorSides.right;
    field('floorFront').checked = original.front.toFloor;
    field('floorBack').checked = original.back.toFloor === true;
    for (const name of ['top', 'bottom']) {
      field(name).value = original[name].type;
      if (original[name].type !== 'rail') continue;
      for (const end of railEnds) {
        field(name + capital(end) + 'Orientation').value = original[name][end].orientation;
        field(name + capital(end) + 'Width').value = original[name][end].width;
      }
    }
    selectSection(section);
    updateFields();
    errorMessage.hidden = true;
    dialog.showModal();
    if (section === 'front' && frontId) frontEditor.focus(frontId);
  };
}
