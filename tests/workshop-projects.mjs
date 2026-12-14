import assert from 'node:assert/strict';
import {getProjectionData, MODELS} from '../docs/engine.js';
import {orientWorkshopModel, reconcileWorkshopMarks} from '../docs/workshop-geometry.js';
import {exportWorkshopProject, importWorkshopProject, packWorkshopModel, unpackWorkshopModel} from '../docs/workshop-projects.js';
import {refreshWorkshopSections} from '../docs/workshop-views.js';
import {cutFeature, machiningStep} from '../docs/workshop-modeling-core.js';

const block = MODELS.find(model => model.id === 'cube');
const fromLeft = orientWorkshopModel(block, 'left');
assert.deepEqual(getProjectionData(fromLeft).d, {l: 2, w: 3, h: 2});
assert.deepEqual(getProjectionData(block).d, {l: 3, w: 2, h: 2});
assert.equal(orientWorkshopModel(block, 'left'), fromLeft);

const hole = {type:'through', axis:'z', point:[1.5, 1, 2], normal:[0,0,1], diameter:.6};
const drilled = cutFeature(block,hole);
drilled.workshopMachining = {version:1,base:packWorkshopModel(block),steps:[machiningStep(block,hole)],legacy:[]};
const largerHole = cutFeature(block,{...hole,diameter:.8});
const marks = [
  {kind:'distance',view:'top',points:[[0,0],[-3,0]],value:3,labelDelta:[0,.3]},
  {kind:'diameter',view:'top',center:[-1.5,1],points:[[-1.8,1]],value:.6,labelDelta:[0,.3]},
];
assert.ok(reconcileWorkshopMarks(marks, drilled, drilled).every(mark => !mark.review));
const adjusted = reconcileWorkshopMarks(marks, drilled, largerHole);
assert.deepEqual(adjusted[0], marks[0]);
assert.match(adjusted[1].review, /重新测量/);
assert.deepEqual(adjusted[1].labelDelta, marks[1].labelDelta);

const settings = [{id:'secA',label:'A–A',spec:{direction:'front',depth:.5}},
  {id:'secB',label:'B–B',spec:{direction:'top',depth:.4}}];
const sections = refreshWorkshopSections(settings, drilled);
assert.ok(sections.every(section => section.svg && section.svg.includes(section.label) && section.spec.planes.length === 3));
const regenerated = refreshWorkshopSections(sections, largerHole);
assert.equal(regenerated[1].id, sections[1].id);
assert.deepEqual(regenerated[1].spec.planes,sections[1].spec.planes);
assert.notEqual(regenerated[1].svg.replace(/wk-section-\d+/g,''), sections[1].svg.replace(/wk-section-\d+/g,''));
const missingSection = refreshWorkshopSections([{...settings[0],spec:{direction:'front',planes:[10,0,0]}}], block)[0];
assert.ok(missingSection.review);
assert.equal(missingSection.svg,'');

const project = {
  id:'original', version:1, name:'车间备份', revision:5, model:packWorkshopModel(drilled),
  previous:packWorkshopModel(block), sections, unit:10, direction:'left', tool:'sheet',
  states:{
    sheet:{marks,showGuides:true,details:[{view:'front',name:'孔口'}]},
    reconstruction:{doc:{views:{front:{image:{dataURL:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB'}}}}},
    modeling:{assembly:{parts:[{model:packWorkshopModel(fromLeft)}]}},
  },
};
const backup = exportWorkshopProject(project);
assert.ok(!backup.includes('<svg'));
const imported = importWorkshopProject(backup);
assert.notEqual(imported.id, project.id);
assert.equal(imported.revision,0);
assert.equal(exportWorkshopProject({model:imported.model}),exportWorkshopProject({model:project.model}));
assert.deepEqual(imported.states,project.states);
assert.equal(unpackWorkshopModel(imported.model).workshopMachining.steps.length,1);
assert.equal(imported.unit,10);
assert.equal(imported.direction,'left');
const restored = refreshWorkshopSections(imported.sections,drilled);
assert.deepEqual(restored.map(section => section.spec),sections.map(section => section.spec));
assert.ok(restored[1].svg.includes('B–B'));
assert.throws(() => importWorkshopProject('{"type":"unsupported"}'), /工程文件/);
console.log('PASS: shared project frame, dimensions after machining, saved multi-sections and editable portable archive.');
