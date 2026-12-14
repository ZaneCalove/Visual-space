import assert from 'node:assert/strict';
import * as THREE from '../docs/vendor/three.module.js';
import {MODELS,getProjectionData,projectionSVG} from '../docs/engine.js';
import {projectionDXF} from '../docs/projection-dxf.js';
import {drawingLinework,makeProjectedTriangleIndex} from '../docs/projection-geometry.js';
import {DIRECTIONS,coincidentProjectionEdges,inspectModel,inspectProjection,viewFrame} from '../docs/workshop-views-core.js';

const near = (a,b)=>Math.abs(a-b)<1e-6;
const index = makeProjectedTriangleIndex([{points:[[0,0,0],[1,0,1],[0,1,0]]}],{min:[0,0,0],max:[1,1,1]});
const crossing = index.visibilityIntervals([.2,.25,.5],[.7,.25,.5]);
assert.deepEqual(crossing.map(({visible})=>visible),[true,false]);
assert.ok(near(crossing[0].to,.6), 'depth crossing splits a line even inside one projected triangle');

const rear = new THREE.BoxGeometry(6,1,1).toNonIndexed().translate(3,.5,.5);
const occluder = new THREE.BoxGeometry(.07,1,.8).toNonIndexed().translate(1.045,2.5,1);
const first = rear.attributes.position.array, second = occluder.attributes.position.array;
const positions = new Float32Array(first.length+second.length);
positions.set(first);
positions.set(second,first.length);
const geometry = new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(positions,3));
geometry.computeVertexNormals();
const model = {name:'细遮挡实验',geometry};
const views = [getProjectionData(model).views.front,inspectProjection(inspectModel(model),viewFrame(DIRECTIONS.front.normal)).lines];
for (const lines of views) {
  const long = lines.filter(({a,b})=>near(a[1],-1)&&near(b[1],-1));
  const thinHidden = long.find(({a,b,visible})=>!visible&&near(Math.min(a[0],b[0]),-1.08)&&near(Math.max(a[0],b[0]),-1.01));
  assert.ok(thinHidden,'both inspectors must isolate the .07-unit occluded part');
  assert.equal(long.filter(({visible})=>visible).length,2);
}
rear.dispose();
occluder.dispose();
geometry.dispose();

const divided = drawingLinework([{a:[0,0],b:[4,0],visible:false,edgeId:'hidden'},{a:[1,0],b:[3,0],visible:true,edgeId:'visible'}]);
assert.deepEqual(divided.filter(({visible})=>!visible).map(({a,b})=>[a,b]),[[[0,0],[1,0]],[[3,0],[4,0]]]);
assert.deepEqual(divided.map(({edgeId})=>edgeId),['hidden','hidden','visible'],'retained fragments keep input order and source identifiers');
const short = {a:[0,0],b:[.1,.4],visible:true};
const adjacent = {a:short.b,b:[.2,.8],visible:true};
const longer = {a:adjacent.b,b:[.6,1],visible:true};
assert.deepEqual(drawingLinework([short,adjacent,longer]),[short,adjacent,longer],'visible segments remain adjacent in original sample order');
const ramp = MODELS.find(({id})=>id==='ramp');
const rampFront = inspectProjection(inspectModel(ramp),viewFrame(DIRECTIONS.front.normal));
const traceIndex = rampFront.lines.findIndex(line=>line.visible&&line.a[0]===0&&line.b[0]===0&&Math.abs(line.a[1]-line.b[1])>2.99);
assert.ok(traceIndex>=0);
const rawStrokes = [...rampFront.lines];
const overlapsBefore = coincidentProjectionEdges(rampFront,traceIndex,.45,1e-5).map(({index})=>rampFront.lines[index].edgeId);
assert.ok(overlapsBefore.length>=2);
assert.ok(drawingLinework(rampFront.lines).length<rampFront.lines.length);
assert.deepEqual(rampFront.lines,rawStrokes);
assert.deepEqual(coincidentProjectionEdges(rampFront,traceIndex,.45,1e-5).map(({index})=>rampFront.lines[index].edgeId),overlapsBefore);
const dxf = projectionDXF(getProjectionData(ramp));
const rawPairs = dxf.trimEnd().split('\r\n');
const recordTypes = [];
for (let i=0;i<rawPairs.length;i+=2) {
  if (rawPairs[i]!=='0'||rawPairs[i+1]!=='LINE') continue;
  const line={};
  for (let j=i+2;j<rawPairs.length&&rawPairs[j]!=='0';j+=2) line[rawPairs[j]]=rawPairs[j+1];
  if (line[8].startsWith('FRONT_')&&Number(line[10])===0&&Number(line[11])===0) recordTypes.push(line[8]);
}
assert.deepEqual(recordTypes,['FRONT_VISIBLE'],'visible ramp outline wins over both collinear hidden pieces in DXF');
const svg = projectionSVG(ramp,{guides:false,hidden:true});
const boundary = [...svg.matchAll(/<line x1="306" y1="([\d.]+)" x2="306" y2="([\d.]+)"[^>]*>/g)]
  .filter(([,y1,y2])=>Number(y1)<=192&&Number(y2)<=192);
assert.equal(boundary.length,1);
assert.doesNotMatch(boundary[0][0],/stroke-dasharray/);
console.log('Exact projected triangle clipping, depth events, thin blockers, and SVG/DXF visible line precedence passed.');
