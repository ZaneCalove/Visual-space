import assert from 'node:assert/strict';
import {BoxGeometry,CylinderGeometry} from '../docs/vendor/three.module.js';
import {prepareMeshImport,disposeMeshImport,createImportedMesh} from '../docs/model-import.js';
import {newScene} from '../docs/intersection-core.js';
import {inferIntersectionInput,inputFromScene} from '../docs/intersection-input-core.js';
import {createBracketExample} from '../docs/bracket-example.js';
import {inspectModel,viewFrame,DIRECTIONS} from '../docs/workshop-views-core.js';
import {sectionExpressionGeometry} from '../docs/section-expression.js';
import {createContourProfile,refreshContourProfiles} from '../docs/workshop-contour-profile.js';
import {createWorkshopProject,exportWorkshopProject} from '../docs/workshop-projects.js';
import {reconstructThreeViews} from '../docs/workshop-reconstruction-core.js';
import {newCompletion,viewSize} from '../docs/completion-core.js';
import {readSiteBackup} from '../docs/site-backup.js';

const original=new BoxGeometry(3,4,5,20,20,20);
const source=prepareMeshImport(original,'Dense block');
assert.equal(source.comparison.mesh.triangleCount,4800);
assert.ok(source.mesh.triangleCount<=1500);
assert.equal(source.mesh.boundary,0);
const converted=createImportedMesh(source,{unit:'cm'});
assert.deepEqual(converted.sourceDimensions,{l:3,w:4,h:5});
assert.equal(converted.mmPerUnit,50/3);
converted.geometry.dispose();
disposeMeshImport(source);
const fine=new CylinderGeometry(1,1,3,760,2);
const preview=prepareMeshImport(fine,'Dense curve');
assert.equal(preview.previewOnly,true);
assert.throws(()=>createImportedMesh(preview),/1500/);
disposeMeshImport(preview);

const scene=newScene(), drawing=inputFromScene(scene);
drawing.views.left.coverage[1]='unknown';
drawing.views.left.entities=drawing.views.left.entities.filter(entity=>entity.body!==1);
drawing.constraints[1]={type:'cylinder',axis:'x',diameter:2.4};
const fit=inferIntersectionInput(drawing);
assert.equal(fit.incomplete,true);
assert.equal(fit.acceptable,false);
assert.ok(fit.alignment.some(item=>item.ok===null));
assert.ok(Math.abs(fit.candidates[0].scene.objects[1].r-1.2)<1e-8);
assert.equal(fit.candidates[0].bodies[1].errors.left.max,null);

const doc=newCompletion();doc.size={x:6,y:6,z:6};
for(const [key,view] of Object.entries(doc.views))view.entities=[{type:'rect',points:[[0,0],viewSize(doc,key)],role:'outline',style:'solid'}];
const condition={view:'top',kind:'blind',side:'far',u:3,v:3,diameter:2,depth:2};
const blinded=reconstructThreeViews(doc,20,true,condition);
assert.ok(blinded.compatible&&blinded.cut.removed>0);
assert.ok(blinded.candidates[0].volume<20**3);
assert.equal(reconstructThreeViews(doc,20,false,{...condition,diameter:.05}).cut.tooFine,true);
assert.equal(reconstructThreeViews(doc,20,false,{...condition,kind:'through'}).compatible,false);

const bracket=createBracketExample().model;
const frame=viewFrame(DIRECTIONS.front.normal),result=sectionExpressionGeometry(inspectModel(bracket),frame);
for(const kind of ['local','removed','overlay']){
  const cutFrame=kind==='local'?frame:result.profile.frame;
  const depth=kind==='local'?result.full.sectionDepth:result.profile.depth;
  const profile=createContourProfile([],{model:bracket,frame:cutFrame,depth,controls:{
    'expression-kind':kind,'expression-view':'front','cut-name':kind,
  }},bracket,'front');
  assert.match(profile.svg,new RegExp(`data-section-expression="${kind}"`));
  assert.ok(profile.svgUnitsPerModelUnit>0);
  assert.match(refreshContourProfiles([profile],bracket,'right')[0].review,/方向/);
  const record=createWorkshopProject({model:bracket,name:'Flow',contourProfiles:[profile]});
  const snapshot={id:crypto.randomUUID(),projectId:record.id,record,name:'A',created:Date.now()};
  const portable=readSiteBackup(JSON.stringify({type:'view-lab-site-backup',version:1,learning:{attempts:[]},
    experiments:[],drafts:{'view-lab-builder-draft-v1':{name:'saved'}},
    projects:[{id:record.id,updated:record.updated,snapshotIds:[snapshot.id],archive:exportWorkshopProject(record,[snapshot])}],
  }));
  assert.ok(portable.projects[0].project.model.positions instanceof Float32Array);
  assert.equal(portable.projects[0].snapshots[0].backupSource,snapshot.id);
  assert.equal(portable.projects[0].project.contourProfiles[0].spec.controls['expression-kind'],kind);
  assert.match(portable.drafts[0].name,/模型/);
}
bracket.geometry.dispose();
console.log('PASS: conservative planar reduction, partial intersection evidence, section expressions, typed whole-site backup.');
