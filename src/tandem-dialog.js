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
      <label>Grubość płyty <span>mm</span><select name="thickness" required autofocus></select></label>
      <label>Wysokość skrzynki <span>mm</span><input name="height" type="number" step="any" required></label>
      <label class="cabinet-wide">Długość nominalna prowadnicy <select name="length" required></select></label>
    </div></fieldset><p class="modal-intro" data-info></p><p class="form-error" data-error role="alert" hidden></p>
    <div class="modal-actions"><button type="button" class="outline-button" data-cancel>Anuluj</button>
      <button type="submit" class="primary-button">Zatwierdź szufladę</button></div></form>`;
  const form=dialog.querySelector('form');
  const field=name=>form.elements.namedItem(name);
  const thickness=field('thickness'), height=field('height'), length=field('length');
  const info=dialog.querySelector('[data-info]'), error=dialog.querySelector('[data-error]');
  const submit=form.querySelector('[type=submit]');
  const fmt=n=>new Intl.NumberFormat('pl-PL',{maximumFractionDigits:2}).format(n);
  dialog.querySelector('[data-space]').textContent=describeSpace(bounds);
  thickness.replaceChildren(...Array.from({length:9},(_,i)=>new Option(`${i+11} mm`,i+11)));
  thickness.value=String(item?.thickness ?? 18);
  function read(){return {type:'tandem',thickness:Number(thickness.value),height:height.valueAsNumber,nominalLength:Number(length.value)};}
  function updateInfo(){
    const value=read(), spec=tandemSpec(bounds,value.thickness), cut=tandemCutSizes(bounds,value);
    submit.disabled=!cut;
    error.hidden=!!cut;
    error.textContent=cut?'':spec?`Wysokość musi wynosić ${spec.minHeight}–${fmt(spec.maxHeight)} mm.`:'Brak pasującej prowadnicy lub miejsca na skrzynkę.';
    info.textContent=spec?`${spec.model} BLUMOTION · 30 kg. Przestrzeń pod bokami: ${fmt(tandemLift)} mm; luz nad skrzynką: ${tandemTopGap} mm. Maks. wysokość: ${fmt(spec.maxHeight)} mm.`:'';
    if(cut) info.textContent+=` Boki: ${fmt(cut.length)} × ${fmt(cut.sideHeight)} mm (2 szt.); dno: ${fmt(cut.bottomWidth)} × ${fmt(cut.bottomLength)} mm; przód i tył: ${fmt(cut.innerWidth)} × ${fmt(cut.wallHeight)} mm (2 szt.).`;
  }
  function updateOptions(preferredLength, initialHeight){
    const spec=tandemSpec(bounds,Number(thickness.value));
    length.replaceChildren(...(spec?.lengths??[]).map(n=>new Option(`${n} mm`,n)));
    if(spec?.lengths.includes(Number(preferredLength))) length.value=String(preferredLength);
    else if(spec) length.value=String(spec.lengths.at(-1));
    height.disabled=!spec; length.disabled=!spec;
    if(spec){height.min=String(spec.minHeight);height.max=String(spec.maxHeight);
      if(initialHeight!==undefined) height.value=String(initialHeight);
      else if(!Number.isFinite(height.valueAsNumber)) height.value=String(Math.min(150,spec.maxHeight));
    }
    updateInfo();
  }
  updateOptions(item?.nominalLength,item?.height);
  thickness.addEventListener('change',()=>updateOptions(length.value));
  height.addEventListener('input',updateInfo);
  length.addEventListener('change',updateInfo);
  form.addEventListener('submit',event=>{event.preventDefault();if(dialog.inert)return;const value=read();if(!tandemFits(bounds,value)){updateInfo();return;}dialog.close();onSave(value);});
  for(const button of dialog.querySelectorAll('[data-cancel]')) button.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  document.body.append(dialog);dialog.showModal();
}
