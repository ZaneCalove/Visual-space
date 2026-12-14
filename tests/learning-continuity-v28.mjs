import assert from 'node:assert/strict';
import {courseAddress,parseCourseAddress} from '../docs/course-address.js';
import {courseLessonIds,getCourseLesson} from '../docs/course.js';
import {courseDepth} from '../docs/course-study.js';
import {courseAuditSupplements} from '../docs/course-audit-supplements.js';
import {courseExperiments,findCourseExperiment,exportEmbeddedCourseLabs,importEmbeddedCourseLabs} from '../docs/course-labs.js';
import {lessonObservations,additionalObservations} from '../docs/course-observations.js';
import {createCourseSearchIndex,searchCourse} from '../docs/course-search.js';
import {linkedCourseCase,observationCase} from '../docs/course-context.js';
import {observationAddress,readObservation} from '../docs/course-links.js';
import {experimentSlot} from '../docs/course-resume.js';
import {createContextualCutHandoff,createShaftWorkshopHandoff} from '../docs/course-workshop-demo.js';
import {courseIntersectionStudy} from '../docs/course-scene-demo.js';
import {shaftProfiles} from '../docs/course-shaft-core.js';
import {learningRecentKey,recentLearningActivity,rememberLearningActivity} from '../docs/course-recent.js';
import {courseProgressMarkup,normalizeCourseProgress,recordCourseProgress} from '../docs/course-progress.js';

const index=createCourseSearchIndex(courseLessonIds.map(getCourseLesson),courseDepth,courseAuditSupplements,
  courseExperiments,findCourseExperiment,lessonObservations,additionalObservations);
for(const [query,address] of [
  ['宽相等怎么理解','first-angle?section=concepts&item=concept-3'],
  ['OX轴上下怎么对应','first-angle?section=concepts&item=concept-4'],
  ['坐标 Y 为负怎么办','first-angle?section=concepts&item=extension-1'],
  ['俯视图为什么在下面','first-angle?section=concepts&item=concept-2'],
  ['主视图和左视图怎么补俯视图','missing-view?section=concepts&item=concept-1'],
  ['线面相交','point-line-plane?lab=line-plane&section=experiments'],
  ['棱线为什么是虚线','point-line-plane?section=checkpoints&item=trace-edge'],
  ['圆柱相贯怎么找点','intersections?section=concepts&item=concept-3'],
  ['轴肩圆角怎么画','part-drawings?lab=shaft-features&section=experiments'],
]){
  assert.equal(searchCourse(index,query)[0]?.key,'course/'+address,query);
}

const address=courseAddress('first-angle','linked-point',{section:'concepts',item:'extension-1',caseStep:1});
assert.equal(parseCourseAddress(address).caseStep,1);
assert.deepEqual(linkedCourseCase('first-angle','extension-1',1).seed,{x:26,y:-16,z:22});
assert.deepEqual(linkedCourseCase('point-line-plane','concept-2',2).seed,{line:'AC',view:'front'});
assert.deepEqual(linkedCourseCase('point-line-plane','concept-3',2).seed,{angle:90});
assert.equal(parseCourseAddress('course/first-angle?section=concepts&item=extension-1&caseStep=-2').caseStep,null);

const cutSource=caseStep=>courseAddress('auxiliary-sections',null,{section:'concepts',item:'concept-2',caseStep});
const contourAddress=caseStep=>observationAddress('auxiliary-sections',{returnAddress:cutSource(caseStep)});
const contour=readObservation(contourAddress(2));
assert.equal(contour.returnAddress,cutSource(2));
assert.notEqual(experimentSlot(contour),experimentSlot(readObservation(contourAddress(1))));
const cut=createContextualCutHandoff(observationCase(contour).seed);
assert.match(cut.model.name,/Ø40/);
assert.equal(cut.states.views.mode,'contour');
assert.match(cut.states.views.controls.contour['cut-points'],/^20, 20, 10; 30, 20, 17\.5/);
cut.model.geometry.dispose();
for(const input of [{shape:'cube'},{shape:'cone',angle:30}]){
  const handoff=createContextualCutHandoff(input);
  assert.ok(handoff.states.views.controls.contour['defined-cut']);
  handoff.model.geometry.dispose();
}

const intersect=courseIntersectionStudy(linkedCourseCase('intersections','concept-3',2).seed);
assert.equal(intersect.config.sliceValue,1.5);
assert.equal(intersect.scene.objects[1].r,1.5);
assert.deepEqual(intersect.scene.objects[1].center,[2.25,0,0]);

const shaft={mode:'fit',chamfer:4,fillet:3,groove:4,boreChamfer:2};
const source=courseAddress('part-drawings','shaft-features',{section:'concepts',item:'extension-4',caseStep:2});
assert.deepEqual(readObservation(observationAddress('part-drawings',{stage:'workshop',shaft,returnAddress:source})).shaft,shaft);
assert.equal(shaftProfiles(shaft).tipDiameter,12);
assert.equal(shaftProfiles(shaft).canSeat,false);
assert.equal(shaftProfiles({...shaft,boreChamfer:3}).canSeat,true);
const fit=createShaftWorkshopHandoff(shaft);
assert.equal(fit.states.modeling.assembly.parts.length,2);
fit.model.geometry.dispose();
const sheet=createShaftWorkshopHandoff({...shaft,mode:'views'});
assert.match(sheet.states.sheet.metadata.requirements,/轴端 C4.*轴肩 R3.*槽宽 4 mm/);
assert.ok(sheet.states.sheet.marks.some(mark=>mark.kind==='diameter'&&mark.value===1.2));
sheet.model.geometry.dispose();

const store=new Map();
globalThis.localStorage={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)};
rememberLearningActivity('beginner','start/ox?y=2.75');
rememberLearningActivity('experiment',address);
rememberLearningActivity('reading','course/first-angle?section=pitfalls');
rememberLearningActivity('case','https://example.com');
assert.deepEqual(new Set(recentLearningActivity().map(({address})=>address)),
  new Set(['start/ox?y=2.75',address,'course/first-angle?section=pitfalls']));
assert.equal(JSON.parse(store.get(learningRecentKey)).version,1);
const record={at:Date.now(),experiment:'linked-point',caseStep:1,state:{x:26,y:-21,z:22}};
assert.equal(importEmbeddedCourseLabs({version:1,records:{'linked-point:first-angle:extension-1:1':record}}),1);
assert.deepEqual(exportEmbeddedCourseLabs().records['linked-point:first-angle:extension-1:1'],record);
const progress={};
recordCourseProgress(progress,'first-angle',{engaged:true,experiment:{scope:'embedded',id:'linked-point',address}});
assert.equal(normalizeCourseProgress(progress)['first-angle'].latestEmbedded.address,address);
assert.match(courseProgressMarkup(progress,['first-angle'],()=>'',()=>true),/item=extension-1&amp;caseStep=1/);

console.log('PASS v28 Chinese query relevance, signed point and plane context, contour and intersection seeding, shaft geometry, exact recent and experiment backup records');
