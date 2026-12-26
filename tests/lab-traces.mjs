import assert from 'node:assert/strict';
import {ModelViewer,projectionSVG} from '../docs/engine.js';
import {seatModel} from '../docs/seat-lab.js';
import {labPanes,validLabPane,labRelations,moveLabPoint,labPointTable,oxExplanation} from '../docs/lab-study.js';

const d={l:8,w:6,h:5},origin={x:4,y:4,z:2};
const model=seatModel(2);
const visible=new Set();
const viewer={d,size:d.l,study:true,scene:{add:m=>visible.add(m),remove:m=>visible.delete(m)},point:ModelViewer.prototype.point};
for(let i=0;i<3;i++){
  viewer.point(origin);
  assert.equal(visible.size,1);
  assert.ok(visible.has(viewer.marker));
  viewer.point({...origin,x:5});
  assert.equal(visible.size,1);
  assert.deepEqual(viewer.marker.position.toArray(),[1,1,2]);
  viewer.point(null);
  viewer.point(null);
  assert.equal(visible.size,0);
  assert.equal(viewer.marker,null);
}
for(const [pane] of labPanes)assert.ok(validLabPane(pane));
assert.ok(validLabPane('compare'));
assert.ok(!validLabPane('screen'));
assert.deepEqual(labPointTable(origin,d,10).map(t=>t.value),['40 mm','40 mm','20 mm']);
assert.equal(moveLabPoint(origin,d,'x',5000).x,8);
assert.equal(moveLabPoint(origin,d,'y',-1).y,0);
assert.equal(moveLabPoint(origin,d,'z',200).z,1);
assert.equal(moveLabPoint(origin,d,'__proto__',100),origin);
assert.equal(moveLabPoint(origin,d,'z',NaN),origin);
for(const [relation] of labRelations){
  const opts={study:true,point:origin,relation};
  const svg=projectionSVG(model,opts);
  assert.equal((svg.match(/data-projection-rule/g)??[]).length,1);
  assert.ok(svg.includes(`data-projection-rule="${relation}"`));
  assert.doesNotMatch(projectionSVG(model,{...opts,stage:1}),/data-projection-rule/);
  assert.doesNotMatch(projectionSVG(model,{...opts,guides:false}),/data-projection-rule/);
  assert.doesNotMatch(projectionSVG(model,{...opts,point:null}),/data-projection-rule/);
}
const marks=point=>[...projectionSVG(model,{study:true,point}).matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)"/g)].map(([,x,y])=>[Number(x),Number(y)]);
const [front,top,left]=marks(origin);
assert.equal(front[0],top[0]);
assert.equal(front[1],left[1]);
assert.ok(Math.abs((top[1]-216)-(left[0]-330))<.001);
const [xF,xT,xL]=marks(moveLabPoint(origin,d,'x',820));
assert.deepEqual(xL,left);
assert.ok(xF[0]<front[0]&&xT[0]<top[0]);
const [yF,yT,yL]=marks(moveLabPoint(origin,d,'y',850));
assert.deepEqual(yF,front);
assert.ok(yT[1]>top[1]&&yL[0]>left[0]);
const [zF,zT,zL]=marks(moveLabPoint(origin,d,'z',740));
assert.deepEqual(zT,top);
assert.ok(zF[1]<front[1]&&zL[1]<left[1]);
for(const point of [origin,{x:0,y:0,z:0},{x:8,y:0,z:5},{x:8,y:6,z:0},{x:3.72,y:1.34,z:2.59}]){
  const svg=projectionSVG(model,{point,relation:'ox',study:true});
  const number=name=>Number(svg.match(new RegExp('data-projection-'+name+'="([^"]+)"'))[1]);
  assert.equal(number('gap'),0);
  const s=number('scale'),ox=number('ox'),oy=number('oy');
  const [f,t,l]=[...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)"/g)].map(([,x,y])=>[Number(x),Number(y)]);
  assert.deepEqual(f,[ox-point.x*s,oy-point.z*s]);
  assert.deepEqual(t,[f[0],oy+point.y*s]);
  assert.deepEqual(l,[ox+point.y*s,f[1]]);
  const caption=oxExplanation(labPointTable(point,d,10));
  assert.equal(caption.includes('a′ 落在 OX 上'),point.z===0);
  assert.equal(caption.includes('a 落在 OX 上'),point.y===0);
  assert.ok(caption.includes('mm'));
}
console.log('PASS: same-point traces, independent coordinates, units, staged projection and mobile comparison.');
