import {comparisonMarkup, comparisonViews, compareProjectModels} from './project-library-compare.js?v=20261202-v28';
import {createWorkshopProject, exportWorkshopProject, isLibraryProjectId, openWorkshopProjects, PROJECT_FILE_LIMIT} from './workshop-projects.js?v=20261202-v29';

const labels = {point:'点', edge:'棱线／轮廓', face:'面'};
const lengthLimit = 800;
const escape = value => String(value).replace(/[&<>"']/g, character => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
}[character]));
const limited = (text, limit) => typeof text === 'string' ? text.trim().slice(0,limit) : '';
const validView = value => Object.hasOwn(comparisonViews,value) ? value : 'front';
const dateFormat = new Intl.DateTimeFormat('zh-CN',{dateStyle:'medium',timeStyle:'short'});
const dateText = value => dateFormat.format(new Date(value));

function normalizeNote(value) {
  const body = limited(value?.body,lengthLimit);
  const created = value?.created;
  if (value?.version!==1 || !body || !isLibraryProjectId(value.reference) ||
      !Number.isFinite(created) || created<0 || created>8640000000000000) return null;
  const {before,after,view}=value.comparison ?? {};
  const comparison=limited(before,48)&&limited(after,48)
    ? {before:limited(before,48),after:limited(after,48),view:validView(view)} : null;
  return {version:1,reference:value.reference,body,created,comparison,
    modelName:limited(value.modelName,80),featureLabel:limited(value.featureLabel,110),
    chapterId:typeof value.chapterId==='string'&&/^[a-z0-9-]{1,56}$/.test(value.chapterId)?value.chapterId:'',
    hasCamera:value.hasCamera===true};
}

export function observationNoteOf(record) {
  return record?.origin?.page==='lab' ? normalizeNote(record.origin.state?.observationNote) : null;
}

function observationLabel(inspection, featureLabel) {
  if (!inspection || !Object.hasOwn(labels,inspection.kind) || !Number.isInteger(inspection.index) || inspection.index<0) return '';
  const name=limited(featureLabel,75) || `${labels[inspection.kind]} ${inspection.index+1}`;
  return `${name} · ${comparisonViews[validView(inspection.view)]}`;
}

function compareSnapshotName(slot,name) {
  return `${slot==='before'?'A':'B'} · ${name}`.slice(0,48);
}

export function createObservationNote({model,unit,state,chapterId,featureLabel,title,body,before,after,view}) {
  const cleanTitle=limited(title,48);
  if (!cleanTitle) throw new Error('请填写笔记标题。');
  if (!model) throw new Error('请在投影实验室打开一个模型。');
  const wantsPair=Boolean(before||after);
  if (wantsPair && (!before?.record?.model || !after?.record?.model || before.id===after.id ||
      before.projectId!==after.projectId || !limited(before.name,48) || !limited(after.name,48))) {
    throw new Error('请选择同一个工程的两个不同快照。');
  }
  const reference=crypto.randomUUID();
  const note=normalizeNote({version:1,reference,body,created:Date.now(),modelName:model.name,
    featureLabel:observationLabel(state?.inspection,featureLabel),chapterId,hasCamera:Boolean(state?.camera),
    comparison:wantsPair?{before:before.name,after:after.name,view}:null});
  if (!note) throw new Error('请写一句观察结果。');
  const project=createWorkshopProject({name:cleanTitle,model,unit,origin:{page:'lab',address:'lab',
    state:{...structuredClone(state??{}),observationNote:note}}});
  const snapshots=wantsPair?[['before',before],['after',after]].map(([slot,source])=>{
    const name=compareSnapshotName(slot,source.name);
    const origin=source.record.origin??{page:'workshop',address:'workshop'};
    const {observationNote, ...otherState}=origin.state??{};
    return {id:crypto.randomUUID(),projectId:project.id,name,created:source.created,
      record:{...source.record,id:project.id,name, origin:{...origin,state:{...otherState,observationVersion:{reference,slot}}}}};
  }):[];
  return {project,snapshots};
}

export function observationComparisonRecords(record, snapshots) {
  const note=observationNoteOf(record);
  if (!note?.comparison) return null;
  const found={};
  for (const snapshot of snapshots) {
    const meta=snapshot?.record?.origin?.state?.observationVersion;
    if (meta?.reference===note.reference&&['before','after'].includes(meta.slot)&&snapshot.record.model) {
      found[meta.slot]=snapshot.record;
    }
  }
  return found.before&&found.after ? {before:found.before,after:found.after,view:note.comparison.view} : null;
}

function metadata(note) {
  return [note.modelName, note.featureLabel || '整体观察', note.hasCamera?'含三维视角':''].filter(Boolean).join(' · ');
}

export function observationNoteMarkup(record) {
  const note=observationNoteOf(record);
  if (!note) return '';
  return `<aside class="obs-reopened" aria-label="这次观察的笔记"><div><p class="obs-meta">${escape(metadata(note))}</p>
    <h2>${escape(record.name)}</h2><p class="obs-body">${escape(note.body)}</p></div>
    <a href="#progress">回到观察笔记</a></aside>`;
}

async function withStore(callback) {
  const store=await openWorkshopProjects();
  try { return await callback(store); }
  finally { store.close(); }
}

function announceChange(id) {
  document.dispatchEvent(new CustomEvent('workshop-library-changed',{detail:{id}}));
}

export function mountObservationNoteComposer(root,options) {
  const {model,state,featureLabel,onSaved,toast}=options;
  const label=observationLabel(state?.inspection,featureLabel);
  root.innerHTML=`<h2 class="modal-title">写一条观察笔记</h2>
    <p class="obs-meta">${escape(model?.name??'当前模型')} · ${escape(label||'整体观察')}${state?.camera?' · 已记录三维视角':''}</p>
    <form class="obs-form" data-observation-note-form>
      <label>笔记标题<input name="title" required maxlength="48" value="${escape(limited(`${model?.name??'模型'} · 观察笔记`,48))}"></label>
      <label>我观察到了什么<textarea name="body" rows="4" required maxlength="${lengthLimit}" placeholder="例如，只改 Y 后主视点留在原位，俯视和左视一起变化。"></textarea></label>
      <details class="obs-pair"><summary>附上两版工程快照</summary>
        <label>来源工程<select name="pairs" disabled><option value="">打开后列出工程</option></select></label>
        <div class="obs-pair-grid" data-obs-pair-grid hidden>
          <label>A 基准快照<select name="before"></select></label>
          <label>B 对照快照<select name="after"></select></label>
          <label>对照视图<select name="view">${Object.entries(comparisonViews).map(([id,name])=>
            `<option value="${id}"${id===validView(state?.inspection?.view)?' selected':''}>${name}</option>`).join('')}</select></label>
        </div>
        <p class="obs-status" data-obs-pair-status aria-live="polite">可以选同一工程里已命名的 A、B 快照。</p>
      </details>
      <div class="obs-actions"><button type="submit" class="primary">保存笔记和观察位置</button></div>
      <p class="obs-status" role="status"></p>
    </form>`;
  const form=root.querySelector('[data-observation-note-form]');
  const pair=form.querySelector('details');
  const projects=form.elements.namedItem('pairs');
  const before=form.elements.namedItem('before'), after=form.elements.namedItem('after');
  const pairGrid=form.querySelector('[data-obs-pair-grid]');
  const pairStatus=form.querySelector('[data-obs-pair-status]');
  const status=form.querySelector('[role=status]');
  const submit=form.querySelector('button[type=submit]');
  let displayed=false, loading=false, request=0;
  pair.addEventListener('toggle',async()=>{
    if (!pair.open || displayed) return;
    displayed=true;
    pairStatus.textContent='正在读取本地工程…';
    try {
      const rows=await withStore(store=>store.list());
      if (!form.isConnected) return;
      const candidates=rows.filter(row=>row.hasModel&&!row.hasObservationNote);
      projects.replaceChildren(new Option('暂不附快照',''),...candidates.map(row=>new Option(row.name,row.id)));
      projects.disabled=!candidates.length;
      pairStatus.textContent=candidates.length?'先选来源工程，再选择两个命名快照。':'可先去「我的工程」保存两个快照。';
    } catch (error) {
      pairStatus.textContent=error.message||'暂时无法读取工程。';
      displayed=false;
    }
  });
  projects.addEventListener('change',async()=>{
    const id=projects.value;
    const token=++request;
    pairGrid.hidden=true;
    before.replaceChildren();
    after.replaceChildren();
    loading=Boolean(id);
    submit.disabled=loading;
    if (!id) { pairStatus.textContent='未选取快照对照。'; return; }
    pairStatus.textContent='正在读取快照…';
    try {
      const rows=(await withStore(store=>store.listSnapshots(id))).filter(row=>row.hasModel);
      if (!form.isConnected||token!==request) return;
      if (rows.length<2) {
        pairStatus.textContent='这个工程需要至少两个有模型的命名快照。可先保存当前观察。';
        return;
      }
      for (const field of [before,after]) field.replaceChildren(...rows.map(row=>new Option(`${row.name} · ${dateText(row.created)}`,row.id)));
      before.value=rows.at(-1).id;
      after.value=rows[0].id;
      pairGrid.hidden=false;
      pairStatus.textContent='保存时会把这两版快照附在笔记中。';
    } catch (error) {
      if (token===request) pairStatus.textContent=error.message||'暂时无法读取快照。';
    } finally {
      if (token===request) { loading=false; submit.disabled=false; }
    }
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if (loading||submit.disabled) return;
    const values=new FormData(form);
    const beforeId=before.value, afterId=after.value;
    if (beforeId && beforeId===afterId) { status.textContent='A 和 B 请选择不同的快照。'; return; }
    submit.disabled=true;
    status.textContent='正在保存这次观察…';
    try {
      const project=await withStore(async store=>{
        const [a,b]=beforeId&&afterId ? await Promise.all([store.loadSnapshot(beforeId),store.loadSnapshot(afterId)]) : [];
        if ((beforeId||afterId)&&(!a||!b)) throw new Error('有一版快照已不可用，请重新选择。');
        const bundle=createObservationNote({...options,title:values.get('title'),body:values.get('body'),
          before:a,after:b,view:values.get('view')});
        bundle.project.revision=await store.save(bundle.project,0,bundle.snapshots);
        return bundle.project;
      });
      announceChange(project.id);
      if (form.isConnected) onSaved?.(project);
      toast?.('观察笔记已保存，可在「我的进步」复现。');
    } catch (error) {
      if (form.isConnected) { status.textContent=error.message||'未能保存观察笔记。'; submit.disabled=false; }
    }
  });
}

export function observationNotesMarkup() {
  return '<section class="content-card observation-notes" id="observation-notes" aria-labelledby="observation-notes-title" data-progress-observation-notes></section>';
}

async function readNotes(store) {
  const rows=(await store.list()).filter(row=>row.hasObservationNote);
  const notes=[];
  for (let i=0;i<rows.length;i+=5) {
    const records=await Promise.all(rows.slice(i,i+5).map(row=>store.load(row.id)));
    for (const record of records) {
      const note=observationNoteOf(record);
      if (note) notes.push({id:record.id, name:record.name, note});
    }
  }
  return notes.sort((a,b)=>b.note.created-a.note.created);
}

function noteCard({id,name,note},chapterTitle) {
  const {comparison}=note;
  return `<li class="obs-note" data-obs-id="${escape(id)}">
    <div class="obs-note-head"><h3>${escape(name)}</h3><time datetime="${new Date(note.created).toISOString()}">${dateText(note.created)}</time></div>
    <p class="obs-meta">${escape(metadata(note))}${chapterTitle?` · ${escape(chapterTitle)}`:''}</p>
    <p class="obs-body">${escape(note.body)}</p>
    ${comparison?`<p class="obs-meta">A ${escape(comparison.before)} · B ${escape(comparison.after)}</p>`:''}
    <div class="obs-actions"><a class="obs-resume" href="#lab/project/${escape(id)}">复现这次观察</a>
      ${comparison?'<button type="button" data-obs-action="compare">查看两版对照</button>':''}
      <button type="button" data-obs-action="export">导出笔记工程</button></div>
    <details class="obs-edit"><summary>编辑笔记</summary>
      <form class="obs-form" data-obs-edit><label>笔记标题<input name="title" maxlength="48" required value="${escape(name)}"></label>
      <label>观察笔记<textarea name="body" rows="3" required maxlength="${lengthLimit}">${escape(note.body)}</textarea></label>
      <button type="submit">保存文字修改</button></form>
    </details>
    <details class="obs-edit"><summary>移除笔记</summary><p>移除这条笔记，关联的模型与快照仍保存在「我的工程」。</p>
      <button type="button" data-obs-action="remove">确认移除笔记</button></details>
    <p class="obs-status" data-obs-message role="status"></p><div data-obs-compare></div>
  </li>`;
}

async function pairedSnapshots(store,id) {
  const catalog=await store.listSnapshots(id);
  return (await Promise.all(catalog.map(row=>store.loadSnapshot(row.id)))).filter(Boolean);
}

function downloadNote(name,text) {
  const blob=new Blob([text],{type:'application/json'});
  if (blob.size>PROJECT_FILE_LIMIT) throw new Error('此笔记工程超过 100 MB，无法打包。');
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;
  link.download=`${name.replace(/[\\/:*?"<>|]/g,'-')}.viewlab.json`;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function mountObservationNotes(root,{getChapterLabel,toast}={}) {
  if (typeof root?.querySelector!=='function') return;
  const events=new AbortController();
  const {signal}=events;
  root.innerHTML=`<div class="obs-list-head"><div><h2 id="observation-notes-title">观察笔记</h2>
      <p>把理解写下来，再回到当时的模型、视角与图线。</p></div><a href="#lab">去投影实验室写笔记</a></div>
    <label class="obs-search">搜索笔记<input type="search" placeholder="输入名称、图线或笔记里的词"></label>
    <p data-obs-list-status class="obs-status" role="status">正在读取本地笔记…</p>
    <ul class="obs-list" data-obs-list></ul><button type="button" data-obs-more hidden>显示更多</button>`;
  const search=root.querySelector('input[type=search]');
  const list=root.querySelector('[data-obs-list]');
  const status=root.querySelector('[data-obs-list-status]');
  const more=root.querySelector('[data-obs-more]');
  const active=()=>!signal.aborted&&root.isConnected;
  let entries=[], limit=8, request=0;
  function render() {
    const term=search.value.trim().toLowerCase();
    const matches=entries.filter(({name,note})=>[name,note.body,note.modelName,note.featureLabel,note.chapterId]
      .some(text=>text.toLowerCase().includes(term)));
    status.textContent=matches.length?`找到 ${matches.length} 条笔记，显示 ${Math.min(limit,matches.length)} 条。`
      :entries.length?'没有匹配的笔记。':'还没有笔记。可以在投影实验室选一根棱线再记录。';
    list.innerHTML=matches.slice(0,limit).map(entry=>noteCard(entry,
      entry.note.chapterId?getChapterLabel?.(entry.note.chapterId):'')).join('');
    more.hidden=matches.length<=limit;
  }
  async function refresh() {
    const token=++request;
    try {
      const next=await withStore(readNotes);
      if (!active()||token!==request) return;
      entries=next;
      render();
    } catch (error) {
      if (active()) status.textContent=error.message || '无法读取此浏览器里的观察笔记。';
    }
  }
  async function perform(card,control,operation) {
    const id=card.dataset.obsId;
    const message=card.querySelector('[data-obs-message]');
    control.disabled=true;
    message.textContent='';
    try {
      await withStore(async store=>{
        const record=await store.load(id);
        if (!observationNoteOf(record)) throw new Error('没有找到这条观察笔记。');
        await operation(store,record,message);
      });
    } catch(error) {
      if (active()&&card.isConnected) message.textContent=error.message||'这次操作没有完成。';
    } finally {
      if (active()&&card.isConnected) control.disabled=false;
    }
  }
  search.addEventListener('input',()=>{limit=8;render();},{signal});
  more.addEventListener('click',()=>{limit+=8;render();},{signal});
  list.addEventListener('submit',event=>{
    const form=event.target.closest('form[data-obs-edit]');
    if (!form) return;
    event.preventDefault();
    const data=new FormData(form);
    const name=limited(data.get('title'),48), body=limited(data.get('body'),lengthLimit);
    if (!name||!body) return;
    const card=form.closest('[data-obs-id]');
    perform(card,form.querySelector('button'),async(store,record)=>{
      const origin={...record.origin,state:{...record.origin.state,observationNote:{...observationNoteOf(record),body}}};
      await store.save({...record,name,origin,updated:Date.now()},record.revision);
      announceChange(record.id);
      if (active()) { await refresh();toast?.('笔记文字已修改。'); }
    });
  },{signal});
  list.addEventListener('click',event=>{
    const button=event.target.closest('[data-obs-action]');
    if (!button || button.disabled) return;
    const card=button.closest('[data-obs-id]');
    const action=button.dataset.obsAction;
    perform(card,button,async(store,record,message)=>{
      if (action==='remove') {
        const {observationNote,...state}=record.origin.state;
        await store.save({...record,origin:{...record.origin,state},updated:Date.now()},record.revision);
        announceChange(record.id);
        if (active()) { await refresh();toast?.('笔记已移除，模型仍可在「我的工程」打开。'); }
        return;
      }
      const snapshots=await pairedSnapshots(store,record.id);
      if (!active()||!card.isConnected) return;
      if (action==='export') {
        downloadNote(record.name,exportWorkshopProject(record,snapshots));
        message.textContent='笔记工程已导出。可从「我的工程」导入。';
      } else if (action==='compare') {
        const pair=observationComparisonRecords(record,snapshots);
        if (!pair) throw new Error('附带的快照不完整。观察笔记仍可单独打开。');
        card.querySelector('[data-obs-compare]').innerHTML=comparisonMarkup(compareProjectModels(pair.before,pair.after,pair.view));
      }
    });
  },{signal});
  refresh();
  return ()=>events.abort();
}
