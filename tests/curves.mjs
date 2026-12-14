import assert from 'node:assert/strict';
import {INITIAL_MODELS,newProject,validateProject,buildProject} from '../docs/builder-core.js';
import {getProjectionData,projectionSVG,parseModel} from '../docs/engine.js';
import {CURVED_TYPES,analyticProjections} from '../docs/primitives.js';
const relative=(actual,expected,tol=.025)=>assert.ok(Math.abs(actual/expected-1)<tol,`${actual} != ${expected}`);
assert.equal(INITIAL_MODELS.length,18);
for(const type of CURVED_TYPES){const state=newProject(type,[4,3,5]),r=buildProject(state);assert.ok(r.smooth);assert.ok(r.analytic);assert.ok([...r.geometry.attributes.normal.array].every(Number.isFinite));const data=getProjectionData(r);for(const key of ['front','top','left']){assert.ok(data.views[key].length>0);assert.ok(data.views[key].every(l=>[...l.a,...l.b].every(Number.isFinite)));}assert.ok(!projectionSVG(r).includes('NaN'));
 const [l,w,h]=r.analytic.size;const expected=type==='sphere'||type==='ellipsoid'?Math.PI*l*w*h/6:type==='hemisphere'?Math.PI*l*w*h/6:type==='cone'?Math.PI*l*w*h/12:type==='frustum'?Math.PI*l*w*h/12*(1+.5+.25):type==='tube'?Math.PI*l*w*h/4*(1-.25):Math.PI*l*w*h/4;relative(r.volume,expected);
 const imported=await parseModel(new File([JSON.stringify({type:'view-lab-builder',state})],type+'.json'));assert.equal(imported.builderState.baseShape.type,type);assert.equal(imported.smooth,true);assert.ok(imported.analytic);r.geometry.dispose();}
const sphere=buildProject(newProject('sphere',[4,2,3]));assert.deepEqual(sphere.state.size,[4,4,4]);assert.equal(sphere.edgePositions.length,0,'no mesh seams on a sphere');for(const e of Object.values(sphere.silhouetteEdges))assert.ok(e.length>0,'sphere silhouette captured');
const circles=analyticProjections(sphere.analytic);for(const [key,cx,cy]of [['front',-2,-2],['top',-2,2],['left',2,-2]])for(const ln of circles.views[key])for(const p of [ln.a,ln.b])assert.ok(Math.abs(Math.hypot(p[0]-cx,p[1]-cy)-2)<1e-9);
const cylinder=buildProject(newProject('cylinder',[4,2,3]));assert.deepEqual(cylinder.state.size,[4,4,3]);assert.equal(getProjectionData(cylinder).views.front.length,4,'cylinder projects as rectangle');
const tube=buildProject(newProject('tube',[4,4,3],{innerRatio:.75}));relative(tube.volume,Math.PI*4*3*(1-.75**2),.01);assert.equal(getProjectionData(tube).views.front.filter(l=>!l.visible).length,2);
const state=newProject('sphere',[4,4,4]);state.operations.push({action:'cut',plane:'xz',from:0,to:4,points:[[0,0],[2,0],[2,4],[0,4]]});const half=buildProject(state);relative(half.volume,sphere.volume/2,.00001);assert.equal(half.analytic,null);assert.ok(half.edgePositions.length>0);const proj=getProjectionData(half);assert.ok(Object.values(proj.views).every(ls=>ls.some(l=>l.visible)));
const added=newProject('sphere',[4,4,4]);added.cells.push([0,0,0]);const filled=buildProject(added);assert.ok(filled.volume>sphere.volume);assert.equal(filled.analytic,null);assert.ok(filled.edgePositions.length>0);
assert.throws(()=>validateProject({...newProject('tube'),baseShape:{type:'tube',innerRatio:1}}));
console.log('PASS: 18 templates, 8 curved solids, parameter constraints, surface normals, volumes, analytic circles / ellipses, tube hidden lines, curved cuts, block unions and editable JSON round-trip.');
