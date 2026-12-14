import assert from 'node:assert/strict';
import {MODELS} from '../docs/engine.js';
import {comparisonMarkup,compareProjectModels} from '../docs/project-library-compare.js';
import {createObservationNote,observationComparisonRecords,observationNoteMarkup,observationNoteOf} from '../docs/observation-notes.js';
import {createWorkshopProject,exportWorkshopProject,importWorkshopArchive,unpackWorkshopModel} from '../docs/workshop-projects.js';

const model=MODELS.find(entry=>entry.id==='slot');
const state={settings:{hidden:true,guides:false},animTime:64,calibrated:false,
  inspection:{kind:'edge',index:2,view:'top',t:.32},
  camera:{position:[5,6,2],target:[0,0,1],up:[0,0,1],zoom:1.3}};
const data={model,state,featureLabel:'槽底边',title:'开槽体观察',body:'俯视可见的是槽底边。<b>记录</b>',chapterId:'point-line-plane'};
const {project,snapshots}=createObservationNote(data);
assert.equal(project.origin.page,'lab');
assert.deepEqual(project.origin.state.camera,state.camera);
assert.deepEqual(project.origin.state.inspection,state.inspection);
assert.equal(project.origin.state.animTime,64);
assert.equal(observationNoteOf(project).featureLabel,'槽底边 · 俯视图');
assert.equal(observationNoteOf(project).chapterId,'point-line-plane');
assert.match(observationNoteMarkup(project),/&lt;b&gt;记录&lt;\/b&gt;/);
assert.equal(unpackWorkshopModel(project.model),model);
assert.equal(snapshots.length,0);
assert.throws(()=>createObservationNote({...data,body:'  '}),/请写一句/);

const parent=crypto.randomUUID();
const base=createWorkshopProject({model:MODELS.find(entry=>entry.id==='cube'),unit:10});
const altered=createWorkshopProject({model,unit:10});
const snapshot=(record,name)=>({id:crypto.randomUUID(),projectId:parent,record,name,created:Date.now()});
const before=snapshot(base,'基准'), after=snapshot(altered,'开槽以后');
const bundle=createObservationNote({...data,before,after,view:'top'});
assert.equal(bundle.snapshots.length,2);
assert.equal(bundle.snapshots[0].record.origin.page,'workshop');
assert.equal(observationNoteOf(bundle.project).comparison.after,'开槽以后');
assert.throws(()=>createObservationNote({...data,before,after:before}),/两个不同/);
assert.throws(()=>createObservationNote({...data,before,after:{...after,projectId:crypto.randomUUID()}}),/同一个工程/);

const archive=importWorkshopArchive(exportWorkshopProject(bundle.project,bundle.snapshots));
assert.notEqual(archive.project.id,bundle.project.id);
assert.notEqual(archive.snapshots[0].id,bundle.snapshots[0].id);
assert.deepEqual(archive.project.origin,bundle.project.origin);
assert.equal(observationComparisonRecords(archive.project,[archive.snapshots[0]]),null);
const pair=observationComparisonRecords(archive.project,archive.snapshots.toReversed());
assert.equal(pair.before.model.builtin,'cube');
assert.equal(pair.after.model.builtin,'slot');
assert.match(comparisonMarkup(compareProjectModels(pair.before,pair.after,pair.view)),/俯视图同尺度叠图/);
console.log('PASS: exact observation state, archived snapshots mapped by slot, and independent export/import of a portable note.');
