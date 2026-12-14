import assert from 'node:assert/strict';
import {MODELS} from '../docs/engine.js';
import {newProject,buildProject} from '../docs/builder-core.js';
import {compareProjectModels,comparisonMarkup} from '../docs/project-library-compare.js';
import {createWorkshopProject,exportWorkshopProject,importWorkshopArchive,isLibraryProjectId,unpackWorkshopModel} from '../docs/workshop-projects.js';

const cube = MODELS.find(model=>model.id==='cube');
const before = createWorkshopProject({model:cube,name:'钻孔前',unit:10});
const result = buildProject(newProject('cylinder',[4,4,3]));
const model = {
  ...result,name:'导入圆柱',id:'mesh-1',mmPerUnit:5,sourceUnit:'cm',
  sourceDimensions:{l:20,w:20,h:15},sourceOrientation:{up:'z+',front:'y+'},
};
const after = createWorkshopProject({
  record:before,model,unit:5,name:'加工件',origin:{page:'lab',address:'lab',state:{settings:{point:true}}},
  states:{views:{mode:'section'},sheet:{marks:[]}},
});
assert.notEqual(after,before);
const originalSnapshot = {id:crypto.randomUUID(),projectId:after.id,name:'加工前',created:Date.now(),record:before};
const {project,snapshots} = importWorkshopArchive(exportWorkshopProject(after,[originalSnapshot]));
assert.ok(isLibraryProjectId(project.id));
assert.notEqual(project.id,after.id);
assert.equal(snapshots[0].projectId,project.id);
assert.equal(snapshots[0].record.id,project.id);
assert.deepEqual(project.origin,after.origin);
assert.deepEqual(project.states,after.states);
const reopened = unpackWorkshopModel(project.model);
assert.equal(reopened.mmPerUnit,5);
assert.deepEqual(reopened.sourceOrientation,model.sourceOrientation);
assert.deepEqual(reopened.sourceDimensions,model.sourceDimensions);
const comparison = compareProjectModels(snapshots[0].record,project,'top');
assert.deepEqual(comparison.before.size,[30,20,20]);
assert.deepEqual(comparison.after.size,[20,20,15]);
assert.match(comparisonMarkup(comparison),/俯视图同尺度叠图/);
assert.match(comparisonMarkup(comparison),/<td>-10<\/td>/);
const firstHole={id:'persistent',type:'blind',entry:[1,1,2],direction:[0,0,-1],diameter:.5,depth:1};
const a={...before,model:{...before.model,workshopHoles:[firstHole,{...firstHole,id:'old'}]},
  sections:[{id:'section',name:'A–A',spec:{mode:'full',depth:.2,direction:'front'}}],
  states:{sheet:{metadata:{drawingNumber:'P-01'},marks:[{id:'d1',kind:'distance',view:'front',value:1,points:[[0,0],[1,0]]}]}}};
const b={...a,model:{...a.model,workshopHoles:[{...firstHole,entry:[1.3,1,2]},{...firstHole,id:'new'}]},
  sections:[{...a.sections[0],spec:{...a.sections[0].spec,depth:.4}}],
  states:{sheet:{metadata:{drawingNumber:'P-02 <试>'},marks:[{...a.states.sheet.marks[0],points:[[0,0],[2,0]],value:2}]}}};
const changes=compareProjectModels(a,b,'front').drawingChanges;
assert.deepEqual(changes.map(([,items])=>items.map(item=>item.kind)),[['changed','removed','added'],['changed'],['changed'],['changed']]);
assert.match(changes[0][1][0].after,/孔口 XYZ \(13，10，20\) mm/);
assert.match(changes[1][1][0].after,/40%/);
assert.match(comparisonMarkup(compareProjectModels(a,b,'front')),/P-02 &lt;试&gt;/);
assert.match(changes[3][1][0].after,/20/);
assert.throws(()=>createWorkshopProject({model:null,origin:{page:'workshop'}}),/没有可保存/);
const raw = createWorkshopProject({model:null,name:'两幅原稿',origin:{page:'completion',address:'https://example.net',state:{views:{}}}});
assert.equal(raw.origin.address,'completion');
assert.equal(importWorkshopArchive(exportWorkshopProject(raw)).project.model,null);
for (const geometry of [result.geometry,reopened.geometry]) geometry.dispose();
console.log('PASS: calibrated model archive, preserved named snapshots, common-view millimeter comparison, and raw experiment origin validation.');
