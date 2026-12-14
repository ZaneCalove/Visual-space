import { MODELS } from './engine.js?v=20261130-learning-v21-r2';
import { buildProject, INITIAL_MODELS, newProject } from './builder-core.js';
import {
  createWorkshopProject, exportWorkshopProject, importWorkshopArchive, openWorkshopProjects, packWorkshopModel, PROJECT_FILE_LIMIT, unpackWorkshopModel,
} from './workshop-projects.js?v=20261202-v29';
import {mainDirection, mainDirections, orientWorkshopModel, reconcileWorkshopMarks, unitScale} from './workshop-geometry.js?v=20261202-v29';
import {MAX_WORKSHOP_SECTIONS, refreshWorkshopSections} from './workshop-views.js?v=20261202-v29';
import {replayMachining} from './workshop-modeling-core.js?v=20261202-v29';
import {contourProfileCut, createContourProfile, refreshContourProfiles} from './workshop-contour-profile.js?v=20261130-site-flow-v25';
import {focusMeshDiagnostics,showMeshDiagnostics} from './mesh-diagnostics-panel.js';

const tools = [
  { id: 'views', name: '剖切与投影', file: () => import('./workshop-views.js?v=20261202-v29'), mount: 'mountWorkshopViews' },
  { id: 'reconstruction', name: '对齐与反建', file: () => import('./workshop-reconstruction.js?v=20261202-v29'), mount: 'mountWorkshopReconstruction' },
  { id: 'modeling', name: '精细建模', file: () => import('./workshop-modeling.js?v=20261130-learning-v21-r2'), mount: 'mountWorkshopModeling' },
  { id: 'net', name: '展开与纸模', file: () => import('./workshop-net.js?v=20261130-site-flow-v25'), mount: 'mountWorkshopNet' },
  { id: 'sheet', name: '标注与图纸', file: () => import('./workshop-sheet.js?v=20261202-v29'), mount: 'mountWorkshopSheet' },
  { id: 'completion', name: '两视图原稿', file: () => import('./completion.js?v=20261202-v29'), mount: 'mountCompletion' },
];

export const escapeWorkshopText = value => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));

export function workshopDownload(name, contents, mime) {
  const url = URL.createObjectURL(new Blob([contents], { type: mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function customSources() {
  const sources = [];
  try {
    const draft = JSON.parse(localStorage.getItem('view-lab-builder-draft-v1'));
    if (draft?.version === 1) sources.push({ id: 'draft', name: '模型定制的当前草稿', state: draft });
    const models = JSON.parse(localStorage.getItem('view-lab-custom-models-v1'));
    if (Array.isArray(models)) {
      for (const [index, item] of models.slice(0, 30).entries()) {
        if (item?.state?.version === 1) sources.push({ id: `saved:${index}`, name: item.state.name, state: item.state });
      }
    }
  } catch {
    // The existing builder can still open its project files if storage is unavailable.
  }
  return sources;
}

function buildSource(state, id, name) {
  const result = buildProject(state);
  if (result.empty) {
    result.geometry.dispose();
    throw new Error('这个模型中还没有实体。');
  }
  return { ...result, builderState: result.state, id, name, level: '自定义' };
}

export function mountWorkshop(root, { getModel, setModel, toast, handoff = null, initialTool = null,
  courseDemo = null, onToolChange = null, onCourseReport = null, onCourseToolAccess = null,
  onCourseSnapshot = null, initialCourseProject = null, onCourseProjectSnapshot = null,
  restoreCourseTool = true, courseStepMode = null, initialProjectId = null, initialProject = null, onProjectChange = null,
  initialViewMode = null, courseFeature = null, onEditSource = null }) {
  const isCourseDemo = typeof courseDemo === 'string' && courseDemo.length > 0;
  const receiveCourseReport = isCourseDemo ? onCourseReport : null;
  const personalOnly = isCourseDemo ? 'hidden' : '';
  const initialModel = handoff?.model || getModel();
  const samples = INITIAL_MODELS.filter(item => item.group === 'curved');
  const custom = isCourseDemo ? [] : customSources();
  const options = [
    { id: 'current', name: `当前 · ${initialModel.name}` },
    ...MODELS.map(({ id, name }) => ({ id, name })),
    ...samples.map(({ id, name }) => ({ id: `shape:${id}`, name })),
    ...custom.map(({ id, name }) => ({ id, name })),
  ];
  const loaded = new Map();
  let cleanup = null;
  let request = 0;
  let selectedSource = 'current';
  let activeModel = initialModel;
  let mountedTool = null;
  let previousModel = null;
  let project = null;
  let store = null;
  let dirty = false;
  let saving = Promise.resolve(true);
  let saveTimer = 0;
  let ready = false;
  let switching = false;
  let disposed = false;
  let courseGeometry = null;
  const events = new AbortController();

  root.innerHTML = `
    <div class="page-heading workshop-heading">
      <div><h1>工程制图工具</h1><p>选一个模型，观察它怎样投影、剖切与展开，再把结果排到图纸上。</p></div>
      <div class="heading-action"><button type="button" data-page="lab">去投影实验室</button></div>
    </div>
    <div class="workshop-shell">
      <section class="workshop-project wk-toolbar" aria-label="${isCourseDemo ? '讲义示例工程' : '本地制图工程'}">
        <label ${personalOnly}>我的工程<select data-wk-project disabled><option>正在读取工程…</option></select></label>
        <label>工程名称<input data-wk-project-name type="text" maxlength="48" disabled></label>
        <button type="button" data-wk-project-action="save" disabled ${personalOnly}>保存工程</button>
        <button type="button" data-wk-project-action="new" disabled ${personalOnly}>新建工程</button>
        <button type="button" data-wk-project-action="copy" hidden>另存当前副本</button>
        <button type="button" data-wk-project-action="export" disabled title="保存可在另一浏览器继续编辑的工程文件">${isCourseDemo ? '导出示例工程' : '导出工程'}</button>
        <button type="button" data-wk-project-action="import" disabled ${personalOnly}>导入工程</button>
        <label ${personalOnly}>快照名称<input data-wk-snapshot-name type="text" maxlength="48" placeholder="如 钻孔前" disabled></label>
        <button type="button" data-wk-project-action="snapshot" disabled ${personalOnly}>保存快照</button>
        ${isCourseDemo ? '<button type="button" data-wk-project-action="save-demo" disabled>保存到我的工程</button>' : ''}
        <button type="button" data-page="projects">查看我的工程</button><button type="button" data-wk-source-edit hidden></button>
        <input type="file" data-wk-project-file accept=".json,.viewlab,application/json" hidden>
        <span data-wk-project-status role="status">${isCourseDemo ? '正在准备讲义示例' : '正在读取本机草稿'}</span>
      </section>
      <div class="workshop-source wk-toolbar">
        <label>工作模型<select data-wk-source>${options.map(option =>
          `<option value="${option.id}">${escapeWorkshopText(option.name)}</option>`).join('')}</select></label>
        <label class="wk-project-unit">1 模型单位 = <input data-wk-unit type="number" min=".001" max="10000" step="any" value="1" aria-label="每模型单位对应的毫米" inputmode="decimal" disabled> mm</label>
        <button type="button" data-wk-unit-apply disabled>应用单位</button>
        <p data-wk-status aria-live="polite"></p>
      </div>
      <section data-wk-mesh-diagnostics hidden aria-label="网格诊断"></section>
      <nav class="workshop-tabs" aria-label="工程制图工具组">${tools.map(tool =>
        `<button type="button" data-wk-group="${tool.id}" disabled ${tool.id === 'completion' ? 'hidden' : ''}>${tool.name}</button>`).join('')}</nav>
      <div class="workshop-body" data-wk-body></div>
    </div>`;
  const picker = root.querySelector('[data-wk-source]');
  const status = root.querySelector('[data-wk-status]');
  const meshPanel = root.querySelector('[data-wk-mesh-diagnostics]');
  const body = root.querySelector('[data-wk-body]');
  const catalog = root.querySelector('[data-wk-project]');
  const projectName = root.querySelector('[data-wk-project-name]');
  const projectStatus = root.querySelector('[data-wk-project-status]');
  const copyButton = root.querySelector('[data-wk-project-action="copy"]');
  const projectFile = root.querySelector('[data-wk-project-file]');
  const snapshotName = root.querySelector('[data-wk-snapshot-name]');
  const unitInput = root.querySelector('[data-wk-unit]');
  const unitButton = root.querySelector('[data-wk-unit-apply]');

  function newProjectRecord(model, tool, name = model.name+' · 制图工程') {
    return createWorkshopProject({model,tool,name});
  }

  async function refreshCatalog() {
    if (!store || disposed) return;
    const rows = (await store.list()).filter(item=>item.hasModel!==false);
    if (disposed) return;
    catalog.replaceChildren(...rows.map(item=>new Option(item.name,item.id)));
    if (!rows.some(item=>item.id===project.id)) catalog.append(new Option(project.name,project.id));
    catalog.value = project.id;
  }

  function saveCourseSnapshot(immediate=false) {
    if(!isCourseDemo||!project||!onCourseProjectSnapshot)return;
    clearTimeout(saveTimer);
    saveTimer=null;
    onCourseProjectSnapshot(structuredClone(project),{immediate});
  }

  function saveNow() {
    if(isCourseDemo){
      saveCourseSnapshot(true);
      return saving;
    }
    clearTimeout(saveTimer);
    if (!store || !project || !dirty) return saving;
    dirty = false;
    const record = project;
    const snapshot = structuredClone({...record,updated:Date.now()});
    saving = saving.then(async () => {
      try {
        record.revision = await store.save(snapshot,record.revision);
        if (project===record && !disposed && !dirty) projectStatus.textContent = '已保存到此浏览器';
        if (!disposed && project===record) {
          copyButton.hidden = true;
          const known = [...catalog.options].find(option=>option.value===record.id);
          if (known) known.textContent = record.name;
        }
        return true;
      } catch (error) {
        if (project===record) dirty = true;
        if (!disposed && project===record) {
          copyButton.hidden = false;
          projectStatus.textContent = error.message || '保存未完成。';
        }
        return false;
      }
    });
    return saving;
  }

  function scheduleSave() {
    if(isCourseDemo){
      if(project&&onCourseProjectSnapshot&&!saveTimer)saveTimer=setTimeout(saveCourseSnapshot,140);
      return;
    }
    if (!store || !project) return;
    dirty = true;
    if (!disposed) projectStatus.textContent = '正在保存…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow,220);
  }

  function loadModel(id) {
    if (id === 'current') return activeModel;
    const builtin = MODELS.find(item => item.id === id);
    if (builtin) return builtin;
    if (loaded.has(id)) return loaded.get(id);
    const sample = samples.find(item => `shape:${item.id}` === id);
    const saved = custom.find(item => item.id === id);
    if (!sample && !saved) throw new Error('找不到所选的模型。');
    const state = sample ? newProject(sample.id) : saved.state;
    const model = buildSource(state, id, sample?.name ?? saved.name);
    loaded.set(id, model);
    return model;
  }

  function updateStatus() {
    const label = `当前 · ${activeModel.name}`;
    options[0].name = label;
    picker.options[0].textContent = label;
    picker.value = selectedSource;
    status.textContent = `正在使用 ${activeModel.name} · 主视 ${mainDirections[getMainDirection()]}`;
    showMeshDiagnostics(meshPanel,activeModel.meshDiagnostics?projectModel(activeModel):activeModel);
    unitInput.value = getUnitScale();
    const edit=root.querySelector('[data-wk-source-edit]');
    const source=editableSource();
    edit.hidden=!source||!onEditSource||isCourseDemo;
    edit.textContent=source==='intersection'?'继续调整原相贯场景':'编辑原方块或曲面原型';
  }

  function editableSource(){
    if(project?.origin?.page==='intersection'&&project.origin.state?.scene)return 'intersection';
    if(project?.model?.builderState||project?.origin?.page==='builder'&&project.origin.state?.builder)return 'builder';
    return null;
  }

  function applySourceUpdate(record){
    if(handoff.sourceRevision!==record.revision)throw new Error('该工程在编辑来源期间已更新。请重新打开工程，再应用来源修改。');
    if(record.model?.workshopAssembly)throw new Error('原工程已采用装配体。请在精细建模的装配工具中编辑零件，或将来源模型单独保存。');
    const raw=handoff.model;
    const machining=record.model?.workshopMachining;
    let next=raw;
    if(machining?.steps?.length){
      const replay=replayMachining(raw,machining.steps);
      if(replay.failure){
        if(replay.model!==raw)replay.model.geometry?.dispose();
        throw new Error(`原工程保持当前模型。新形体无法重放第 ${replay.failure.index+1} 道加工：${replay.failure.message}`);
      }
      next=replay.model;
      next.workshopMachining={...machining,base:packWorkshopModel(raw),steps:replay.applied};
    }
    project.origin=handoff.origin??project.origin;
    changeModel(next,'current',{changedSource:!machining?.steps?.length});
    if(machining?.steps?.length)toast('已更新原工程并重放精细加工。请在图纸中查看待复核项目。');
    else toast('已更新原工程。原有标注和剖切仍可在图纸中查看。');
  }

  const getUnitScale = () => unitScale(project?.unit);
  const getMainDirection = () => mainDirection(project?.direction);
  const projectModel = model => orientWorkshopModel(model, getMainDirection());
  const getSections = () => project?.sections ?? [];
  const getContourProfiles = () => project?.contourProfiles ?? [];

  function enableContourOnPaper() {
    const state=project.states.sheet ?? {};
    project.states.sheet={...state,panel:'paper',showProfiles:true,showSection:state.showSection??Boolean(getSections().length)};
    scheduleSave();
  }

  async function saveContourSample(input) {
    if (!ready||switching||disposed) throw new Error('工程正在切换，请稍后再保存。');
    if (!store&&!isCourseDemo) throw new Error('本地储存暂不可用，暂时无法为示例另建工程。');
    const model=input.model;
    const profile=createContourProfile([],{...input,controls:{...input.controls,shape:'current'}},model,'front');
    const record=createWorkshopProject({model,tool:'sheet',name:model.name+' · 截交线',unit:unitScale(model.mmPerUnit ?? getUnitScale()),
      contourProfiles:[profile],states:{views:{mode:'contour',controls:{contour:{...profile.spec.controls,'saved-contour':profile.id}}},sheet:{panel:'paper',showProfiles:true,showSection:false}}});
    if (isCourseDemo) {
      const library=await openWorkshopProjects();
      try { await library.save(record,0); }
      finally { library.close(); }
      return profile;
    }
    switching=true;
    body.inert=true;
    try {
      if (!(await saveNow())) throw new Error('当前工程尚未保存，稍后可再尝试。');
      if (disposed) return null;
      record.revision=await store.save(record,0);
      if (disposed) return null;
      adoptProject(record);
      await store.choose(record.id);
      await refreshCatalog();
      if (!disposed) {
        onProjectChange?.(record);
        projectStatus.textContent='截交线已保存为新工程';
      }
      return profile;
    } finally {
      switching=false;
      body.inert=false;
    }
  }

  function setUnitScale(value) {
    if (unitScale(value) !== value || !project) return false;
    if (getUnitScale() !== value) {
      project.unit = value;
      setModel(projectModel(activeModel),value);
      scheduleSave();
    }
    unitInput.value = value;
    return true;
  }

  function refreshDrawing(previous, {reframe = false, changedSource = false} = {}) {
    const next = projectModel(activeModel);
    project.sections = refreshWorkshopSections(getSections(), next, {reframe: reframe || changedSource});
    project.contourProfiles=refreshContourProfiles(getContourProfiles(),next,getMainDirection(),{changedSource});
    const sheet = project.states.sheet;
    if (sheet?.marks?.length) sheet.marks = reconcileWorkshopMarks(sheet.marks, previous, next, reframe || changedSource);
    const controls = project.states.views?.controls?.section;
    const selected = project.sections.find(entry => entry.id === controls?.['saved-section']);
    if (selected) {
      const {mode, direction, depth, second, split} = selected.spec;
      Object.assign(controls, {'section-mode':mode, direction, depth:String(depth*100), second:String(second*100), split:String(split*100)});
    }
  }

  const context = {
    getModel: () => mountedTool === 'modeling' ? activeModel : projectModel(activeModel),
    getPreviousModel: () => mountedTool === 'modeling' ? previousModel : projectModel(previousModel),
    getCanonicalModel: () => activeModel,
    focusMeshDiagnostics: () => focusMeshDiagnostics(meshPanel),
    projectModel,
    getUnitScale,
    setUnitScale,
    getMainDirection,
    setMainDirection(direction) {
      const chosen = mainDirection(direction);
      if (getMainDirection() === chosen) return;
      const previous = projectModel(activeModel);
      project.direction = chosen;
      refreshDrawing(previous, {reframe: true});
      setModel(projectModel(activeModel),getUnitScale());
      updateStatus();
      scheduleSave();
      toast(`已将${mainDirections[chosen]}设为工程主视方向。`);
    },
    useModel(next, {inProjectFrame = false} = {}) {
      changeModel(next, 'current', {inProjectFrame});
    },
    toast,
    modelOptions: () => options.map(({ id, name }) => ({ id, name })),
    loadModel,
    setSection(section) {
      const index = getSections().findIndex(entry => entry.id === section.id);
      if (index < 0 && getSections().length >= MAX_WORKSHOP_SECTIONS) return null;
      const entry = {...section, id: index < 0 ? crypto.randomUUID() : section.id};
      if (index < 0) project.sections.push(entry);
      else project.sections[index] = entry;
      scheduleSave();
      return entry;
    },
    removeSection(id) {
      project.sections = getSections().filter(entry => entry.id !== id);
      scheduleSave();
    },
    getSections,
    getSection: () => getSections().find(entry => entry.svg),
    getContourProfiles,
    getContourProfileCut:entry=>contourProfileCut(entry,projectModel(activeModel),getMainDirection()),
    setContourProfile(input) {
      const current=projectModel(activeModel);
      if (input.model!==current) throw new Error('可将这个示例另存为工程，再出图。');
      const saved=createContourProfile(getContourProfiles(),input,current,getMainDirection());
      const existing=getContourProfiles().some(entry=>entry.id===saved.id);
      project.contourProfiles=existing?getContourProfiles().map(entry=>entry.id===saved.id?saved:entry):[...getContourProfiles(),saved];
      enableContourOnPaper();
      return saved;
    },
    saveContourSample,
    openContourSheet() {
      enableContourOnPaper();
      openTool('sheet');
    },
    removeContourProfile(id) {
      project.contourProfiles=getContourProfiles().filter(entry=>entry.id!==id);
      scheduleSave();
    },
    getState: key => project?.states[key],
    saveState(key,state) {
      if (!project) return false;
      project.states[key] = state;
      scheduleSave();
      return isCourseDemo || Boolean(store);
    },
    courseDemo,
    getProjectId: () => project?.id,
    packModel: packWorkshopModel,
    unpackModel: unpackWorkshopModel,
    reportToolMode(mode) {
      if (!disposed) onToolChange?.(mountedTool,mode);
    },
    openTool,
  };

  function changeModel(next,source,{inProjectFrame = false, changedSource = false} = {}) {
    if (next !== activeModel) {
      const previous = projectModel(activeModel);
      previousModel = activeModel;
      project.previous = project.model;
      project.model = packWorkshopModel(next);
      activeModel = next;
      if(changedSource&&Number.isFinite(next.mmPerUnit))project.unit=unitScale(next.mmPerUnit);
      const reframe = inProjectFrame && getMainDirection() !== 'front';
      if (inProjectFrame) project.direction = 'front';
      refreshDrawing(previous, {reframe, changedSource:changedSource||reframe});
      scheduleSave();
    }
    selectedSource = source;
    setModel(projectModel(next),getUnitScale());
    updateStatus();
  }

  async function openTool(id) {
    const tool = tools.find(item => item.id === id);
    if (!tool) return;
    if (id === 'completion' && !project.states.completion) return openTool('views');
    if (project.tool!==id) {
      project.tool = id;
      scheduleSave();
    }
    const version = ++request;
    cleanup?.();
    cleanup = null;
    receiveCourseReport?.([]);
    for (const button of root.querySelectorAll('[data-wk-group]')) {
      button.setAttribute('aria-pressed', String(button.dataset.wkGroup === id));
    }
    onToolChange?.(id);
    body.textContent = '正在打开工具…';
    try {
      const module = await tool.file();
      if (version !== request) return;
      mountedTool = tool.id;
      let previousReport = '';
      const reportCourse = receiveCourseReport ? rows => {
        if (disposed || version !== request) return;
        const snapshot = JSON.stringify(rows);
        if (snapshot === previousReport) return;
        previousReport = snapshot;
        receiveCourseReport(rows);
      } : undefined;
      const toolContext = reportCourse ? {...context, reportCourse} : context;
      const saveCompletion = document => context.saveState('completion', document);
      const commitCompletion = document => {
        saveCompletion(document);
        if (isCourseDemo) onCourseSnapshot?.(document);
      };
      cleanup = module[tool.mount](body, id === 'completion' ? {
        toast, initial: project.states.completion, courseDemo,
        onCourseReport: reportCourse,
        onStateChange: commitCompletion,
        onCourseSnapshot: saveCompletion,
        onUseModel(next, document) {
          context.useModel(next, {inProjectFrame:true});
          openTool('views');
          commitCompletion(document);
        },
      } : toolContext);
    } catch (error) {
      if (version !== request) return;
      console.error(error);
      body.replaceChildren();
      const retry = document.createElement('button');
      retry.textContent = '重新打开工具';
      retry.addEventListener('click', () => openTool(id), { once: true });
      body.append('暂时无法打开这个工具。', retry);
    }
  }

  function adoptProject(record,model = unpackWorkshopModel(record.model)) {
    if (!model) throw new Error('工程里的模型暂时无法读取。');
    ++request;
    cleanup?.();
    cleanup = null;
    project = record;
    project.states ||= {};
    root.querySelector('[data-wk-group="completion"]').hidden = !project.states.completion;
    project.direction = mainDirection(record.direction);
    project.unit = unitScale(record.unit ?? Number(project.states.sheet?.millimeters));
    activeModel = model;
    previousModel = unpackWorkshopModel(record.previous);
    const entries = Array.isArray(record.sections) ? record.sections : record.section ? [record.section] : [];
    project.sections = refreshWorkshopSections(entries, projectModel(model), {legacyControls: project.states.views?.controls?.section});
    project.contourProfiles=refreshContourProfiles(record.contourProfiles,projectModel(model),project.direction);
    delete project.section;
    selectedSource = 'current';
    setModel(projectModel(activeModel),getUnitScale());
    projectName.value = record.name;
    updateStatus();
    const requested = initialTool ?? record.tool;
    if (requested==='views'&&initialViewMode) project.states.views={...project.states.views,mode:initialViewMode};
    initialViewMode=null;
    if (tools.some(item=>item.id===requested)) openTool(requested);
    else openTool('views');
    initialTool = null;
  }

  async function finishOpening() {
    if (isCourseDemo) {
      await openCourseDemo();
      return;
    }
    body.textContent = '正在读取上次工程…';
    let last = initialProject ? structuredClone(initialProject) : null;
    let lastId = null;
    try {
      store = await openWorkshopProjects();
      lastId = await store.last();
      if (!last && initialProjectId) {
        last = await store.load(initialProjectId);
        if (!last?.model && (!last || handoff?.updateProjectId!==last.id)) {
          last = null;
          if (!disposed) toast('当前浏览器找不到这个制图工程。可以从我的工程导入文件。');
        }
      }
      if (!last && lastId && !handoff && !initialProjectId) last = await store.load(lastId);
    } catch {
      store = null;
    }
    if (disposed) { store?.close(); return; }
    if (last) {
      try {
        const creatingModel=!last.model && handoff?.updateProjectId===last.id;
        if (creatingModel) {
          if (handoff.sourceRevision!==last.revision) throw new Error('草稿副本已在另一个页面更新。请重新打开副本再生成模型。');
          const promoted=createWorkshopProject({record:last,model:handoff.model,unit:handoff.unit,tool:handoff.tool,origin:handoff.origin});
          promoted.revision=await store.save(promoted,last.revision);
          last=promoted;
        }
        adoptProject(last,creatingModel?handoff.model:undefined);
        if(!creatingModel && handoff?.updateProjectId===last.id){
          try{applySourceUpdate(last);await saveNow();}
          catch(error){if(!disposed)toast(error.message);}
        }
        if (store && !last.revision) last.revision = await store.save(last,0);
        if (store && (initialProject || initialProjectId)) await store.choose(last.id);
      }
      catch (error) { toast(error.message); last = null; }
    }
    if (!last) {
      const created = createWorkshopProject({model:initialModel,tool:handoff?.tool,name:handoff?.name ?? initialModel.name+' · 制图工程',
        unit:initialModel.mmPerUnit ?? handoff?.unit,direction:handoff?.direction,states:handoff?.states,
        sections:handoff?.sections,contourProfiles:handoff?.contourProfiles,origin:handoff?.origin});
      if (handoff?.completion) created.states.completion = handoff.completion;
      if (!lastId && !handoff) {
        try {
          const legacy = JSON.parse(localStorage.getItem('view-lab-three-view-reconstruction-v1'));
          if (legacy?.views) created.states.reconstruction = {doc:legacy};
        } catch {}
      }
      adoptProject(created,initialModel);
      if (store) {
        scheduleSave();
        if (await saveNow()) await store.choose(created.id).catch(()=>{});
      }
    }
    if (disposed) return;
    ready = true;
    for(const button of root.querySelectorAll('[data-wk-group]'))button.disabled=false;
    unitInput.disabled = unitButton.disabled = false;
    projectStatus.textContent = store ? (dirty ? projectStatus.textContent : '已保存到此浏览器') : '本地储存暂不可用';
    catalog.disabled = projectName.disabled = snapshotName.disabled = !store;
    for (const button of root.querySelectorAll('[data-wk-project-action]:not([hidden])')) {
      button.disabled = !store && !['export','import'].includes(button.dataset.wkProjectAction);
    }
    await refreshCatalog().catch(()=>{});
  }

  async function openCourseDemo() {
    body.textContent = '正在准备讲义示例…';
    if (!handoff?.model && initialCourseProject) {
      const record = structuredClone(initialCourseProject);
      if (restoreCourseTool) initialTool = null;
      else if (initialTool === 'views' && courseStepMode) {
        record.states.views = {...record.states.views, mode: courseStepMode};
      } else if (initialTool === 'modeling' && courseStepMode) {
        record.states.modeling = {...record.states.modeling, tool: courseStepMode};
      }
      adoptProject(record);
    } else {
      let demo = null;
      if (!handoff?.model) {
        try {
          const {createCourseWorkshopDemo} = await import('./course-workshop-demo.js?v=20261130-site-flow-v25');
          if (disposed) return;
          demo = createCourseWorkshopDemo(courseDemo,{feature:courseFeature});
        } catch (error) {
          if (disposed) return;
          toast(error.message || '暂时无法打开这章的示例模型。');
        }
      }
      const model = demo?.model ?? initialModel;
      courseGeometry = demo?.model.geometry ?? null;
      const record = newProjectRecord(model, handoff?.tool ?? demo?.tool ?? 'views', model.name + ' · 讲义示例');
      record.unit = unitScale(handoff?.unit ?? demo?.unit);
      record.states = handoff?.states ?? demo?.states ?? {};
      record.sections = handoff?.sections ?? demo?.sections ?? [];
      record.contourProfiles = handoff?.contourProfiles ?? demo?.contourProfiles ?? [];
      if (handoff?.completion) record.states.completion = handoff.completion;
      adoptProject(record, model);
    }
    ready = true;
    for(const button of root.querySelectorAll('[data-wk-group]'))button.disabled=false;
    unitInput.disabled = unitButton.disabled = projectName.disabled = false;
    root.querySelector('[data-wk-project-action="export"]').disabled = false;
    root.querySelector('[data-wk-project-action="save-demo"]').disabled = false;
    projectStatus.textContent = '讲义示例 · 实验状态保存在此浏览器';
    scheduleSave();
    onCourseToolAccess?.(id => {
      if (!disposed && !switching && project.tool !== id) return openTool(id);
    });
  }

  async function switchProject(command,id) {
    if (isCourseDemo || (!store && command!=='import') || !ready || switching) return;
    switching = true;
    body.inert = true;
    picker.disabled = projectName.disabled = catalog.disabled = unitInput.disabled = unitButton.disabled = true;
    try {
      if (command !== 'copy' && !(await saveNow())) {
        catalog.value = project.id;
        return;
      }
      if (disposed) return;
      let record;
      if (command === 'new') record = createWorkshopProject({model:activeModel,unit:getUnitScale(),name:activeModel.name+' · 制图工程'});
      else if (command === 'copy') record = {...structuredClone(project),id:crypto.randomUUID(),revision:0,name:(project.name+' · 副本').slice(0,48)};
      else if (command === 'import') {
        if (id.size > PROJECT_FILE_LIMIT) throw new Error('工程文件过大（上限 100 MB）。');
        const archive = importWorkshopArchive(await id.text());
        record = archive.project;
        if (!record.model) throw new Error('这个文件是实验草稿，请到我的工程导入。');
        const model = unpackWorkshopModel(record.model);
        if (!model) throw new Error('工程里的模型暂时无法读取。');
        if (store) record.revision = await store.save(record, 0, archive.snapshots);
        if (disposed) return;
        adoptProject(record, model);
      }
      else record = await store.load(id);
      if (disposed || !record) return;
      dirty = false;
      if (command !== 'import') adoptProject(record);
      if (command === 'new' || command === 'copy') {
        scheduleSave();
        if (!(await saveNow())) return;
      }
      if (store) await store.choose(record.id);
      await refreshCatalog();
      if (!disposed) onProjectChange?.(record);
      if (!disposed) projectStatus.textContent = command === 'import'
        ? (store ? '已导入为新工程' : '工程已导入到当前页面') : '已打开工程';
    } catch (error) {
      if (!disposed) toast(error.message || '工程没有打开。');
    } finally {
      switching = false;
      body.inert = false;
      picker.disabled = unitInput.disabled = unitButton.disabled = false;
      projectName.disabled = catalog.disabled = !store;
    }
  }

  async function exportCurrentProject() {
    const record = project;
    try {
      const versions = store ? await store.listSnapshots(record.id) : [];
      const snapshots = await Promise.all(versions.map(entry=>store.loadSnapshot(entry.id)));
      if (disposed) return;
      const file = new Blob([exportWorkshopProject(record,snapshots.filter(Boolean))], {type:'application/json'});
      if (file.size > PROJECT_FILE_LIMIT) throw new Error('当前工程超过 100 MB，无法打包。');
      workshopDownload(`${record.name}.viewlab.json`, file, 'application/json');
      projectStatus.textContent = '已生成可编辑的工程文件';
    } catch (error) {
      if (!disposed) toast(error.message || '工程文件没有导出。');
    }
  }

  async function saveNamedSnapshot(button) {
    const label = snapshotName.value.trim();
    if (!label) { snapshotName.focus(); return toast('请给快照起个名字。'); }
    const record = project;
    const library = store;
    button.disabled = true;
    saving = saveNow().then(async saved => {
      try {
        if (!saved) return false;
        await library.snapshot(record.id,label,record.revision);
        document.dispatchEvent(new CustomEvent('workshop-library-changed',{detail:{id:record.id}}));
        if (!disposed) {
          snapshotName.value = '';
          projectStatus.textContent = `已保存快照 ${label}`;
        }
        toast('快照已保存，可在我的工程对比。');
      } catch (error) {
        toast(error.message || '快照没有保存。');
      } finally {
        if (!disposed) button.disabled = false;
      }
      return saved;
    });
  }

  async function saveCourseCopy(button) {
    button.disabled = true;
    const record = {...structuredClone(project),id:crypto.randomUUID(),revision:0,updated:Date.now()};
    let library;
    try {
      library = await openWorkshopProjects();
      await library.save(record,0);
      if (!disposed) toast('示例和工具设置已保存到我的工程。');
    } catch (error) {
      if (!disposed) toast(error.message || '示例工程没有保存。');
    } finally {
      library?.close();
      if (!disposed) button.disabled = false;
    }
  }

  root.addEventListener('click', event => {
    if (!ready || switching) return;
    if(event.target.closest('[data-wk-source-edit]')){
      const source=editableSource();
      if(source&&store)saveNow().then(saved=>{if(saved&&!disposed)onEditSource?.(source,project.id);});
      return;
    }
    const control = event.target.closest('[data-wk-project-action]');
    const action = control?.dataset.wkProjectAction;
    if (action === 'save') saveNow().then(saved=>{if(saved && !disposed && store) toast('工程已保存。');});
    else if (action === 'export') exportCurrentProject();
    else if (action === 'snapshot') saveNamedSnapshot(control);
    else if (action === 'save-demo') saveCourseCopy(control);
    else if (action === 'import') projectFile.click();
    else if (action) switchProject(action);
    const button = event.target.closest('[data-wk-group]');
    if (button && button.dataset.wkGroup !== project.tool) openTool(button.dataset.wkGroup);
  }, { signal: events.signal });
  picker.addEventListener('change', () => {
    if (!ready || switching) { updateStatus(); return; }
    const id = picker.value;
    try {
      changeModel(loadModel(id),id,{changedSource:true});
      openTool(project.tool);
    } catch (error) {
      updateStatus();
      toast(error.message);
    }
  }, { signal: events.signal });
  projectFile.addEventListener('change', () => {
    const file = projectFile.files[0];
    projectFile.value = '';
    if (file) switchProject('import', file);
  }, {signal:events.signal});
  function applyUnitInput() {
    if (!ready || switching) return;
    const value = Number(unitInput.value);
    const previous = getUnitScale();
    if (!setUnitScale(value)) {
      unitInput.value = previous;
      toast('每模型单位可设置为 0.001 到 10000 mm。');
    } else if (value !== previous) {
      openTool(project.tool);
      toast(`全工程已统一为 1 模型单位 = ${value} mm。`);
    }
  }
  unitButton.addEventListener('click', applyUnitInput, {signal:events.signal});
  unitInput.addEventListener('change', applyUnitInput, {signal:events.signal});
  unitInput.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      applyUnitInput();
    }
  }, {signal:events.signal});
  catalog.addEventListener('change',()=>switchProject('open',catalog.value),{signal:events.signal});
  projectName.addEventListener('input',()=>{
    if (!project || switching) return;
    const typed = projectName.value.trim();
    if (!typed) return;
    project.name = typed;
    scheduleSave();
  },{signal:events.signal});
  projectName.addEventListener('blur',()=>{if(project) projectName.value=project.name;},{signal:events.signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden) saveNow();},{signal:events.signal});
  window.addEventListener('pagehide',saveNow,{signal:events.signal});

  updateStatus();
  finishOpening();
  return () => {
    request++;
    disposed = true;
    if (isCourseDemo) onCourseToolAccess?.(null);
    events.abort();
    cleanup?.();
    courseGeometry?.dispose();
    saveNow().finally(()=>store?.close());
  };
}
