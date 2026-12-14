import {basis, cross, dot, implicit, intersectionCurves, norm, sub, surfacePoint, unit} from './intersection-core.js';

export const SWEEPS = {
  r: {label: 'B 的半径', min: .3, max: 3},
  x: {label: 'B 的中心 X', min: -4, max: 4, axis: 0},
  y: {label: 'B 的中心 Y', min: -4, max: 4, axis: 1},
  z: {label: 'B 的中心 Z', min: -4, max: 4, axis: 2},
  tilt: {label: 'B 的轴线倾角', min: 0, max: 180},
};

export function sweepValue(body, parameter) {
  const axes = SWEEPS[parameter].axis;
  return axes === undefined ? body[parameter] : body.center[axes];
}

export function atParameter(scene, parameter, value) {
  const {min, max, axis} = SWEEPS[parameter];
  const b = {...scene.objects[1], center: [...scene.objects[1].center]};
  const next = Math.max(min, Math.min(max, value));
  if (axis === undefined) b[parameter] = next;
  else b.center[axis] = next;
  return {...scene, objects: [scene.objects[0], b]};
}

export function criticalKey(scene, parameter) {
  return JSON.stringify([parameter, atParameter(scene, parameter, SWEEPS[parameter].min).objects]);
}

function sphereEvents(scene, parameter) {
  const [a, b] = scene.objects, {axis} = SWEEPS[parameter];
  if (parameter === 'tilt') return [];
  const delta = sub(b.center, a.center);
  const create = (value, kind) => {
    const [, moved] = atParameter(scene, parameter, value).objects;
    const offset = sub(moved.center, a.center);
    const distance = norm(offset), direction = unit(offset);
    const contactSide = kind !== 'inner' || a.r >= moved.r ? 1 : -1;
    const point = distance > 1e-8 ? a.center.map((coordinate, i) => coordinate + direction[i] * a.r * contactSide) : null;
    return {value, kind, point, approximate: false};
  };
  if (parameter === 'r') {
    const distance = norm(delta);
    if (distance < 1e-8) return [{value: a.r, kind: 'coincident', point: null, approximate: false}];
    return [create(distance - a.r, 'outer'), create(a.r - distance, 'inner'), create(distance + a.r, 'inner')];
  }
  const fixed = delta.reduce((sum, value, i) => sum + (i === axis ? 0 : value ** 2), 0);
  return [[a.r + b.r, 'outer'], [Math.abs(a.r-b.r), 'inner']].flatMap(([distance, kind]) => {
    if (distance === 0 || distance ** 2 < fixed) return [];
    const reach = Math.sqrt(distance ** 2 - fixed);
    return [-1, 1].map(sign => create(a.center[axis] + reach * sign, kind));
  });
}

function cylinderEvent(scene, parameter) {
  const [a, b] = scene.objects;
  if (parameter !== 'r' || a.type !== 'cylinder' || b.type !== 'cylinder') return null;
  const delta = sub(b.center, a.center);
  const x = basis(a).z, y = basis(b).z;
  const z = cross(x, y), sin = norm(z);
  if (sin < 1e-7) {
    const along = dot(delta, x), distance = norm(cross(delta, x));
    return distance < 1e-7 && Math.abs(along) < (a.h + b.h) / 2
      ? {value: a.r, kind: 'coincident', point: null, approximate: false} : null;
  }
  const normal = unit(z);
  if (Math.abs(dot(delta, normal)) > 1e-7) return null;
  const axisDistance = dot(cross(delta, y), z) / (sin * sin);
  const foot = a.center.map((coordinate, i) => coordinate + x[i] * axisDistance);
  if (Math.abs(axisDistance) >= a.h / 2 || Math.abs(dot(sub(foot, b.center), y)) >= b.h / 2) return null;
  const point = foot.map((coordinate, i) => coordinate + normal[i] * a.r);
  return {value: a.r, kind: 'topology', point, approximate: false};
}

function extremaOf(source, target) {
  const patches = source.type === 'sphere' ? ['side'] : ['side', 'bottom', ...(source.type === 'cone' ? [] : ['top'])];
  let low = {value: Infinity}, high = {value: -Infinity};
  for (const patch of patches) {
    const make = (u, v) => {
      const choice = [(u % 1 + 1) % 1, Math.max(0, Math.min(1, v))];
      const point = surfacePoint(source, patch, ...choice);
      return {choice, point, value: implicit(target, point)};
    };
    let min = {value: Infinity}, max = {value: -Infinity};
    for (let i = 0; i < 12; i++) for (let j = 0; j <= 8; j++) {
      const guess = make(i/12, j/8);
      if (guess.value < min.value) min = guess;
      if (guess.value > max.value) max = guess;
    }
    const refine = (start, sign) => {
      let best = start, du = 1/12, dv = 1/8;
      for (let pass = 0; pass < 22; pass++) {
        const at = best.choice;
        let improved = false;
        for (const [di, dj] of [[-1,0], [1,0], [0,-1], [0,1], [-1,-1], [-1,1], [1,-1], [1,1]]) {
          const next = make(at[0] + di*du, at[1] + dj*dv);
          if ((next.value - best.value) * sign > 1e-11) { best = next; improved = true; }
        }
        if (!improved) { du /= 2; dv /= 2; }
      }
      return best;
    };
    min = refine(min, -1); max = refine(max, 1);
    if (min.value < low.value) low = min;
    if (max.value > high.value) high = max;
  }
  return {low, high};
}

function relation(scene) {
  const [a, b] = scene.objects, ab = extremaOf(a,b), ba = extremaOf(b,a);
  const nearest = ab.low.value < ba.low.value ? ab.low : ba.low;
  const kind = ab.high.value < -1e-6 ? 'A-inside' : ba.high.value < -1e-6 ? 'B-inside'
    : nearest.value > 1e-6 ? 'apart' : 'cut';
  return {kind, nearest, ab, ba};
}

function stableLoopCount(scene) {
  const {curves, diagnostics} = intersectionCurves(scene, 36);
  if (diagnostics.length) return null;
  const length = Math.min(...scene.objects.map(o => o.r)) * .28;
  const threshold = Math.max(.008, length / 4);
  const segments = curves.filter(c => c.points.slice(1).reduce((sum, point, i) => sum + norm(sub(point, c.points[i])), 0) > length);
  let joined = 0;
  const visited = new Set();
  for (const [i, seed] of segments.entries()) {
    if (visited.has(i)) continue;
    visited.add(i);
    joined++;
    const group = [seed];
    for (const item of group) for (const [index, candidate] of segments.entries()) {
      if (visited.has(index)) continue;
      const close = [item.points[0], item.points.at(-1)].some(a => [candidate.points[0],candidate.points.at(-1)].some(b => norm(sub(a,b)) < threshold));
      if (close) { visited.add(index); group.push(candidate); }
    }
  }
  return joined;
}

function scannedEvents(scene, parameter) {
  const {min,max} = SWEEPS[parameter];
  const delta = (max - min) / 28;
  const visit = value => {
    const local = atParameter(scene, parameter, value);
    const info = relation(local);
    return {...info, value, loops: info.kind === 'cut' ? stableLoopCount(local) : 0};
  };
  const samples = Array.from({length: 29}, (_,i) => visit(min+delta*i));
  const events = [];
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i-1], b = samples[i];
    if (a.kind !== b.kind) {
      let from = a.value, to = b.value;
      for (let step = 0; step < 19; step++) {
        const middle = (from + to) / 2, test = relation(atParameter(scene, parameter, middle));
        if (test.kind === a.kind) from = middle;
        else to = middle;
      }
      const value = (from + to) / 2;
      const at = relation(atParameter(scene, parameter, value));
      const kind = [a.kind,b.kind].includes('apart') ? 'outer' : 'inner';
      const point = kind === 'outer' ? at.nearest.point : [a.kind,b.kind].includes('A-inside') ? at.ab.high.point : at.ba.high.point;
      events.push({value, kind, point, approximate: true});
    } else if (a.kind === 'cut' && a.loops && b.loops && a.loops !== b.loops && samples[i-2]?.loops === a.loops && samples[i+1]?.loops === b.loops) {
      let from = a.value, to = b.value;
      for (let step = 0; step < 10; step++) {
        const middle = (from + to) / 2;
        const loops = stableLoopCount(atParameter(scene, parameter, middle));
        if (loops === a.loops) from = middle;
        else to = middle;
      }
      events.push({value: (from + to) / 2, kind: 'topology', point: null, approximate: true, before:a.loops, after:b.loops});
    }
  }
  return events;
}

const LABELS = {outer:'外切', inner:'内切', topology:'交线相接或分支变化', coincident:'曲面重合'};

export function criticalPositions(scene, parameter) {
  if (!Object.hasOwn(SWEEPS, parameter)) throw new Error('请选择要改变的规格。');
  const {min,max} = SWEEPS[parameter];
  const bothSpheres = scene.objects.every(o => o.type === 'sphere');
  if (parameter === 'tilt' && scene.objects[1].type === 'sphere') return [];
  const exactCylinder = cylinderEvent(scene, parameter);
  const approximate = bothSpheres ? [] : scannedEvents(scene, parameter);
  const candidates = bothSpheres ? sphereEvents(scene, parameter)
    : exactCylinder ? [exactCylinder, ...approximate.filter(event => Math.abs(event.value-exactCylinder.value) > (max-min)/48)] : approximate;
  const events = candidates.filter(event => event.value >= min-1e-8 && event.value <= max+1e-8)
    .sort((a,b) => a.value-b.value);
  const distinct = events.filter((event,i) => !i || Math.abs(event.value-events[i-1].value) > (max-min)*1e-5);
  return distinct.map((event,i) => {
    const nearest = Math.min(event.value-(distinct[i-1]?.value ?? min), (distinct[i+1]?.value ?? max)-event.value);
    const step = Math.min((max-min) * .025, Math.max((max-min)*.002, nearest*.3));
    return {...event, label: LABELS[event.kind], step};
  });
}
