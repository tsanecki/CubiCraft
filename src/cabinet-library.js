import { formatSize } from './display-units.js';
import { cabinetPathKey, cabinetPathLabel, validCabinetName, validCategoryName,
  cabinetDescriptionLimit, validCabinetDescription } from './cabinet-library-data.mjs';
import { setupCabinetThumbnails } from './cabinet-library-thumbnail.js';

// A separate parametric branch in the same object-library tree. Existing mesh
// categories and metadata are not affected by user-defined cabinet folders.
export function setupCabinetLibrary(api, { refresh, insert, status }) {
  let index=null, pending=null, busy=false;
  const expanded=new Set(), collapsedSearch=new Set();
  const thumbnails=setupCabinetThumbnails(api);
  const trackedPreviews=new WeakMap();
  let observer;
  const dialog=document.createElement('dialog');
  dialog.className='modal material-editor object-metadata-editor cabinet-library-editor';
  // Reuse the renderer's existing modal/keyboard guard.
  dialog.dataset.objectMetadataEditor='';
  dialog.setAttribute('aria-labelledby','cabinetLibraryTitle');
  dialog.innerHTML=`<div class="modal-header"><h2 id="cabinetLibraryTitle"></h2></div>
    <form>
      <label data-name-label>Nazwa<input name="name" required maxlength="255"></label>
      <label data-description>Opis<textarea name="description" rows="3" maxlength="${cabinetDescriptionLimit}" placeholder="Przeznaczenie, uwagi montażowe…"></textarea></label>
      <fieldset data-picker class="cabinet-path-picker">
        <legend data-path-title>Podkategoria</legend>
        <nav data-breadcrumb class="cabinet-path-breadcrumb" aria-label="Ścieżka kategorii"></nav>
        <p data-current-folder class="cabinet-path-current" aria-live="polite"></p>
        <div data-folders class="cabinet-path-folders" role="group" aria-label="Podkategorie bieżącego folderu"></div>
        <button type="button" class="outline-button" data-new-folder>+ Nowa podkategoria w tym folderze</button>
        <div data-folder-editor class="cabinet-folder-editor" hidden>
          <label>Nowa podkategoria<input name="folderName" maxlength="80" placeholder="Nazwa podkategorii"></label>
          <div class="cabinet-folder-actions">
            <button type="button" class="outline-button" data-folder-cancel>Anuluj</button>
            <button type="button" class="primary-button" data-folder-create>Utwórz i wybierz</button>
          </div>
        </div>
      </fieldset>
      <label data-keep><input type="checkbox" name="keep" checked> Zachowaj materiały płyt</label>
      <p data-delete-confirm hidden></p>
      <p data-error class="form-error" role="alert" hidden></p>
      <div class="modal-actions"><button type="button" class="outline-button" data-cancel>Anuluj</button>
      <button type="submit" class="primary-button">Zapisz</button></div>
    </form>`;
  document.body.append(dialog);
  const form=dialog.querySelector('form'), field=name=>form.elements.namedItem(name);
  const find=selector=>form.querySelector(selector);
  const error=find('[data-error]'), submit=find('[type=submit]'), cancel=find('[data-cancel]');
  const picker=find('[data-picker]'), breadcrumb=find('[data-breadcrumb]'), folders=find('[data-folders]');
  const newFolder=find('[data-new-folder]'), folderEditor=find('[data-folder-editor]');
  let action=null, saving=false, openToken=0, selectedPath=[];
  function showError(reason) { error.textContent=reason?.message||String(reason);error.hidden=false; }
  async function load() {
    if(index) return index;
    if(!pending) pending=api.listCabinetLibrary().then(value=>{
      if(!value||!Array.isArray(value.categories)||!Array.isArray(value.entries)) throw new Error('Nie można odczytać biblioteki szafek.');
      index=value;refresh();return value;
    }).finally(()=>{pending=null;});
    return pending;
  }
  function sortedPaths(paths) {
    return [...paths].sort((a,b)=>cabinetPathLabel(a).localeCompare(cabinetPathLabel(b),'pl',{numeric:true}));
  }
  function children(path) {
    const key=cabinetPathKey(path);
    return sortedPaths(index.categories.filter(p=>p.length===path.length+1&&cabinetPathKey(p.slice(0,-1))===key));
  }
  function reveal(path) {
    for(let i=0;i<=path.length;i++) expanded.add(cabinetPathKey(path.slice(0,i)));
  }
  function button(label,run) {
    const b=document.createElement('button');b.type='button';b.className='outline-button';b.textContent=label;b.onclick=run;return b;
  }
  const categoryMenu=document.createElement('div');
  categoryMenu.className='object-context-menu';
  categoryMenu.hidden=true;
  categoryMenu.setAttribute('role','menu');
  document.body.append(categoryMenu);
  let menuAnchor=null;
  function closeCategoryMenu(restoreFocus=false) {
    if(!menuAnchor) return;
    const source=menuAnchor;menuAnchor=null;
    source.setAttribute('aria-expanded','false');
    categoryMenu.hidden=true;categoryMenu.replaceChildren();
    if(restoreFocus&&source.isConnected) source.focus({preventScroll:true});
  }
  function showCategoryMenu(title,path,x,y) {
    closeCategoryMenu();
    if(busy||saving||path.length>=32||document.querySelector('dialog[open]')) return;
    menuAnchor=title;title.setAttribute('aria-expanded','true');
    categoryMenu.setAttribute('aria-label',cabinetPathLabel(path));
    const add=button('Dodaj podkategorię…',()=>{
      closeCategoryMenu(true);open('category',null,null,path);
    });
    add.setAttribute('role','menuitem');add.tabIndex=-1;
    categoryMenu.append(add);categoryMenu.hidden=false;
    categoryMenu.style.left=`${Math.max(4,Math.min(x,window.innerWidth-categoryMenu.offsetWidth-4))}px`;
    categoryMenu.style.top=`${Math.max(4,Math.min(y,window.innerHeight-categoryMenu.offsetHeight-4))}px`;
    add.focus({preventScroll:true});
  }
  categoryMenu.addEventListener('keydown',event=>{
    if(event.key!=='Escape') return;
    event.preventDefault();event.stopPropagation();closeCategoryMenu(true);
  });
  categoryMenu.addEventListener('focusout',event=>{
    if(!categoryMenu.contains(event.relatedTarget)) closeCategoryMenu();
  });
  document.addEventListener('pointerdown',event=>{
    if(!categoryMenu.contains(event.target)) closeCategoryMenu();
  },true);
  window.addEventListener('scroll',event=>{
    if(event.target!==categoryMenu) closeCategoryMenu();
  },true);
  window.addEventListener('resize',()=>closeCategoryMenu());
  window.addEventListener('blur',()=>closeCategoryMenu());
  function bindCategoryMenu(title,path) {
    if(path.length>=32) return;
    title.setAttribute('aria-haspopup','menu');
    title.setAttribute('aria-expanded','false');
    title.title='Kliknij prawym przyciskiem, aby dodać podkategorię';
    title.addEventListener('contextmenu',event=>{
      event.preventDefault();event.stopPropagation();
      showCategoryMenu(title,path,event.clientX,event.clientY);
    });
    title.addEventListener('keydown',event=>{
      if(event.key!=='ContextMenu'&&!(event.key==='F10'&&event.shiftKey)) return;
      event.preventDefault();event.stopPropagation();
      const {left,bottom}=title.getBoundingClientRect();
      showCategoryMenu(title,path,left,bottom);
    });
  }
  function updateControls() {
    const mode=action?.mode, locked=saving||!mode;
    field('name').disabled=locked||mode==='delete';
    field('description').disabled=locked||mode==='category'||mode==='delete';
    field('keep').disabled=locked||mode!=='save';
    picker.disabled=locked||mode==='delete';
    submit.disabled=locked||(mode!=='delete'&&((mode!=='category'&&!selectedPath.length)||!folderEditor.hidden));
    cancel.disabled=saving;
  }
  function setSaving(value) {
    saving=value;dialog.setAttribute('aria-busy',String(value));updateControls();
  }
  function choose(path) {
    selectedPath=[...path];error.hidden=true;renderPicker();
    if(!saving) (folders.querySelector('button')??(!newFolder.hidden?newFolder:breadcrumb.querySelector('button:not(:disabled)')))?.focus();
  }
  function renderPicker() {
    breadcrumb.replaceChildren();folders.replaceChildren();
    for(let i=0;i<=selectedPath.length;i++) {
      const path=selectedPath.slice(0,i);
      if(i) {
        const sep=document.createElement('span');sep.textContent='/';sep.setAttribute('aria-hidden','true');breadcrumb.append(sep);
      }
      const crumb=button(path.at(-1)??'Szafki',()=>choose(path));
      if(i===selectedPath.length) {crumb.disabled=true;crumb.setAttribute('aria-current','location');}
      breadcrumb.append(crumb);
    }
    const category=action?.mode==='category';
    find('[data-current-folder]').textContent=selectedPath.length||category
      ? (category?'Kategoria nadrzędna: ':'Wybrany folder: ')+cabinetPathLabel(selectedPath)
      : 'Wybierz podkategorię, aby zapisać szafkę.';
    for(const path of children(selectedPath)) {
      const b=button(path.at(-1),()=>choose(path));
      b.classList.add('cabinet-folder-choice');b.title=cabinetPathLabel(path);folders.append(b);
    }
    if(!folders.childElementCount) {
      const empty=document.createElement('span');empty.className='material-note';empty.textContent='Brak dalszych podkategorii.';folders.append(empty);
    }
    folderEditor.hidden=true;field('folderName').value='';
    newFolder.hidden=category||selectedPath.length>=32;
    updateControls();
  }
  newFolder.onclick=()=>{
    if(saving||!action) return;
    newFolder.hidden=true;folderEditor.hidden=false;error.hidden=true;updateControls();field('folderName').focus();
  };
  find('[data-folder-cancel]').onclick=()=>{
    if(saving) return;error.hidden=true;renderPicker();newFolder.focus();
  };
  async function createFolder() {
    if(saving||!action||folderEditor.hidden) return;
    const name=field('folderName').value.trim(),parent=[...selectedPath];
    if(!validCategoryName(name)) {showError('Nieprawidłowa nazwa podkategorii.');return;}
    error.hidden=true;setSaving(true);
    try {
      const categories=await api.addCabinetLibraryCategory(parent,name);
      if(!Array.isArray(categories)) throw new Error('Nie zapisano podkategorii.');
      index.categories=categories;reveal([...parent,name]);choose([...parent,name]);refresh();
    } catch(reason) {showError(reason);}
    finally {setSaving(false);}
  }
  find('[data-folder-create]').onclick=createFolder;
  field('folderName').addEventListener('keydown',event=>{
    if(event.key==='Enter'&&!event.isComposing) {event.preventDefault();createFolder();}
  });
  async function open(mode, entry, makeRecord, parent=[]) {
    if(busy||saving||document.querySelector('dialog[open]')) return;
    const token=++openToken, category=mode==='category', deleting=mode==='delete';
    dialog.querySelector('h2').textContent=category?'Dodaj podkategorię szafek':mode==='edit'?'Edytuj szafkę w bibliotece':deleting?'Usuń szafkę z biblioteki':'Wstaw szafkę do biblioteki';
    field('name').value=entry?.name??'';field('name').maxLength=category?80:255;
    field('description').value=entry?.description??'';
    find('[data-name-label]').hidden=deleting;
    find('[data-description]').hidden=category||deleting;
    find('[data-path-title]').textContent=category?'Kategoria nadrzędna':'Podkategoria';
    picker.hidden=deleting;
    find('[data-keep]').hidden=mode!=='save';field('keep').checked=true;
    find('[data-delete-confirm]').hidden=!deleting;
    find('[data-delete-confirm]').textContent=deleting?`Usunąć „${entry.name}” z folderu ${cabinetPathLabel(entry.path)}? Zapisany wzorzec i miniatura zostaną usunięte. Szafki już wstawione do projektów pozostaną bez zmian.`:'';
    submit.textContent=deleting?'Usuń':'Zapisz';submit.classList.toggle('cabinet-delete-confirm',deleting);
    breadcrumb.replaceChildren();folders.replaceChildren();find('[data-current-folder]').textContent='';
    folderEditor.hidden=true;newFolder.hidden=true;error.hidden=true;action=null;updateControls();
    dialog.showModal();
    try {
      const data=await load();
      if(!dialog.open||token!==openToken) return;
      action={mode,entry,makeRecord};
      if(!deleting) {
        const desired=category?parent:entry?.path??['Kuchnia'];
        selectedPath=!desired.length||data.categories.some(p=>cabinetPathKey(p)===cabinetPathKey(desired))?[...desired]:[];
        renderPicker();
      }
      updateControls();
      if(deleting) cancel.focus();else field('name').focus();
    } catch(reason) {if(dialog.open&&token===openToken) showError(reason);}
  }
  cancel.onclick=()=>{if(!saving) dialog.close();};
  dialog.addEventListener('cancel',event=>{if(saving) event.preventDefault();});
  dialog.addEventListener('close',()=>{if(!dialog.open) {action=null;openToken++;updateControls();}});
  form.onsubmit=async event=>{
    event.preventDefault();
    if(!action||saving||!dialog.open||!folderEditor.hidden) return;
    const {mode,entry,makeRecord}=action;
    const name=field('name').value.trim(),description=field('description').value.trim(),path=[...selectedPath];
    if(mode!=='delete'&&!(mode==='category'?validCategoryName(name):validCabinetName(name))) {showError('Nieprawidłowa nazwa.');return;}
    if(mode!=='delete'&&mode!=='category'&&(!path.length||!validCabinetDescription(description))) {showError('Wybierz podkategorię i podaj prawidłowy opis.');return;}
    error.hidden=true;setSaving(true);
    try {
      let message='Zapisano w bibliotece szafek.';
      if(mode==='delete') {
        const removed=await api.removeCabinetLibrary(entry.id);
        if(removed?.id!==entry.id) throw new Error('Nie usunięto szafki.');
        index.entries=index.entries.filter(e=>e.id!==entry.id);thumbnails.forget(entry.id);
        message=removed.cleanupWarning?'Usunięto wpis z biblioteki, ale nie wszystkie jego pliki.':'Usunięto szafkę z biblioteki.';
      } else if(mode==='category') {
        const categories=await api.addCabinetLibraryCategory(path,name);
        if(!Array.isArray(categories)) throw new Error('Nie zapisano podkategorii.');
        index.categories=categories;reveal([...path,name]);
      } else {
        const value={name,path,description};
        // Use the record after the material checkbox has been applied. The
        // generated image represents the archived cabinet, not the live view.
        const record=mode==='save'?makeRecord(name,field('keep').checked):null;
        const saved=mode==='edit'?await api.editCabinetLibrary(entry.id,value):await api.saveCabinetLibrary(value,record);
        if(!saved?.id) throw new Error('Nie zapisano szafki.');
        index.entries=index.entries.filter(e=>e.id!==saved.id).concat(saved);reveal(saved.path);
        if(record) {
          try {await thumbnails.get(saved,record);}
          catch {message='Zapisano szafkę. Program ponowi próbę utworzenia miniatury przy przeglądaniu biblioteki.';}
        }
      }
      dialog.close();status.textContent=message;refresh(true);
    } catch(reason) {showError(reason);}
    finally {setSaving(false);}
  };
  function observePreviews(list) {
    observer?.disconnect();
    observer??=new IntersectionObserver(entries=>{
      for(const {target,isIntersecting} of entries) {
        if(!isIntersecting||!target.isConnected||target.closest('details:not([open])')) continue;
        observer.unobserve(target);
        const {entry,image,placeholder}=trackedPreviews.get(target);
        thumbnails.get(entry).then(src=>{
          if(!target.isConnected) return;
          image.src=src;image.hidden=false;placeholder.hidden=true;
        }).catch(()=>{if(target.isConnected) target.title='Miniatura niedostępna';});
      }
    },{root:list,rootMargin:'100px'});
  }
  function render(list,query) {
    closeCategoryMenu();
    observePreviews(list);
    if(!index) {
      // Do not retry endlessly on a corrupt or unavailable index.
      if(!pending) load().catch(reason=>{status.textContent=reason.message;});
      return false;
    }
    const words=query.toLocaleLowerCase('pl').split(/\s+/).filter(Boolean);
    const matches=text=>words.every(w=>text.toLocaleLowerCase('pl').includes(w));
    const entries=index.entries.filter(e=>matches(cabinetPathLabel(e.path)+' '+e.name+' '+(e.description??'')));
    const ancestor=(path,child)=>cabinetPathKey(child.slice(0,path.length))===cabinetPathKey(path);
    const included=path=>!words.length||matches(cabinetPathLabel(path))
      ||index.categories.some(child=>ancestor(path,child)&&matches(cabinetPathLabel(child)))
      ||entries.some(e=>ancestor(path,e.path));
    if(words.length&&!included([])) return false;
    function branch(parent,path) {
      const key=cabinetPathKey(path), node=document.createElement('details');
      node.className='material-group object-tree-level-'+Math.min(path.length,2);
      node.open=words.length?!collapsedSearch.has(key):expanded.has(key);
      node.addEventListener('toggle',()=>{
        if(!node.isConnected) return;
        const set=words.length?collapsedSearch:expanded;
        if(words.length?!node.open:node.open) set.add(key);else set.delete(key);
      });
      const title=document.createElement('summary');title.className='material-group-title';title.textContent=path.at(-1)??'Szafki';node.append(title);
      bindCategoryMenu(title,path);
      for(const child of children(path).filter(included)) branch(node,child);
      for(const entry of entries.filter(e=>cabinetPathKey(e.path)===key).sort((a,b)=>a.name.localeCompare(b.name,'pl',{numeric:true}))) {
        const row=document.createElement('div');row.className='object-library-row cabinet-library-row';
        const preview=document.createElement('span');preview.className='material-thumbnail cabinet-library-preview';
        const placeholder=document.createElement('span');placeholder.setAttribute('aria-hidden','true');
        placeholder.innerHTML='<svg viewBox="0 0 64 48" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5h40v37H12z M32 5v37 M27 21v8 M37 21v8 M15 42v4 M49 42v4"/></svg>';
        const image=document.createElement('img');image.alt='Miniatura szafki: '+entry.name;image.decoding='async';image.hidden=true;
        preview.append(placeholder,image);trackedPreviews.set(preview,{entry,image,placeholder});
        const desc=document.createElement('div');desc.className='material-row-description';
        const name=document.createElement('span');name.className='material-row-name';name.textContent=entry.name;
        const size=document.createElement('span');size.className='material-row-detail';size.textContent=formatSize(entry.dimensions)+' · Szafka parametryczna';desc.append(name,size);
        if(entry.description) {
          const detail=document.createElement('span');detail.className='material-row-detail cabinet-library-description';
          detail.textContent=detail.title=entry.description;desc.append(detail);
        }
        const actions=document.createElement('div');actions.className='object-library-actions';
        const add=button('Wstaw',async()=>{
          if(busy) return;busy=add.disabled=true;
          try {status.textContent=await insert({...entry,kind:'cabinetLibrary'})??'';}catch(reason){status.textContent=reason.message;}
          finally {busy=add.disabled=false;}
        });
        const edit=button('',()=>open('edit',entry)),remove=button('',()=>open('delete',entry));
        edit.className='material-icon';remove.className='material-icon cabinet-library-remove';
        edit.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5 5 5M4 20l5-1L20 8l-5-5L4 14z"/></svg>';
        remove.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3m4 0-1 14H6L5 6m5 4v6m4-6v6"/></svg>';
        edit.title='Edytuj '+entry.name;remove.title='Usuń '+entry.name+' z biblioteki';
        edit.setAttribute('aria-label',edit.title);remove.setAttribute('aria-label',remove.title);
        actions.append(add,edit,remove);row.append(preview,desc,actions);node.append(row);observer.observe(preview);
      }
      parent.append(node);
    }
    branch(list,[]);return true;
  }
  return {render,save:(name,makeRecord)=>open('save',{name},makeRecord),resetSearch:()=>collapsedSearch.clear()};
}
