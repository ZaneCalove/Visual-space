import assert from 'node:assert/strict';
import {Box3,Scene,Vector3} from '../docs/vendor/three.module.js';
import {MODELS,ModelViewer,makeGeometry,dimensions,getProjectionData,projectionSVG,singleViewSVG,thumbnailSVG,parseModel,prepareModelImport} from '../docs/engine.js';
import {createImportedMesh,mapMeshIssueLocations} from '../docs/model-import.js';
import {beginnerHiddenEdge,beginnerModel,readBeginnerLabAddress} from '../docs/beginner-path.js';
import {createProjectionInspection} from '../docs/projection-inspector.js';
import {courseModelDemo} from '../docs/course-model-demo.js';
import {QUESTIONS} from '../docs/questions.js';
import {gradeDrawing,drawingSVG} from '../docs/drawing.js';
for(const m of MODELS){const g=makeGeometry(m),d=dimensions(g);assert.ok(d.l>0&&d.w>0&&d.h>0);const data=getProjectionData(m);for(const key of ['front','top','left']){assert.ok(data.views[key].some(v=>v.visible),`${m.id}/${key} visible contours`);for(const line of data.views[key])assert.ok([...line.a,...line.b].every(Number.isFinite));}assert.match(projectionSVG(m),/主视图 V/);assert.ok(!thumbnailSVG(m).includes("NaN"),m.id+" thumbnail finite");g.dispose();}
assert.equal(QUESTIONS.length,24);assert.equal(new Set(QUESTIONS.map(q=>q.id)).size,24);
for(let level=0;level<4;level++)assert.equal(QUESTIONS.filter(q=>q.level===level).length,6);
for(const q of QUESTIONS){assert.equal(q.hints.length,3);if(q.diagram){const m=MODELS.find(m=>m.id===q.model);const variants=[0,1,2,3].map(v=>singleViewSVG(m,q.view,v));assert.equal(new Set(variants).size,4,`${q.id} distinct drawings`);}else assert.ok(q.answer>=0&&q.answer<q.options.length);}
const sample=new File([JSON.stringify({heights:[[1,1],[2,2]]})],'step.json');const imported=await parseModel(sample);assert.ok(imported.geometry);const d=dimensions(imported.geometry);assert.equal(Math.max(d.l,d.w,d.h),3);
const obj=new File(['v 0 0 0\nv 1 0 0\nv 0 1 0\nv 0 0 1\nf 1 3 2\nf 1 2 4\nf 1 4 3\nf 2 3 4'],'tetra.obj');assert.ok((await parseModel(obj)).geometry);
const calibrated=await parseModel(new File(['v 0 0 0\nv 6 0 0\nv 0 4 0\nv 0 0 2\nf 1 3 2\nf 1 2 4\nf 1 4 3\nf 2 3 4'],'dimensions.obj'),{unit:'cm',up:'+Y',front:'-Z'});
assert.deepEqual(calibrated.sourceDimensions,{l:6,w:2,h:4});
assert.deepEqual(calibrated.sourceOrientation,{up:'+Y',front:'-Z'});
assert.equal(calibrated.mmPerUnit,20);
assert.deepEqual(Object.values(dimensions(calibrated.geometry)).map(n=>n*calibrated.mmPerUnit),[60,20,40]);
await assert.rejects(()=>parseModel(obj,{up:'+Z',front:'-Z'}),/相互垂直/);
const openMesh = await prepareModelImport(new File(['v 0 0 0\nv 3 0 0\nv 0 2 0\nv 0 0 1\nf 1 3 2\nf 1 2 4\nf 1 4 3'],'open.obj'));
assert.equal(openMesh.mesh.boundary,3);
const diagnostics=mapMeshIssueLocations(openMesh,'boundary',{up:'+Y',front:'-Z'});
assert.equal(diagnostics.length,3);
assert.ok(diagnostics.flat().flat().every(value=>value>=0&&value<=3));
const withIssues=createImportedMesh(openMesh,{up:'+Y',front:'-Z'});
assert.match(projectionSVG(withIssues,{diagnosticLocations:diagnostics}),/data-import-issue-overlay/);
openMesh.geometry.dispose();
withIssues.geometry.dispose();
const selectedBeginnerEdge=beginnerHiddenEdge(createProjectionInspection);
const beginnerInspection=createProjectionInspection(beginnerModel);
assert.ok(beginnerInspection.projected.left.lines.some(line=>!line.visible&&beginnerInspection.byEdge.get(line.edgeId)===selectedBeginnerEdge.index));
assert.ok(beginnerInspection.entities.edge[selectedBeginnerEdge.index].span.every(point=>point.z===1));
assert.equal(readBeginnerLabAddress('lab/intro/ox?y=2.75').y,2.75);
const triangles=[[[0,0,0],[0,1,0],[1,0,0]],[[0,0,0],[1,0,0],[0,0,1]],[[0,0,0],[0,0,1],[0,1,0]],[[1,0,0],[0,1,0],[0,0,1]]];
const stl='solid tetra\n'+triangles.map(t=>'facet normal 0 0 0\nouter loop\n'+t.map(v=>'vertex '+v.join(' ')).join('\n')+'\nendloop\nendfacet').join('\n')+'\nendsolid tetra';assert.ok((await parseModel(new File([stl],'tetra.stl'))).geometry);
await assert.rejects(()=>parseModel(new File(['{"heights":[[0]]}'],'invalid.json')));
const cube=MODELS.find(m=>m.id==='cube');const rectangle=[{a:[-3,0],b:[0,0],style:'solid'},{a:[0,0],b:[0,-2],style:'solid'},{a:[0,-2],b:[-3,-2],style:'solid'},{a:[-3,-2],b:[-3,0],style:'solid'}];
assert.equal(gradeDrawing(cube,'front',rectangle).passed,true,'correct rectangle accepted');
assert.ok(gradeDrawing(cube,'front',rectangle.slice(1)).coverage<100,'missing line detected');
assert.equal(gradeDrawing(cube,'front',[...rectangle,{a:[-3,-2],b:[0,0],style:'solid'}]).extra,1,'extra line detected');
assert.equal(gradeDrawing(cube,'front',rectangle.map(l=>({...l,style:'hidden'}))).wrongStyle,4,'wrong line types detected');
assert.ok(!drawingSVG(cube,'front',rectangle,null).includes('NaN'));
console.log('PASS: 8 models, 24 projection sets, 24 questions, unique drawing distractors, JSON / OBJ / STL import and invalid input.');
console.log('PASS: drawing grader accepts a correct view and detects missing / extra / wrong-style edges.');

function pointProjections(coordinates) {
  const {model,labPoint} = courseModelDemo('first-angle',coordinates);
  try {
    const svg = projectionSVG(model,{point:labPoint});
    const markers = [...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)"/g)].map(([,x,y]) => [Number(x),Number(y)]);
    assert.equal(markers.length,3);
    const [front,top,left] = markers;
    assert.equal(front[0],top[0],'front and top share X');
    assert.equal(front[1],left[1],'front and left share Z');
    assert.ok(Math.abs((top[1]-216)-(left[0]-280))<1e-10,'top and left measure Y from the same origin');
    assert.ok(front[1]<216&&top[1]>216,'positive first-quadrant projections straddle OX');
    return {front,top,left};
  } finally {
    model.geometry.dispose();
  }
}

const baseline = pointProjections({x:32,y:18,z:24});
const wider = pointProjections({x:32,y:30,z:24});
const higher = pointProjections({x:32,y:30,z:50});
const longer = pointProjections({x:50,y:30,z:50});
assert.deepEqual(wider.front,baseline.front,'changing Y keeps the front point anchored');
assert.deepEqual(higher.top,wider.top,'changing Z keeps the top point anchored');
assert.deepEqual(longer.left,higher.left,'changing X keeps the left point anchored');
console.log('PASS: the first-angle coordinate demonstration holds drawing scale and shared OX baselines across independent X/Y/Z changes.');

const wideModel = {heights:[[1,1],[1,1],[1,1],[1,1]]};
const geometry = makeGeometry(wideModel);
const dWide = dimensions(geometry);
const projector = {model:wideModel,geometry,d:dWide,grid:{},scene:new Scene(),
  mesh:{position:new Vector3(-dWide.l/2,-dWide.w/2,0)}};
ModelViewer.prototype.projectionDemo.call(projector,3);
const leftProjection = projector.projectionParts[2];
const planeBounds = new Box3().setFromObject(leftProjection.group.children[0]);
assert.ok(leftProjection.targets.every(({y,z}) => y>=planeBounds.min.y&&y<=planeBounds.max.y&&
  z>=planeBounds.min.z&&z<=planeBounds.max.z),'side projection plane fits every projected edge of a wide model');
projector.scene.traverse(node=>{node.geometry?.dispose();node.material?.dispose();});
geometry.dispose();
console.log('PASS: the animation side plane covers the width and height of the 3D edge projections.');
