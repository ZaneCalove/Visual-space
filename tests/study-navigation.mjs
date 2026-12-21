import assert from 'node:assert/strict';
import {courseLookupEntries} from '../docs/course.js';
import {finalsChapters,finalsRecentActivity,mergeFinalsReview} from '../docs/finals.js';
import {studyTarget,searchStudy,exampleQueries,cleanBookmarks,mergeBookmarks,quickLessonIndex} from '../docs/study-index.js';
import {studyRows,bookmarkSection} from '../docs/study-finder.js';
const all=courseLookupEntries();
assert.ok(all.length>=401);
for(const entry of all)assert.equal(studyTarget(entry.key)?.address,entry.key);
for(const c of finalsChapters)for(const u of c.units){
  const route=`finals/${c.id}/${u.id}`;
  assert.equal(studyTarget(route)?.title,u.title);
}
const queries={
  'ＯＸ 轴上下':'lab/intro/ox','长对正':'lab/intro/alignment','高平齐':'lab/intro/alignment','宽相等':'lab/intro/alignment',
  '补左视图':'completion/example/left','补主视图':'completion/example/front','补俯视图':'completion/example',
  '已知主视图和左视图，补俯视图':'completion/example','俯视图和主视图':'completion/example/left',
  '左视图 + 俯视图 → 主视图':'completion/example/front','主视图与俯视图求左视图':'completion/example/left',
  '左俯视图':'completion/example/front','给出左视图和主视图':'completion/example',
  '为什么左视图在主视图的右边':'lab/intro/directions',
  '怎么看虚线':'lab/intro/hidden','补第三视图':'completion/example','圆锥截切':'workshop/contour','相贯线':'intersection',
  '线面相交':'course/point-line-plane?lab=line-plane&section=experiments',
};
for(const [q,expected] of Object.entries(queries))assert.equal(searchStudy(q).tools[0].address,expected);
assert.equal(searchStudy('图 4-10').finals[0].address,'finals/ch4/draw-stacked-bracket');
assert.equal(searchStudy('圆锥截切').finals[0].address,'finals/ch3/cone-sphere-section');
for(const q of [...exampleQueries,...Object.keys(queries),'点线面','投影','图 4-10','面上取点','剖视图','']){
  const {tools,course,finals}=searchStudy(q);
  const found=[...tools,...course,...finals];
  assert.ok(found.length>0);
  assert.equal(new Set(found.map(t=>t.address)).size,found.length);
  for(const target of found)assert.equal(studyTarget(target.address)?.address,target.address);
}
for(const q of ['XXXX不存在的题目','!!!','<script>alert(123)</script>'])assert.ok(Object.values(searchStudy(q)).flat().length===0);
const pins=['lab/seat/4','lab/intro/ox?y=3','learn/2','course/first-angle?section=concepts&item=concept-4','finals/ch2/point-two-to-three'];
const invalid=['https://evil.invalid','lab/project/private','builder/draft','lab/seat/-1','learn/5','course/first-angle?query=x',
  'finals/ch1/not-found','lecture','__proto__','<img src=x>',{address:'lab'},null];
assert.deepEqual(cleanBookmarks([...pins,...invalid,...pins]),pins);
assert.deepEqual(mergeBookmarks([pins[0]],pins),pins);
assert.deepEqual(mergeBookmarks(pins,undefined),pins);
assert.equal(searchStudy('',pins).pins.length,pins.length);
assert.ok(searchStudy('ox 轴上下',pins).pins.find(t=>t.address===pins[3]));
assert.equal(quickLessonIndex('learn/0'),0);
assert.equal(quickLessonIndex('learn/4'),4);
assert.equal(quickLessonIndex('learn/05'),null);
assert.ok(studyRows([{title:'<b>',address:'"><img src=x>',description:'<style>'}],[]).includes('&lt;img'));
assert.doesNotMatch(bookmarkSection(invalid),/<img src=x>/);
const prior=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
try{
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('private mode');}});
  assert.equal(finalsRecentActivity(),null);
  assert.deepEqual(mergeFinalsReview(null).checked,[]);
}finally{
  if(prior)Object.defineProperty(globalThis,'localStorage',prior);
  else delete globalThis.localStorage;
}
console.log('PASS: cross-module search, course anchors, bookmarks, unknown input and unavailable local storage.');
