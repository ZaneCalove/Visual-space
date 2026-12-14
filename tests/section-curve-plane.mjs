import assert from 'node:assert/strict';
import * as THREE from '../docs/vendor/three.module.js';
import {firstAngleFrames,inspectModel,contourAt} from '../docs/workshop-views-core.js';
import {sectionCurveDemo} from '../docs/section-curve-presets.js';
import {planeFromPoints,planeFromTrace,readCutCoordinates,restoreCutPlane,serializeCutPlane,traceWorldPoint} from '../docs/section-curve-plane.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const trace=[[0,1],[4,3]];
for(const key of ['front','top','left']){
  const {frame,depth}=planeFromTrace(key,trace);
  close(frame.n.dot(firstAngleFrames('front')[key].n),0);
  for(const coordinates of trace)close(frame.n.dot(traceWorldPoint(key,coordinates)),depth);
  const reversed=planeFromTrace(key,trace.toReversed());
  close(frame.n.dot(reversed.frame.n),1);
}
const cut=planeFromPoints([[0,0,2],[4,0,2],[1,3,2]]);
const restored=restoreCutPlane(JSON.stringify(serializeCutPlane(cut)));
close(restored.frame.n.dot(new THREE.Vector3(0,0,1)),1);
close(restored.depth,2);
assert.equal(restoreCutPlane({frame:{u:[1,0,0],v:[1,0,0],n:[0,0,1]},depth:0}),null);
assert.deepEqual(readCutCoordinates('1，2；3,4',2,2),[[1,2],[3,4]]);
assert.throws(()=>readCutCoordinates('0,,1;2,3,4;1,2,3',3,3),/有效坐标/);
assert.throws(()=>planeFromPoints([[0,0,0],[1,1,1],[2,2,2]]),/同一直线/);
assert.throws(()=>planeFromTrace('front',[[1,1],[1,1]]),/不同/);

const tube=sectionCurveDemo('tube');
const mesh=inspectModel(tube);
const ring=contourAt(mesh,cut.frame,cut.depth);
assert.equal(ring.loops.length,2);
assert.equal(ring.open.length,0);
assert.ok(ring.area>0&&ring.area<4*Math.PI);
tube.geometry.dispose();
console.log('Two-point view traces, three-point planes, invalid inputs and matching section geometry passed.');
