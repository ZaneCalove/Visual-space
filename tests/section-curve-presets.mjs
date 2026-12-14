import assert from 'node:assert/strict';
import {SECTION_CURVE_MODELS,SECTION_CURVE_PRESETS,sectionCurveAnalyticInfo,sectionCurveDemo,
  sectionCurveEventDepth,sectionCurveMilestones} from '../docs/section-curve-presets.js';
import {contourAt,inspectModel,tiltedFrame} from '../docs/workshop-views-core.js';

function approx(actual,expected,tolerance=1e-5) {
  assert.ok(Math.abs(actual-expected)<tolerance,`${actual} differs from ${expected}`);
}

const shapes=new Map(SECTION_CURVE_MODELS.filter(({id})=>id!=='current').map(({id})=>{
  const model=sectionCurveDemo(id);
  const mesh=inspectModel(model);
  const unit=model.mmPerUnit;
  model.geometry.dispose();
  return [id,{mesh,unit}];
}));
const results=new Map(SECTION_CURVE_PRESETS.map(preset=>{
  const {mesh,unit}=shapes.get(preset.shape);
  const frame=tiltedFrame(preset.direction,preset.tilt,preset.azimuth);
  const events=sectionCurveMilestones(mesh,frame);
  const depth=events.min+(events.max-events.min)*preset.depth/100;
  return [preset.id,{mesh:contourAt(mesh,frame,depth),exact:sectionCurveAnalyticInfo(mesh,frame,depth,unit)}];
}));

assert.equal(sectionCurveDemo('current'),null);
assert.ok([...results].every(([id,{mesh}])=>mesh.open.length===0&&mesh.loops.length===(id.startsWith('tube-')?2:id==='sphere-tangent'?0:1)));
assert.equal(results.get('cylinder-transverse').exact.dimensions[0],40);
assert.deepEqual(results.get('cylinder-longitudinal').exact.dimensions,[40,60]);
assert.equal(results.get('cylinder-longitudinal').exact.area,2400);
assert.match(results.get('cylinder-end').exact.label,/椭圆弧.*端面/);
const ellipse=results.get('cylinder-oblique').exact;
approx(ellipse.dimensions[0],50,.0001);
approx(ellipse.dimensions[1],40);
approx(ellipse.area,500*Math.PI,.003);
assert.equal(ellipse.unit,'mm');

const cone=results.get('cone-apex').exact;
assert.equal(cone.label,'过锥顶的三角形');
assert.equal(cone.area,1200);
assert.match(results.get('cone-parabola').exact.label,/^抛物线/);
assert.match(results.get('cone-side').exact.label,/^双曲线/);
const obliqueCone=results.get('cone-oblique');
assert.ok(obliqueCone.exact.area>obliqueCone.mesh.area*100);
approx(obliqueCone.exact.area,obliqueCone.mesh.area*100,2);

const near=results.get('sphere-near-tangent').exact;
approx(near.dimensions[0],11.2);
const tangent=results.get('sphere-tangent').exact;
assert.equal(tangent.contact,'point');
assert.equal(tangent.area,undefined);
const annulus=results.get('tube-annulus').exact;
assert.deepEqual(annulus.dimensions,[40,20]);
approx(annulus.area,300*Math.PI);
assert.equal(results.get('block-corner').exact,null);

const tube=shapes.get('tube').mesh;
const tubeFrame=tiltedFrame('front',0);
const innerEvents=sectionCurveMilestones(tube,tubeFrame);
assert.equal(innerEvents.milestones.filter(({label})=>label.includes('沿母线接触内孔壁')).length,2);
const insideInner=sectionCurveAnalyticInfo(tube,tubeFrame,2,1);
assert.equal(insideInner.label,'两个矩形');
const tight={min:0,max:1,milestones:[{depth:0},{depth:.501},{depth:.502},{depth:.503},{depth:1}]};
assert.ok(sectionCurveEventDepth(tight,2,'contour-before')>50.1);
assert.ok(sectionCurveEventDepth(tight,2,'contour-after')<50.3);
approx(sectionCurveEventDepth(tight,2,'contour-exact'),50.2);
assert.equal(sectionCurveEventDepth(tight,0,'contour-before'),-2);
assert.equal(sectionCurveEventDepth(tight,4,'contour-after'),102);
assert.equal(sectionCurveEventDepth(tight,5,'contour-exact'),null);

console.log('Section curve presets verified: closed sections and point contact, cylinder/cone/sphere/tube theoretical readouts, local critical-position stepping.');
