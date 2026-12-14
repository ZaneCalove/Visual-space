import {entitySignature, newCompletion} from './completion-core.js?v=20261130-learning-v22';
import {newScene} from './intersection-core.js';

const completionSize = {x:4, y:4, z:2};
const knownViews = ['front', 'left'];
const knownRectangle = key => ({
  id: `course-rectangle-${key}`, type:'rect', points:[[0, 0], [4, 2]],
  style:'solid', role:'outline', text:'', clockwise:false,
});
const outlineSignature = entitySignature([knownRectangle('front')]);

export function courseCompletion(lessonId) {
  if (lessonId !== 'missing-view') return null;
  const doc = newCompletion();
  doc.title = '讲义示例 · 相同两视图，不同俯视图';
  doc.size = {...completionSize};
  for (const key of knownViews) doc.views[key].entities = [knownRectangle(key)];
  return doc;
}

export function courseCompletionAlternatives(doc, inferred) {
  const matchesLesson = doc.target === 'top' && !doc.reference &&
    Object.entries(completionSize).every(([axis, value]) => doc.size[axis] === value) &&
    knownViews.every(key => {
      const view = doc.views[key];
      return !view.image && !view.modelContour && entitySignature(view.entities) === outlineSignature;
    });
  if (!matchesLesson) return inferred;
  const box = inferred.candidates[0];
  const {x: width, y: depth, z: height} = box.grid;
  if (width % 2 || depth % 2 || box.count !== width * depth * height) return inferred;

  // The worked example removes one quarter of the rectangular top outline
  // through the full height. The other three quarters preserve both given silhouettes.
  const bits = box.bits.slice();
  const plan = box.mask.bits.slice();
  for (let y = depth / 2; y < depth; y++) {
    for (let x = width / 2; x < width; x++) {
      const offset = y * width + x;
      plan[offset] = 0;
      for (let z = 0; z < height; z++) bits[z * depth * width + offset] = 0;
    }
  }
  const full = {...box, name:'方案 A · 完整长方体'};
  const notched = {
    ...box, name:'方案 B · 挖去角口',
    bits, mask:{...box.mask, bits:plan}, count:box.count * .75, signature:plan.join(''),
  };
  return {...inferred, candidates:[full, notched], ambiguous:true};
}

export function courseIntersection(lessonId) {
  if (lessonId !== 'intersections') return null;
  const scene = newScene('cross');
  scene.title = '讲义示例 · Ø60 与 Ø30 圆柱单侧正交';
  scene.mode = 'union';
  Object.assign(scene.objects[0], {r:3, h:8});
  Object.assign(scene.objects[1], {r:1.5, h:4.5, center:[2.25, 0, 0]});
  return scene;
}

export function courseIntersectionStudy({offset,view,selectPoint}){
  const scene=courseIntersection('intersections');
  const x=Math.sqrt(9-offset**2);
  const z=Math.sqrt(Math.max(0,2.25-offset**2));
  return {scene,config:{tab:view?'special':'method',sliceAxis:1,sliceValue:offset,specialView:view??'front'},
    point:selectPoint&&Math.abs(offset)<=1.5?[x,offset,z]:null};
}
