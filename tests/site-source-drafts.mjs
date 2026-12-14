import assert from 'node:assert/strict';
import {newProject} from '../docs/builder-core.js';
import {newScene} from '../docs/intersection-core.js';
import {planProjectSourceDrafts, projectSourceDraftKey, readSiteBackup, restoreSiteDrafts} from '../docs/site-backup.js';
import {createWorkshopProject, exportWorkshopProject} from '../docs/workshop-projects.js';

const archivedId=crypto.randomUUID(), restoredId=crypto.randomUUID();
const builder=newProject('step',[4,4,4]);
const latest={state:{builder},updated:40,revision:5};
const original=createWorkshopProject({name:'阶梯体试样',origin:{page:'builder',state:{builder}}});
const backup={type:'view-lab-site-backup',version:1,learning:{attempts:[]},experiments:[],
  drafts:{[projectSourceDraftKey]:{[archivedId]:latest},'view-lab-course-reading-v1':'course/first-angle?section=concepts',
    'view-lab-learning-recent-v1':{version:1}},
  projects:[{id:archivedId,updated:20,revision:5,archive:exportWorkshopProject(original)}]};
const {projects,drafts}=readSiteBackup(JSON.stringify(backup));
assert.equal(projects[0].revision,5);
assert.equal(drafts.length,3);
const sources={[archivedId]:{id:restoredId,revision:1,archivedRevision:5,page:'builder'}};
const plan=(draft,prior={},options={})=>planProjectSourceDrafts({[archivedId]:draft},prior,{projects,sources,...options});

const match=plan(latest);
assert.equal(match.attached,1);
assert.equal(match.local[restoredId].revision,1);
assert.equal(match.copies.length,0);

const old=plan({...latest,revision:4});
assert.equal(old.attached,0);
assert.equal(old.local[restoredId],undefined);
assert.equal(old.copies[0].origin.state.recovery.revision,4);
assert.equal(old.copies[0].origin.state.recovery.name,'阶梯体试样');
const copy=createWorkshopProject(old.copies[0]);
assert.equal(copy.model,null);
assert.equal(copy.origin.page,'builder');
assert.notEqual(copy.id,restoredId);
assert.deepEqual(copy.origin.state.builder,match.local[restoredId].state.builder);

const legacy=plan(latest,{}, {sources:{[archivedId]:{...sources[archivedId],archivedRevision:null}}});
assert.equal(legacy.attached,0);
assert.equal(legacy.copies.length,1);
assert.equal(plan(latest,{}, {sources:{}}).copies.length,1);

const current={...latest,revision:1,updated:90};
assert.deepEqual(plan(latest,{[restoredId]:current}).local[restoredId],current);
assert.equal(plan(latest,{[restoredId]:current}).copies.length,1);
assert.equal(plan(latest,{[restoredId]:current},{replace:true}).local[restoredId].updated,40);
assert.equal(plan({...latest,state:{builder:{}}}).invalid,1);
const intersect=plan({state:{scene:newScene('cross'),config:{tab:'method'}},revision:3,updated:12});
assert.equal(intersect.copies[0].origin.page,'intersection');
assert.equal(intersect.copies[0].origin.state.config.tab,'method');

const recentKey='view-lab-learning-recent-v1';
const recent=(reading,beginner)=>JSON.stringify({version:1,records:{reading,beginner}});
const reading={address:'course/first-angle?section=concepts',at:90};
const records=new Map([[recentKey,recent(reading)]]);
globalThis.localStorage={getItem:key=>records.get(key)??null,setItem:(key,value)=>records.set(key,value)};
const beginner={address:'start/ox?y=2.75',at:80};
await restoreSiteDrafts([{key:recentKey,data:recent({address:'course/solids?section=concepts',at:70},beginner)}]);
assert.deepEqual(JSON.parse(records.get(recentKey)).records,{reading,beginner});

console.log('PASS: safe project draft version matching, legacy recovery, isolated draft copies and learning resume backup.');
