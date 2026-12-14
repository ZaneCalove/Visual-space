import assert from 'node:assert/strict';
import {courseLessonIds,getCourseLesson} from '../docs/course.js';
import {courseDepth} from '../docs/course-study.js';
import {courseAuditSupplements} from '../docs/course-audit-supplements.js';
import {courseExperiments,findCourseExperiment} from '../docs/course-labs.js';
import {additionalObservations,lessonObservations,observationMarkup} from '../docs/course-observations.js';
import {createCourseSearchIndex,searchCourse} from '../docs/course-search.js';

let lessons=0,cases=0,figures=0,stages=0;
for(const id of courseLessonIds){
  const concepts=getCourseLesson(id).concepts;
  assert.equal(lessonObservations[id].length,concepts.length,id);
  assert.equal(new Set(lessonObservations[id].map(point=>point.title)).size,concepts.length,id);
  lessons+=concepts.length;
  for(const point of [...lessonObservations[id],...(additionalObservations[id]??[])]){
    cases++;
    for(const field of ['why','method','check'])assert.ok(point[field].length>16,`${id} ${point.title} lacks ${field}`);
    const example=point.example;
    assert.ok(example.title&&example.setup&&example.stages.length>=2,point.title);
    if(example.lab)assert.ok(courseExperiments(id).includes(example.lab),`${id}: ${example.lab}`);
    const shown=new Set();
    for(const step of example.stages){
      stages++;
      assert.ok(!shown.has(step.label)&&step.observation.length>10,point.title);
      shown.add(step.label);
      if(step.svg){
        figures++;
        assert.match(step.svg,/<(?:path|line|circle|ellipse|rect|polyline|polygon)\b/,point.title);
        assert.doesNotMatch(step.svg,/<(?:script|foreignObject|iframe|svg)\b|(?:NaN|Infinity)/i,point.title);
      }
    }
  }
}
assert.equal(lessons,47);
assert.ok(cases>=55&&figures>=75);

const index=createCourseSearchIndex(courseLessonIds.map(getCourseLesson),courseDepth,courseAuditSupplements,courseExperiments,findCourseExperiment,lessonObservations,additionalObservations);
const result=searchCourse(index,'圆弧连接的圆心与切点');
assert.equal(result[0].key,'course/drawing-basics?section=concepts&item=extension-1');
assert.ok(searchCourse(index,'尺寸偏差').length||searchCourse(index,'极限尺寸').length);
const sample=additionalObservations['first-angle'][0];
globalThis.localStorage={getItem:()=>JSON.stringify({'first-angle-extension-1':1})};
const savedMarkup=observationMarkup(sample,{key:'first-angle-extension-1',open:true});
assert.match(savedMarkup,/data-course-case-step="1" aria-pressed="true"/);
assert.match(savedMarkup,/移到正面后方/);
assert.match(savedMarkup,/a 移到 OX 上方/);
console.log(`PASS ${lessons} expanded concepts, ${cases} cases, ${stages} stages, ${figures} SVG states with search and stage restore`);
