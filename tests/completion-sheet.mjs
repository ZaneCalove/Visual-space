import assert from 'node:assert/strict';
import {detectSheetViews, readSheetView} from '../docs/completion-sheet-core.js';
import {checkThreeSilhouettes, knownViews, validateCompletion} from '../docs/completion-core.js';
import {candidateModel, editableCandidate} from '../docs/completion-model.js';
import {sheetProject, fillSheetProjection, sheetResolution} from '../docs/completion-sheet-project.js';

function sheet(w = 200, h = 160) {
  const rgba = new Uint8ClampedArray(w * h * 4).fill(255);
  const pixel = (x, y, color = 0) => rgba.fill(color, (y * w + x) * 4, (y * w + x) * 4 + 3);
  function rectangle({x, y, w, h}, solid = false) {
    for (let u = 0; u < w; u++) {
      for (let v = 0; v < h; v++) {
        if (solid || !u || !v || u === w - 1 || v === h - 1) pixel(x + u, y + v);
      }
    }
  }
  return {
    pixel, rectangle, rgba,
    detect: () => detectSheetViews(rgba, w, h),
    read: (box, solid = false) => readSheetView(rgba, w, h, box, 165, solid),
  };
}

const front = {x: 14, y: 12, w: 82, h: 48};
const top = {x: 14, y: 89, w: 82, h: 55};
const left = {x: 120, y: 12, w: 55, h: 48};
for (const [target, boxes] of [['top', [front, left]], ['left', [front, top]], ['front', [top, left]]]) {
  const photo = sheet();
  photo.rectangle(boxes[1], true);
  photo.rectangle(boxes[0]);
  photo.rectangle({x: 180, y: 140, w: 8, h: 12});
  for (let i = 1; i < 100; i++) photo.pixel(i, 150);
  photo.pixel(3, 3);
  const detection = photo.detect();
  assert.equal(detection.target, target);
  assert.deepEqual(detection.boxes, boxes);
  const views = detection.boxes.map(box => ({...photo.read(box), data: 'data:image/png;base64,AA=='}));
  const {doc, inferred, scaled} = sheetProject(target, views, '台阶座');
  assert.equal(scaled, false);
  assert.equal(doc.size.x, 8);
  assert.ok(Math.abs(doc.size.y / doc.size.x - top.h / front.w) < .0001);
  assert.ok(Math.abs(doc.size.z / doc.size.x - front.h / front.w) < .0001);
  knownViews(doc).forEach(key => {
    assert.ok(doc.views[key].image.mask.bits.every(bit => bit === 1));
  });
  for (const candidate of inferred.candidates) {
    assert.ok(candidate.compatible);
    const model = candidateModel(candidate, doc);
    const filled = validateCompletion(fillSheetProjection(doc, candidate, model));
    assert.ok(filled.views[target].entities.some(entity => entity.style === 'solid'));
    assert.ok(checkThreeSilhouettes(filled, sheetResolution).compatible);
    assert.ok(editableCandidate(candidate, filled, 'test').state.baseVoxels);
    assert.equal(doc.views[target].entities.length, 0);
    model.geometry.dispose();
  }
}

const stepped = sheet();
stepped.rectangle({x: 20, y: 12, w: 34, h: 37});
stepped.rectangle({x: 20, y: 48, w: 76, h: 12});
stepped.rectangle(left);
const step = stepped.read({x: 0, y: 0, w: 100, h: 70});
assert.deepEqual(step.box, {x: 20, y: 12, w: 76, h: 48});
assert.equal(step.mask.bits[4 * 76 + 10], 1);
assert.equal(step.mask.bits[4 * 76 + 70], 0);
assert.equal(step.mask.bits[44 * 76 + 70], 1);
assert.equal(stepped.detect().target, 'top');
const stepViews = [step, stepped.read(left)].map(view => ({...view,data:'data:image/png;base64,AA=='}));
const {inferred: stair} = sheetProject('top', stepViews, '左高右低的台阶');
const frontBits = stair.knownMasks.front;
const highRow = (frontBits.h - 1) * frontBits.w;
assert.equal(frontBits.bits[highRow], 0, '主视图右方对应较小的 X');
assert.equal(frontBits.bits[highRow + frontBits.w - 1], 1, '主视图左方对应较大的 X');
const {inferred: plan} = sheetProject('front', stepViews, '俯视图的前后方向');
const planBits = plan.knownMasks.top;
assert.equal(planBits.bits[0], 0, '俯视图的上方对应后侧');
assert.equal(planBits.bits[(planBits.h - 1) * planBits.w], 1, '俯视图的下方对应前侧');
const {inferred: side} = sheetProject('top', [...stepViews].reverse(), '左视图的前后方向');
const sideBits = side.knownMasks.left;
assert.equal(sideBits.bits[(sideBits.h - 1) * sideBits.w], 1, '左视图的左方对应后侧');
assert.equal(sideBits.bits.at(-1), 0, '左视图的右方对应前侧');

const noisy = sheet();
noisy.rectangle(front);
noisy.rectangle(left);
noisy.rectangle({x: 2, y: 1, w: 196, h: 158});
assert.deepEqual(noisy.detect().boxes, [front, left]);

const guides = sheet();
guides.rectangle(front);
guides.rectangle(left);
for (let x = 5; x < 189; x++) guides.pixel(x, 34);
assert.deepEqual(guides.detect().boxes, [front, left]);
assert.deepEqual(guides.read({x: 0, y: 0, w: 103, h: 100}).box, front);

const transparent = sheet();
transparent.rgba.fill(0);
assert.throws(transparent.detect, /闭合轮廓/);

const hollow = sheet();
hollow.rectangle(front, true);
for (let y = 22; y < 35; y++) for (let x = 31; x < 49; x++) hollow.pixel(x, y, 255);
assert.equal(hollow.read(front, true).mask.bits[16 * front.w + 23], 0);
assert.equal(hollow.read(front).mask.bits[16 * front.w + 23], 1);

const invalid = sheet();
assert.throws(invalid.detect, /闭合轮廓/);
assert.throws(() => invalid.read(front), /闭合轮廓/);
assert.throws(() => invalid.read({x: 201, y: 99, w: 1, h: 30}), /选区/);
invalid.rectangle(front);
for (let x = front.x + 5; x < front.x + 35; x++) invalid.pixel(x, front.y, 255);
assert.throws(() => invalid.read(front), /闭合轮廓/);
invalid.rectangle(left);
assert.throws(invalid.detect, /闭合轮廓/);
assert.throws(() => detectSheetViews(new Uint8Array(5), 75, 75), /图片数据/);
const large = sheet(700, 550);
large.rectangle({x: 5, y: 8, w: 450, h: 275});
const result = large.read({x: 0, y: 0, w: 700, h: 550});
assert.ok(result.mask.w <= 192 && result.mask.h <= 192 && result.mask.bits.every(Boolean));
console.log('PASS: single-sheet layout recovery, masks, labels, noise, borders, open-contour rejection and candidate compatibility.');
