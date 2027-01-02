import { displayLength, lengthNumber, readLength } from './display-units.js';
import { cabinetCrownMembers, cabinetIssue, cabinetLegLayout, cabinetMeasures, cabinetPostPosition, defaultCabinet, frontOpening, groovedBackLayout, jointTypes, marginEdges, railEnds } from './project-data.mjs';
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
  const number = name => readLength(field(name));
  const value = (name) => field(name).value;
  let onSave;
  let original;
  let initialLegInsets;
  let draftJoints;
  const frontEditor = setupCabinetFront(dialog);
  const interiorEditor = setupCabinetInterior(dialog, { readCabinet, showIssue, editEquipment });

  const redraw = setupCabinetDiagrams({
    layout: dialog.querySelector('#cabinetLayoutPreview'),
    fronts: dialog.querySelector('#cabinetFrontPreview'),
    legs: dialog.querySelector('#cabinetLegsPreview'),
    backPreview: dialog.querySelector('#cabinetBackPreview'),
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
    showFields(dialog.querySelector('#cabinetPostFields'), field('postEnabled').checked);
    const autoPost = field('postEnabled').checked && value('postPosition') === 'auto';
    field('postOffset').disabled = !field('postEnabled').checked || autoPost;
    field('postOffset').closest('label').hidden = autoPost;
    const withLegs = value('legs') === 'with';
    showFields(dialog.querySelector('#legHeightField'), withLegs);
    showFields(dialog.querySelector('#legInsetsFields'), withLegs);
    showFields(dialog.querySelector('#backThicknessField'), value('back') !== 'none');
    showFields(dialog.querySelector('#backMargins'), value('back') === 'overlay');
    const groovedBack = value('back') === 'grooved';
    showFields(dialog.querySelector('#backGrooveDepthField'), groovedBack);
    showFields(dialog.querySelector('#backGrooveEdges'), groovedBack);
    for (const end of ['top', 'bottom']) {
      field('backRebate' + capital(end)).disabled = !groovedBack || field('backOverlay' + capital(end)).checked;
    }
    const insetFront = value('frontMounting') === 'inset';
    showFields(dialog.querySelector('#frontInsetFields'), insetFront);
    for (const end of ['top', 'bottom']) {
      const withRails = value(end) === 'rail';
      showFields(dialog.querySelector('[data-rails="' + end + '"]'), withRails);
      for (const rail of railEnds) {
        const prefix = end + capital(rail);
        const disabled = !withRails || !field(prefix + 'Enabled').checked;
        field(prefix + 'Width').disabled = disabled;
        field(prefix + 'Orientation').disabled = disabled;
      }
    }
    for (const side of ['Left', 'Right']) {
      field('floor' + side).disabled = !withLegs || draftJoints['bottom' + side] !== 'side';
    }
    const canExtendBack = withLegs && value('back') === 'overlay';
    field('floorFront').disabled = !withLegs || (insetFront && !field('frontOverlayBottom').checked);
    field('floorBack').disabled = !canExtendBack;
    const height = Math.max(1, number('height') || 1);
    const depth = Math.max(1, number('depth') || 1);
    const legHeight = withLegs ? Math.min(height - 0.01, Math.max(0, number('legHeight') || 0)) : 0;
    const cabinet = {
      dimensions: { width: number('width'), height, depth },
      boardThickness: number('boardThickness'),
      top: panel('top'), bottom: panel('bottom'),
      front: frontPanel(), back: backPanel(), legHeight, legInsets: readLegInsets(),
      bodyBoards: readBodyBoards(), frontBoards: frontEditor.readBoards(), post: readPost()
    };
    const measures = cabinetMeasures(cabinet);
    if (groovedBack) {
      const { defaultDepth } = groovedBackLayout(cabinet, measures,
        cabinetCrownMembers(cabinet, 'top', measures), cabinetCrownMembers(cabinet, 'bottom', measures));
      for (const edge of marginEdges) {
        field('backRebate' + capital(edge)).placeholder = Number.isFinite(defaultDepth) ? lengthNumber(defaultDepth) : '';
      }
    }
    frontEditor.setBounds(frontOpening(cabinet));
    const postStatus = dialog.querySelector('#cabinetPostStatus');
    postStatus.hidden = !autoPost;
    if (autoPost) {
      const position = cabinetPostPosition(cabinet, measures);
      postStatus.textContent = position?.resolved
        ? 'Pozycja ustalona automatycznie: ' + displayLength(position.offset) + ' od lewego boku (w aktualnej jednostce).'
        : 'Nie można ustalić pozycji automatycznie na podstawie funkcji frontów. Słupek ustawiono na środku szafki.';
    }
    redraw({
      cabinet, measures,
      joints: draftJoints,
      floorSides: floorSides(),
      legLayout: cabinetLegLayout(cabinet, measures),
      canExtendFront: !field('floorFront').disabled,
      canExtendBack
    });
    interiorEditor.refresh();
  }

  function readMargins(prefix) {
    return Object.fromEntries(marginEdges.map(edge => [edge, number(prefix + capital(edge))]));
  }

  function panel(name) {
    if (value(name) === 'full') return { type: 'full' };
    return {
      type: 'rail',
      ...Object.fromEntries(railEnds.map(end => {
        const prefix = name + capital(end);
        const enabled = field(prefix + 'Enabled').checked;
        const width = number(prefix + 'Width');
        return [end, {
          orientation: value(prefix + 'Orientation'),
          width: enabled || (width >= 0.1 && width <= 2000) ? width : original[name][end]?.width ?? 10,
          ...(!enabled && { enabled: false })
        }];
      }))
    };
  }

  function backPanel() {
    const type = value('back');
    if (type === 'none') return { type };
    const back = { type, thickness: number('backThickness') };
    if (type === 'grooved') {
      back.grooveDepth = number('backGrooveDepth');
      const overlayCrowns = ['top', 'bottom'].filter(end => field('backOverlay' + capital(end)).checked);
      if (overlayCrowns.length) back.overlayCrowns = overlayCrowns;
      const rebateDepths = Object.fromEntries(marginEdges.flatMap(edge => {
        const name = 'backRebate' + capital(edge);
        if (value(name) === '') return [];
        const depth = number(name);
        if (overlayCrowns.includes(edge) && !(depth >= 0 && depth <= 2000)) {
          const previous = original.back.rebateDepths?.[edge];
          return previous === undefined ? [] : [[edge, previous]];
        }
        return [[edge, depth]];
      }));
      const margins = readMargins('groovedBackMargin');
      if (Object.keys(rebateDepths).length) back.rebateDepths = rebateDepths;
      if (Object.values(margins).some(margin => margin !== 0)) back.margins = margins;
    }
    if (type === 'overlay') {
      back.margins = readMargins('backMargin');
      back.toFloor = !field('floorBack').disabled && field('floorBack').checked;
    }
    return back;
  }

  function frontPanel() {
    const inset = value('frontMounting') === 'inset' ? {
      overlayTop: field('frontOverlayTop').checked,
      overlayBottom: field('frontOverlayBottom').checked
    } : undefined;
    return {
      thickness: number('frontThickness'),
      bodyGap: number('frontBodyGap'),
      division: frontEditor.read(),
      toFloor: !field('floorFront').disabled && field('floorFront').checked,
      ...(inset && { inset })
    };
  }

  function readLegInsets() {
    if (value('legs') !== 'with') return original.legInsets;
    const front = number('legInsetFront');
    const rear = number('legInsetRear');
    if (original.legHeight > 0 && !original.legInsets
      && front === initialLegInsets.front && rear === initialLegInsets.rear) return undefined;
    return { front, rear };
  }

  function readPost() {
    return field('postEnabled').checked ? {
      offset: value('postPosition') === 'auto' ? 'auto' : number('postOffset'), depth: number('postDepth'), setback: number('postSetback')
    } : undefined;
  }

  function readBodyBoards() {
    if (!original.bodyBoards || field('postEnabled').checked) return original.bodyBoards;
    const { ['body/post']: removedPost, ...boards } = original.bodyBoards;
    return Object.keys(boards).length ? boards : undefined;
  }

  function readCabinet() {
    const legInsets = readLegInsets();
    const frontBoards = frontEditor.readBoards();
    const post = readPost();
    const bodyBoards = readBodyBoards();
    return {
      type: 'cabinet',
      dimensions: { width: number('width'), height: number('height'), depth: number('depth') },
      boardThickness: number('boardThickness'),
      legHeight: value('legs') === 'with' ? number('legHeight') : 0,
      ...(legInsets && { legInsets }),
      ...(bodyBoards && { bodyBoards }),
      ...(post && { post }),
      ...(frontBoards && { frontBoards }),
      ...(original.rotatedGrain && { rotatedGrain: original.rotatedGrain }),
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
  document.addEventListener('cubi-length-unit', () => {
    if (dialog.open) updateFields();
  });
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
    for (const edge of marginEdges) field(prefix + capital(edge)).value = displayLength(margins[edge]);
  }

  return (save, data, section = 'dimensions', frontId) => {
    onSave = save;
    original = data ?? defaultCabinet();
    initialLegInsets = cabinetLegLayout(original).insets;
    draftJoints = { ...original.joints };
    form.reset();
    interiorEditor.load(original.interior);
    frontEditor.load(original.front, original.frontBoards);
    title.textContent = data ? 'Edytuj szafkę' : 'Nowa szafka';
    submitButton.textContent = data ? 'Zapisz zmiany' : 'Wstaw szafkę';
    for (const [name, dimension] of Object.entries(original.dimensions)) field(name).value = displayLength(dimension);
    field('boardThickness').value = displayLength(original.boardThickness);
    field('postEnabled').checked = Boolean(original.post);
    const defaultOffset = Math.max(0, (cabinetMeasures(original).innerWidth - original.boardThickness) / 2);
    field('postPosition').value = original.post?.offset === 'auto' ? 'auto' : 'manual';
    field('postOffset').value = displayLength(cabinetPostPosition(original)?.offset ?? defaultOffset);
    field('postDepth').value = displayLength(original.post?.depth ?? 10);
    field('postSetback').value = displayLength(original.post?.setback ?? 0);
    field('frontThickness').value = displayLength(original.front.thickness);
    field('frontBodyGap').value = displayLength(original.front.bodyGap);
    field('frontMounting').value = original.front.inset ? 'inset' : 'overlay';
    field('frontOverlayTop').checked = original.front.inset?.overlayTop ?? false;
    field('frontOverlayBottom').checked = original.front.inset?.overlayBottom ?? false;
    field('back').value = original.back.type;
    if (original.back.type !== 'none') field('backThickness').value = displayLength(original.back.thickness);
    field('backGrooveDepth').value = displayLength(original.back.grooveDepth ?? 1);
    if (original.back.type === 'overlay') writeMargins('backMargin', original.back.margins);
    if (original.back.type === 'grooved') {
      writeMargins('groovedBackMargin', original.back.margins);
      for (const end of original.back.overlayCrowns ?? []) field('backOverlay' + capital(end)).checked = true;
      for (const edge of marginEdges) {
        const depth = original.back.rebateDepths?.[edge];
        if (depth !== undefined) field('backRebate' + capital(edge)).value = displayLength(depth);
      }
    }
    field('legs').value = original.legHeight > 0 ? 'with' : 'none';
    if (original.legHeight > 0) field('legHeight').value = displayLength(original.legHeight);
    field('legInsetFront').value = displayLength(initialLegInsets.front);
    field('legInsetRear').value = displayLength(initialLegInsets.rear);
    field('floorLeft').checked = original.floorSides.left;
    field('floorRight').checked = original.floorSides.right;
    field('floorFront').checked = original.front.toFloor;
    field('floorBack').checked = original.back.toFloor === true;
    for (const name of ['top', 'bottom']) {
      field(name).value = original[name].type;
      if (original[name].type !== 'rail') continue;
      for (const end of railEnds) {
        const prefix = name + capital(end);
        const rail = original[name][end];
        field(prefix + 'Enabled').checked = rail.enabled !== false;
        field(prefix + 'Orientation').value = rail.orientation;
        field(prefix + 'Width').value = displayLength(rail.width);
      }
    }
    selectSection(section);
    updateFields();
    errorMessage.hidden = true;
    dialog.showModal();
    if (section === 'front' && frontId) frontEditor.focus(frontId);
  };
}
