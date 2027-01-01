import { readDrawerLength, setDrawerLengthOptions } from './drawer-length-dialog.js';
import { displayLength, formatLength, formatSize, lengthNumber, readLength, syncLengthFields } from './display-units.js';
import { tandemSpec, tandemFits, tandemCutSizes, tandemLift, tandemTopGap, tandemTraySpec } from './tandem.mjs';
import { defaultTrayInnerFront } from './tray-inner-front.mjs';
import { defaultDrawerInnerFront, drawerInnerFrontOpening } from './drawer-inner-front.mjs';
import { moventoTraySpec, moventoCutSizes, moventoFits, moventoSpec, moventoLift, moventoTopGap } from './movento.mjs';

export function showTandemDialog(item, bounds, describeSpace, onSave, system = 'tandem') {
  const movento=system==='movento';
  const brand=movento?'MOVENTO':'TANDEM';
  const traySpec=movento?moventoTraySpec:tandemTraySpec;
  const cutSizes=movento?moventoCutSizes:tandemCutSizes;
  const fits=movento?moventoFits:tandemFits;
  const drawerSpec=(b,t,m,f,innerFront)=>{
    const opening=drawerInnerFrontOpening(b,innerFront);
    return opening?(movento?moventoSpec(opening,t,m,f):tandemSpec(opening,t,f)):null;
  };
  const dialog = document.createElement('dialog');
  dialog.className = 'modal cabinet-modal';
  dialog.dataset.divisionEditor = '';
  dialog.setAttribute('aria-label', 'Szuflada Blum '+brand);
  dialog.innerHTML = `<div class="modal-header"><h2>Szuflada Blum ${brand}</h2>
    <button type="button" class="close-button" data-cancel aria-label="Zamknij">×</button></div>
    <p class="modal-intro" data-space></p>
    <form><fieldset><legend>Parametry konstrukcji</legend><div class="cabinet-fields">
      <label class="cabinet-wide">Rodzaj konstrukcji <select name="variant"><option value="drawer">Szuflada skrzynkowa</option><option value="tray">Tacka z blokadą</option></select></label>
      <label class="cabinet-wide" data-tray-model hidden>Model prowadnicy <select name="runnerModel"><option>560H</option><option>560F</option></select></label>
      <label>Grubość płyty <span data-length-unit>mm</span><select name="thickness" required autofocus></select></label>
      <label>Wysokość skrzynki <span data-length-unit>mm</span><input name="height" data-length="mm" type="number" step="any" required></label>
      <label class="cabinet-wide">Długość nominalna prowadnicy <select name="length" required></select></label>
      <label class="cabinet-wide"><input name="frontWall" type="checkbox" checked> Przednia ścianka skrzynki</label>
      <label class="cabinet-wide" data-tray-front hidden><input name="innerFrontEnabled" type="checkbox"> Front wewnętrzny (bez uchwytu)</label>
      <fieldset class="cabinet-wide" data-tray-front-fields hidden><legend>Front wewnętrzny</legend><div class="cabinet-fields">
        <label>Grubość <span data-length-unit>mm</span><input name="ifThickness" data-length="mm" type="number" step="any" required></label>
        <label>Wysokość <span data-length-unit>mm</span><input name="ifHeight" data-length="mm" type="number" step="any" required></label>
        <label>Luz lewy <span data-length-unit>mm</span><input name="ifLeftGap" data-length="mm" type="number" step="any" required></label>
        <label>Luz prawy <span data-length-unit>mm</span><input name="ifRightGap" data-length="mm" type="number" step="any" required></label>
        <label>Przesunięcie górnej krawędzi <span data-length-unit>mm</span><input name="ifTopOffset" data-length="mm" type="number" step="any" required></label>
        <label data-box-setback>Cofnięcie frontu <span data-length-unit>mm</span><input name="ifSetback" data-length="mm" type="number" step="any" required></label>
      </div></fieldset>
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
  thickness.replaceChildren(...[11,12,13,14,15,16,17,18,19,25,36].map(n=>new Option(lengthNumber(n,'mm'),n)));
  thickness.value=String(item?.thickness ?? 18);
  const frontWall=field('frontWall');
  frontWall.checked=item?.frontWall ?? true;
  const variant=field('variant'), runnerModel=field('runnerModel');
  if(movento){
    runnerModel.replaceChildren(new Option('760H · 40 kg','760H'),new Option('766H · 60/70 kg','766H'));
  }
  variant.value=item?.variant ?? 'drawer';
  runnerModel.value=item?.runnerModel ?? (movento?'760H':'560H');
  const isTray=()=>variant.value==='tray';
  const frontEnabled=field('innerFrontEnabled'), frontFields=dialog.querySelector('[data-tray-front-fields]');
  const frontKeys=['thickness','height','leftGap','rightGap','topOffset'];
  const frontInput=k=>field('if'+k[0].toUpperCase()+k.slice(1));
  frontEnabled.checked=!!item?.innerFront;
  const defaultFrontHeight=()=> (isTray()?50+(Number(thickness.value)===36?11:0):readLength(height,'mm'))+readLength(frontInput('topOffset'),'mm');
  let autoFrontHeight=!item?.innerFront || Math.abs(item.innerFront.height-((isTray()?50+(item.thickness===36?11:0):item.height)+item.innerFront.topOffset))<1e-7;
  let previousVariant=variant.value;
  for(const k of frontKeys) frontInput(k).value=displayLength(item?.innerFront?.[k] ?? (k==='height'?(isTray()?50+(item?.thickness===36?11:0):item?.height??150):defaultTrayInnerFront[k]),'mm');
  field('ifSetback').value=displayLength(item?.innerFront?.setback??defaultDrawerInnerFront.setback,'mm');
  const readFront=()=>frontEnabled.checked?{...Object.fromEntries(frontKeys.map(k=>[k,readLength(frontInput(k),'mm')])),...(!isTray()&&{setback:readLength(field('ifSetback'),'mm')})}:undefined;
  function read(){
    const common={type:system,thickness:Number(thickness.value),nominalLength:readDrawerLength(length)};
    if(isTray()) return {...common,variant:'tray',runnerModel:runnerModel.value,trayLock:true,...(readFront() && {innerFront:readFront()})};
    return {...common,...(movento && {variant:'drawer',runnerModel:runnerModel.value}),height:readLength(height,'mm'),...(!frontWall.checked && {frontWall:false}),...(readFront()&&{innerFront:readFront()})};
  }
  function updateInfo(){
    const value=read(), cut=cutSizes(bounds,value);
    if(isTray()){
      submit.disabled=!cut; error.hidden=!!cut;
      error.textContent=cut?'':'Brak miejsca na tackę, nieprawidłowy front lub brak odpowiedniej prowadnicy.';
      info.textContent=cut?`${cut.model} · ${cut.lockPart} · tacka ${formatSize([cut.width,cut.length,cut.thickness],'mm')} · reling ${formatLength(cut.shaftLength,'mm')}. Frezowanie od spodu 10 × 13 mm i montaż okuć ręcznie według instrukcji Blum. Model 3D pokazuje formatkę przed frezowaniem.`:'';
      if(cut?.customThickBlank) info.textContent+=' Formatka 36 mm (np. 2 × 18 mm): rozwiązanie niestandardowe. Zachowaj płaszczyznę montażową okuć od spodu; sprawdź frezowanie, dostęp do blokady i nośność przed produkcją.';
      if(cut && movento) info.textContent+=' Wybrane nawiercenia prowadnic w bokach korpusu; frezowania i mocowania tacki pozostają ręczne.';
      if(cut?.innerFront) info.textContent+=` Front: ${formatSize([cut.innerFront.width,cut.innerFront.height,cut.innerFront.thickness],'mm')}. Prowadnice cofnięte o ${formatLength(cut.innerFront.thickness,'mm')}. Mocowanie ręczne.`;
      return;
    }
    const spec=drawerSpec(bounds,value.thickness,runnerModel.value,frontWall.checked,value.innerFront);
    submit.disabled=!cut;
    error.hidden=!!cut;
    error.textContent=cut?'':value.innerFront?'Sprawdź wymiary frontu, dostępne miejsce i mocowanie do skrzynki.':!frontWall.checked && value.thickness<15?'Mocowanie frontu na mimośrody wymaga płyty o grubości co najmniej 15 mm.':spec?`Wysokość musi wynosić ${lengthNumber(spec.minHeight,'mm')}–${formatLength(spec.maxHeight,'mm')}.`:'Brak pasującej prowadnicy lub miejsca na skrzynkę.';
    info.textContent=spec?`${spec.model} BLUMOTION · ${movento?(spec.model==='760H'?40:(cut?.nominalLength>=700?60:cut?70:'60/70')):30} kg. Przestrzeń pod bokami: ${formatLength(movento?moventoLift:tandemLift,'mm')}; luz nad skrzynką: ${formatLength(movento?moventoTopGap:tandemTopGap,'mm')}. Maks. wysokość: ${formatLength(spec.maxHeight,'mm')}.`:'';
    if(cut) info.textContent+=` Prowadnica: ${formatLength(cut.length+10,'mm')}. Boki: ${formatSize([cut.length,cut.sideHeight],'mm')} (2 szt.); dno: ${formatSize([cut.bottomWidth,cut.bottomLength],'mm')}; ${frontWall.checked?'przód i tył':'tył'}: ${formatSize([cut.innerWidth,cut.wallHeight],'mm')} (${frontWall.checked?2:1} szt.).${frontWall.checked?'':' Boki mocowane do frontu na mimośrody.'}`;
    if(cut?.innerFront) info.textContent+=` Front: ${formatSize([cut.innerFront.width,cut.innerFront.height,cut.innerFront.thickness],'mm')}. ${frontWall.checked?'Mocowanie do ścianki ręczne.':'Nawierty mimośrodów we własnym froncie.'}`;
    if(cut && movento) info.textContent+=` Sprzęgła T51.7601; montaż według wzornika Blum. ${cut.thickness<15?'Nawierty haków tylnych ręcznie (cienkie dno).':'Nawierty haków tylnych automatyczne.'}${cut.thickness===16?' Ograniczona regulacja boczna przy bokach 16 mm.':''}`;
  }
  function updateOptions(preferredLength, initialHeight){
    frontEnabled.closest('label').hidden=false;
    frontEnabled.disabled=false;
    frontFields.hidden=!frontEnabled.checked;
    frontFields.disabled=frontFields.hidden;
    field('ifSetback').closest('label').hidden=isTray();
    field('ifSetback').disabled=isTray();
    if(previousVariant!==variant.value){autoFrontHeight=true;previousVariant=variant.value;}
    runnerModel.disabled=!isTray()&&!movento;
    runnerModel.closest('label').hidden=!isTray()&&!movento;
    height.closest('label').hidden=isTray();
    frontWall.closest('label').hidden=isTray();
    frontWall.disabled=isTray();
    const oldThickness=Number(thickness.value);
    const choices=isTray()?[25,36]:movento?[12,13,14,15,16]:Array.from({length:9},(_,i)=>i+11);
    thickness.replaceChildren(...choices.map(n=>new Option(lengthNumber(n,'mm'),n)));
    thickness.value=String(choices.includes(oldThickness)?oldThickness:isTray()?25:movento?16:18);
    const base=isTray()?null:drawerSpec(bounds,Number(thickness.value),runnerModel.value,frontWall.checked);
    height.disabled=isTray();
    if(initialHeight!==undefined) height.value=displayLength(initialHeight,'mm');
    if(base){height.min=displayLength(base.minHeight,'mm');height.max=displayLength(base.maxHeight,'mm');
      if(!Number.isFinite(height.valueAsNumber)) height.value=displayLength(Math.min(150,base.maxHeight),'mm');
    }
    if(autoFrontHeight&&Number.isFinite(defaultFrontHeight())) frontInput('height').value=displayLength(defaultFrontHeight(),'mm');
    const spec=isTray()?traySpec(bounds,Number(thickness.value),runnerModel.value,readFront()):drawerSpec(bounds,Number(thickness.value),runnerModel.value,frontWall.checked,readFront());
    setDrawerLengthOptions(length, spec?.lengths ?? [], preferredLength);
    updateInfo();
  }
  updateOptions(item?.nominalLength,item?.height);
  variant.addEventListener('change',()=>updateOptions(length.value));
  runnerModel.addEventListener('change',()=>updateOptions(length.value));
  frontEnabled.addEventListener('change',()=>updateOptions(length.value));
  for(const k of frontKeys) frontInput(k).addEventListener('input',()=>{if(k==='height')autoFrontHeight=false;updateOptions(length.value);});
  field('ifSetback').addEventListener('input',()=>updateOptions(length.value));
  thickness.addEventListener('change',()=>updateOptions(length.value));
  frontWall.addEventListener('change',()=>updateOptions(length.value));
  height.addEventListener('input',()=>updateOptions(length.value));
  length.addEventListener('change',updateInfo);
  form.addEventListener('submit',event=>{event.preventDefault();if(dialog.inert)return;const value=read();if(!fits(bounds,value)){updateInfo();return;}dialog.close();onSave(value);});
  for(const button of dialog.querySelectorAll('[data-cancel]')) button.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  document.body.append(dialog);dialog.showModal();
}
