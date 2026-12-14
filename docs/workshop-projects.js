import * as THREE from './vendor/three.module.js';
import { MODELS, makeGeometry } from './engine.js?v=20261130-learning-v21-r2';
import {validateContourProfileList} from './workshop-contour-profile.js?v=20261130-site-flow-v25';
import {inspectStoredMeshDiagnostics} from './model-import.js?v=20261202-v29';
import {normalizeMeshDiagnostics} from './mesh-diagnostics.js';

const DB_NAME = 'view-lab-workshop-projects';
const DB_VERSION = 2;
const MODEL_FIELDS = [
  'id', 'name', 'level', 'desc', 'smooth', 'analytic', 'builderState', 'origin',
  'sourceDimensions', 'sourceUnit', 'sourceOrientation', 'mmPerUnit',
  'workshopFrameOrigin', 'workshopHoleCenters', 'workshopAxes', 'workshopMachining',
  'workshopHoles', 'workshopAssembly',
];
const copy = value => structuredClone(value);
const SOURCE_PAGES = new Set(['workshop','lab','builder','completion','intersection','course']);
export const isLibraryProjectId = value => typeof value === 'string' &&
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

export function packWorkshopModel(model) {
  if (!model) return null;
  if (MODELS.includes(model)) return { builtin: model.id };
  const geometry = model.geometry || makeGeometry(model);
  try {
    const data = Object.fromEntries(MODEL_FIELDS.filter(key => model[key] !== undefined).map(key => [key,copy(model[key])]));
    const diagnostics=normalizeMeshDiagnostics(model.meshDiagnostics);
    if(diagnostics)data.meshDiagnostics=diagnostics;
    data.positions = new Float32Array(geometry.getAttribute('position').array);
    if (geometry.getAttribute('normal')) data.normals = new Float32Array(geometry.getAttribute('normal').array);
    if (geometry.index) data.indices = new Uint32Array(geometry.index.array);
    if (model.edgePositions) data.edgePositions = new Float32Array(model.edgePositions);
    if (model.silhouetteEdges) data.silhouetteEdges = Object.fromEntries(Object.entries(model.silhouetteEdges).map(([key, value])=>[key,new Float32Array(value)]));
    return data;
  } finally {
    if (geometry !== model.geometry) geometry.dispose();
  }
}

export function unpackWorkshopModel(data) {
  if (!data) return null;
  if (data.builtin) return MODELS.find(model => model.id === data.builtin) || null;
  const positions = data.positions;
  if (!positions?.length || positions.length%3 || positions.some(value => !Number.isFinite(value))) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(positions),3));
  if (data.indices?.length) geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(data.indices),1));
  if (data.normals?.length === positions.length) geometry.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(data.normals),3));
  else geometry.computeVertexNormals();
  const model = { geometry };
  for (const key of MODEL_FIELDS) if (data[key]!==undefined) model[key] = copy(data[key]);
  const diagnostics=normalizeMeshDiagnostics(data.meshDiagnostics) ?? (model.sourceUnit?inspectStoredMeshDiagnostics(geometry):null);
  if(diagnostics)model.meshDiagnostics=diagnostics;
  if (data.edgePositions) model.edgePositions = new Float32Array(data.edgePositions);
  if (data.silhouetteEdges) model.silhouetteEdges = Object.fromEntries(Object.entries(data.silhouetteEdges).map(([key,value])=>[key,new Float32Array(value)]));
  return model;
}

const PORTABLE_TYPE = 'view-lab-workshop-project';
const VIEWS = new Set(['front', 'top', 'left']);
const MARK_TYPES = new Set(['distance', 'line', 'angle', 'radius', 'diameter', 'radiusPoints', 'diameterPoints', 'hole', 'datum', 'tolerance']);
const HOLE_TYPES = new Set(['through','blind','counterbore','countersink']);
const TOLERANCE_TYPES = new Set(['flatness','parallel','perpendicular']);
const featureId = value => typeof value === 'string' && /^[\w-]{1,80}$/.test(value);
const datumCode = value => typeof value==='string'&&/^[A-C]$/.test(value);
const positive = value => Number.isFinite(value) && value>0;
const validHole = hole => hole && HOLE_TYPES.has(hole.type) && positive(hole.depth) &&
  (hole.type!=='counterbore'&&hole.type!=='countersink'||positive(hole.counterDiameter)&&positive(hole.counterDepth));
export const PROJECT_FILE_LIMIT = 100 * 1024 * 1024;

function encodeBuffer(view) {
  const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
  if (bytes.toBase64) return bytes.toBase64();
  const chunks = [];
  for (let cursor = 0; cursor < bytes.length; cursor += 16384) {
    chunks.push(String.fromCharCode(...bytes.subarray(cursor, cursor + 16384)));
  }
  return btoa(chunks.join(''));
}

function decodeBuffer(value, Type) {
  if (typeof value !== 'string' || value.length > PROJECT_FILE_LIMIT || value.length % 4) throw new Error('工程包含无效的模型数据。');
  const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(value) : Uint8Array.from(atob(value), c => c.charCodeAt(0));
  if (bytes.byteLength % Type.BYTES_PER_ELEMENT) throw new Error('工程包含无效的模型数据。');
  return new Type(bytes.buffer, bytes.byteOffset, bytes.byteLength / Type.BYTES_PER_ELEMENT);
}

export function exportWorkshopProject(project, snapshots = []) {
  return JSON.stringify({type: PORTABLE_TYPE, version: 1, project, ...(snapshots.length ? {snapshots} : {})}, (key, value) => {
    if (key === 'svg' || ['__proto__', 'constructor', 'prototype'].includes(key)) return undefined;
    if (value instanceof Float32Array) return {$buffer: 'f32', data: encodeBuffer(value)};
    if (value instanceof Uint32Array) return {$buffer: 'u32', data: encodeBuffer(value)};
    return value;
  });
}

const coordinates = (value, length) => Array.isArray(value) && value.length === length && value.every(Number.isFinite);
function validateModel(model) {
  const unsigned = data => data instanceof Uint32Array;
  const floats = (data, modulus) => data instanceof Float32Array && data.length % modulus === 0 && data.every(Number.isFinite);
  if (!model || typeof model !== 'object') return false;
  if (model.builtin) return MODELS.some(item => item.id === model.builtin);
  if (typeof model.name !== 'string' || !model.positions?.length || !floats(model.positions, 3)) return false;
  if (model.indices?.length
    ? (!unsigned(model.indices) || model.indices.length % 3 || model.indices.some(index => index >= model.positions.length / 3))
    : model.positions.length % 9) return false;
  if (model.normals && (model.normals.length !== model.positions.length || !floats(model.normals, 3))) return false;
  if (model.edgePositions && !floats(model.edgePositions, 6)) return false;
  if (model.silhouetteEdges && !Object.values(model.silhouetteEdges).every(value => floats(value, 6))) return false;
  if (model.analytic && (typeof model.analytic.type !== 'string' || !coordinates(model.analytic.size, 3)
    || model.analytic.size.some(value => value <= 0))) return false;
  if (model.origin && !coordinates(model.origin, 3) || model.workshopFrameOrigin && !coordinates(model.workshopFrameOrigin, 3)) return false;
  if (model.workshopAxes && (!Array.isArray(model.workshopAxes) || !model.workshopAxes.every(axis =>
    axis && coordinates(axis.point, 3) && coordinates(axis.direction, 3) && Number.isFinite(axis.radius) && Number.isFinite(axis.depth)))) return false;
  if (model.workshopHoleCenters && (!Array.isArray(model.workshopHoleCenters) || !model.workshopHoleCenters.every(point => coordinates(point, 3)))) return false;
  if (model.workshopHoles && (!Array.isArray(model.workshopHoles) || model.workshopHoles.length>1500 ||
    !model.workshopHoles.every(hole=>validHole(hole)&&featureId(hole.id)&&positive(hole.diameter)&&
      coordinates(hole.entry,3)&&coordinates(hole.direction,3)))) return false;
  if (model.workshopAssembly) {
    const {components}=model.workshopAssembly;
    if (model.indices || !Array.isArray(components) || !components.length || components.length>24) return false;
    let previousEnd=0;
    for (const component of components) {
      if (!component) return false;
      const {item,name,first,count}=component;
      if (!Number.isInteger(item)||item<1||item>24||typeof name!=='string'||name.length>80||
        first!==previousEnd||!Number.isInteger(count)||count<1) return false;
      previousEnd+=count;
    }
    if (previousEnd!==model.positions.length/9) return false;
  }
  return true;
}

function validMark(mark) {
  const expected = {distance: [2], line: [2], angle: [3], radius: [1, 3], diameter: [1, 3], radiusPoints: [1, 3], diameterPoints: [1, 3],
    hole:[1],datum:[1],tolerance:[1]};
  return mark && MARK_TYPES.has(mark.kind) && VIEWS.has(mark.view) &&
    Number.isFinite(mark.value) && Array.isArray(mark.points) && expected[mark.kind].includes(mark.points.length) &&
    mark.points.every(point => coordinates(point, 2)) && (!mark.center || coordinates(mark.center, 2)) &&
    ['offset', 'rotation', 'lineDelta', 'side'].every(key => mark[key] === undefined || Number.isFinite(mark[key])) &&
    (!mark.labelDelta || coordinates(mark.labelDelta, 2)) && (!mark.review || typeof mark.review === 'string') &&
    (!mark.featureId || featureId(mark.featureId) && ['bore','counter'].includes(mark.featureRole) && coordinates(mark.center,2)) &&
    (mark.kind!=='hole' || featureId(mark.featureId) && validHole(mark.holeInfo)) &&
    (mark.kind!=='datum' || datumCode(mark.datum)) &&
    (mark.kind!=='tolerance' || positive(mark.value)&&TOLERANCE_TYPES.has(mark.toleranceType)&&
      (mark.toleranceType==='flatness'||datumCode(mark.reference)));
}

function cleanOrigin(origin) {
  const {page,address,state} = origin ?? {};
  if (!SOURCE_PAGES.has(page)) return null;
  const validAddress = typeof address === 'string' && address.length <= 220 &&
    /^[a-z0-9][a-z0-9/?=&_-]*$/i.test(address) && !address.includes('//') &&
    [page,'observe'].includes(address.split(/[/?]/)[0]);
  return {
    page, address:validAddress ? address : page,
    state:state && typeof state === 'object' && !Array.isArray(state) ? state : null,
  };
}

function importedRecord(project,id) {
  const origin = cleanOrigin(project?.origin);
  if (project?.version !== 1 || typeof project.name !== 'string' || !project.name.trim() ||
    (project.model ? !validateModel(project.model) : !origin?.state || origin.page === 'workshop') ||
    (project.previous && !validateModel(project.previous)) ||
    !project.states || typeof project.states !== 'object' || Array.isArray(project.states)) {
    throw new Error('请选择由视界工坊导出的工程文件。');
  }
  if (project.states.sheet?.marks && (!Array.isArray(project.states.sheet.marks) || !project.states.sheet.marks.every(validMark))) {
    throw new Error('工程包含无效的尺寸标注。');
  }
  const record = {
    id, name: project.name.trim().slice(0, 48), version: 1, revision: 0, updated: Date.now(),
    model: project.model ?? null, previous: project.previous ?? null, section: project.section ?? null, sections: project.sections,
    contourProfiles:validateContourProfileList(project.contourProfiles),
    tool: project.tool, states: project.states, unit: project.unit, direction: project.direction,
  };
  if (origin) record.origin = origin;
  return record;
}

export function importWorkshopArchive(contents) {
  if (typeof contents !== 'string' || contents.length > PROJECT_FILE_LIMIT) throw new Error('工程文件过大（上限 100 MB）。');
  const document = JSON.parse(contents, (key, value) => {
    if (['__proto__', 'constructor', 'prototype', 'svg'].includes(key)) return undefined;
    if (value?.$buffer === 'f32') return decodeBuffer(value.data, Float32Array);
    if (value?.$buffer === 'u32') return decodeBuffer(value.data, Uint32Array);
    return value;
  });
  if (document?.type !== PORTABLE_TYPE || document.version !== 1) {
    throw new Error('请选择由视界工坊导出的工程文件。');
  }
  const project = importedRecord(document.project,crypto.randomUUID());
  if (document.snapshots !== undefined && !Array.isArray(document.snapshots)) throw new Error('工程快照清单无效。');
  const snapshots = (document.snapshots ?? []).map(snapshot => {
    if (typeof snapshot?.name !== 'string' || !snapshot.name.trim() ||
      !Number.isFinite(snapshot.created) || snapshot.created < 0 || snapshot.created > 8640000000000000) {
      throw new Error('工程包含无效的快照信息。');
    }
    return {
      id:crypto.randomUUID(), projectId:project.id, name:snapshot.name.trim().slice(0,48),
      created:snapshot.created, record:importedRecord(snapshot.record,project.id),
    };
  });
  return {project,snapshots};
}

export const importWorkshopProject = contents => importWorkshopArchive(contents).project;

export function createWorkshopProject({name,model,unit,direction,tool,origin,states,previous,sections,contourProfiles,record}={}) {
  const prior = record ?? {};
  const packed = model === undefined ? prior.model ?? null : packWorkshopModel(model);
  const source = origin === undefined ? prior.origin : cleanOrigin(origin);
  if (!packed && (!source?.state || source.page === 'workshop')) throw new Error('没有可保存的模型或实验数据。');
  const result = {
    ...prior, id:prior.id ?? crypto.randomUUID(), name:(String(name ?? prior.name ?? model?.name ?? '未命名工程').trim() || '未命名工程').slice(0,48),
    version:1, revision:prior.revision ?? 0, updated:Date.now(), model:packed,
    previous:previous === undefined ? prior.previous ?? null : packWorkshopModel(previous),
    sections:sections ?? prior.sections ?? [],
    contourProfiles:contourProfiles ?? prior.contourProfiles ?? [],
    unit:unit ?? prior.unit ?? model?.mmPerUnit ?? 1, direction:direction ?? prior.direction ?? 'front',
    tool:tool ?? prior.tool ?? 'views', states:states ?? prior.states ?? {},
  };
  if (source) result.origin = source;
  else delete result.origin;
  return result;
}

function requestResult(request) {
  return new Promise((resolve,reject)=>{
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function openWorkshopProjects() {
  const request = indexedDB.open(DB_NAME,DB_VERSION);
  request.onupgradeneeded = event => {
    const db = request.result;
    if (event.oldVersion < 1) {
      db.createObjectStore('projects',{keyPath:'id'});
      db.createObjectStore('catalog',{keyPath:'id'});
      db.createObjectStore('selection');
    }
    if (event.oldVersion < 2) {
      db.createObjectStore('snapshots',{keyPath:'id'});
      db.createObjectStore('snapshotCatalog',{keyPath:'id'}).createIndex('project','projectId');
    }
  };
  const db = await requestResult(request);
  db.onversionchange = () => db.close();
  async function read(store,key) {
    return requestResult(db.transaction(store,'readonly').objectStore(store).get(key));
  }
  function putSnapshot(tx,snapshot) {
    const {id,projectId,name,created,record,backupSource} = snapshot;
    tx.objectStore('snapshots').put(snapshot);
    tx.objectStore('snapshotCatalog').put({id,projectId,name,created,hasModel:Boolean(record.model),backupSource});
  }
  return {
    close: () => db.close(),
    async list() {
      const rows = await requestResult(db.transaction('catalog','readonly').objectStore('catalog').getAll());
      return rows.sort((first,second)=>second.updated-first.updated);
    },
    load: id => read('projects',id),
    loadSnapshot: id => read('snapshots',id),
    async listSnapshots(projectId) {
      const store = db.transaction('snapshotCatalog','readonly').objectStore('snapshotCatalog');
      const rows = await requestResult(store.index('project').getAll(projectId));
      return rows.sort((first,second)=>second.created-first.created);
    },
    last: () => read('selection','active'),
    choose(id) {
      return requestResult(db.transaction('selection','readwrite').objectStore('selection').put(id,'active'));
    },
    save(project,expectedRevision,snapshots=[]) {
      return new Promise((resolve,reject)=>{
        const stores = snapshots.length ? ['projects','catalog','snapshots','snapshotCatalog'] : ['projects','catalog'];
        const tx = db.transaction(stores,'readwrite');
        const catalog = tx.objectStore('catalog');
        const check = catalog.get(project.id);
        let conflict = false;
        const revision = expectedRevision+1;
        check.onsuccess = () => {
          if ((check.result?.revision || 0)!==expectedRevision) {
            conflict = true;
            tx.abort();
            return;
          }
          tx.objectStore('projects').put({...project,revision});
          catalog.put({id:project.id,name:project.name,updated:project.updated,revision,
            source:project.origin?.page ?? 'workshop',hasModel:Boolean(project.model),backupSource:project.backupSource,
            hasObservationNote:project.origin?.page==='lab' && project.origin.state?.observationNote?.version===1});
          for (const snapshot of snapshots) putSnapshot(tx,snapshot);
        };
        tx.oncomplete = () => resolve(revision);
        tx.onabort = () => reject(conflict ? new Error('这个工程已在另一个页面更新。可以另存当前副本。') : tx.error || new Error('保存没有完成。'));
      });
    },
    restoreSnapshots(projectId, snapshots) {
      return new Promise((resolve,reject)=>{
        const tx=db.transaction(['projects','snapshots','snapshotCatalog'],'readwrite');
        const check=tx.objectStore('projects').get(projectId);
        check.onsuccess=()=>{
          if(!check.result){tx.abort();return;}
          for(const snapshot of snapshots)putSnapshot(tx,snapshot);
        };
        tx.oncomplete=()=>resolve(snapshots.length);
        tx.onabort=()=>reject(tx.error||new Error('无法为原工程恢复快照。'));
      });
    },
    snapshot(projectId,name,expectedRevision) {
      const label = String(name ?? '').trim().slice(0,48);
      if (!label) return Promise.reject(new Error('请给快照起个名字。'));
      return new Promise((resolve,reject)=>{
        const tx = db.transaction(['projects','snapshots','snapshotCatalog'],'readwrite');
        const request = tx.objectStore('projects').get(projectId);
        let snapshot, failure;
        request.onsuccess = () => {
          const record = request.result;
          if (!record || (expectedRevision !== undefined && record.revision !== expectedRevision)) {
            failure = new Error('工程内容已更新。请重新打开工程，再保存快照。');
            tx.abort();
            return;
          }
          snapshot = {id:crypto.randomUUID(),projectId,name:label,created:Date.now(),record};
          putSnapshot(tx,snapshot);
        };
        tx.oncomplete = () => resolve(snapshot);
        tx.onabort = () => reject(failure || tx.error || new Error('快照没有保存。'));
      });
    },
  };
}
