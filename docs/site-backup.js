import {createWorkshopProject, exportWorkshopProject, importWorkshopArchive, isLibraryProjectId, openWorkshopProjects} from './workshop-projects.js?v=20261202-v29';
import {validateProject} from './builder-core.js';
import {validateScene} from './intersection-core.js';
import {parseCourseAddress} from './course-address.js';
import {mergeWorkspaceDraftIndex,workspaceDraftIndexKey} from './workspace-drafts.js';
import {finalsReviewKey,mergeFinalsReview} from './finals.js?v=20261208-v32';

const type = 'view-lab-site-backup';
export const siteBackupLimit = 200 * 1024 * 1024;
export const projectSourceDraftKey = 'view-lab-project-source-drafts-v1';
const courseReadingKey = 'view-lab-course-reading-v1';
const recentLearningKey = 'view-lab-learning-recent-v1';
const backupKeys = {
  'view-lab-course-observation-steps-v1': '讲义观察案例的步骤',
  [courseReadingKey]: '课程续读位置',
  [recentLearningKey]: '最近学习活动',
  [finalsReviewKey]: '期末备考复核清单与续读专题',
  [workspaceDraftIndexKey]: '最近编辑的模型与题图草稿',
  [projectSourceDraftKey]: '工程来源的未提交编辑',
  'view-lab-builder-draft-v1': '模型定制草稿',
  'view-lab-custom-models-v1': '自定义模型',
  'view-lab-model-library-v1': '模型库收藏与最近使用',
  'view-lab-completion-draft-v1': '补图草稿',
  'view-lab-completion-library-v1': '补图原稿库',
  'view-lab-intersection-draft-v1': '相贯线场景草稿',
  'view-lab-intersection-scenes-v1': '相贯线场景库',
  'view-lab-intersection-three-view-input-v1': '相贯线题图输入',
  'view-lab-three-view-reconstruction-v1': '原有反建草稿',
};
const ignoredKeys = new Set(['__proto__','constructor','prototype']);
const validRevision = revision => Number.isSafeInteger(revision) && revision > 0 ? revision : null;

function readingRoute(value) {
  if (typeof value!=='string' || value.length>240) return null;
  return parseCourseAddress(value)?.address ?? null;
}

function storedReadingRoute(value) {
  try { return readingRoute(value?.startsWith('"') ? JSON.parse(value) : value); }
  catch { return null; }
}
function encode(key,value) {
  if (ignoredKeys.has(key)) return undefined;
  if (value instanceof Float32Array || value instanceof Uint32Array) {
    return {$labArray:value instanceof Float32Array?'float':'uint', data:new Uint8Array(value.buffer,value.byteOffset,value.byteLength).toBase64?.() ?? Array.from(value)};
  }
  return value;
}
function decode(key,value) {
  if (ignoredKeys.has(key)) return undefined;
  if (value?.$labArray!=='float'&&value?.$labArray!=='uint') return value;
  const Class=value.$labArray==='float'?Float32Array:Uint32Array;
  if (Array.isArray(value.data)) {
    if (!value.data.every(Number.isFinite)) throw new Error('备份中存在无效的模型坐标。');
    return new Class(value.data);
  }
  if (typeof value.data!=='string') throw new Error('备份中存在无效的模型数据。');
  const bytes=Uint8Array.fromBase64?.(value.data) ?? Uint8Array.from(atob(value.data),character=>character.charCodeAt(0));
  if (bytes.byteLength%4) throw new Error('备份中存在无效的模型数据。');
  return new Class(bytes.buffer,bytes.byteOffset,bytes.byteLength/4);
}

export async function exportSiteBackup({learning,courseResume,embedded}) {
  const projects=[];
  const connection=await openWorkshopProjects();
  let active;
  try {
    active=await connection.last();
    for (const row of await connection.list()) {
      const project=await connection.load(row.id);
      if (!project) continue;
      const snapshots=(await Promise.all((await connection.listSnapshots(row.id)).map(item=>connection.loadSnapshot(item.id)))).filter(Boolean);
      projects.push({id:project.id, updated:project.updated, revision:project.revision, snapshotIds:snapshots.map(item=>item.backupSource??item.id), archive:exportWorkshopProject(project,snapshots)});
    }
  } finally { connection.close(); }
  const drafts={};
  for(const key of Object.keys(backupKeys)) {
    const data=localStorage.getItem(key);
    if (data===null) continue;
    if (key===courseReadingKey) {
      const route=storedReadingRoute(data);
      if (route) drafts[key]=route;
    } else drafts[key]=JSON.parse(data,decode);
  }
  const json=JSON.stringify({type,version:1,at:Date.now(),learning,experiments:courseResume,embedded,drafts,projects,active},encode);
  if (new Blob([json]).size>siteBackupLimit) throw new Error('整站备份超过 200 MB，请先在「我的工程」分批导出较大的工程。');
  return json;
}

export function readSiteBackup(json) {
  const data=JSON.parse(json,decode);
  if (data?.type!==type||data.version!==1||!Array.isArray(data.projects)||!Array.isArray(data.experiments)||
      !data.drafts||typeof data.drafts!=='object'||Array.isArray(data.drafts)||!Array.isArray(data.learning?.attempts)) {
    throw new Error('请选择「导出整站备份」生成的文件。');
  }
  const projects=data.projects.map(entry=>{
    if (!isLibraryProjectId(entry?.id)||!Number.isFinite(entry.updated)) throw new Error('备份中的工程编号无效。');
    const archive=importWorkshopArchive(entry.archive);
    const ids=Array.isArray(entry.snapshotIds)?entry.snapshotIds:[];
    archive.snapshots.forEach((snapshot,index)=>{if(isLibraryProjectId(ids[index]))snapshot.backupSource=ids[index];});
    return {id:entry.id,updated:entry.updated,revision:validRevision(entry.revision),...archive};
  });
  const drafts=Object.entries(data.drafts).filter(([key,value])=>Object.hasOwn(backupKeys,key) &&
      (key===courseReadingKey ? readingRoute(value) : value && typeof value==='object'))
    .map(([key,value])=>({key,name:backupKeys[key],data:JSON.stringify(value,encode)}));
  return {...data,projects,drafts};
}

function readProjectDrafts(data) {
  const drafts=JSON.parse(data ?? '{}',decode);
  return drafts && typeof drafts==='object' && !Array.isArray(drafts) ? drafts : {};
}

export function planProjectSourceDrafts(incoming,prior,{replace=false,sources={},projects=[]}={}) {
  const local={...prior}, copies=[], archives=new Map(projects.map(entry=>[entry.id,entry]));
  let attached=0, invalid=0;
  for (const [id,draft] of Object.entries(incoming)) {
    if (!isLibraryProjectId(id) || !draft?.state || typeof draft.state!=='object') { invalid++; continue; }
    const revision=validRevision(draft.revision);
    const archive=archives.get(id);
    const target=Object.hasOwn(sources,id) ? sources[id] : null;
    const page=draft.state.builder ? 'builder' : 'intersection';
    let state;
    try {
      state=page==='builder' ? {builder:validateProject(draft.state.builder)} : {...draft.state,scene:validateScene(draft.state.scene)};
    } catch { invalid++; continue; }
    const updated=Number.isFinite(draft.updated) ? draft.updated : null;
    const next={state,updated,revision:target?.revision};
    const sameVersion=revision!==null && revision===target?.archivedRevision && validRevision(target.revision) && target.page===page;
    if (sameVersion && JSON.stringify(local[target.id])===JSON.stringify(next)) continue;
    if (sameVersion && (replace || !Object.hasOwn(local,target.id))) {
      local[target.id]=next;
      attached++;
      continue;
    }
    const name=archive?.project?.name ?? state.builder?.name ?? state.scene.title;
    const recovery={key:`${id}/${revision??'unknown'}/${updated??'unknown'}`,projectId:id,name,revision,updated};
    copies.push({name:`恢复草稿 · ${name}`,origin:{page,address:page,state:{...state,recovery}}});
  }
  return {local,attached,copies,invalid};
}

async function saveRecoveredSourceDrafts(copies) {
  if (!copies.length) return 0;
  const connection=await openWorkshopProjects();
  let restored=0;
  try {
    const known=new Set();
    const keys=new Set(copies.map(copy=>'draft/'+copy.origin.state.recovery.key));
    for (const row of await connection.list()) {
      if (keys.has(row.backupSource)) known.add(row.backupSource);
      else if (!row.hasModel && ['builder','intersection'].includes(row.source)) {
        const current=await connection.load(row.id);
        const key=current?.origin?.state?.recovery?.key;
        if (typeof key==='string' && keys.has('draft/'+key)) known.add('draft/'+key);
      }
    }
    for (const copy of copies) {
      const backupSource='draft/'+copy.origin.state.recovery.key;
      if (known.has(backupSource)) continue;
      const record=createWorkshopProject(copy);
      await connection.save({...record,backupSource},0);
      known.add(backupSource);
      restored++;
    }
  } finally { connection.close(); }
  return restored;
}

async function currentSourceTargets(sources) {
  const candidates=Object.entries(sources ?? {});
  if (!candidates.length) return {};
  const connection=await openWorkshopProjects();
  try {
    const verified=await Promise.all(candidates.map(async ([id,target])=>{
      const current=await connection.load(target.id);
      return current?.revision===target.revision ? [id,target] : null;
    }));
    return Object.fromEntries(verified.filter(Boolean));
  } finally { connection.close(); }
}

export async function restoreSiteDrafts(drafts,options={}) {
  const {replace=false}=options;
  let restored=0,kept=0,failed=0,recovered=0,invalid=0;
  let draftIndex=null;
  for (const {key,data} of drafts) {
    if (!Object.hasOwn(backupKeys,key)) continue;
    if(key===workspaceDraftIndexKey){draftIndex=data;continue;}
    try {
      if (key===projectSourceDraftKey) {
        const sources=await currentSourceTargets(options.sources);
        const prior=readProjectDrafts(localStorage.getItem(key));
        const plan=planProjectSourceDrafts(readProjectDrafts(data),prior,{...options,sources});
        invalid+=plan.invalid;
        if (plan.attached) {
          try { localStorage.setItem(key,JSON.stringify(plan.local,encode)); restored++; }
          catch { failed++; }
        } else if (!plan.copies.length) kept++;
        recovered+=await saveRecoveredSourceDrafts(plan.copies);
        continue;
      }
      const prior=localStorage.getItem(key);
      if(key===finalsReviewKey){
        const merged=JSON.stringify(mergeFinalsReview(JSON.parse(data),{replace}));
        if(merged===prior){kept++;continue;}
        localStorage.setItem(key,merged);
        restored++;
        continue;
      }
      if (key===recentLearningKey && prior!==null) {
        const current=readProjectDrafts(prior), incoming=readProjectDrafts(data);
        if (incoming.version!==1) { kept++; continue; }
        const records={...current.records};
        for (const kind of ['reading','case','experiment','beginner']) {
          const entry=incoming.records?.[kind];
          if (Number.isSafeInteger(entry?.at) && entry.at>(records[kind]?.at??0)) records[kind]=entry;
        }
        const merged=JSON.stringify({version:1,records});
        if (merged===prior) { kept++; continue; }
        localStorage.setItem(key,merged);
        restored++;
        continue;
      }
      if (prior===data||prior!==null&&!replace) { kept++; continue; }
      localStorage.setItem(key,data);
      restored++;
    } catch { failed++; }
  }
  if(draftIndex!==null)try{
    const merged=JSON.stringify(mergeWorkspaceDraftIndex(JSON.parse(draftIndex)));
    if(merged===localStorage.getItem(workspaceDraftIndexKey))kept++;
    else{localStorage.setItem(workspaceDraftIndexKey,merged);restored++;}
  }catch{failed++;}
  return {restored,kept,failed,recovered,invalid};
}

export async function restoreSiteProjects(entries,active) {
  const connection=await openWorkshopProjects();
  const known=new Map(),copies=new Map(),idMap=new Map(),sources={};
  let restored=0,duplicated=0,kept=0,snapshotCount=0;
  try {
    for(const row of await connection.list()) {
      known.set(row.id,row);
      if (row.backupSource) copies.set(row.backupSource,row.id);
    }
    for (const {id,updated,revision,project,snapshots} of entries) {
      const source=id+'/'+updated;
      const existing=known.get(id);
      const page=project.origin?.page==='intersection' ? 'intersection' : project.model?.builderState ? 'builder' : project.origin?.page;
      const sameOriginal=existing?.updated===updated && (revision===null || revision===undefined || existing.revision===revision || existing.backupSource===source);
      if (copies.has(source) || sameOriginal) {
        const target=copies.get(source)??id;
        idMap.set(id,target);
        const current=known.get(target);
        const matchesOriginal=target===id && current.revision===revision;
        const matchesCopy=current.backupSource===source && current.revision===1;
        if (current.updated===updated && (matchesOriginal || matchesCopy)) {
          sources[id]={id:target,revision:current.revision,archivedRevision:revision,page};
        }
        const knownSnapshots=new Set((await connection.listSnapshots(target)).flatMap(item=>[item.id,item.backupSource].filter(Boolean)));
        const missing=snapshots.filter(item=>!item.backupSource||!knownSnapshots.has(item.backupSource));
        if(missing.length)snapshotCount+=await connection.restoreSnapshots(target,missing.map(item=>({...item,projectId:target,record:{...item.record,id:target}})));
        kept++;
        continue;
      }
      const target=existing?project.id:id;
      const next={...project,id:target,updated,backupSource:source};
      if (existing) next.name=project.name.slice(0,41)+' · 恢复副本';
      const archive=snapshots.map(item=>({...item,projectId:target,record:{...item.record,id:target}}));
      next.revision=await connection.save(next,0,archive);
      snapshotCount+=archive.length;
      restored++;
      if (existing) duplicated++;
      known.set(target,next);
      copies.set(source,target);
      idMap.set(id,target);
      sources[id]={id:target,revision:next.revision,archivedRevision:revision,page};
    }
    if (idMap.has(active)&&!(await connection.last())) await connection.choose(idMap.get(active));
    return {restored,duplicated,kept,snapshotCount,sources};
  } finally { connection.close(); }
}
