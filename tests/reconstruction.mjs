import assert from 'node:assert/strict';
import {newCompletion,inferCandidates,copy,validateCompletion,entitySignature,checkThreeSilhouettes} from '../docs/completion-core.js';
import {editableCandidate,compareEditedSolid,modelViewEntities,frameMask} from '../docs/completion-model.js';
import {buildProject,validateProject} from '../docs/builder-core.js';
import {voxelFaces} from '../docs/voxel-base.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-4,`${a} != ${b}`);
const rect=(w,h,origin=[0,0])=>({id:'outline',type:'rect',points:[origin,[origin[0]+w,origin[1]+h]],style:'solid',role:'outline'});
for(const target of ['front','top','left']){
 const doc=newCompletion();doc.target=target;doc.size={x:4.5,y:2.5,z:3.5};doc.views.front.entities=[rect(4.5,3.5)];doc.views.top.entities=[rect(4.5,2.5)];doc.views.left.entities=[rect(2.5,3.5)];doc.views[target].entities=[];
 for(const c of inferCandidates(doc,16).candidates){const record=editableCandidate(c,doc,'test-source');doc.solid=record;const state=validateProject(validateCompletion(JSON.parse(JSON.stringify(doc))).solid.state),model=buildProject(state);
  near(model.volume,c.count*doc.size.x*doc.size.y*doc.size.z/(c.grid.x*c.grid.y*c.grid.z));
  assert.equal(compareEditedSolid(model,doc,16).matches,true,target+'/'+c.name);
  assert.ok(modelViewEntities(model,target).length>0);assert.ok(voxelFaces(state.baseVoxels,state.size).length<c.count*6);
  model.geometry.dispose();
 }
}
const doc=newCompletion();doc.size={x:4,y:4,z:4};doc.views.front.entities=[rect(4,4)];doc.views.left.entities=[rect(4,4)];const initial=editableCandidate(inferCandidates(doc,16).candidates[0],doc,'pocket');
const pocket=copy(initial.state);pocket.operations.push({action:'cut',plane:'xy',from:2,to:4,points:[[1,1],[3,1],[3,3],[1,3]]});let m=buildProject(pocket);near(m.volume,56);assert.equal(compareEditedSolid(m,doc,16).matches,true,'interior pocket keeps the two silhouettes');
const entities=modelViewEntities(m,'top'),mask=frameMask(m,'top',doc.size,16,16);doc.views.top={entities,image:null,modelContour:{signature:entitySignature(entities),mask:{w:mask.w,h:mask.h,bits:Array.from(mask.bits)}}};assert.equal(checkThreeSilhouettes(doc,16).compatible,true);
const restored=validateCompletion(JSON.parse(JSON.stringify({...doc,solid:{...initial,state:pocket}})));assert.equal(restored.solid.state.operations.length,1);assert.equal(checkThreeSilhouettes(restored,16).compatible,true);
restored.solutions.push({name:'内槽',target:'top',entities:copy(entities),modelContour:copy(doc.views.top.modelContour)});const saved=validateCompletion(JSON.parse(JSON.stringify(restored)));assert.equal(saved.solutions[0].modelContour.mask.bits.length,256);
restored.views.top.entities[0].points[0][0]+=.1;assert.equal(checkThreeSilhouettes(restored,16).ready,false,'editing the backfilled drawing invalidates its cached model silhouette');
pocket.operations.push({action:'add',plane:'xy',from:2,to:4,points:[[1,1],[3,1],[3,3],[1,3]]});near(buildProject(pocket).volume,64);
const notch=copy(initial.state);notch.operations.push({action:'cut',plane:'xy',from:0,to:4,points:[[0,0],[1,0],[1,4],[0,4]]});m=buildProject(notch);near(m.volume,48);assert.equal(compareEditedSolid(m,doc,16).matches,false);near(m.origin[0],1);assert.ok(modelViewEntities(m,'top').every(e=>e.points.every(p=>p[0]>=1-1e-5)),'回填保留原题坐标偏移');
for(const plane of ['xy','xz','yz']){const s=copy(initial.state);s.operations.push({action:'cut',plane,from:0,to:4,points:[[0,0],[1,0],[0,1]]});near(buildProject(s).volume,62);}
const large=copy(initial.state);large.size=[30,.5,12.25];assert.deepEqual(validateProject(large).size,large.size);near(buildProject(large).volume,30*.5*12.25);
assert.equal(compareEditedSolid(buildProject(large),doc,16).outside,true,'out-of-workspace solids cannot pass a clipped silhouette check');
assert.throws(()=>validateProject({...initial.state,baseVoxels:{grid:[33,1,1],bits:[1]}}));assert.throws(()=>validateCompletion({...doc,solid:{...initial,state:{...initial.state,operations:[{action:'cut',plane:'xy',from:0,to:40,points:[[0,0],[1,0],[0,1]]}]}}}));
console.log('PASS: all three view pairs transfer without scale loss, candidate volume and silhouette agreement, editable JSON round-trip, pocket/notch distinction, exact cuts in three planes, additive restoration, original-coordinate backfill, physical dimensions and malformed input.');
