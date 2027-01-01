import { displayLength, formatLength, formatSize, lengthNumber, readLength, syncLengthFields } from './display-units.js';
import { tandemSpec, tandemFits, tandemCutSizes, tandemLift, tandemTopGap } from './tandem.mjs';

export function showTandemDialog(item, bounds, describeSpace, onSave) {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal cabinet-modal';
  dialog.dataset.divisionEditor = '';
  dialog.setAttribute('aria-label', 'Szuflada Blum TANDEM');
  dialog.innerHTML = `<div class="modal-header"><h2>Szuflada Blum TANDEM</h2>
    <button type="button" class="close-button" data-cancel aria-label="Zamknij">×</button></div>
    <p class="modal-intro" data-space></p>
    <form><fieldset><legend>Parametry skrzynki</legend><div class="cabinet-fields">
      <label>Grubość płyty <span data-length-unit>mm</span><select name="thickness" required autofocus></select></label>
      <label>Wysokość skrzynki <span data-length-unit>mm</span><input name="height" data-length="mm" type="number" step="any" required></label>
      <label class="cabinet-wide">Długość nominalna prowadnicy <select name="length" required></select></label>
      <label class="cabinet-wide"><input name="frontWall" type="checkbox" checked> Przednia ścianka skrzynki</label>
    </div></fieldset><p class="modal-intro" data-info></p><p class="form-error" data-error role="alert" hidden></p>
    <div class="modal-actions"><button type="button" class="outline-button" data-cancel>Anuluj</button>
      <button type="submit" class="primary-button">Zatwierdź szufladę</button></div></form>`;
  syncLengthFields(dialog);
  const form=dialog.querySelector('form');
  const field=name=>form.elements.namedItem(name);
  const thickness=field('thickness'), height=field('height'), length=field('length');
  const info=dialog.querySelector('[data-info]'), error=dialog.querySelector('[data-error]');
  const submit=form.querySelector('[type=submit]');
  dialog.querySelector('[data-space]').textContent=describeSpace(bounds);
  thickness.replaceChildren(...Array.from({length:9},(_,i)=>new Option(lengthNumber(i+11,'mm'),i+11)));
  thickness.value=String(item?.thickness ?? 18);
  const frontWall=field('frontWall');
  frontWall.checked=item?.frontWall ?? true;
  function read(){return {type:'tandem',thickness:Number(thickness.value),height:readLength(height,'mm'),nominalLength:Number(length.value),
    ...(!frontWall.checked && {frontWall:false})};}
  function updateInfo(){
    const value=read(), spec=tandemSpec(bounds,value.thickness,frontWall.checked), cut=tandemCutSizes(bounds,value);
    submit.disabled=!cut;
    error.hidden=!!cut;
    error.textContent=cut?'':!frontWall.checked && value.thickness<15?'Mocowanie frontu na mimośrody wymaga płyty o grubości co najmniej 15 mm.':spec?`Wysokość musi wynosić ${lengthNumber(spec.minHeight,'mm')}–${formatLength(spec.maxHeight,'mm')}.`:'Brak pasującej prowadnicy lub miejsca na skrzynkę.';
    info.textContent=spec?`${spec.model} BLUMOTION · 30 kg. Przestrzeń pod bokami: ${formatLength(tandemLift,'mm')}; luz nad skrzynką: ${formatLength(tandemTopGap,'mm')}. Maks. wysokość: ${formatLength(spec.maxHeight,'mm')}.`:'';
    if(cut) info.textContent+=` Boki: ${formatSize([cut.length,cut.sideHeight],'mm')} (2 szt.); dno: ${formatSize([cut.bottomWidth,cut.bottomLength],'mm')}; ${frontWall.checked?'przód i tył':'tył'}: ${formatSize([cut.innerWidth,cut.wallHeight],'mm')} (${frontWall.checked?2:1} szt.).${frontWall.checked?'':' Boki mocowane do frontu na mimośrody.'}`;
  }
  function updateOptions(preferredLength, initialHeight){
    const spec=tandemSpec(bounds,Number(thickness.value),frontWall.checked);
    length.replaceChildren(...(spec?.lengths??[]).map(n=>new Option(formatLength(n,'mm'),n)));
    if(spec?.lengths.includes(Number(preferredLength))) length.value=String(preferredLength);
    else if(spec) length.value=String(spec.lengths.at(-1));
    height.disabled=!spec; length.disabled=!spec;
    if(spec){height.min=displayLength(spec.minHeight,'mm');height.max=displayLength(spec.maxHeight,'mm');
      if(initialHeight!==undefined) height.value=displayLength(initialHeight,'mm');
      else if(!Number.isFinite(height.valueAsNumber)) height.value=displayLength(Math.min(150,spec.maxHeight),'mm');
    }
    updateInfo();
  }
  updateOptions(item?.nominalLength,item?.height);
  thickness.addEventListener('change',()=>updateOptions(length.value));
  frontWall.addEventListener('change',()=>updateOptions(length.value));
  height.addEventListener('input',updateInfo);
  length.addEventListener('change',updateInfo);
  form.addEventListener('submit',event=>{event.preventDefault();if(dialog.inert)return;const value=read();if(!tandemFits(bounds,value)){updateInfo();return;}dialog.close();onSave(value);});
  for(const button of dialog.querySelectorAll('[data-cancel]')) button.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  document.body.append(dialog);dialog.showModal();
}
