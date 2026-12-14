import assert from 'node:assert/strict';
import {boardViewBox, fromBoard, renderCompletionBoard, toBoard} from '../docs/completion-board.js';
import {newCompletion, viewSize} from '../docs/completion-core.js';
import {featureGeometry, nearestFeature} from '../docs/completion-snap.js';
import {mapPerspective, perspectivePlan, rectifyRgba} from '../docs/workshop-reconstruction-perspective.js';

const shape = (id, type, points) => ({id,type,points,role:'outline',style:'solid'});
const entities = [
  shape('horizontal','line',[[0,2],[6,2]]),
  shape('vertical','line',[[2,0],[2,5]]),
  shape('circle','circle',[[4,4],[4.5,4]]),
];
const index = featureGeometry(entities);
assert.deepEqual(nearestFeature(index,[2.03,2.02],.15), {point:[2,2],kind:'intersection',label:'交点'});
assert.deepEqual(nearestFeature(index,[3.06,2.05],.15), {point:[3,2],kind:'midpoint',id:'horizontal',label:'中点'});
assert.deepEqual(nearestFeature(index,[5.96,2.04],.15), {point:[6,2],kind:'end',id:'horizontal',label:'端点'});
assert.deepEqual(nearestFeature(index,[4.01,4.04],.15), {point:[4,4],kind:'center',id:'circle',label:'圆心'});
assert.equal(nearestFeature(index,[4.01,4.04],.15,'circle'),null);
assert.equal(nearestFeature(index,[9,9],.15),null);
const meeting = featureGeometry([shape('a','line',[[1,1],[4,1]]),shape('b','line',[[4,1],[4,4]])]);
assert.equal(nearestFeature(meeting,[4,1],.1).label,'交点');

const doc = newCompletion();
doc.views.front.entities = entities;
const normal = renderCompletionBoard(doc);
const single = renderCompletionBoard(doc,{active:'front',singleView:'front',feature:nearestFeature(index,[2,2],.1)});
assert.equal((normal.match(/data-board-view=/g)||[]).length,3);
assert.equal((single.match(/data-board-view=/g)||[]).length,1);
assert.match(single,/单幅编辑画板，主视图/);
assert.match(single,/交点/);
assert.doesNotMatch(single,/OX 轴|第一角投影 · 同一比例/);
for (const key of ['front', 'top', 'left']) {
  const [x,y,w,h] = boardViewBox(doc,key);
  for (const corner of [[0,0],viewSize(doc,key)]) {
    const projected = toBoard(doc,key,corner);
    assert.ok(fromBoard(doc,key,projected).every((value,index)=>Math.abs(value-corner[index])<1e-9));
    assert.ok(projected[0] > x && projected[0] < x+w && projected[1] > y && projected[1] < y+h);
  }
}

const corners = [[18,12],[175,30],[144,152],[37,138]];
const corrected = perspectivePlan(corners,{ratio:210/297});
assert.ok(Math.abs(corrected.width/corrected.height-210/297)<.015);
[[0,0],[1,0],[1,1],[0,1]].forEach(([u,v],i)=>{
  const mapped = mapPerspective(corrected.matrix,u,v);
  assert.ok(Math.hypot(mapped[0]-corners[i][0],mapped[1]-corners[i][1])<1e-8);
});
assert.throws(()=>perspectivePlan([corners[0], corners[2], corners[1], corners[3]]),/重新点选/);
assert.throws(()=>perspectivePlan([[0,0],[11,0],[11,11],[0,11]]),/范围太小/);
const image = {width:40,height:30,data:new Uint8ClampedArray(40*30*4)};
for (let y=0;y<image.height;y++) for(let x=0;x<image.width;x++) {
  image.data.set([x,y,x+y,255],4*(y*image.width+x));
}
const flat = perspectivePlan([[0,0],[39,0],[39,29],[0,29]]);
const rectified = rectifyRgba(image,flat);
assert.deepEqual(Array.from(rectified.slice(0,4)),[0,0,0,255]);
const offset = 4*(flat.width * flat.height - 1);
assert.deepEqual(Array.from(rectified.slice(offset,offset+4)),[39,29,68,255]);
assert.equal(rectified.length,flat.width*flat.height*4);
console.log('Photo homography, bilinear pixels, feature snap and single-view board coordinates passed.');
