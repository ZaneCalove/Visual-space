import assert from 'node:assert/strict';
import {seatAddress,seatIntro,seatModel,seatProjections,seatSolid} from '../docs/seat-lab.js';

const horizontal=segments=>segments.filter(l=>l.a[1]===l.b[1]);
const hidden=segments=>segments.filter(l=>!l.visible);
const visible=segments=>segments.filter(l=>l.visible);
const empty=seatProjections(0), blind=seatProjections(2);
assert.notDeepEqual(empty.top,blind.top);
assert.equal(hidden(empty.front).length,0);
assert.equal(hidden(empty.left).length,4);
for(let d=0;d<=5;d++){
  for(const page of ['home','lab']){
    const route=page+'/seat/'+d;
    assert.deepEqual(seatAddress(route),{address:route,id:'seat',page,depth:d});
  }
  const model=seatModel(d);
  assert.equal(model.heights.flat().reduce((a,h)=>a+h),144-4*d);
  const {front,top,left}=seatProjections(d);
  assert.deepEqual(visible(front),visible(empty.front));
  assert.deepEqual(visible(left),visible(empty.left));
  if(d)assert.deepEqual(top,blind.top);
  assert.equal(hidden(top).length,0);
  const floor=(d>0&&d!==3&&d!==5)?2:0;
  const frontFloor=horizontal(hidden(front));
  assert.equal(frontFloor.length,floor);
  assert.ok(frontFloor.every(l=>l.a[1]===d));
  assert.equal(horizontal(hidden(left)).length,4+floor);
  assert.equal(hidden(front).length,2*d+floor);
  if(d===3)assert.ok(horizontal(visible(front)).some(l=>l.a[1]===3&&l.a[0]===3));
  for(const [segments,width,height] of [[front,8,5],[left,6,5],[top,8,6]]){
    const points=segments.flatMap(({a,b})=>[a,b]);
    assert.equal(Math.max(...points.map(a=>a[0])),width);
    assert.equal(Math.max(...points.map(a=>a[1])),height);
    assert.ok(points.flat().every(n=>Number.isFinite(n)&&n>=0));
  }
  for(const a of [12,40,78])for(const b of [16,32,78]){
    const svg=seatSolid(d,a,b,true);
    assert.doesNotMatch(svg,/NaN|Infinity|undefined/);
    assert.ok(svg.includes('>A</text>'));
    assert.equal(svg.includes('clip-path='),Boolean(d));
  }
  const fromAbove=seatSolid(d,0,90);
  assert.equal(fromAbove.includes('mask="url(#seat-through)"'),d===5);
  assert.equal(fromAbove.includes('fill="#ffdfac"'),d>0&&d<5);
  assert.ok(seatIntro(d).includes('data-seat-top'));
  assert.ok(seatIntro(d).includes('href="#lab/seat/'+d+'"'));
  for(const label of ['长对正','高平齐','宽相等','OX 轴','虚实线'])assert.ok(seatIntro(d).includes(label));
}
for(const address of ['lab/seat/6','home/seat/2.5','lab/seat/-1','builder/seat/1','home/seat/0?model=x','lab/seat/05'])assert.equal(seatAddress(address),null);
console.log('PASS: seat model, orthographic linework and stable learning routes at six cutting depths.');
