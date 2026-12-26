import assert from 'node:assert/strict';
import {auxiliaryBasis,measureSegment,measurementPlanes,controlExamples,measuresFor,triangleGraphic,measureExplanation} from '../docs/line-measure.js';
import {measureProjection,spatialGuide,drawingGuide,drawingCandidates,measureSheet} from '../docs/measure-drawing.js';
import {createProjectionInspection,layoutFor} from '../docs/projection-inspector.js';
import {MODELS,getProjectionData,projectionSVG} from '../docs/engine.js';
import {lessonRamp,startingPair} from '../docs/measurement-lab.js';
import {studyTarget,searchStudy} from '../docs/study-index.js';
import {finalsChapters} from '../docs/finals.js';

const at=(x,y,z)=>({x,y,z}),origin=at(0,0,0);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} ≠ ${b}`);
const ramp=lessonRamp(),units=measuresFor(ramp);
const {point:points,edge:edges}=createProjectionInspection(ramp).entities;
assert.equal(units.unit,'mm');
assert.equal(measuresFor({mmPerUnit:2.5}).length(4),'10');
assert.equal(measuresFor({mmPerUnit:0}).unit,'模型单位');
assert.equal(measuresFor({}).unit,'模型单位');
assert.equal(measuresFor({}).angle(null),'无定义');
assert.throws(()=>measureSegment({x:'0',y:0,z:1},origin));
assert.throws(()=>measureSegment(at(NaN,0,0),origin));
assert.throws(()=>measureSegment(at(1e308,0,0),at(-1e308,0,0)));

const [slope,diagonal,vertical,horizontal]=controlExamples.map(({a,b})=>measureSegment(a,b));
assert.equal(slope.length,13);
assert.deepEqual(slope.views.map(v=>v.projected),[5,12,13]);
assert.deepEqual(slope.views.map(v=>v.missing),[12,5,0]);
assert.deepEqual(slope.views.map(v=>v.symbol),['β','α','γ']);
assert.deepEqual(slope.views.map(v=>units.angle(v.angle)),['67.4°','22.6°','0°']);
assert.deepEqual(diagonal.views.map(v=>v.kind),['shortened','shortened','shortened']);
assert.equal(vertical.views[1].kind,'point');
assert.equal(horizontal.views[0].kind,'parallel');
assert.equal(horizontal.views[2].kind,'point');
const layout=layoutFor({dataset:{projectionScale:10,projectionOx:330,projectionOy:216,projectionGap:24}});
assert.deepEqual(layout.map('front',slope.views[0].project(slope.a)),[226,167]);
const stacked=drawingGuide(vertical,vertical.views[1],layout,units);
assert.match(stacked,/>b\(a\)</);assert.doesNotMatch(stacked,/A=B/);
const swapped=measureSegment(vertical.b,vertical.a);
assert.match(drawingGuide(swapped,swapped.views[1],layout,units),/>a\(b\)</);
const inH=measureSegment(origin,at(1,1,0));
assert.match(measureExplanation(inH,inH.views[1],units).title,/在 H 面内/);
assert.deepEqual(layout.map('top',slope.views[1].project(slope.a)),[226,240]);
assert.deepEqual(layout.map('left',slope.views[2].project(slope.a)),[354,167]);
assert.equal(drawingCandidates(points,measurementPlanes,layout,[2,7],5),null);
const picked=drawingCandidates(points,measurementPlanes,layout,[226,360],8);
assert.equal(picked.view.id,'top');
assert.deepEqual(picked.indices.map(i=>points[i].point.z),[7.5,0]);
assert.equal(points.length,8);
assert.ok(points.every(point=>!point.sampled));
for(const {a,b} of controlExamples)for(const p of [a,b]){
  assert.ok(points.some(({point})=>point.distanceTo(p)===0),'example must hit a real vertex');
}
assert.ok(edges.some(({span:[a,b]})=>a.distanceTo(slope.a)+b.distanceTo(slope.b)===0||a.distanceTo(slope.b)+b.distanceTo(slope.a)===0));
const saved=measureSheet(projectionSVG(ramp),slope,slope.views[1],units);
assert.match(saved,/实长 13 mm/);
assert.match(saved,/俯视图 12/);
assert.doesNotMatch(saved,/NaN|Infinity|undefined|<script|<foreignObject/);
assert.ok(measureSheet(projectionSVG(ramp),vertical,vertical.views[1],units,{approximate:true}).includes('网格近似'));
for(const model of MODELS){
  const data=getProjectionData(model),d=data.d;
  const base=measureProjection(data);
  assert.doesNotMatch(base,/undefined|NaN|Infinity/);
  assert.match(base,/俯视图 H/);assert.match(base,/左视图 W/);
  const {point:vertices,edge:segments}=createProjectionInspection(model).entities;
  const pair=startingPair(vertices,d);
  for(const p of pair)assert.ok(vertices.some(v=>v.point.distanceTo(p)===0));
  assert.ok(measureSegment(...pair).length>0);
  for(const {span} of segments){
    const fromEdge=measureSegment(...startingPair(vertices,d,span));
    close(fromEdge.length,span[0].distanceTo(span[1]));
  }
}
assert.deepEqual(startingPair([],{l:4,w:2,h:7}),[origin,at(4,2,7)]);

for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)for(let k=-3;k<=3;k++){
  const a=at(4,1,2),b=at(4+i,1+j,2+k);
  const s=measureSegment(a,b),reverse=measureSegment(b,a);
  close(s.length,reverse.length);
  close(s.length,Math.sqrt(i*i+j*j+k*k));
  const expected=[Math.hypot(i,k),Math.hypot(i,j),Math.hypot(j,k)];
  s.views.forEach((v,n)=>{
    close(v.projected,expected[n]);
    close(v.projected,reverse.views[n].projected);
    close(s.length**2,v.missing**2+v.projected**2);
    close(measureSegment(a,v.foot).length,v.projected);
    close(measureSegment(v.foot,b).length,v.missing);
    if(!s.length){
      assert.equal(v.kind,'same');assert.equal(v.angle,null);
      assert.match(measureExplanation(s,v,units).line,/无定义/);
    }else{
      close(Math.sin(v.angle*Math.PI/180)*s.length,v.missing);
      assert.equal(v.angle,reverse.views[n].angle);
      if(!v.projected)assert.equal(v.angle,90);
      if(!v.missing)assert.equal(v.angle,0);
    }
    const basis=auxiliaryBasis(s,v);
    if(!s.length)assert.equal(basis,null);
    else{
      const dot=(a,b)=>a.reduce((sum,t,n)=>sum+t*b[n],0);
      const {right,up,eye}=basis;
      for(const axis of [right,up,eye])close(dot(axis,axis),1);
      close(dot(right,up),0);close(dot(right,eye),0);close(dot(up,eye),0);
      close(dot([i,j,k],eye),0);
      close(dot([i,j,k],right),v.projected);close(dot([i,j,k],up),v.missing);
    }
    const overlays=drawingGuide(s,v,layout,units)+spatialGuide(s,v,3,p=>[10*p.x+p.y,100-7*p.z],230,180);
    assert.doesNotMatch(overlays,/NaN|Infinity|undefined/);
    for(const step of [1,2,3])assert.doesNotMatch(triangleGraphic(s,v,units,step),/NaN|Infinity|undefined/);
  });
}
assert.equal(studyTarget('measure').title,'实长与倾角');
for(const word of ['直角三角形法','求实长','求倾角','两点距离','测距','斜棱']){
  assert.equal(searchStudy(word).tools[0].address,'measure',word);
}
const topics=finalsChapters.flatMap(ch=>ch.units);
for(const [topic,route] of Object.entries({'line-position-projection':'measure','slots-and-multiple-cuts':'lab/seat/3','complete-third-view':'completion/example/left','point-two-to-three':'lab/intro/ox'})){
  assert.ok(topics.find(u=>u.id===topic).links.some(({href})=>href==='#'+route),topic);
  assert.ok(studyTarget(route));
}
ramp.geometry.dispose();
