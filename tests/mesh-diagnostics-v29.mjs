import assert from 'node:assert/strict';
import {BoxGeometry,BufferGeometry,Float32BufferAttribute} from '../docs/vendor/three.module.js';
import {createImportedMesh,disposeMeshImport,inspectStoredMeshDiagnostics,prepareMeshImport} from '../docs/model-import.js';
import {orientWorkshopModel} from '../docs/workshop-geometry.js';
import {createWorkshopProject,exportWorkshopProject,importWorkshopArchive,packWorkshopModel,unpackWorkshopModel} from '../docs/workshop-projects.js';
import {sheetCheckGroups,sheetExportReadiness} from '../docs/workshop-sheet-check.js';
import {projectionSVG} from '../docs/engine.js';
import {cutFeature} from '../docs/workshop-modeling-core.js';

const box=new BoxGeometry(3,2,1).toNonIndexed();
const geometry=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(box.attributes.position.array.slice(18),3));
const source=prepareMeshImport(geometry,'开口块体');
const model=createImportedMesh(source,{up:'+Y',front:'-Z',unit:'mm'});
assert.equal(model.meshDiagnostics.counts.boundary,4);
const edgeKey=edges=>edges.map(edge=>edge.map(point=>point.map(value=>+value.toFixed(5)).join(',')).sort().join('/')).sort();
assert.deepEqual(edgeKey(model.meshDiagnostics.locations.boundary),edgeKey(inspectStoredMeshDiagnostics(model.geometry).locations.boundary));
const reoriented=orientWorkshopModel(model,'right');
assert.deepEqual(edgeKey(reoriented.meshDiagnostics.locations.boundary),edgeKey(inspectStoredMeshDiagnostics(reoriented.geometry).locations.boundary));

const archive=exportWorkshopProject(createWorkshopProject({model}));
const saved=importWorkshopArchive(archive).project.model;
const unpacked=unpackWorkshopModel(saved);
assert.deepEqual(unpacked.meshDiagnostics,model.meshDiagnostics);
const legacy=packWorkshopModel(model);
delete legacy.meshDiagnostics;
const upgraded=unpackWorkshopModel(legacy);
assert.equal(upgraded.meshDiagnostics.counts.boundary,4);
assert.match(projectionSVG(unpacked,{diagnosticLocations:unpacked.meshDiagnostics.locations.boundary}),/data-import-issue-overlay/);

const groups=sheetCheckGroups({worksheet:{fits:true,sheetScale:'1:1',printedSections:[]},
  data:{views:{front:[{}],top:[{}],left:[{}]}},marks:[],title:'开口块体',unit:1,storedCuts:[],holes:[],meshDiagnostics:unpacked.meshDiagnostics});
const rows=groups.flatMap(group=>group.rows);
const issues=sheetExportReadiness(rows,new Set()).issues;
assert.match(issues.find(issue=>issue.action?.kind==='mesh')?.detail??'',/自由边 4 处/);

const stock=createImportedMesh(source,{});
const machined=cutFeature(stock,{normal:[0,0,1],point:[1.5,1,1],type:'through',depth:1,diameter:.3});
assert.equal(machined.meshDiagnostics.stage,'source','retained diagnostic explicitly refers to the original mesh after editing');
assert.equal(packWorkshopModel(machined).meshDiagnostics.counts.boundary,4);

for(const item of [box,model.geometry,reoriented.geometry,unpacked.geometry,upgraded.geometry,stock.geometry,machined.geometry])item.dispose();
disposeMeshImport(source);
console.log('PASS: imported topology locations follow orientation, old and new archives, projection overlay and drawing checks.');
