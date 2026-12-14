import assert from 'node:assert/strict';
import {MODELS} from '../docs/engine.js';
import {buildProject, newProject} from '../docs/builder-core.js';
import {
  blockerAt, contourAt, firstAngleFrames, fractionDepth, inspectModel, inspectProjection,
  planesOf, projectPoint, sectionAt, tiltedFrame, viewFrame
} from '../docs/workshop-views-core.js';
import {defaultSection} from '../docs/workshop-views.js';

const cube = MODELS.find(model => model.id === 'cube');
const ramp = MODELS.find(model => model.id === 'ramp');
const slot = MODELS.find(model => model.id === 'slot');
const square = inspectModel(cube);
const top = viewFrame([0, 0, 1]);

function volume(geometry) {
  const positions = geometry.attributes.position.array;
  let sum = 0;
  for (let i = 0; i < positions.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = positions.slice(i, i + 9);
    sum += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  }
  return Math.abs(sum / 6);
}

const cuts = [
  {mode: 'full', ratio: .5, second: .5, volume: 6},
  {mode: 'half', ratio: .5, second: .5, volume: 9},
  {mode: 'step', ratio: .25, second: .5, volume: 4.5}
];
for (const cut of cuts) {
  const section = sectionAt(square, top, cut.ratio, cut.mode, cut.second);
  const modelGeometry = section.model.geometry;
  assert.equal(volume(modelGeometry), cut.volume, cut.mode);
  assert.ok(section.caps.every(cap => cap.loops.length === 1 && !cap.open.length));
  modelGeometry.dispose();
}

const tube = buildProject(newProject('tube', [4, 4, 4]));
const tubeMesh = inspectModel(tube);
const annulus = contourAt(tubeMesh, top, 2.1);
assert.equal(annulus.loops.length, 2);
assert.equal(annulus.open.length, 0);
assert.ok(Math.abs(annulus.area - Math.PI * 3) < .04);
assert.ok(defaultSection(tube).svg.includes('fill-rule="evenodd"'));
tube.geometry.dispose();

const slant = tiltedFrame('top', 40, 27);
const skew = contourAt(square, slant, fractionDepth(square, slant, .5));
assert.equal(skew.loops.length, 1);
assert.ok(skew.area > 6);

const rampMesh = inspectModel(ramp);
const slope = planesOf(rampMesh).find(face => Math.abs(face.normal.y) > .1 && Math.abs(face.normal.z) > .1);
const slopeFrame = viewFrame(slope.normal.toArray());
for (const {points} of slope.faces) {
  for (const p of points) assert.ok(Math.abs(projectPoint(slopeFrame, p)[2] - slope.offset) < 1e-6);
}

const slotMesh = inspectModel(slot);
const front = firstAngleFrames('front');
const hiddenViews = Object.values(front).map(frame => inspectProjection(slotMesh, frame));
const hidden = hiddenViews.flatMap(view => view.lines.filter(line => !line.visible).map(line => ({line, view})));
assert.ok(hidden.length > 0);
const witness = hidden.map(({line, view}) => blockerAt(slotMesh, view, line, .5)).find(candidate => candidate.blocker.length);
assert.ok(witness?.ray && witness.ray[1].distanceTo(witness.ray[0]) > .01);
assert.ok(witness.blocker.every(face => face.normal.length() >= .99));

const leftAsFront = firstAngleFrames('left');
assert.deepEqual(front.front.n.toArray(), [0, 1, 0]);
assert.deepEqual(leftAsFront.front.n.toArray(), [1, 0, 0]);
assert.ok(front.top.n.z > .99 && leftAsFront.top.n.z > .99);
assert.ok(front.left.n.x > .99 && leftAsFront.left.n.y < -.99);
assert.notDeepEqual(inspectProjection(slotMesh, front.front).lines.map(line => line.a), inspectProjection(slotMesh, leftAsFront.front).lines.map(line => line.a));

console.log('Spatial workshop verified: capped sections, annular hole, oblique intersection, face projection, occluders and first-angle orientation.');
