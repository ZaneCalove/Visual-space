import assert from 'node:assert/strict';
import {projectLinkedLessonPoint} from '../docs/course-linked-lab.js';

const a=[18,12,20];
const distance=(view,first,second)=>{
  const [aX,aY]=projectLinkedLessonPoint(view,first);
  const [bX,bY]=projectLinkedLessonPoint(view,second);
  return Math.hypot(bX-aX,bY-aY);
};

// The same 30 mm width difference must occupy the same drawing distance.
for(const depth of [0,12,28,42]){
  const b=[18,depth,20];
  const width=2*Math.abs(depth-12);
  assert.equal(distance('top',a,b),width);
  assert.equal(distance('left',a,b),width);
  assert.equal(distance('front',a,b),0);
}

for(const view of ['front','top']){
  assert.equal(distance(view,[0,0,0],[33,0,0]),66);
}
for(const view of ['front','left']){
  assert.equal(distance(view,[0,0,0],[0,0,18]),36);
}
for(const view of ['front','top','left','iso']){
  for(const depth of [0,42]){
    const [x,y]=projectLinkedLessonPoint(view,[18,depth,20]);
    assert.ok(x>=12&&x<=304&&y>=12&&y<=210,view+' fits the frame at Y='+depth);
  }
}

console.log('PASS orthographic widths, lengths and heights share a constant scale, including overlapping points and slider endpoints.');
