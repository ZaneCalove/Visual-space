import assert from 'node:assert/strict';
import {INITIAL_MODELS,newProject,buildProject,editColumn,validatePolygon,validateProject} from '../docs/builder-core.js';
import {getProjectionData,projectionSVG,parseModel} from '../docs/engine.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-4,`${a} != ${b}`);
let state=newProject('block',[3,3,3]);let r=buildProject(state);near(r.volume,27);assert.equal(r.edgePositions.length/6,12,'cube has exactly twelve merged feature edges without coplanar seams');
state=editColumn(state,0,0,'remove');near(buildProject(state).volume,26);state=editColumn(state,0,0,'add');near(buildProject(state).volume,27);state=editColumn(state,0,0,'set',1);near(buildProject(state).volume,25);
for(const plane of ['xy','xz','yz']){state=newProject('block',[3,3,3]);state.operations.push({action:'cut',plane,from:0,to:3,points:[[0,0],[1,0],[0,1]]});r=buildProject(state);near(r.volume,25.5);assert.ok([...r.edgePositions].every(Number.isFinite));const data=getProjectionData({geometry:r.geometry,edgePositions:r.edgePositions});assert.ok(Object.values(data.views).every(v=>v.some(l=>l.visible)));}
state=newProject('block',[3,3,3]);state.operations.push({action:'cut',plane:'xy',from:0,to:3,points:[[0,0],[2,0],[2,1],[1,1],[1,2],[0,2]]});near(buildProject(state).volume,18);
state=newProject('blank',[3,3,3]);state.operations.push({action:'add',plane:'xz',from:0,to:2,points:[[0,0],[3,0],[0,3]]});r=buildProject(state);near(r.volume,9);
const project=JSON.parse(JSON.stringify(state));near(buildProject(project).volume,9);assert.match(projectionSVG({geometry:r.geometry,edgePositions:r.edgePositions}),/左视图/);
const imported=await parseModel(new File([JSON.stringify({type:'view-lab-builder',version:1,state:project})],'project.json'));near(buildProject(imported.builderState).volume,9);assert.ok(imported.edgePositions.length>0);
state.operations.push({action:'cut',plane:'xy',from:0,to:3,points:[[0,0],[3,0],[3,3],[0,3]]});assert.equal(buildProject(state).empty,true);
assert.throws(()=>validatePolygon([[0,0],[2,2],[0,2],[2,0]]));assert.throws(()=>validatePolygon([[0,0],[1,0],[2,0]]));
const frontHidden=getProjectionData({geometry:buildProject(newProject('block',[3,3,3])).geometry}).views.front.filter(l=>!l.visible).reduce((s,l)=>s+Math.hypot(l.a[0]-l.b[0],l.a[1]-l.b[1]),0);near(frontHidden,12);
for(const size of [[1,1,1],[2,3,4],[4,4,4],[6,6,6]])for(const item of INITIAL_MODELS){const p=newProject(item.id,size),r=buildProject(p);assert.equal(r.empty,false,item.id+' initial solid');assert.ok([...r.edgePositions].every(Number.isFinite));assert.equal(validateProject(JSON.parse(JSON.stringify(p))).initialPreset,item.id);if(item.id==='pyramid')near(r.volume,size[0]*size[1]*size[2]/3);if(item.id==='ramp')near(r.volume,size[0]*size[1]*size[2]*2/3);r.geometry.dispose();}
assert.equal(buildProject(newProject('blank')).empty,true);assert.throws(()=>newProject('unknown'));assert.throws(()=>newProject('step',[0,2,3]));
console.log('PASS: voxel add/remove/set, exact triangular cuts in 3 planes, concave polygon cut, triangular fill, JSON round-trip, empty solid, and invalid polygon validation.');
console.log('PASS: 18 initial templates in 4 workspace sizes, ramp / pyramid volumes, preset metadata round-trip and blank reset.');
