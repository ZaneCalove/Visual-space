import assert from 'node:assert/strict';
import {findFinalsTopics,finalsChapters,finalsRecentActivity,finalsReviewKey,readFinalsAddress} from '../docs/finals.js';
import {restoreSiteDrafts} from '../docs/site-backup.js';
import {finalsFoundationVisuals} from '../docs/finals-visual-foundations.js';
import {finalsSolidVisuals} from '../docs/finals-visual-solids.js';
import {finalsCombinationVisuals} from '../docs/finals-visual-combinations.js';
import {finalsGuides,finalsSourceIncludesPage,finalsWalkthroughs} from '../docs/finals-guides.js';
import {finalsCylinderSection} from '../docs/finals-cylinder.js';

assert.deepEqual(finalsChapters.map(chapter=>chapter.number),[1,2,3,4]);
const routes=new Set();
const visualChapters=[finalsFoundationVisuals,finalsFoundationVisuals,finalsSolidVisuals,finalsCombinationVisuals];
let diagramCount=0;
for(const chapter of finalsChapters){
  assert.equal(readFinalsAddress('finals/'+chapter.id).chapter,chapter);
  for(const unit of chapter.units){
    const route=`finals/${chapter.id}/${unit.id}`;
    assert.ok(!routes.has(route));
    routes.add(route);
    assert.equal(readFinalsAddress(route).unit,unit);
    assert.ok(unit.pages&&unit.idea&&unit.steps.length>=3&&unit.example.steps.length>=3);
    assert.ok(unit.mistakes.length&&unit.checks.length);
    if(chapter.id==='ch3')assert.ok(unit.alternatePages);
    const visual=visualChapters[chapter.number-1][unit.id];
    assert.ok(visual?.intro&&visual.takeaway&&visual.tips.length>=2,route);
    assert.ok(visual.frames.length>=2,route);
    assert.equal(new Set(visual.frames.map(frame=>frame.title)).size,visual.frames.length,route);
    for(const frame of visual.frames){
      assert.ok(frame.title&&frame.caption&&frame.svg.startsWith('<svg'),route);
      assert.match(frame.svg,/viewBox="[\d. -]+"/);
      assert.match(frame.svg,/role="img" aria-label="[^"]+"/);
      assert.doesNotMatch(frame.svg,/\b(?:NaN|Infinity)\b|<script\b|\s+id=/i);
      diagramCount++;
    }
  }
}
assert.equal(routes.size,33);
assert.ok(diagramCount>=77);
const overlap=finalsFoundationVisuals['relative-and-overlap'];
assert.equal(overlap.frames.length,4);
assert.doesNotMatch(overlap.frames[0].caption,/\d|mm/);
assert.equal(readFinalsAddress('finals/ch4/unknown'),null);
assert.equal(readFinalsAddress('finals/sources/3').sourceIndex,2);
assert.equal(readFinalsAddress('finals/sources/5'),null);

const topicIds=new Set(finalsChapters.flatMap(chapter=>chapter.units.map(unit=>unit.id)));
assert.deepEqual(finalsGuides.map(({source})=>source.slideCount),[157,115,104,138]);
for(const {source,groups} of finalsGuides){
  for(let page=1;page<=source.slideCount;page++){
    assert.equal(groups.filter(group=>finalsSourceIncludesPage(group.pages,page)).length,1,`${source.file} 第 ${page} 页`);
  }
  for(const group of groups){
    assert.ok(group.label&&group.notes&&Array.isArray(group.lessons));
    assert.ok(group.lessons.every(id=>topicIds.has(id)),group.label);
  }
}
assert.ok(Object.keys(finalsWalkthroughs).length>=19);
for(const [id,lesson] of Object.entries(finalsWalkthroughs)){
  assert.ok(topicIds.has(id)&&lesson.title&&lesson.intro&&lesson.check);
  assert.ok(lesson.steps.length>=3&&lesson.steps.every(step=>step.cue&&step.action&&step.why));
}

const horizontal=finalsCylinderSection('horizontal');
assert.ok(horizontal.boundary.every(([x,y,z])=>Math.abs(Math.hypot(x,y)-1)<1e-10&&z===1.5));
for(const angle of [12,37,54]){
  const oblique=finalsCylinderSection('oblique',angle);
  assert.equal(oblique.ends.length,0);
  assert.ok(oblique.boundary.every(([x,y,z])=>z>0&&z<3&&Math.abs(Math.hypot(x,y)-1)<1e-10));
}
const vertical=finalsCylinderSection('vertical');
assert.equal(vertical.wall.length,2);
assert.equal(vertical.ends.length,2);
assert.ok(vertical.wall.every(([[x1,y1,z1],[x2,y2,z2]])=>x1===x2&&y1===y2&&Math.abs(z1-z2)===3));
const clipped=finalsCylinderSection('clipped');
assert.equal(clipped.ends.length,1);
assert.deepEqual(clipped.ends[0],[clipped.wall[0].at(-1),clipped.wall[0][0]]);
assert.ok(clipped.ends[0].every(([, ,z])=>Math.abs(z-3)<1e-10));

const slot='finals/ch3/slots-and-multiple-cuts',bracket='finals/ch4/draw-stacked-bracket';
assert.equal(findFinalsTopics('圆柱方槽')[0].address,slot);
assert.equal(findFinalsTopics('如何找表面取点法')[0].address,'finals/ch3/crossed-cylinders');
assert.equal(findFinalsTopics('表面取点法')[0].address,'finals/ch3/crossed-cylinders');
assert.equal(findFinalsTopics('图 4-10')[0].address,bracket);
assert.equal(findFinalsTopics('OX怎么画')[0].chapter.id,'ch2');

const cache=new Map([[finalsReviewKey,JSON.stringify({version:1,checked:[slot],last:slot,at:30})]]);
globalThis.localStorage={getItem:key=>cache.get(key)??null,setItem:(key,value)=>cache.set(key,value)};
await restoreSiteDrafts([{key:finalsReviewKey,data:JSON.stringify({version:1,checked:[bracket,'bad'],last:bracket,at:20})}]);
assert.equal(finalsRecentActivity().address,slot);
assert.deepEqual(JSON.parse(cache.get(finalsReviewKey)).checked,[slot,bracket]);

console.log(`PASS: ${routes.size} lessons, ${diagramCount} diagrams, all 514 source pages, four section modes and merged review progress.`);
