import assert from 'node:assert/strict';
import {courseLessonIds, courseLessonTitle} from '../docs/course.js';
import {observationAddress} from '../docs/course-links.js';
import {
  courseProgressMarkup, mergeCourseProgress, normalizeCourseProgress, readCourseAddress, recordCourseProgress,
} from '../docs/course-progress.js';

const chapter = 'first-angle';
const progress = {};
assert.equal(courseLessonIds.length, 13);
assert.equal(readCourseAddress('course/first-angle?lab=projection-angles').labId, 'projection-angles');
assert.equal(readCourseAddress('course/first-angle?lab=%3Cscript%3E').labId, null);
assert.equal(readCourseAddress('course/unknown?lab=projection-angles'), null);
assert.equal(recordCourseProgress(progress,chapter,{opened:true}), true);
assert.equal(recordCourseProgress(progress,chapter,{opened:true}), false);
assert.equal(progress[chapter].reading, undefined);

const guided = {scope:'guided', id:'lab'};
recordCourseProgress(progress,chapter,{experiment:guided});
assert.equal(progress[chapter].experiments['guided:lab'].engagedAt, undefined);
assert.match(courseProgressMarkup(progress,courseLessonIds,courseLessonTitle,()=>true), /讲义已打开/);
recordCourseProgress(progress,chapter,{experiment:guided,engaged:true});
assert.ok(progress[chapter].experiments['guided:lab'].engagedAt);
assert.equal(recordCourseProgress(progress,chapter,{experiment:guided,engaged:true}), false);

const checkpoint = observationAddress(chapter,{step:2,coordinates:{x:32,y:18,z:26}});
recordCourseProgress(progress,chapter,{read:true,checkpoint});
recordCourseProgress(progress,chapter,{experiment:{scope:'embedded',id:'projection-angles'}});
const afterReload = normalizeCourseProgress(JSON.parse(JSON.stringify(progress)));
assert.deepEqual(afterReload,progress);
const markup = courseProgressMarkup(afterReload,courseLessonIds,courseLessonTitle,()=>true);
assert.equal((markup.match(/<li>/g) ?? []).length, 13);
assert.match(markup,/继续观察第 3 步/);
assert.match(markup,/course\/first-angle\?lab=projection-angles/);
assert.match(courseProgressMarkup(afterReload,courseLessonIds,courseLessonTitle,()=>false),/上次打开第 3 步/);

assert.equal(mergeCourseProgress(afterReload, undefined), 0);
assert.deepEqual(afterReload,progress);
const modernBackup = structuredClone(progress);
modernBackup[chapter].reading = {done:false,at:'2099-01-01T00:00:00.000Z'};
modernBackup[chapter].experiments['embedded:projection-angles'].engagedAt = '2099-01-01T00:00:00.000Z';
assert.equal(mergeCourseProgress(afterReload, modernBackup), 1);
assert.equal(afterReload[chapter].reading.done,false);
assert.ok(afterReload[chapter].experiments['embedded:projection-angles'].engagedAt);
assert.equal(mergeCourseProgress(afterReload, modernBackup), 0);
assert.equal(normalizeCourseProgress({other:progress[chapter]}).other, undefined);

const elements = new Map();
function element(selector) {
  if (!elements.has(selector)) {
    const listeners = new Map();
    elements.set(selector,{
      listeners, innerHTML:'', classList:{add(){},remove(){}}, parentElement:{classList:{toggle(){}}},
      addEventListener(type, callback) { listeners.set(type,callback); },
      replaceChildren(){}, setAttribute(name,value){this[name]=value;},
      querySelector:element,querySelectorAll:()=>[],
    });
  }
  return elements.get(selector);
}
globalThis.document = {querySelector:element,querySelectorAll:()=>[],addEventListener(){},
  createElement:element,body:{append(){}},
};
globalThis.window = {addEventListener(){},scrollTo(){}};
globalThis.location = {hash:'#progress'};
let saved = JSON.stringify({version:1,attempts:[],wrong:{},completedLessons:[0],drawings:[],courseProgress:progress});
globalThis.localStorage = {getItem:()=>saved,setItem(_key,value) { saved = value; }};
await import('../docs/app.js');
const dashboard = element('#main-content');
assert.match(dashboard.innerHTML,/继续观察第 3 步/);
const backup = {version:1,attempts:[],wrong:{},completedLessons:[2],drawings:[]};
const restore = element('#record-upload').listeners.get('change');
await restore({target:{files:[{size:100,text:async()=>JSON.stringify(backup)}],value:'backup.json'}});
assert.deepEqual(JSON.parse(saved).completedLessons,[0,2]);
assert.deepEqual(JSON.parse(saved).courseProgress,progress);
assert.match(dashboard.innerHTML,/已学 2 \/ 5 个主题/);
assert.deepEqual(JSON.parse(saved).bookmarks,[]);
const withPins={...backup,bookmarks:['lab/seat/3','progress','lab/seat/3','builder/project/private','<img src=x>']};
await restore({target:{files:[{size:220,text:async()=>JSON.stringify(withPins)}],value:'with-pins.json'}});
assert.deepEqual(JSON.parse(saved).bookmarks,['lab/seat/3','progress']);
assert.equal(element('[data-pin-current]')['aria-pressed'],'true');
assert.match(dashboard.innerHTML,/href="#lab\/seat\/3"/);
assert.doesNotMatch(dashboard.innerHTML,/builder\/project\/private|<img src=x>/);
await restore({target:{files:[{size:100,text:async()=>JSON.stringify(backup)}],value:'legacy.json'}});
assert.deepEqual(JSON.parse(saved).bookmarks,['lab/seat/3','progress']);
const toggle=element('[data-pin-current]').listeners.get('click');
toggle();
assert.deepEqual(JSON.parse(saved).bookmarks,['lab/seat/3']);
assert.equal(element('[data-pin-current]')['aria-pressed'],'false');
console.log('PASS: reading/visit/operation independence, 13 chapter links, exact resume, storage round-trip and legacy backup import.');
