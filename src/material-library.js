import { displayLength, formatLength, formatSize, readLength, syncLengthFields } from './display-units.js';
import { beginMaterialDrag, endMaterialDrag } from './material-drop.mjs';
import { setupViewLibrary } from './view-library.js';
import { materialGroups, materialOptics, catalogAssets, builtinTextures, woodTextures, defaultTextureScale, filterMaterials, imageDataInfo,
  maxImageBytes, newMaterial, validMaterial, validPixelSize } from './material-data.mjs';
import { paintMaterial } from './material-preview.js';

const chevron='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>';
const pencil='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5 5 5M4 20l5-1L20 8l-5-5L4 14z"/></svg>';
function element(tag,className,text) {
  const node=document.createElement(tag); if(className) node.className=className;
  if(text!==undefined) node.textContent=text; return node;
}
function decodeImage(dataUrl) {
  return new Promise((resolve,reject)=>{
    const image=new Image();
    image.onload=()=>{
      if(!validPixelSize(image.naturalWidth,image.naturalHeight)) reject(new Error('Grafika ma zbyt duże lub nieprawidłowe wymiary.'));
      else resolve(image);
    };
    image.onerror=()=>reject(new Error('Nie można odczytać grafiki.'));
    image.src=dataUrl;
  });
}
async function readFileImage(file) {
  if(file.size===0||file.size>maxImageBytes) throw new Error('Wybierz grafikę o rozmiarze od 1 B do 8 MiB.');
  const byExtension={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp'};
  const mime=file.type||byExtension[file.name.split('.').at(-1)?.toLowerCase()];
  if(!['image/png','image/jpeg','image/webp'].includes(mime)) throw new Error('Obsługiwane formaty: PNG, JPEG, WebP.');
  const dataUrl=await new Promise((resolve,reject)=>{
    const reader=new FileReader(); reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(new Error('Nie udało się odczytać pliku.'));
    reader.readAsDataURL(new Blob([file],{type:mime}));
  });
  if(!imageDataInfo(dataUrl)) throw new Error('Nieprawidłowa grafika.');
  const image=await decodeImage(dataUrl);
  return { image, texture: { source:'file', fileName:file.name.slice(0,180)||'tekstura', dataUrl,
    pixelWidth:image.naturalWidth,pixelHeight:image.naturalHeight,...defaultTextureScale(image.naturalWidth,image.naturalHeight) } };
}

function initializeMaterialLibrary(workspace,api) {
  const panel=element('aside','material-library');
  panel.setAttribute('aria-label','Biblioteka materiałów');
  panel.innerHTML=`<div class="material-library-header">
    <h2 hidden>Biblioteka materiałów</h2>
    <button type="button" class="material-icon material-library-toggle" aria-expanded="false" aria-controls="materialLibraryContent" aria-label="Rozwiń bibliotekę materiałów" title="Rozwiń bibliotekę materiałów">${chevron}</button>
  </div>
  <span class="material-library-vertical" aria-hidden="true">BIBLIOTEKA MATERIAŁÓW</span>
  <div id="materialLibraryContent" class="material-library-content" hidden>
    <div class="material-library-controls">
      <details class="view-finishes">
        <summary>Materiały podglądu</summary>
        <p>Tekstury i fotorealistyka · ustawienia lokalne dla wszystkich projektów</p>
      </details>
      <input type="search" placeholder="Szukaj materiału…" aria-label="Szukaj materiału" disabled>
      <button type="button" class="outline-button material-add" disabled>+ Dodaj materiał</button>
      <p class="material-library-status" role="status" aria-live="polite"></p>
      <button type="button" class="outline-button material-library-retry" hidden>Spróbuj ponownie</button>
    </div>
    <div class="material-list" aria-label="Lista materiałów"></div>
  </div>`;
  workspace.append(panel);
  const editor=element('dialog','modal material-editor');
  editor.dataset.materialEditor='';
  editor.setAttribute('aria-labelledby','materialEditorTitle');
  editor.innerHTML=`<div class="modal-header">
    <h2 id="materialEditorTitle">Nowy materiał</h2>
    <button type="button" class="close-button" data-cancel aria-label="Zamknij">×</button>
  </div>
  <form class="material-form">
    <div class="material-form-body">
    <div class="cabinet-fields material-fields">
      <label class="cabinet-wide">Nazwa<input name="name" type="text" maxlength="160" required autofocus></label>
      <label class="cabinet-wide">Rodzaj<select name="category"></select></label>
      <label>Kolor<input name="color" type="color" value="#ffffff" required></label>
      <label>Przezroczystość <span>%</span><input name="transparency" type="number" min="0" max="100" step="any" required></label>
    </div>
    <p class="modal-intro material-note">0% = nieprzezroczysty, 100% = całkowicie przezroczysty. Przy teksturze kolor jest jej barwą mnożącą; biały nie zmienia skanu.</p>
    <fieldset class="material-texture-fields">
      <legend>Właściwości powierzchni</legend>
      <div class="cabinet-fields material-fields">
        <label>Szorstkość (%)<input name="roughness" type="number" min="0" max="100" step="any"></label>
        <label>Metaliczność (%)<input name="metalness" type="number" min="0" max="100" step="any"></label>
        <label>Siła odbić na niemetalach (%)<input name="specularIntensity" type="number" min="0" max="100" step="any"></label>
        <label>Przepuszczanie światła (%)<input name="transmission" type="number" min="0" max="100" step="any"></label>
        <label>Współczynnik załamania (IOR)<input name="ior" type="number" min="1" max="2.3" step="any"></label>
      </div>
      <p class="modal-intro material-note">Szorstkość 0% daje ostre odbicia, a 100% odpowiada matowej powierzchni.
        Puste pola używają ustawień powierzchni obiektu. W fotorealistyce przepuszczanie światła zastępuje zwykłą przezroczystość.</p>
    </fieldset>
    <fieldset class="material-texture-fields">
      <legend>Tekstura</legend>
      <label>Wgraj grafikę (PNG, JPEG, WebP)<input name="image" type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"></label>
      <div class="material-texture-actions">
        <button type="button" data-remove class="outline-button">Usuń teksturę</button>
        <button type="button" data-retry class="outline-button" hidden>Pobierz skan EGGER ponownie</button>
      </div>
      <p data-image-status class="modal-intro material-note" role="status"></p>
      <div class="cabinet-fields material-fields">
        <label>Szerokość tekstury <span data-length-unit>mm</span><input data-length="mm" name="widthMm" type="number" min="0.1" max="100000" step="any"></label>
        <label>Wysokość tekstury <span data-length-unit>mm</span><input data-length="mm" name="heightMm" type="number" min="0.1" max="100000" step="any"></label>
      </div>
      <button type="button" data-reset-scale class="outline-button">Przywróć skalę domyślną</button>
      <p class="modal-intro material-note" data-scale-note></p>
    </fieldset>
    <div class="material-preview">
      <canvas width="360" height="240"></canvas>
      <span data-preview-note></span>
    </div>
    </div>
    <p class="form-error" data-error role="alert" hidden></p>
    <div class="modal-actions">
      <button type="button" data-cancel class="outline-button">Anuluj</button>
      <button type="submit" class="primary-button">Zapisz materiał</button>
    </div>
  </form>`;
  document.body.append(editor);
  syncLengthFields(editor);
  const form=editor.querySelector('form'), field=name=>form.elements.namedItem(name);
  const opticsFields = Object.keys(materialOptics).map(name => [name, field(name), name === 'ior' ? 1 : 100]);
  for(const [id,label] of Object.entries(materialGroups)) field('category').add(new Option(label,id));
  const toggle=panel.querySelector('.material-library-toggle'), heading=panel.querySelector('h2');
  const vertical=panel.querySelector('.material-library-vertical'), content=panel.querySelector('.material-library-content');
  const search=panel.querySelector('input[type=search]'), add=panel.querySelector('.material-add');
  const list=panel.querySelector('.material-list'), status=panel.querySelector('.material-library-status');
  const retryLibrary=panel.querySelector('.material-library-retry');
  const error=editor.querySelector('[data-error]'), imageStatus=editor.querySelector('[data-image-status]');
  const remove=editor.querySelector('[data-remove]'), retryTexture=editor.querySelector('[data-retry]');
  const reset=editor.querySelector('[data-reset-scale]'), submit=form.querySelector('[type=submit]');
  const preview=editor.querySelector('canvas');
  let records=null, open=false, loading=null, observer=null, state=null;
  let listVersion=0;
  const categoryExpansion = new Map(), searchExpansion = new Map();
  const activeExpansion = () => search.value.trim() ? searchExpansion : categoryExpansion;
  const palettePages = new Map();
  const palettePageSize = 100;
  const catalogImages=new Map(), localImages=new WeakMap();
  const builtInImages = new Map();
  const textureLabel = texture => texture?.source === 'builtin' ? 'Tekstura wbudowana' : 'Tekstura własna';
  function imageFor(texture,retry=false) {
    if(!texture) return Promise.resolve(null);
    if(texture.source==='file') {
      if(!localImages.has(texture)) localImages.set(texture,decodeImage(texture.dataUrl));
      return localImages.get(texture);
    }
    if (texture.source === 'builtin') {
      const { textureId } = texture;
      if (!builtInImages.has(textureId)) {
        const fileName = builtinTextures[textureId].fileName;
        const folder = Object.hasOwn(woodTextures, textureId) ? 'wood' : 'walls';
        builtInImages.set(textureId, decodeImage(new URL('./assets/' + folder + '/' + fileName, import.meta.url).href));
      }
      return builtInImages.get(textureId);
    }
    if(retry) catalogImages.delete(texture.catalogId);
    if(!catalogImages.has(texture.catalogId)) catalogImages.set(texture.catalogId,(async()=>{
      const dataUrl=await api.materialCatalogImage(texture.catalogId);
      if(!imageDataInfo(dataUrl)) throw new Error('Skan EGGER niedostępny.');
      return decodeImage(dataUrl);
    })());
    return catalogImages.get(texture.catalogId);
  }
  const updateFinishes = setupViewLibrary(panel.querySelector('.view-finishes'), loadLibrary, imageFor);
  function stopThumbnails() { observer?.disconnect(); observer=null; listVersion++; }
  function appendGroupItems(section, group, trackThumbnail, version) {
    const paged = group.id === 'ral' || group.id === 'ncs';
    const pageCount = paged ? Math.ceil(group.items.length / palettePageSize) : 1;
    const page = Math.min(palettePages.get(group.id) ?? 0, pageCount - 1);
    function pagination() {
      const nav = element('div', 'material-pagination');
      const stepButton = (label, step) => {
        const button = element('button', 'outline-button', label);
        button.type = 'button';
        button.disabled = page + step < 0 || page + step >= pageCount;
        button.onclick = () => {
          palettePages.set(group.id, page + step);
          renderList();
          const current = list.querySelector(`[data-material-group="${group.id}"]`);
          current?.scrollIntoView({ block: 'start' });
          current?.querySelector('.material-pagination button:not(:disabled)')?.focus({ preventScroll: true });
        };
        return button;
      };
      nav.append(stepButton('Poprzednie', -1), element('span', '', `${page + 1} / ${pageCount}`),
        stepButton('Następne', 1));
      return nav;
    }
    if (pageCount > 1) section.append(pagination());
    const shown = paged ? group.items.slice(page * palettePageSize, (page + 1) * palettePageSize) : group.items;
    for(const record of shown) {
      const row=element('div','material-row');
      const thumbnail=element('canvas','material-thumbnail'); thumbnail.width=96; thumbnail.height=72;
      thumbnail.setAttribute('aria-hidden','true'); paintMaterial(thumbnail,record,null);
      const description=element('div','material-row-description');
      const name=element('span','material-row-name',record.name);
      const detail=element('span','material-row-detail',record.texture?.source==='egger'?'Skan EGGER · ładowanie':record.texture?textureLabel(record.texture):record.transparency?`Przezroczystość ${record.transparency}%`:'Kolor jednolity');
      description.append(name,detail);
      const edit=element('button','material-icon'); edit.type='button'; edit.innerHTML=pencil;
      edit.title=`Edytuj: ${record.name}`;
      edit.setAttribute('aria-label',`Edytuj: ${record.name}`); edit.dataset.materialId=record.id;
      edit.addEventListener('click',()=>openEditor(record));
      row.draggable = true;
      row.title = 'Przeciągnij na element w widoku lub na obiekt w inspektorze';
      row.addEventListener('dragstart', event => {
        beginMaterialDrag(event, record.id);
      });
      row.addEventListener('dragend', endMaterialDrag);
      row.append(thumbnail,description,edit); section.append(row);
      if(record.texture) trackThumbnail(row,async()=>{
        try {
          const image=await imageFor(record.texture);
          if(version!==listVersion||!row.isConnected) return;
          paintMaterial(thumbnail,record,image);
          detail.textContent=record.texture.source==='egger'?'Skan EGGER':`${textureLabel(record.texture)}${record.transparency?` · ${record.transparency}% przezr.`:''}`;
        } catch {
          if(version!==listVersion||!row.isConnected) return;
          detail.textContent=record.texture.source==='egger'?'Skan niedostępny · kolor poglądowy':'Nie można odczytać tekstury';
        }
      });
    }
    if (pageCount > 1) section.append(pagination());
  }
  function renderList() {
    stopThumbnails();
    if(!records||!open||panel.hidden) return;
    const version=listVersion, jobs=new Map(), groups=filterMaterials(records,search.value);
    const expansion = activeExpansion(), searching = expansion === searchExpansion;
    list.replaceChildren();
    status.textContent=`${groups.reduce((sum,g)=>sum+g.items.length,0)} / ${records.length} materiałów`;
    if(!groups.length) list.append(element('p','material-list-empty','Nie znaleziono materiałów.'));

    // Download and decode only rows in/near the scrolling viewport.
    if(typeof IntersectionObserver==='function') {
      observer=new IntersectionObserver(entries=>{
        if(version!==listVersion) return;
        for(const entry of entries) if(entry.isIntersecting&&jobs.has(entry.target)) {
          const job=jobs.get(entry.target); jobs.delete(entry.target); observer?.unobserve(entry.target); job();
        }
      },{root:list,rootMargin:'100px'});
    }
    function trackThumbnail(row, job) {
      if (!observer) {
        job();
        return;
      }
      jobs.set(row, job);
      observer.observe(row);
    }
    for (const group of groups) {
      const section = element('details', 'material-group');
      const paged = group.id === 'ral' || group.id === 'ncs';
      section.dataset.materialGroup = group.id;
      section.open = expansion.get(group.id) ?? searching;
      section.append(element('summary', 'material-group-title', paged ? `${group.label} (${group.items.length})` : group.label));
      list.append(section);
      let populated = false;
      function populate() {
        if (populated || !section.open) return;
        populated = true;
        appendGroupItems(section, group, trackThumbnail, version);
      }
      section.addEventListener('toggle', () => {
        if (version !== listVersion) return;
        expansion.set(group.id, section.open);
        populate();
      });
      populate();
    }
  }
  async function loadLibrary() {
    if(records||loading) return loading;
    status.textContent='Wczytywanie biblioteki…'; retryLibrary.hidden=true;
    loading=(async()=>{
      try {
        const loaded=await Promise.resolve().then(()=>api.listMaterials());
        if(!Array.isArray(loaded)||!loaded.every(validMaterial)) throw new Error('Nieprawidłowe dane biblioteki.');
        records=loaded; updateFinishes(records); search.disabled=add.disabled=false; renderList();
      } catch(err) {
        status.textContent='Nie można wczytać biblioteki: '+err.message;
        retryLibrary.hidden=false;
      } finally { loading=null; }
    })();
    return loading;
  }
  function setOpen(value) {
    open=value; panel.classList.toggle('is-open',open);
    content.hidden=heading.hidden=!open; vertical.hidden=open;
    toggle.setAttribute('aria-expanded',String(open));
    const title=open?'Zwiń bibliotekę materiałów':'Rozwiń bibliotekę materiałów';
    toggle.title=title; toggle.setAttribute('aria-label',title);
    if(open) { if(records) renderList(); else loadLibrary(); }
    else stopThumbnails();
  }
  toggle.addEventListener('click',()=>setOpen(!open));
  api.onMenu('menu:material-library', visible => {
    if (panel.hidden === !visible) return;
    panel.hidden = !visible;
    if (visible && open) renderList();
    else if (!visible) stopThumbnails();
  });
  retryLibrary.addEventListener('click',loadLibrary);
  search.addEventListener('input', () => { searchExpansion.clear(); palettePages.clear(); renderList(); });
  add.addEventListener('click',()=>openEditor(null));

  function showError(message) { error.textContent=message||''; error.hidden=!message; }
  const numberOrNull=name=>field(name).value===''?null:readLength(field(name), 'mm');
  function draft() {
    const texture=state.texture?{...state.texture,widthMm:numberOrNull('widthMm'),heightMm:numberOrNull('heightMm')}:null;
    const optics = Object.fromEntries(opticsFields.filter(([, input]) => input.value !== '')
      .map(([name, input, scale]) => [name, input.valueAsNumber / scale]));
    return { id:state.id,name:field('name').value.trim(),category:field('category').value,
      color:field('color').value.toLowerCase(),transparency:field('transparency').valueAsNumber,texture,...optics };
  }
  function setScale(scale) {
    field('widthMm').value=displayLength(scale?.widthMm??'', 'mm');
    field('heightMm').value=displayLength(scale?.heightMm??'', 'mm');
  }
  function refreshEditor() {
    if(!state||!editor.open) return;
    const t=state.texture;
    field('widthMm').disabled=field('heightMm').disabled=!t||state.saving;
    field('widthMm').required=field('heightMm').required=!!t&&(t.source!=='egger'||!!state.image);
    reset.disabled=!state.image||state.uploading||state.saving;
    remove.disabled=!t||state.uploading||state.saving;
    retryTexture.hidden=t?.source!=='egger'; retryTexture.disabled=state.imageLoading||state.uploading||state.saving;
    submit.disabled=state.uploading||state.saving;
    for(const name of ['name','category','color','transparency']) field(name).disabled=state.saving;
    for (const [, input] of opticsFields) input.disabled = state.saving;
    for(const button of editor.querySelectorAll('[data-cancel]')) button.disabled=state.saving;
    field('image').disabled=state.uploading||state.saving;
    const label=t?.source==='egger'?'Skan EGGER':t?.fileName ?? textureLabel(t);
    const px=state.image?` · ${state.image.naturalWidth} × ${state.image.naturalHeight} px`:'';
    imageStatus.textContent=state.uploading?'Wczytywanie grafiki…':state.imageLoading?`${label} · wczytywanie…`:t?`${label}${px}${state.imageError?' · '+state.imageError:''}`:'Brak tekstury (kolor jednolity).';
    paintMaterial(preview,draft(),state.image,true);
  }
  async function loadEditorImage(current,retry=false) {
    const texture=current.texture, request=++current.request;
    if(!texture) return;
    current.image=null; current.imageError=''; current.imageLoading=true; refreshEditor();
    try {
      const image=await imageFor(texture,retry);
      if(state!==current||current.request!==request) return;
      current.image=image;
      if(field('widthMm').value===''&&field('heightMm').value==='') setScale(defaultTextureScale(image.naturalWidth,image.naturalHeight));
    } catch(err) {
      if(state!==current||current.request!==request) return;
      current.imageError='Grafika niedostępna. Możesz wgrać plik lokalny lub spróbować ponownie.';
    } finally {
      if(state===current&&current.request===request) { current.imageLoading=false; refreshEditor(); }
    }
  }
  function openEditor(record) {
    if(!records||editor.open||document.querySelector('dialog[open]')) return;
    const newId=()=> 'custom-'+Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
    const initial=record??newMaterial(newId());
    state={id:initial.id,texture:initial.texture,image:null,imageLoading:false,imageError:'',uploading:false,saving:false,request:0};
    form.reset(); showError('');
    const previewLabel = 'Podgląd ' + formatSize([600, 400], 'mm');
    preview.setAttribute('aria-label', previewLabel);
    editor.querySelector('[data-preview-note]').textContent = previewLabel + ' · szachownica pokazuje przezroczystość';
    editor.querySelector('[data-scale-note]').textContent =
      'Prostokąt: dłuższy bok ' + formatLength(2800, 'mm') + ', krótszy proporcjonalnie. Kwadrat: 1 px = ' + formatLength(1, 'mm') + '.';
    editor.querySelector('h2').textContent=record?'Edytuj materiał':'Nowy materiał';
    field('name').value=initial.name; field('category').value=initial.category;
    field('color').value=initial.color; field('transparency').value=initial.transparency;
    for (const [name, input, scale] of opticsFields) {
      input.value = initial[name] === undefined ? '' : Number((initial[name] * scale).toPrecision(15));
    }
    setScale(initial.texture);
    editor.showModal(); refreshEditor();
    if(state.texture) loadEditorImage(state);
  }
  for(const name of ['color','transparency','widthMm','heightMm','name','category']) field(name).addEventListener('input',()=>{
    if(state) { showError(''); refreshEditor(); }
  });
  field('image').addEventListener('change',async()=>{
    const current=state,file=field('image').files[0];
    if(!current||!file||current.saving) return;
    const request=++current.request;
    current.uploading=true; current.imageLoading=false; showError(''); refreshEditor();
    try {
      const {image,texture}=await readFileImage(file);
      if(state!==current||current.request!==request) return;
      current.texture=texture; current.image=image; current.imageError='';
      localImages.set(texture,Promise.resolve(image)); setScale(texture);
    } catch(err) {
      if(state===current&&current.request===request) showError(err.message);
    } finally {
      if(state===current&&current.request===request) { current.uploading=false; field('image').value=''; refreshEditor(); }
    }
  });
  remove.addEventListener('click',()=>{
    if(!state||state.saving) return;
    state.request++; state.texture=null; state.image=null; state.imageError=''; state.imageLoading=false;
    setScale(null); field('image').value=''; showError(''); refreshEditor();
  });
  retryTexture.addEventListener('click',()=>{ if(state?.texture?.source==='egger'&&!state.saving&&!state.uploading) loadEditorImage(state,true); });
  reset.addEventListener('click',()=>{
    if(!state?.image||state.saving) return;
    const scale = state.texture?.source === 'builtin' ? builtinTextures[state.texture.textureId]
      : defaultTextureScale(state.image.naturalWidth, state.image.naturalHeight);
    setScale(scale); showError(''); refreshEditor();
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault(); const current=state;
    if(!current||current.uploading||current.saving||editor.inert||!form.reportValidity()) return;
    const record=draft();
    if(!validMaterial(record)) { showError('Podaj nazwę, prawidłowy kolor, przezroczystość i obydwa wymiary tekstury.'); return; }
    current.saving=true; showError(''); refreshEditor();
    try {
      if(!await api.saveMaterial(record)) throw new Error('Nie zapisano materiału.');
      if(state!==current) return;
      const index=records.findIndex(m=>m.id===record.id);
      if(index===-1) records.push(record); else records[index]=record;
      if(record.texture?.source==='file'&&current.image) localImages.set(record.texture,Promise.resolve(current.image));
      updateFinishes(records);
      activeExpansion().set(record.category, true);
      current.saving=false; editor.close(); renderList();
      [...list.querySelectorAll('[data-material-id]')].find(button=>button.dataset.materialId===record.id)?.focus();
    } catch(err) {
      if(state===current) { current.saving=false; showError(err.message); refreshEditor(); }
    }
  });
  for(const button of editor.querySelectorAll('[data-cancel]')) button.addEventListener('click',()=>{ if(!state?.saving) editor.close(); });
  editor.addEventListener('cancel',event=>{ if(state?.saving) event.preventDefault(); });
  editor.addEventListener('close',()=>{ if(!editor.open) state=null; });
}
const workspace=document.querySelector('.workspace');
if(workspace) initializeMaterialLibrary(workspace,window.cubicraft);
