import assert from 'node:assert/strict';
import {implicit, newScene} from '../docs/intersection-core.js';
import {atParameter, criticalKey, criticalPositions} from '../docs/intersection-critical.js';
import {buildProject, newProject} from '../docs/builder-core.js';
import {MODELS} from '../docs/engine.js';
import {
  coincidentProjectionEdges, contourMilestones, inspectModel, inspectProjection,
  sectionSnapPoints, tiltedFrame, viewFrame
} from '../docs/workshop-views-core.js';

const pair = newScene();
pair.objects = pair.objects.map((object, i) => ({...object, type: 'sphere', r: i ? .75 : 1.5, center: [0,0,0]}));
const spheres = criticalPositions(pair, 'x');
assert.deepEqual(spheres.map(event => event.value), [-2.25,-.75,.75,2.25]);
assert.deepEqual(spheres.map(event => event.kind), ['outer','inner','inner','outer']);
for (const event of spheres) {
  const at = atParameter(pair, 'x', event.value);
  assert.ok(at.objects.every(object => Math.abs(implicit(object, event.point)) < 1e-8));
  assert.equal(criticalKey(pair, 'x'), criticalKey(at, 'x'));
}

const cylinders = criticalPositions(newScene(), 'r');
assert.ok(cylinders.some(event => event.kind === 'topology' && event.value === 2 && !event.approximate));
const ballCylinder = newScene('ball');
const outside = criticalPositions(ballCylinder, 'y').filter(event => event.kind === 'outer');
assert.equal(outside.length, 2);
const delta = Math.sqrt((2.7+1.2)**2 - .6**2);
assert.ok(Math.abs(outside[0].value + delta) < .002 && Math.abs(outside[1].value - delta) < .002);

const cube = MODELS.find(model => model.id === 'cube');
const front = viewFrame([0,1,0]);
const projection = inspectProjection(inspectModel(cube), front);
const overlap = projection.lines.map((line, i) => coincidentProjectionEdges(projection, i, .5, .001))
  .find(layers => layers.length > 1);
assert.ok(overlap && overlap[0].visible && !overlap.at(-1).visible);
assert.ok(overlap[0].depth > overlap.at(-1).depth);

const tube = buildProject(newProject('tube', [4,4,4]));
const snaps = sectionSnapPoints(inspectModel(tube), front);
assert.ok(snaps.some(item => item.label === '对称面' && Math.abs(item.depth - 2) < 1e-6));
assert.ok(snaps.some(item => item.label.startsWith('孔中心') && Math.abs(item.depth - 2) < 1e-6));
tube.geometry.dispose();

const sphere = buildProject(newProject('sphere', [4,4,4]));
const milestones = contourMilestones(inspectModel(sphere), tiltedFrame('top', 37, 10));
assert.equal(milestones.milestones.length, 2);
assert.ok(Math.abs(milestones.max - milestones.min - 4) < 1e-6);
sphere.geometry.dispose();
console.log('通过临界相切、等径分支、重合棱线分层、孔中心吸附和球体切面关键位置检查。');
