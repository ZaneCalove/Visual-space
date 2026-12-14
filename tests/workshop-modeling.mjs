import assert from 'node:assert/strict';
import {makeGeometry, MODELS, getProjectionData} from '../docs/engine.js';
import {alignedPosition, assemblyInterference, assemblyModel, assemblyPart, axisAtPoint, coaxialPlacement,
  compareModelViews, cutFeature, explodedOffsets, inspectCutter, machiningRecipe, machiningStep,
  partAxes, partBounds, replayMachining, sampleSketch, sketchShape} from '../docs/workshop-modeling-core.js';
import {packWorkshopModel, unpackWorkshopModel} from '../docs/workshop-projects.js';

const cube = MODELS.find(model => model.id === 'cube');
const close = (a, b, tolerance = .01) => assert.ok(Math.abs(a - b) < tolerance, a + ' ≠ ' + b);
const base = {type:'blind', point:[1.5,1,2], normal:[0,0,1], depth:.75, diameter:1, width:.5,
  length:1.3, angle:0, counterDiameter:1.4, counterDepth:.45};
const blind = cutFeature(cube, base);
close(blind.volume, 12 - Math.PI * .5 ** 2 * .75);
const through = cutFeature(cube, {...base,type:'through'});
close(through.volume, 12 - Math.PI * .5 ** 2 * 2);
const slot = cutFeature(cube, {...base,type:'slot',angle:33});
close(slot.volume, 12 - 1.3 * .5 * .75);
const counter = cutFeature(cube, {...base,type:'counterbore'});
close(counter.volume, 12 - Math.PI * (.5 ** 2 * 2 + (.7 ** 2 - .5 ** 2) * .45));
const tapered = cutFeature(cube, {...base,type:'countersink'});
assert.ok(tapered.volume > counter.volume && tapered.volume < through.volume);
assert.throws(() => cutFeature(cube, {...base,point:[8,8,2]}), /没有切到/);
assert.ok(getProjectionData(blind).views.front.some(line => !line.visible));
assert.ok(getProjectionData(blind).views.top.some(line => line.visible && line.a[0] < -1.6));

const rect = {start:[0,0], segments:[{end:[2,0]},{end:[2,1]},{end:[0,1]}]};
const extruded = sketchShape(rect, {method:'extrude', plane:'xy', depth:1.5, offset:0, action:'new'});
close(extruded.volume, 3);
const half = {start:[0,0], segments:[{end:[2,0]}, {end:[0,0],via:[1,1]}]};
assert.ok(sampleSketch(half).length > 12);
close(sketchShape(half, {method:'extrude', plane:'yz', depth:2, offset:0, action:'new'}).volume, Math.PI, .02);
const ring = {start:[.5,0], segments:[{end:[1,0]},{end:[1,2]},{end:[.5,2]}]};
const lathe = sketchShape(ring, {method:'revolve', plane:'xy', depth:1, offset:0, action:'new'});
close(lathe.volume, Math.PI * (1 - .5 ** 2) * 2, .02);
assert.ok(getProjectionData(lathe).views.top.some(line => line.visible));
assert.ok(getProjectionData(lathe).views.front.some(line => line.visible && line.a[1] === line.b[1]));
const cutBySketch = sketchShape(rect, {method:'extrude', plane:'xy', depth:1, offset:1.5, action:'cut', base:cube});
close(cutBySketch.volume, 11);
const sideCut = sketchShape(rect, {method:'extrude', plane:'xz', depth:1, offset:1.5, action:'cut', base:cube});
close(sideCut.volume, 11);
const larger = sketchShape(rect, {method:'extrude', plane:'xy', depth:1, offset:1.5, action:'add', base:cube});
close(larger.volume, 13);
const a = assemblyPart(cube);
const b = assemblyPart(lathe, [6,1,1]);
b.rotation = [35,0,0];
b.position = alignedPosition(b,a,0,'neighbor',.4);
close(partBounds(b).min.x, partBounds(a).max.x + .4);
const body = assemblyModel([a,b]);
const opened = assemblyModel([a,b],{explode:2,axis:0});
const extent = model => {
  const geometry = makeGeometry(model);
  geometry.computeBoundingBox();
  const size = geometry.boundingBox.max.x - geometry.boundingBox.min.x;
  geometry.dispose();
  return size;
};
close(extent(opened), extent(body) + 2);
assert.equal(body.geometry.attributes.color.count, body.geometry.attributes.position.count);
const diff = compareModelViews(cube, blind);
assert.ok(Object.values(diff).some(view => view.after.some(line => line.status === 'unique')));
assert.ok(diff.front.before.some(line => line.status === 'same'));
const secondCut = cutFeature(blind, {...base,type:'slot',point:[0,1,1],normal:[-1,0,0]});
assert.ok(secondCut.volume < blind.volume);
const wires = (visible, overlap = false) => ({projections:{
  d:{l:2, w:2, h:2}, views:{front:[
    {a:[-2,-1],b:[-1,-1],visible},
    ...(overlap ? [{a:[-2,-1],b:[-1,-1],visible:!visible}] : [])
  ],top:[],left:[]}
}});
const styles = compareModelViews(wires(false), wires(true, true)).front;
assert.equal(styles.after.length,1);
assert.equal(styles.after[0].status,'changed');
assert.equal(styles.before[0].status,'changed');

const shallowPreview = inspectCutter(cube,base);
assert.equal(shallowPreview.exits.length,0);
assert.ok(shallowPreview.bottom.every(p => p[2] === 1.25));
const deepPreview = inspectCutter(cube,{...base,depth:2.5});
assert.ok(deepPreview.exits.some(p => Math.abs(p[2]) < .001));
const lateralPreview = inspectCutter(cube,{...base,point:[.2,1,2]});
assert.ok(lateralPreview.exits.some(p => p[0] === 0 && p[2] > 1 && p[2] < 2));
const sidePreview = inspectCutter(cube,{...base,depth:4,point:[0,1,1],normal:[-1,0,0]});
assert.ok(sidePreview.exits.some(p => Math.abs(p[0]-3)<.001));
for (const item of [shallowPreview,deepPreview,lateralPreview,sidePreview]) item.geometries.forEach(g => g.dispose());
assert.deepEqual(blind.workshopHoleCenters[0],[1.5,1,2]);
assert.equal(blind.workshopAxes[0].kind,'hole');
assert.equal(axisAtPoint(assemblyPart(blind),[2,1,1.6]),0);

const pin = sketchShape({start:[0,0],segments:[{end:[.4,0]},{end:[.4,1.5]},{end:[0,1.5]}]},
  {method:'revolve',plane:'xy',depth:1,offset:0,action:'new'});
const pinPart = assemblyPart(pin,[4,0,0]);
pinPart.rotation = [28,36,42];
const seat = assemblyPart(through);
const alignedPin = {...pinPart,...coaxialPlacement(pinPart,0,seat,0,true)};
const axis = partAxes(alignedPin)[0], hole = partAxes(seat)[0];
close(Math.hypot(...axis.point.map((value,i) => value-hole.point[i])),0,.00001);
close(Math.abs(axis.direction.reduce((sum,value,i) => sum+value*hole.direction[i],0)),1,.00001);
assert.equal(assemblyInterference([seat,alignedPin]).overlaps.length,0);
const overlap = assemblyInterference([assemblyPart(cube),assemblyPart(cube,[2,0,0])]);
assert.equal(overlap.overlaps.length,1);
close(overlap.overlaps[0].volume,4,.0001);
overlap.overlaps[0].geometry.dispose();
assert.equal(assemblyInterference([assemblyPart(cube),assemblyPart(cube,[3,0,0])]).overlaps.length,0);
const first = explodedOffsets(3,{explode:2,axis:2,order:[1,2,0],progress:.2});
assert.equal(first[0][2],0);
assert.equal(first[2][2],0);
assert.ok(first[1][2]>0);
const later = explodedOffsets(3,{explode:2,axis:2,order:[1,2,0],progress:.57});
assert.equal(later[1][2],1);
assert.ok(later[2][2]>0);
assert.equal(later[0][2],0);

const millimetersPerUnit = 10;
const roundHole = {...base,type:'through',diameter:6/millimetersPerUnit};
const bodyAfterHole = cutFeature(cube,roundHole);
const firstHole = machiningStep(cube,roundHole,bodyAfterHole.workshopRemovedVolume);
const separateSlot = {...base,type:'slot',point:[.5,1,2],length:.3,width:.2,depth:.45};
const bodyAfterSlot = cutFeature(bodyAfterHole,separateSlot);
const slotStep = machiningStep(bodyAfterHole,separateSlot,bodyAfterSlot.workshopRemovedVolume);
const enlarged = {...firstHole,diameter:8/millimetersPerUnit};
const revised = replayMachining(cube,[enlarged,slotStep]);
assert.equal(revised.failure,null);
assert.deepEqual(revised.changed,[0]);
close(revised.model.workshopAxes[0].radius*2*millimetersPerUnit,8,.0000001);
assert.equal(revised.applied.length,2);
assert.ok(revised.model.volume < bodyAfterSlot.volume);
assert.equal(firstHole.diameter,.6);

const nearby = {...base,type:'blind',point:[1.85,1,2],diameter:.08,depth:.6};
const afterNearby = cutFeature(bodyAfterHole,nearby);
const nearbyStep = machiningStep(bodyAfterHole,nearby,afterNearby.workshopRemovedVolume);
const conflict = replayMachining(cube,[enlarged,nearbyStep,slotStep]);
assert.equal(conflict.failure.index,1);
assert.match(conflict.failure.message,/没有切到实体/);
assert.equal(conflict.applied.length,1);
assert.equal(afterNearby.workshopAxes.length,2);

const inset = {...base,type:'slot',point:[.25,1,2],length:.5,width:2.1,depth:2.1};
const trimmed = cutFeature(cube,inset);
close(trimmed.workshopFrameOrigin[0],.5,.000001);
const anchoredHole = machiningStep(trimmed,{...roundHole,point:[.5,.6,2]});
assert.deepEqual(anchoredHole.framePoint,[1,.6,2]);
assert.deepEqual(machiningRecipe(cube,anchoredHole).point,[1,.6,2]);

revised.model.workshopMachining = {version:1,base:packWorkshopModel(cube),steps:revised.applied,legacy:[]};
const restored = unpackWorkshopModel(packWorkshopModel(revised.model));
assert.deepEqual(restored.workshopMachining.steps,revised.applied);
const restoredReplay = replayMachining(unpackWorkshopModel(restored.workshopMachining.base),restored.workshopMachining.steps);
assert.equal(restoredReplay.failure,null);
assert.deepEqual(restoredReplay.changed,[]);
close(restoredReplay.model.volume,revised.model.volume,.0000001);
console.log('PASS: machining geometry, blind-hole exit, coaxial placement, interference, sequential explosion, Ø6 to Ø8 replay, dependent-step failure, stable datum and portable machining history.');
