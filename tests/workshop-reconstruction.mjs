import assert from 'node:assert/strict';
import {KEYS, VIEW_AXES, newCompletion, rasterizeView} from '../docs/completion-core.js';
import {compareEditedSolid, editableCandidate, frameMask, modelViewEntities} from '../docs/completion-model.js';
import {buildProject, validateProject} from '../docs/builder-core.js';
import {alignmentAdjustment, calibrateCrop, candidateSection, compareOccupancy, correlatePoint, normalizeCrop, outlineAlignments, reconstructThreeViews, reconstructionDraftKey, reconstructionLineEvidence, reconstructionSourceKey, restoreReconstructionDrafts} from '../docs/workshop-reconstruction-core.js';

const shape = (type, points, role = 'outline') => ({id: points.flat().join('-'), type, points, role, style: 'solid'});
const rect = (u, v, w, h) => shape('rect', [[u, v], [w, h]]);

const box = newCompletion();
box.size = {x: 6, y: 4, z: 3};
for (const key of KEYS) {
  const size = VIEW_AXES[key].map(axis => box.size[axis]);
  box.views[key].entities = [rect(0, 0, ...size)];
}
const {compatible, candidates} = reconstructThreeViews(box, 20);
assert.equal(compatible, true);
assert.equal(candidates.length, 3);
assert.ok(candidates[0].volume > candidates[1].volume);
assert.notDeepEqual(candidates[1].bits, candidates[2].bits);
for (const candidate of candidates) {
  const {state} = editableCandidate(candidate, box, 'three-view');
  const built = buildProject(state);
  assert.equal(built.empty, false);
  for (const key of KEYS) {
    const [w, h] = VIEW_AXES[key].map(axis => candidate.grid[axis]);
    const expected = rasterizeView(box, key, w, h, false);
    const projected = frameMask(built, key, box.size, w, h);
    assert.deepEqual(projected.bits, expected.bits, candidate.name + ' must match ' + key);
  }
  built.geometry.dispose();
}
const plate = structuredClone(box);
plate.views.top.entities.push(shape('circle', [[3, 2], [4, 2]], 'hole'));
const holeCut = reconstructThreeViews(plate, 32);
assert.equal(holeCut.compatible, true);
const {bits, grid} = holeCut.candidates[0];
const hit = grid.y * grid.x;
for (let z = 0; z < grid.z; z++) {
  const index = z * hit + Math.floor(grid.y / 2) * grid.x + Math.floor(grid.x / 2);
  assert.equal(bits[index], 0, 'a hole marked in the top view is empty through the whole depth');
}
const through = {view:'top',kind:'through',side:'far',u:3,v:2,diameter:2};
const confirmed = reconstructThreeViews(plate,32,true,through);
assert.equal(confirmed.compatible,true);
assert.equal(confirmed.cut.openingConfirmed,true);
assert.deepEqual(confirmed.candidates[0].bits,holeCut.candidates[0].bits);
for (const overrides of [{diameter:1},{u:3.5,diameter:.5}]) {
  const mismatch = reconstructThreeViews(plate,32,true,{...through,...overrides});
  assert.equal(mismatch.compatible,false);
  assert.deepEqual(mismatch.cut.outlineMismatch,{u:3,v:2,diameter:2});
  assert.equal(mismatch.candidates.length,0);
}

const layers = newCompletion();
for (const key of ['front','left']) layers.views[key].entities=[rect(0,0,6,1),rect(0,4,6,6)];
layers.views.top.entities=[rect(0,0,6,6)];
const blind = {view:'top',kind:'blind',side:'near',u:3,v:3,diameter:2,depth:2};
const pierces = reconstructThreeViews(layers,24,true,blind);
assert.equal(pierces.compatible,false);
assert.equal(pierces.cut.bottomUnconfirmed,true);
assert.equal(pierces.cut.available,1);
assert.equal(pierces.cut.removed,0);
assert.equal(pierces.candidates.length,0);
const shallow = reconstructThreeViews(layers,24,true,{...blind,depth:.5});
assert.equal(shallow.compatible,true);
assert.ok(shallow.cut.removed>0);
const thickSide = reconstructThreeViews(layers,24,true,{...blind,side:'far',depth:1.5});
assert.equal(thickSide.compatible,true);
assert.ok(thickSide.cut.removed>shallow.cut.removed);

const cornerHole = {...blind,side:'far',u:.75,v:.75,diameter:1,depth:.5};
const ray = (candidate,x,y)=>Array.from({length:candidate.grid.z},(_,z)=>
  candidate.bits[(z*candidate.grid.y+y)*candidate.grid.x+x]);
const retainedBlind = reconstructThreeViews(layers,24,true,cornerHole);
assert.equal(retainedBlind.compatible,true);
assert.ok(retainedBlind.candidates.length>1,'different shapes remain possible outside the locked hole');
assert.ok(retainedBlind.rejectedForHole>0,'the two-plate near-corner alternatives may not remove the upper-plate blind hole');
const blindFloor = ray(retainedBlind.candidates[0],3,3);
assert.deepEqual(blindFloor.slice(16),[1,1,1,1,1,1,0,0]);
for (const candidate of retainedBlind.candidates) {
  assert.deepEqual(candidate.holeCheck,{view:'top',side:'far',kind:'blind',diameter:1,depth:.5,channel:true,rim:true,bottom:true});
  assert.deepEqual(ray(candidate,3,3),blindFloor);
  assert.deepEqual(ray(candidate,5,3).slice(16),Array(8).fill(1));
}

const throughLayers = structuredClone(layers);
throughLayers.views.top.entities.push(shape('circle',[[.75,.75],[1.25,.75]],'hole'));
const retainedThrough = reconstructThreeViews(throughLayers,24,true,{...cornerHole,kind:'through'});
assert.equal(retainedThrough.compatible,true);
assert.ok(retainedThrough.candidates.length>1);
assert.ok(retainedThrough.rejectedForHole>0,'alternative cannot turn a through-hole into an open notch');
for (const candidate of retainedThrough.candidates) {
  assert.deepEqual(candidate.holeCheck,{view:'top',side:'far',kind:'through',diameter:1,depth:null,channel:true,rim:true,bottom:null});
  assert.deepEqual(ray(candidate,3,3),Array(24).fill(0));
  assert.deepEqual(ray(candidate,5,3),ray(retainedThrough.candidates[0],5,3));
}

const conflict = newCompletion();
conflict.size = {x: 4, y: 4, z: 4};
conflict.views.front.entities = [rect(0, 0, 4, 4)];
conflict.views.top.entities = [rect(0, 0, 2, 2), rect(2, 2, 4, 4)];
conflict.views.left.entities = [rect(0, 0, 2, 2), rect(2, 2, 4, 4)];
const impossible = reconstructThreeViews(conflict, 12);
assert.equal(impossible.compatible, false);
assert.equal(impossible.checks.find(check => check.key === 'front').missed, 72);
assert.equal(impossible.candidates.length, 0);
assert.deepEqual(reconstructThreeViews(newCompletion()).missing, KEYS);
assert.equal(reconstructThreeViews(box, 12, false).candidates.length, 0);

const details = structuredClone(box);
const detailLine = (id,a,b,style) => ({id,type:'line',points:[a,b],role:'detail',style});
details.views.front.entities.push(detailLine('coincident',[1,2],[5,2],'hidden'));
details.views.front.entities.push(detailLine('style',[1,1],[5,1],'solid'));
details.views.front.entities.push(detailLine('missing',[1,2.5],[5,2.5],'hidden'));
details.views.left.entities.push(detailLine('axis',[2,0],[2,3],'center'));
assert.deepEqual(reconstructionLineEvidence(details).rows.map(row=>row.status),['pending','pending','pending','axis']);
const evidence = reconstructionLineEvidence(details,{front:[
  detailLine('same',[2,2],[4,2],'hidden'),
  detailLine('same-left',[1,2],[2,2],'hidden'),
  detailLine('same-right',[4,2],[5,2],'hidden'),
  detailLine('hidden-projection',[1,1],[5,1],'hidden'),
  detailLine('crossing',[3,0],[3,3],'hidden'),
]},20);
assert.deepEqual(evidence.rows.map(row=>row.status),['matched','style','missing','axis']);
assert.equal(evidence.rows[0].matched,evidence.rows[0].samples);
assert.equal(evidence.rows[1].wrong,evidence.rows[1].samples);
const baseline = buildProject(editableCandidate(candidates[0],box,'current').state);
const boxEdges = Object.fromEntries(KEYS.map(key=>[key,modelViewEntities(baseline,key)]));
assert.equal(reconstructionLineEvidence(details,boxEdges).rows[0].status,'missing');
assert.equal(compareEditedSolid(baseline,box,20,{views:KEYS,reference:false}).matches,true);
baseline.geometry.dispose();

const candidateState = editableCandidate(candidates[0],box,'current').state;
const edited = {...candidateState,operations:[{action:'cut',plane:'xz',from:0,to:4,points:[[2,1],[4,1],[4,2],[2,2]]}]};
const editedSolid = buildProject(edited);
const editedCheck = compareEditedSolid(editedSolid,box,20,{views:KEYS,reference:false});
assert.equal(editedCheck.matches,false);
assert.deepEqual(editedCheck.checks.map(({key})=>key),KEYS);
assert.ok(editedCheck.checks.find(({key})=>key==='front').missed>0);
editedSolid.geometry.dispose();
const draft = {source:reconstructionSourceKey(box),state:edited};
const restored = restoreReconstructionDrafts(JSON.parse(JSON.stringify([draft,{source:'invalid'},draft])),validateProject);
assert.equal(restored.length,1);
assert.equal(restored[0].key,reconstructionDraftKey(candidateState));
assert.notEqual(reconstructionSourceKey(details),restored[0].source);
assert.deepEqual(restored[0].state.operations,edited.operations);
assert.deepEqual(restoreReconstructionDrafts([{source:draft.source,state:candidateState}],validateProject),[]);

const narrowGap = newCompletion();
narrowGap.size = {x:30,y:30,z:30};
narrowGap.views.front.entities = [rect(0,0,30,1.2),rect(0,1.3,30,30)];
narrowGap.views.left.entities = [rect(0,0,30,30)];
narrowGap.views.top.entities = [rect(0,0,30,30)];
const checkedGap = reconstructThreeViews(narrowGap,32);
assert.equal(checkedGap.compatible,false);
assert.equal(checkedGap.candidates.length,0);
assert.deepEqual(checkedGap.conflicts,[{axis:'z',bands:[{from:1.2,to:1.3,present:'left',missing:'front'}]}]);

const first = {view: 'front', point: [2, 5]};
const second = {view: 'top', point: [2.5, 3]};
assert.deepEqual(correlatePoint(first).points, {front: [2, 5], top: [2, null], left: [null, 5]});
assert.deepEqual(correlatePoint(first, second), {
  coordinates: {x: 2, y: 3, z: 5},
  unknown: 'y',
  difference: {axis: 'x', value: .5},
  points: {front: [2, 5], top: [2, 3], left: [3, 5]},
});
assert.deepEqual(correlatePoint({view: 'left', point: [2, 3]}, null, 4).points, {
  front: [4, 3], top: [4, 2], left: [2, 3],
});
assert.deepEqual(alignmentAdjustment('top','x',.5), {direction:'右',amount:.5});
assert.deepEqual(alignmentAdjustment('top','y',-.25), {direction:'下',amount:.25});
assert.deepEqual(alignmentAdjustment('left','y',.3), {direction:'左',amount:.3});
assert.deepEqual(alignmentAdjustment('left','z',-.8), {direction:'上',amount:.8});
const shifted = structuredClone(box);
shifted.views.top.entities = [rect(.5,.5,6,3.5)];
const shift = outlineAlignments(shifted);
assert.ok(!shift[0].ok);
assert.equal(shift[0].edges[0].delta,.5);
assert.deepEqual(shift[0].edges[0].adjustment,{direction:'右',amount:.5});
assert.deepEqual(shift[0].edges[0].expected,[0,.5]);
assert.equal(shift[0].edges[1].adjustment,null);
assert.equal(shift[1].ok,true);
assert.deepEqual(shift[2].edges[0].adjustment,{direction:'右',amount:.5});

const difference = compareOccupancy(candidates[0],candidates[1],box.size);
assert.equal(difference.countA,candidates[0].volume-candidates[1].volume);
assert.equal(difference.countB,0);
assert.ok(difference.plane.position > 0 && difference.plane.position < box.size[difference.plane.axis]);
const sectionA = candidateSection(candidates[0],difference.plane);
const sectionB = candidateSection(candidates[1],difference.plane);
assert.ok(sectionA.cells.some((value,index)=>value !== sectionB.cells[index]));
assert.equal(compareOccupancy(candidates[2],candidates[2],box.size).plane,null);

const crop = normalizeCrop([323,222],[123,22],400,300);
assert.deepEqual(crop,{x:123,y:22,w:200,h:200});
assert.deepEqual(normalizeCrop([-10, 5], [410,309],400,300),{x:0,y:5,w:400,h:295});
assert.equal(normalizeCrop([10,11],[12,12],400,300),null);
const calibration = [[130,30],[180,30]];
assert.deepEqual(calibrateCrop(crop,calibration,5,'front'),{u:0,v:0,w:20,h:20,scale:.1});
assert.deepEqual(calibrateCrop(crop,calibration,5,'top',[243,62]),{u:-8,v:-4,w:20,h:20,scale:.1});
assert.deepEqual(calibrateCrop(crop,calibration,5,'left',[143,182]),{u:-2,v:-4,w:20,h:20,scale:.1});
assert.equal(calibrateCrop(crop,[[0,0],[1,0]],5,'top'),null);
console.log('Three-view alignment, exact sub-grid conflicts, line-style evidence, editable draft restore and reprojection, candidate cut locations, crop calibration, and point correspondence passed.');
