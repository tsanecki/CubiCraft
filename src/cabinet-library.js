import { formatSize } from './display-units.js';
import { cabinetPathKey, cabinetPathLabel, validCabinetName, validCategoryName } from './cabinet-library-data.mjs';

// A separate parametric branch in the same object-library tree. Existing mesh
// categories and metadata are not affected by user-defined cabinet folders.
export function setupCabinetLibrary(api, { refresh, insert, status }) {
  let index=null, pending=null, busy=false;
  const expanded=new Set(), collapsedSearch=new Set();
  const rootKey=cabinetPathKey([]);
  const dialog=document.createElement('dialog');
  dialog.className='modal material-editor object-metadata-editor';
  // Reuse the renderer's existing modal/keyboard guard.
  dialog.dataset.objectMetadataEditor='';
  dialog.setAttribute('aria-labelledby','cabinetLibraryTitle');
  dialog.innerHTML=`<div class="modal-header"><h2 id="cabinetLibraryTitle"></h2></div>
    <form>
      <label data-name-label>Nazwa<input name="name" required maxlength="255"></label>
      <label data-path-label>Podkategoria<select name="path" required></select></label>
      <label data-keep><input type="checkbox" name="keep" checked> Zachowaj materiały płyt</label>
      <p data-error role="alert" hidden></p>
      <div class="modal-actions"><button type="button" class="outline-button" data-cancel>Anuluj</button>
      <button type="submit">Zapisz</button></div>
    </form>`;
  document.body.append(dialog);
  const form=dialog.querySelector('form'), field=name=>form.elements.namedItem(name);
  const error=form.querySelector('[data-error]'), submit=form.querySelector('[type=submit]');
  const cancel=form.querySelector('[data-cancel]');
  let action=null, saving=false, openToken=0;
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
  function reveal(path) {
    for(let i=0;i<=path.length;i++) expanded.add(cabinetPathKey(path.slice(0,i)));
  }
  async function open(mode, entry, makeRecord, parent=[]) {
    if(busy||saving||document.querySelector('dialog[open]')) return;
    const token=++openToken;
    const category=mode==='category';
    dialog.querySelector('h2').textContent=category?'Dodaj podkategorię szafek':mode==='edit'?'Edytuj szafkę w bibliotece':'Wstaw szafkę do biblioteki';
    field('name').value=entry?.name??'';
    field('name').maxLength=category?80:255;
    form.querySelector('[data-path-label]').firstChild.textContent=category?'Kategoria nadrzędna':'Podkategoria';
    form.querySelector('[data-keep]').hidden=mode!=='save';
    field('keep').checked=true;
    field('path').replaceChildren();
    error.hidden=true;action=null;submit.disabled=true;
    dialog.showModal();
    try {
      const data=await load();
      if(!dialog.open||token!==openToken) return;
      for(const path of sortedPaths(category?[[],...data.categories]:data.categories)) {
        field('path').add(new Option(cabinetPathLabel(path),cabinetPathKey(path)));
      }
      field('path').value=cabinetPathKey(category?parent:entry?.path??['Kuchnia']);
      if(field('path').selectedIndex<0) field('path').selectedIndex=0;
      action={mode,entry,makeRecord};submit.disabled=false;field('name').focus();
    } catch(reason) { if(dialog.open&&token===openToken) showError(reason); }
  }
  cancel.onclick=()=>{if(!saving) dialog.close();};
  dialog.addEventListener('cancel',event=>{if(saving) event.preventDefault();});
  form.onsubmit=async event=>{
    event.preventDefault();
    if(!action||saving||!dialog.open) return;
    const name=field('name').value.trim(), path=JSON.parse(field('path').value);
    if(!(action.mode==='category'?validCategoryName(name):validCabinetName(name))) {showError('Nieprawidłowa nazwa.');return;}
    saving=submit.disabled=cancel.disabled=true;
    try {
      if(action.mode==='category') {
        const categories=await api.addCabinetLibraryCategory(path,name);
        if(!Array.isArray(categories)) throw new Error('Nie zapisano podkategorii.');
        index.categories=categories;reveal([...path,name]);
      } else {
        const value={name,path};
        const saved=action.mode==='edit'?await api.editCabinetLibrary(action.entry.id,value)
          :await api.saveCabinetLibrary(value,action.makeRecord(name,field('keep').checked));
        if(!saved?.id) throw new Error('Nie zapisano szafki.');
        index.entries=index.entries.filter(e=>e.id!==saved.id).concat(saved);reveal(saved.path);
      }
      dialog.close();status.textContent='Zapisano w bibliotece szafek.';refresh(true);
    } catch(reason) {showError(reason);}
    finally {saving=submit.disabled=cancel.disabled=false;}
  };
  function button(label,run) {
    const b=document.createElement('button');b.type='button';b.className='outline-button';b.textContent=label;b.onclick=run;return b;
  }
  function render(list,query) {
    if(!index) {
      // Do not retry endlessly on a corrupt or unavailable index.
      if(!pending) load().catch(reason=>{status.textContent=reason.message;});
      return false;
    }
    const words=query.toLocaleLowerCase('pl').split(/\s+/).filter(Boolean);
    const matches=text=>words.every(w=>text.toLocaleLowerCase('pl').includes(w));
    const entries=index.entries.filter(e=>matches(cabinetPathLabel(e.path)+' '+e.name));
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
      if(!words.length) node.append(button('+ Dodaj podkategorię…',()=>open('category',null,null,path)));
      for(const child of sortedPaths(index.categories.filter(p=>p.length===path.length+1&&cabinetPathKey(p.slice(0,-1))===key&&included(p)))) branch(node,child);
      for(const entry of entries.filter(e=>cabinetPathKey(e.path)===key).sort((a,b)=>a.name.localeCompare(b.name,'pl',{numeric:true}))) {
        const row=document.createElement('div');row.className='object-library-row';
        const preview=document.createElement('span');preview.className='material-thumbnail';preview.setAttribute('aria-hidden','true');
        preview.innerHTML='<svg viewBox="0 0 64 48" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5h40v37H12z M32 5v37 M27 21v8 M37 21v8 M15 42v4 M49 42v4"/></svg>';
        const desc=document.createElement('div');desc.className='material-row-description';
        const name=document.createElement('span');name.className='material-row-name';name.textContent=entry.name;
        const size=document.createElement('span');size.className='material-row-detail';size.textContent=formatSize(entry.dimensions)+' · Szafka parametryczna';desc.append(name,size);
        const actions=document.createElement('div');actions.className='object-library-actions';
        const add=button('Wstaw',async()=>{
          if(busy) return;busy=add.disabled=true;
          try {status.textContent=await insert({...entry,kind:'cabinetLibrary'})??'';}catch(reason){status.textContent=reason.message;}
          finally {busy=add.disabled=false;}
        });
        actions.append(button('Edytuj…',()=>open('edit',entry)),add);row.append(preview,desc,actions);node.append(row);
      }
      parent.append(node);
    }
    branch(list,[]);return true;
  }
  return {render,save:(name,makeRecord)=>open('save',{name},makeRecord),resetSearch:()=>collapsedSearch.clear()};
}
