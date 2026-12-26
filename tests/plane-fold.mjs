import assert from 'node:assert/strict';
import {foldPose,foldPoint,foldFrame,foldFromDrawing,foldStops,advanceFold} from '../docs/plane-fold.js';
import {foldLines,foldAnnotations,sheets} from '../docs/fold-drawing.js';
import {getProjectionData,MODELS} from '../docs/engine.js';
import {beginnerPoint,beginnerModel} from '../docs/beginner-path.js';
import {seatModel} from '../docs/seat-lab.js';
import {searchStudy,studyTarget} from '../docs/study-index.js';
import {finalsChapters} from '../docs/finals.js';
import {readCourseAddress} from '../docs/course-progress.js';

const close=(a,b,e=1e-8)=>assert.ok(Math.abs(a-b)<e,`${a} ≠ ${b}`);
const vec=(a,b)=>a.forEach((n,i)=>close(n,b[i]));
assert.deepEqual(foldStops.map(t=>foldPose(t).phase),[0,1,2,3]);
assert.equal(foldPose(-3).time,0);
assert.equal(foldPose(270).time,220);
assert.throws(()=>foldPoint('right',{},foldPose(0)));
for(const hz of [1,12,30,60,120]){
  let t=0;
  for(let frame=0;frame<hz*4;frame++)t=advanceFold(t,1,1000/hz,2);
  close(t,192);
  close(advanceFold(t,-1,4000,2),0);
}
assert.equal(advanceFold(0,1,10000,1),220);
assert.equal(advanceFold(220,-1,10000,1),0);
assert.equal(advanceFold(120,0,600,1),120);
const p={x:1.25,y:2.75,z:1.5};
const {x,y,z}=p;
const projection={front:[-x,-z],top:[-x,y],left:[y,-z]};
for(let t=0;t<=220;t++){
  const pose=foldPose(t);
  const front=foldPoint('front',p,pose),top=foldPoint('top',p,pose),left=foldPoint('left',p,pose);
  vec(front,[x,0,z]);close(top[0],x);close(left[2],z);
  close(Math.hypot(top[1],top[2]),y);
  close(Math.hypot(left[0],left[1]),y);
  assert.ok(top[2]<=0&&left[0]<=0&&top[1]>=0&&left[1]>=0);
  if(t<=100)assert.equal(pose.w,0);
  if(t>=100)assert.equal(pose.h,90);
  if(t>=190){assert.equal(pose.w,90);vec(top,[x,0,-y]);vec(left,[-y,0,z]);}
  for(const [angle,tilt,width] of [[34,27,680],[8,68,445],[75,8,445]]){
    const frame=foldFrame({l:3,w:3,h:3},foldPose(t,angle,tilt),width,width===680?480:396);
    const {scale,tx,ty}=frame;
    assert.ok(Number.isFinite(scale)&&scale>0);
    for(const corner of Object.values(frame.corners).flat()){
      const [u,v]=frame.project(corner);
      assert.ok(u>0&&v>0&&u<width&&v<frame.height,'paper was clipped');
    }
    for(const [id] of sheets){
      const [a,b,c,d,e,f]=frame.matrix(id),[u,v]=projection[id];
      const projected=frame.project(foldPoint(id,p,pose));
      vec([a*u+c*v+e,b*u+d*v+f],projected);
      vec(foldFromDrawing(id,[u,v],pose),foldPoint(id,p,pose));
      if(t===220)vec(projected,[tx+scale*u,ty+scale*v]);
    }
    if(t===220){
      const [a,b]=frame.project(front),[c,d]=frame.project(top),[e,f]=frame.project(left);
      close(a,c);close(b,f);close(d-ty,e-tx);
      assert.ok(a<tx&&b<ty&&e>tx&&d>ty);
    }
    assert.doesNotMatch(foldAnnotations(frame,pose,p,true),/NaN|Infinity|undefined/);
  }
}
for(const model of [...MODELS,beginnerModel,seatModel(0),seatModel(5)]){
  const data=getProjectionData(model);
  const frame=foldFrame(data.d,foldPose(220));
  for(const [view] of sheets){
    assert.doesNotMatch(foldLines(data.views[view]),/NaN|Infinity|undefined/);
    const [a,b,c,d,e,f]=frame.matrix(view);
    for(const line of data.views[view])for(const [u,v] of [line.a,line.b]){
      close(u*a+v*c+e,frame.tx+u*frame.scale);
      close(u*b+v*d+f,frame.ty+v*frame.scale);
    }
  }
  for(const point of [beginnerPoint(2),{x:0,y:0,z:0}]){
    const labels=foldAnnotations(frame,foldPose(220),point,true);
    assert.match(labels,/45°/);
    assert.doesNotMatch(labels,/NaN|Infinity|undefined/);
  }
}
for(const term of ['展开投影面','三面投影','三面展开','展开动画','绕 OZ']){
  assert.equal(searchStudy(term).tools[0]?.address,'unfold');
}
assert.equal(studyTarget('unfold').title,'三面投影展开');
assert.equal(readCourseAddress('course/first-angle?lab=projection-angles')?.labId,'projection-angles');
for(const lesson of ['projection-properties','point-two-to-three']){
  assert.ok(finalsChapters.flatMap(c=>c.units).find(u=>u.id===lesson).links.some(l=>l.href==='#unfold'));
}
