import assert from 'node:assert/strict';
import * as THREE from '../docs/vendor/three.module.js';
import {buildProject,newProject} from '../docs/builder-core.js';
import {blockerAt,contourAt,firstAngleFrames,fractionDepth,inspectModel,inspectProjection,projectPoint,tiltedFrame,viewFrame} from '../docs/workshop-views-core.js';
import {createSectionTeaching,renderSectionTeaching,sectionPointVisibility,sectionProjectedSegments,sectionTeachingInspection,sectionTeachingPoints} from '../docs/section-curve-teaching.js';

const frames=firstAngleFrames('front');
const plane=tiltedFrame('top',36.87,90);

function lessonFor(shape,offset){
  const model=buildProject(newProject(shape,[4,4,6]));
  const mesh=inspectModel(model);
  const views=Object.fromEntries(Object.entries(frames).map(([key,frame])=>[key,inspectProjection(mesh,frame)]));
  const contour=contourAt(mesh,plane,fractionDepth(mesh,plane,offset));
  const lesson=createSectionTeaching(mesh,contour,views,{model});
  model.geometry.dispose();
  return lesson;
}

const cylinder=lessonFor('cylinder',.5);
assert.equal(cylinder.orientation.front,'积聚成直线');
assert.equal(cylinder.contour.segments.length,cylinder.contour.faces.length);
assert.equal(sectionTeachingPoints(cylinder,0).length,0);
assert.equal(sectionTeachingPoints(cylinder,1).length,4);
const point=sectionTeachingPoints(cylinder,2).find(({kind})=>kind==='regular');
assert.ok(point?.guide);
assert.ok(Math.abs(projectPoint(plane,point.point)[2]-cylinder.contour.depth)<1e-8);
assert.ok(point.guide.every(p=>p.x===point.point.x&&p.y===point.point.y));
assert.ok(point.point.z>point.guide[0].z&&point.point.z<point.guide[1].z);
assert.ok(sectionProjectedSegments(cylinder,'top').some(segment=>!segment.visible));
assert.ok(sectionProjectedSegments(cylinder,'top','drawing').every(segment=>segment.visible));
const block=sectionPointVisibility(cylinder,'top',point.point);
assert.ok(block.ray || block.visible);
assert.match(renderSectionTeaching(cylinder,{stage:2,pointId:point.id}),/母线/);

const end=lessonFor('cylinder',.15);
assert.deepEqual(new Set(end.segments.map(segment=>segment.source)),new Set(['wall','cap']));
assert.equal(sectionTeachingPoints(end,1).filter(({labels})=>labels.includes('端面交点')).length,2);

const tube=lessonFor('tube',.5);
assert.equal(tube.contour.loops.length,2);
assert.ok(tube.segments.some(segment=>segment.source==='bore'));
assert.ok(tube.points.some(point=>point.chainIndex===1));

const polygon=lessonFor('tri-prism',.5);
assert.equal(polygon.contour.loops.length,1);
assert.ok(polygon.points.some(({labels})=>labels.includes('棱交点')));
assert.ok(polygon.points.every(point=>point.kind==='special'));

const rear = new THREE.BoxGeometry(6,1,1).toNonIndexed().translate(3,.5,.5);
const blocker = new THREE.BoxGeometry(.07,1,.8).toNonIndexed().translate(1.045,2.5,1);
const vertices=[rear,blocker].map(item=>item.attributes.position.array);
const positions=new Float32Array(vertices[0].length+vertices[1].length);
positions.set(vertices[0]);
positions.set(vertices[1],vertices[0].length);
const geometry=new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(positions,3));
const mesh=inspectModel({geometry});
const views=Object.fromEntries(Object.entries(frames).map(([key,frame])=>[key,inspectProjection(mesh,frame)]));
const close=(a,b)=>Math.abs(a-b)<1e-6;
const thin=({a,b,visible})=>!visible&&close(Math.min(a[0],b[0]),-1.08)&&close(Math.max(a[0],b[0]),-1.01);
const ordinary=views.front.lines.find(line=>close(line.a[1],-1)&&close(line.b[1],-1)&&thin(line));
assert.ok(ordinary,'ordinary projection must retain the .07-wide obstruction');
assert.ok(blockerAt(mesh,views.front,ordinary,.5).ray);
const cut=viewFrame([0,0,1]);
const lesson=createSectionTeaching(mesh,contourAt(mesh,cut,.7),views);
const parts=sectionProjectedSegments(lesson,'front');
const hidden=parts.find(item=>item.span.every(point=>close(point.y,1))&&thin(item));
assert.ok(hidden,'teaching line must retain the same .07-wide obstruction');
const source=lesson.segments[hidden.index];
assert.equal(source.source,hidden.source);
assert.equal(parts,sectionProjectedSegments(lesson,'front'));
assert.ok([.125,.375,.625,.875].every(t=>sectionPointVisibility(lesson,'front',source.span[0].clone().lerp(source.span[1],t)).visible));
const inspect=sectionTeachingInspection(lesson,{stage:3,view:'front',segmentIndex:hidden.index,partId:hidden.partId,partAt:.2});
assert.equal(inspect.part,hidden);
assert.equal(inspect.hit.visible,false);
assert.ok(inspect.hit.blocker.points.every(point=>close(point.y,3)));
assert.ok(close(inspect.hit.ray[0].distanceTo(inspect.hit.ray[1]),2));
assert.ok(inspect.parts.some(part=>part.visible));
const text=renderSectionTeaching(lesson,{stage:3,view:'front',segmentIndex:hidden.index,partId:hidden.partId,partAt:.2});
assert.match(text,/第 \d+ 子段被遮挡/);
assert.match(text,/前方约 2 模型单位 处的蓝色表面/);
assert.match(text,/data-section-teaching-field="part"/);
const frontCut=createSectionTeaching(mesh,contourAt(mesh,frames.front,1),views);
assert.ok(sectionProjectedSegments(frontCut,'front').some(thin),'same ordinary obstruction seen on a parallel section');
assert.ok(sectionProjectedSegments(frontCut,'front','drawing').every(line=>line.visible),'removed-side faces cannot cover the section');
assert.equal(sectionPointVisibility(lesson,'front',inspect.point,'drawing').visible,false,'when viewed along the cut plane the obstruction remains');
rear.dispose();blocker.dispose();geometry.dispose();

console.log('Section teaching passed: construction points, caps and openings, shared exact .07-unit blocker, stable subsegment selection, actual front face, and retained-side drawings.');
