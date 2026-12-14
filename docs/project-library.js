import {MODELS, thumbnailSVG} from './engine.js?v=20261130-learning-v21-r2';
import {buildProject, INITIAL_MODELS, newProject, validateProject} from './builder-core.js';
import {primitiveThumbnail} from './primitives.js';
import {compareProjectModels,comparisonMarkup,comparisonViews} from './project-library-compare.js?v=20261202-v28';
import {
  createWorkshopProject, exportWorkshopProject, importWorkshopArchive, isLibraryProjectId,
  openWorkshopProjects, PROJECT_FILE_LIMIT, unpackWorkshopModel,
} from './workshop-projects.js?v=20261202-v29';

export {isLibraryProjectId};
export async function saveLibraryProject(options) {
  const project = createWorkshopProject(options);
  const store = await openWorkshopProjects();
  try {
    project.revision = await store.save(project,project.revision);
    return project;
  } finally {
    store.close();
  }
}

const labels = {
  workshop:'工程制图',lab:'投影实验室',builder:'模型定制',completion:'两视图补全',
  intersection:'相贯线实验室',course:'课程实验',
};
const kinds = {all:'全部来源',builtin:'投影示例',preset:'可定制预设',saved:'我的模型',project:'存档模型',recent:'最近使用',favorite:'已收藏'};
const escape = value => String(value).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const formatDate = new Intl.DateTimeFormat('zh-CN',{dateStyle:'medium',timeStyle:'short'});
const dateLabel = stamp => Number.isFinite(stamp) ? formatDate.format(stamp) : '';
const matches = (query,...fields) => fields.join(' ').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
const prefsKey = 'view-lab-model-library-v1';
function loadPreferences() {
  try {
    const value = JSON.parse(localStorage.getItem(prefsKey));
    if (value && Array.isArray(value.recent) && Array.isArray(value.favorites)) return value;
  } catch {}
  return {recent:[],favorites:[]};
}
function savePreferences(value) {
  try { localStorage.setItem(prefsKey,JSON.stringify(value)); } catch {}
}
function loadBuilderModels() {
  try {
    const entries = JSON.parse(localStorage.getItem('view-lab-custom-models-v1'));
    const projects = Array.isArray(entries) ? entries : [];
    const current = JSON.parse(localStorage.getItem('view-lab-builder-draft-v1'));
    const sources = current ? [{id:'current-draft',state:current,note:'当前定制草稿'},...projects] : projects;
    return sources.flatMap(item => {
      try {
        if (typeof item?.id !== 'string') return [];
        const state = validateProject(item.state);
        return [{key:'saved:'+item.id,kind:'saved',name:state.name,state,note:item.note}];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  }
}

function fromBuilderState(state,key) {
  const result = buildProject(state);
  if (result.empty) {
    result.geometry.dispose();
    throw new Error('这个草稿目前没有实体。请先在模型定制里补一个实体。');
  }
  return {
    id:key,name:result.state.name,level:'自定义',geometry:result.geometry,analytic:result.analytic,
    edgePositions:result.edgePositions,silhouetteEdges:result.silhouetteEdges,smooth:result.smooth,
    builderState:result.state,origin:result.origin,
  };
}

function download(name, data) {
  const file = new Blob([data],{type:'application/json'});
  if (file.size > PROJECT_FILE_LIMIT) throw new Error('含快照的工程文件超过 100 MB。');
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

const modelCard = (source,favorite) => `<article class="model-library-card">
  ${source.thumbnail ?? ''}
  <div class="model-library-detail"><span>${escape(source.kind==='current'?'当前模型':kinds[source.kind])}</span>
    <h3>${escape(source.name)}</h3>${source.note ? `<p>${escape(source.note)}</p>` : ''}
  </div><div class="project-library-actions">
    <button type="button" data-model-pick="${escape(source.key)}">使用模型</button>
    ${source.kind==='current'?'':`<button type="button" data-model-favorite="${escape(source.key)}" aria-pressed="${favorite}">${favorite?'已收藏':'收藏'}</button>`}
  </div></article>`;

function mountModels(root,{getCurrentModel,onPickModel,onUpload,toast}) {
  const events = new AbortController();
  const {signal} = events;
  const prefs = loadPreferences();
  const model = getCurrentModel?.();
  const base = [
    ...(model ? [{key:'current',kind:'current',name:model.name,model}] : []),
    ...MODELS.map(sample=>({key:'builtin:'+sample.id,kind:'builtin',name:sample.name,model:sample,
      thumbnail:thumbnailSVG(sample),note:sample.desc})),
    ...INITIAL_MODELS.map(sample=>({key:'preset:'+sample.id,kind:'preset',name:sample.name,preset:sample.id,
      thumbnail:primitiveThumbnail(sample.id),note:sample.group==='curved'?'曲面基本体':'可调整尺寸后定制'})),
    ...loadBuilderModels(),
  ];
  let store = null;
  let sources = [...base];
  let choosing = false;
  root.innerHTML = `<section class="project-library model-library" aria-label="模型库">
    <div class="page-heading"><div><h1>模型库</h1><p>搜索示例、可定制形体、我的模型和工程中保存的立体。</p></div></div>
    <div class="project-library-filter">
      <label>搜索模型<input type="search" placeholder="输入名称，如 圆柱、槽、安装板" data-model-search></label>
      <label>来源<select data-model-filter>${Object.entries(kinds).map(([key,name])=>`<option value="${key}">${name}</option>`).join('')}</select></label>
      ${onUpload?'<button type="button" data-model-upload>导入自己的模型</button>':''}
      <button type="button" data-page="builder">模型定制</button>
      <button type="button" data-action="sample-model">下载高度矩阵样例</button>
    </div>
    <p role="status" data-model-status></p>
    <div class="model-library-grid" data-model-results></div>
  </section>`;
  const search = root.querySelector('[data-model-search]');
  const filter = root.querySelector('[data-model-filter]');
  const results = root.querySelector('[data-model-results]');
  const status = root.querySelector('[data-model-status]');
  function render() {
    let visible = sources.filter(source=>matches(search.value,source.name,kinds[source.kind],source.note ?? ''));
    const kind = filter.value;
    if (kind === 'recent') {
      visible = prefs.recent.map(key=>visible.find(source=>source.key===key)).filter(Boolean);
    } else if (kind === 'favorite') {
      visible = visible.filter(source=>prefs.favorites.includes(source.key));
    } else if (kind !== 'all') visible = visible.filter(source=>source.kind===kind);
    status.textContent = visible.length ? `${visible.length} 个模型` : '当前筛选下没有模型。';
    results.innerHTML = visible.map(source=>modelCard(source,prefs.favorites.includes(source.key))).join('');
  }
  search.addEventListener('input',render,{signal});
  filter.addEventListener('change',render,{signal});
  root.addEventListener('click',async event=>{
    if (choosing) return;
    if (event.target.closest('[data-model-upload]')) {
      onUpload?.();
      return;
    }
    const starred = event.target.closest('[data-model-favorite]')?.dataset.modelFavorite;
    if (starred) {
      prefs.favorites = prefs.favorites.includes(starred) ? prefs.favorites.filter(key=>key!==starred) : [...prefs.favorites,starred];
      savePreferences(prefs);
      render();
      [...results.querySelectorAll('[data-model-favorite]')].find(button=>button.dataset.modelFavorite===starred)?.focus();
      return;
    }
    const key = event.target.closest('[data-model-pick]')?.dataset.modelPick;
    const source = key && sources.find(item=>item.key===key);
    if (!source) return;
    choosing = true;
    try {
      const record = source.projectId ? await store.load(source.projectId) : null;
      if (signal.aborted) return;
      const chosen = source.model ??
        (record ? unpackWorkshopModel(record.model) :
          source.state || source.preset ? fromBuilderState(source.state ?? newProject(source.preset),source.key) : null);
      if (!chosen) throw new Error('模型暂时无法打开。');
      if (key !== 'current') {
        prefs.recent = [key,...prefs.recent.filter(item=>item!==key)].slice(0,20);
        savePreferences(prefs);
      }
      await onPickModel?.(chosen,{builderState:chosen.builderState,unit:record?.unit ?? chosen.mmPerUnit ?? 1,record});
    } catch (error) {
      if (!signal.aborted) toast?.(error.message || '模型没有加载。');
    } finally {
      choosing = false;
    }
  },{signal});
  render();
  openWorkshopProjects().then(async opened=>{
    if (signal.aborted) { opened.close(); return; }
    store = opened;
    const rows = await store.list();
    if (signal.aborted) return;
    sources = [...base,...rows.filter(row=>row.hasModel!==false).map(row=>({
      key:'project:'+row.id,kind:'project',name:row.name,projectId:row.id,note:labels[row.source],
    }))];
    render();
  }).catch(()=>{
    if (!signal.aborted) status.textContent = '本地工程库暂不可用。仍可选用示例和模型定制预设。';
  });
  return ()=>{ events.abort(); store?.close(); };
}

const projectRow = (row,active) => `<li><button type="button" data-project-select="${escape(row.id)}" aria-pressed="${active}">
  <strong>${escape(row.name)}</strong><small>${escape(labels[row.source] ?? labels.workshop)} · ${escape(dateLabel(row.updated))}</small>
</button></li>`;
const versionRow = version => `<li><strong>${escape(version.name)}</strong><small>${escape(dateLabel(version.created))}</small>
  <button type="button" data-project-copy-version="${escape(version.id)}">打开此快照副本</button></li>`;

function mountProjects(root,{onOpenProject,toast}) {
  const events = new AbortController();
  const {signal} = events;
  let store = null;
  let rows = [];
  let selected = null;
  let versions = [];
  let request = 0;
  let busy = false;
  root.innerHTML = `<section class="project-library" aria-labelledby="project-library-title">
    <div class="page-heading"><div><h1 id="project-library-title">我的工程</h1>
      <p>在此打开保存在浏览器的工程，给改动前后的状态命名，并用同一个视图对比。</p></div>
      <button type="button" data-project-import disabled>导入工程 JSON</button>
      <input type="file" accept=".json,.viewlab,application/json" data-project-file hidden>
    </div>
    <div class="project-library-layout">
      <aside><label>搜索工程<input type="search" data-project-search placeholder="输入工程名称"></label>
        <p role="status" data-project-status>正在读取本地工程…</p><ul data-project-list class="project-library-list"></ul></aside>
      <div data-project-details></div>
    </div>
  </section>`;
  const search = root.querySelector('[data-project-search]');
  const list = root.querySelector('[data-project-list]');
  const panel = root.querySelector('[data-project-details]');
  const status = root.querySelector('[data-project-status]');
  const fileInput = root.querySelector('[data-project-file]');
  const importButton = root.querySelector('[data-project-import]');
  const notice = text=>{status.textContent=text;};
  function renderList() {
    if (!store) return;
    const filtered = rows.filter(row=>matches(search.value,row.name,labels[row.source] ?? ''));
    list.innerHTML = filtered.map(row=>projectRow(row,row.id===selected?.id)).join('');
    notice(filtered.length ? `${filtered.length} 个工程` : rows.length ? '未找到匹配的工程。' : '还没有工程。可从工具里保存当前工作，或在此导入工程文件。');
  }
  function renderDetails() {
    if (!selected) { panel.replaceChildren(); return; }
    const recovery=selected.origin?.state?.recovery;
    const validVersions = versions.filter(row=>row.hasModel);
    const compareOptions = [
      ...(selected.model ? [{id:'current',name:'当前保存'}] : []),...validVersions,
    ];
    const options = defaultId => compareOptions.map(item=>
      `<option value="${escape(item.id)}"${item.id===defaultId?' selected':''}>${escape(item.name)}</option>`).join('');
    panel.innerHTML = `<article class="project-library-details">
      <header><h2>${escape(selected.name)}</h2><p>${escape(labels[selected.origin?.page] ?? labels.workshop)} · ${escape(dateLabel(selected.updated))}</p>${recovery?`<p>恢复自 ${escape(recovery.name||'原工程')} · ${Number.isSafeInteger(recovery.revision)?`原工程第 ${recovery.revision} 版`:'原版本未知'}</p>`:''}</header>
      <div class="project-library-actions"><button type="button" data-project-open>继续编辑</button>
        <button type="button" data-project-export>导出工程与快照</button></div>
      <form class="project-library-filter" data-project-rename>
        <label>工程名称<input name="name" value="${escape(selected.name)}" maxlength="48" required></label>
        <button type="submit">重命名</button>
      </form>
      <section class="project-library-versions" aria-label="工程快照">
        <h3>命名快照</h3><form class="project-library-filter" data-project-snapshot>
          <label>快照名称<input name="name" maxlength="48" placeholder="${versions.length?'如 挖孔后':'如 挖孔前'}" required></label>
          <button type="submit">保存当前版本为快照</button>
        </form>
        ${versions.length ? `<ul>${versions.map(versionRow).join('')}</ul>` : '<p>还没有快照。编辑前后各保存一次即可比较。</p>'}
      </section>
      ${compareOptions.length>=2 ? `<section class="project-library-versions" aria-label="工程版本对比">
        <h3>版本对比</h3><form class="project-library-filter" data-project-compare>
          <label>A 基准<select name="before">${options(compareOptions.at(-1).id)}</select></label>
          <label>B 对照<select name="after">${options(compareOptions[0].id)}</select></label>
          <label>视图<select name="view">${Object.entries(comparisonViews).map(([id,name])=>`<option value="${id}">${name}</option>`).join('')}</select></label>
          <button type="submit">叠图与尺寸对比</button>
        </form><div data-project-comparison-output aria-live="polite"></div>
      </section>` : ''}
    </article>`;
  }
  async function activate(id) {
    if (!store || !isLibraryProjectId(id)) return;
    const token = ++request;
    const [record,snapshots] = await Promise.all([store.load(id),store.listSnapshots(id)]);
    if (signal.aborted || token!==request) return;
    if (!record) throw new Error('找不到这个工程。');
    selected = record;
    versions = snapshots;
    renderList();
    renderDetails();
  }
  async function refresh(id) {
    rows = await store.list();
    if (signal.aborted) return;
    const next = id ?? selected?.id ?? rows[0]?.id;
    if (next) await activate(next);
    else renderList();
  }
  async function run(action) {
    if (!store || busy) return;
    busy = true;
    try { await action(); }
    catch (error) {
      if (!signal.aborted) toast?.(error.message || '工程操作没有完成。');
    } finally {
      busy = false;
    }
  }
  search.addEventListener('input',renderList,{signal});
  document.addEventListener('workshop-library-changed',event=>{
    if (!store) return;
    const id=event.detail?.id;
    if (!selected||selected.id===id) run(()=>refresh(id));
  },{signal});
  root.addEventListener('click',event=>{
    const target = event.target.closest('button');
    if (!target) return;
    if (target.matches('[data-project-import]')) fileInput.click();
    const id = target.dataset.projectSelect;
    if (id) run(()=>activate(id));
    if (!selected) return;
    if (target.matches('[data-project-open]')) run(()=>onOpenProject?.(selected));
    if (target.matches('[data-project-export]')) run(async()=>{
      const latest = await store.load(selected.id);
      const entries = await store.listSnapshots(selected.id);
      const snapshots = await Promise.all(entries.map(entry=>store.loadSnapshot(entry.id)));
      if (!signal.aborted) download(`${latest.name}.viewlab.json`,exportWorkshopProject(latest,snapshots.filter(Boolean)));
    });
    if (target.dataset.projectCopyVersion) run(async()=>{
      const snapshot = await store.loadSnapshot(target.dataset.projectCopyVersion);
      if (!snapshot) throw new Error('找不到这个快照。');
      const record = {...snapshot.record,id:crypto.randomUUID(),revision:0,updated:Date.now(),
        name:`${snapshot.name} · 副本`.slice(0,48)};
      record.revision = await store.save(record,0);
      if (!signal.aborted) await onOpenProject?.(record);
    });
  },{signal});
  root.addEventListener('submit',event=>{
    const form = event.target;
    if (!form.matches('[data-project-rename],[data-project-snapshot],[data-project-compare]')) return;
    event.preventDefault();
    const data = new FormData(form);
    if (form.matches('[data-project-rename]')) run(async()=>{
      const name = String(data.get('name')).trim().slice(0,48);
      if (!name) throw new Error('请填写工程名称。');
      const record = {...selected,name,updated:Date.now()};
      await store.save(record,record.revision);
      await refresh(record.id);
      toast?.('工程名称已更新。');
    });
    if (form.matches('[data-project-snapshot]')) run(async()=>{
      await store.snapshot(selected.id,data.get('name'),selected.revision);
      await refresh(selected.id);
      toast?.('已保存命名快照。');
    });
    if (form.matches('[data-project-compare]')) run(async()=>{
      const before = data.get('before'), after = data.get('after');
      if (before===after) throw new Error('请选择两个不同的版本。');
      const lookup = async id => id==='current' ? selected : (await store.loadSnapshot(id))?.record;
      const [first,second] = await Promise.all([lookup(before),lookup(after)]);
      if (!first || !second) throw new Error('有一个版本没有载入。');
      if (!signal.aborted) panel.querySelector('[data-project-comparison-output]').innerHTML =
        comparisonMarkup(compareProjectModels(first,second,data.get('view')));
    });
  },{signal});
  fileInput.addEventListener('change',()=>{
    const [file] = fileInput.files;
    fileInput.value = '';
    if (!file) return;
    run(async()=>{
      if (file.size > PROJECT_FILE_LIMIT) throw new Error('工程文件过大（上限 100 MB）。');
      const {project,snapshots} = importWorkshopArchive(await file.text());
      await store.save(project,0,snapshots);
      await refresh(project.id);
      toast?.('已导入为新工程。');
    });
  },{signal});
  openWorkshopProjects().then(async opened=>{
    if (signal.aborted) { opened.close(); return; }
    store = opened;
    await refresh();
    if (!signal.aborted) importButton.disabled = false;
  }).catch(()=>{
    if (!signal.aborted) notice('浏览器本地工程库暂不可用。');
  });
  return ()=>{ events.abort(); store?.close(); };
}

export function mountProjectLibrary(root, options) {
  return options.view === 'models' ? mountModels(root,options) : mountProjects(root,options);
}
