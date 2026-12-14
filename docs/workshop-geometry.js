import * as THREE from './vendor/three.module.js';
import {getProjectionData, makeGeometry} from './engine.js?v=20261130-learning-v21-r2';
import {mapMeshDiagnostics} from './mesh-diagnostics.js';

export const mainDirections = {
  front: '前方（+Y）', rear: '后方（−Y）', left: '左侧（+X）', right: '右侧（−X）',
};
export const mainDirection = value => Object.hasOwn(mainDirections, value) ? value : 'front';
export const unitScale = value => Number.isFinite(value) && value >= .001 && value <= 10000 ? value : 1;
export const modelOrigin = model => model.workshopFrameOrigin ?? model.origin ?? [0, 0, 0];

const rotations = {
  rear: ([x, y, z]) => [-x, -y, z],
  left: ([x, y, z]) => [-y, x, z],
  right: ([x, y, z]) => [y, -x, z],
};
const orientations = new WeakMap();

function rotateTriples(values, rotate, offset = [0, 0, 0]) {
  const result = new Float32Array(values.length);
  for (let i = 0; i < values.length; i += 3) {
    const rotated = rotate([values[i], values[i + 1], values[i + 2]]);
    for (let axis = 0; axis < 3; axis++) result[i + axis] = rotated[axis] - offset[axis];
  }
  return result;
}

export function orientWorkshopModel(model, direction) {
  const key = mainDirection(direction);
  if (!model || key === 'front') return model;
  const byDirection = orientations.get(model) ?? new Map();
  if (byDirection.has(key)) return byDirection.get(key);
  const rotate = rotations[key];
  const geometry = makeGeometry(model);
  const points = rotateTriples(geometry.attributes.position.array, rotate);
  const position = new THREE.BufferAttribute(points, 3);
  const min = new THREE.Box3().setFromBufferAttribute(position).min.toArray();
  for (let i = 0; i < points.length; i++) points[i] -= min[i % 3];
  geometry.setAttribute('position', position);
  const normal = geometry.getAttribute('normal');
  if (normal) geometry.setAttribute('normal', new THREE.BufferAttribute(rotateTriples(normal.array, rotate), 3));
  geometry.boundingBox = geometry.boundingSphere = null;
  const move = point => rotate(point).map((component, axis) => component - min[axis]);
  const swap = key === 'left' || key === 'right';
  const silhouetteEdges = model.silhouetteEdges && Object.fromEntries(Object.entries(model.silhouetteEdges)
    .map(([view, data]) => [swap ? ({front:'left',left:'front'}[view] ?? view) : view, rotateTriples(data, rotate, min)]));
  const oriented = {
    ...model, geometry, projections: undefined,
    meshDiagnostics:mapMeshDiagnostics(model.meshDiagnostics,move),
    analytic: rotatedAnalytic(model.analytic, swap),
    edgePositions: model.edgePositions && rotateTriples(model.edgePositions, rotate, min),
    silhouetteEdges,
    workshopFrameOrigin: rotate(modelOrigin(model)).map((value, axis) => value + min[axis]),
    workshopHoleCenters: model.workshopHoleCenters?.map(move),
    workshopAxes: model.workshopAxes?.map(axis => ({...axis, point: move(axis.point), direction: rotate(axis.direction)})),
    workshopHoles: model.workshopHoles?.map(hole => ({...hole,entry:move(hole.entry),direction:rotate(hole.direction)})),
  };
  byDirection.set(key, oriented);
  orientations.set(model, byDirection);
  return oriented;
}

function rotatedAnalytic(analytic, swap) {
  if (!analytic || analytic.type === 'compound') return undefined;
  if (!swap || !analytic.size) return {...analytic};
  const [x, y, z] = analytic.size;
  return {...analytic, size: [y, x, z]};
}

const viewCoordinates = {
  front: ([x, y, z]) => [-x, -z],
  top: ([x, y]) => [-x, y],
  left: ([x, y, z]) => [y, -z],
};
const viewingAxis = {front:1,top:2,left:0};
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function touches(point, lines, tolerance) {
  return lines.some(({a, b}) => {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / (dx * dx + dy * dy)));
    return distance(point, [a[0] + t * dx, a[1] + t * dy]) <= tolerance;
  });
}

function matchingRadius(center, radius, lines, tolerance) {
  const samples = new Set();
  for (const {a, b} of lines) {
    if ([a, b].every(point => Math.abs(distance(point, center) - radius) <= tolerance)
      && distance(a, b) < radius * .8) {
      samples.add(Math.round(Math.atan2(a[1] - center[1], a[0] - center[0]) * 1000));
      if (samples.size >= 4) return true;
    }
  }
  return false;
}

function visibleBoreRim(center, radius, lines) {
  const tolerance=Math.max(.001,radius*.005);
  const edges=lines.filter(({a,b,visible})=>visible&&[a,b].every(point=>Math.abs(distance(point,center)-radius)<=tolerance));
  if (!edges.length) return false;
  for (let i=0;i<12;i++) {
    const angle=i*Math.PI/6;
    if (!touches([center[0]+radius*Math.cos(angle),center[1]+radius*Math.sin(angle)],edges,tolerance)) return false;
  }
  return true;
}

function projectedHole(hole,view,role,lines) {
  if (hole.direction[viewingAxis[view]]>=-.999) return null;
  const radius=(role==='counter'?hole.counterDiameter:hole.diameter)/2;
  if (!(radius>0)) return null;
  const center=viewCoordinates[view](hole.entry);
  return visibleBoreRim(center,radius,lines)?{center,radius}:null;
}

function applyHoleMark(mark,hole,{center,radius},featureRole) {
  const updated={...mark,center,featureId:hole.id,featureRole,review:undefined,
    points:mark.points.map(point=>{
      const vector=point.map((value,i)=>value-mark.center[i]);
      const length=Math.hypot(...vector);
      return length>1e-8?center.map((value,i)=>value+vector[i]*radius/length):[center[0]+radius,center[1]];
    }),
    value:mark.kind==='radius'?radius:2*radius,
  };
  if (mark.kind==='hole') {
    const {type,diameter,depth,counterDiameter,counterDepth}=hole;
    updated.value=diameter;
    updated.holeInfo={type,depth,counterDiameter,counterDepth};
  }
  return updated;
}

export function bindWorkshopHole(model,mark) {
  if (!mark.center || !Object.hasOwn(viewingAxis,mark.view)) return null;
  const lines=getProjectionData(model).views[mark.view];
  const selection=mark.kind==='radius'?mark.value:mark.value/2;
  for (const hole of model.workshopHoles ?? []) {
    if (mark.kind==='hole'&&hole.uncertainDepth) continue;
    for (const featureRole of ['bore','counter']) {
      const radius=(featureRole==='counter'?hole.counterDiameter:hole.diameter)/2;
      if (!Number.isFinite(radius) || Math.abs(radius-selection)>Math.max(.002,radius*.005)) continue;
      const center=viewCoordinates[mark.view](hole.entry);
      if (distance(center,mark.center)>Math.max(.002,radius*.005)) continue;
      const projection=projectedHole(hole,mark.view,featureRole,lines);
      if (projection) return applyHoleMark(mark,hole,projection,featureRole);
    }
  }
  return null;
}

export function assemblySheetData(model) {
  const components=model.workshopAssembly?.components;
  if (!components?.length) return null;
  const geometry=makeGeometry(model);
  const material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
  try {
    geometry.computeBoundingBox();
    const mesh=new THREE.Mesh(geometry,material);
    const position=geometry.getAttribute('position');
    const ray=new THREE.Raycaster();
    const trial=new THREE.Vector3(), centroid=new THREE.Vector3(), origin=new THREE.Vector3();
    const rows=new Map();
    for (const {item,name} of components) {
      if (!rows.has(item)) rows.set(item,{item,name,quantity:0});
      rows.get(item).quantity++;
    }
    for (const view of ['front','top','left']) {
      const axis=viewingAxis[view];
      const direction=new THREE.Vector3().setComponent(axis,-1);
      for (const {item,first,count} of components) {
        const row=rows.get(item);
        if (row.anchor) continue;
        const samples=Math.min(24,count);
        for (let i=0;i<samples&&!row.anchor;i++) {
          const index=first+Math.floor(i*count/samples);
          centroid.set(0,0,0);
          for (let corner=0;corner<3;corner++) centroid.add(trial.fromBufferAttribute(position,3*index+corner));
          centroid.multiplyScalar(1/3);
          origin.copy(centroid).setComponent(axis,geometry.boundingBox.max.getComponent(axis)+1);
          ray.set(origin,direction);
          const hit=ray.intersectObject(mesh)[0];
          if (hit && hit.faceIndex>=first && hit.faceIndex<first+count) {
            row.anchor={view,point:viewCoordinates[view](hit.point.toArray())};
          }
        }
      }
    }
    return [...rows.values()];
  } finally {
    geometry.dispose();
    material.dispose();
  }
}

export function reconcileWorkshopMarks(marks, previous, next, changedFrame = false) {
  if (!Array.isArray(marks) || !marks.length) return marks;
  if (changedFrame) return marks.map(mark => ({...mark, review: '主视方向或模型已更换，请重新确认标注位置。'}));
  let projected, original;
  try {
    projected = getProjectionData(next);
    original = getProjectionData(previous);
  }
  catch { return marks.map(mark => ({...mark, review: '暂时无法校核新模型的投影。'})); }
  const shift = modelOrigin(previous).map((origin, i) => origin - modelOrigin(next)[i]);
  const tolerance = Math.max(.001, .00005 * Math.max(...Object.values(projected.d)));
  return marks.map(mark => {
    if (!Object.hasOwn(viewCoordinates, mark.view) || !Array.isArray(mark.points)) return mark;
    if (mark.featureId) {
      const hole=(next.workshopHoles ?? []).find(feature=>feature.id===mark.featureId);
      const lines=projected.views[mark.view];
      const projection=hole&&projectedHole(hole,mark.view,mark.featureRole,lines);
      if (!projection || (mark.kind==='hole'&&hole.uncertainDepth)) {
        return {...mark,review:'孔的对应圆口已消失、被遮挡或深度待复核，请重新选取。'};
      }
      return applyHoleMark(mark,hole,projection,mark.featureRole);
    }
    if (mark.review) return mark;
    const offset = viewCoordinates[mark.view](shift);
    const move = point => point.map((value, i) => value + offset[i]);
    const points = mark.points.map(move);
    const center = mark.center && move(mark.center);
    const lines = projected.views[mark.view];
    let matches;
    if (center) {
      matches = matchingRadius(center, mark.kind === 'diameter' ? mark.value / 2 : mark.value, lines, tolerance);
    } else {
      const hasEndpoint = (point, entries) => entries.some(({a, b}) => Math.min(distance(a, point), distance(b, point)) <= tolerance);
      matches = points.every((point, i) => hasEndpoint(mark.points[i], original.views[mark.view])
        ? hasEndpoint(point, lines) : touches(point, lines, tolerance));
      if (matches && mark.kind === 'line' && points.length === 2) {
        matches = [.2, .5, .8].every(t => touches(points[0].map((v, i) => v + t * (points[1][i] - v)), lines, tolerance));
      }
    }
    return matches ? {...mark, points, ...(center && {center})}
      : {...mark, points, ...(center && {center}), review: '找不到原标注对应的投影特征，请重新测量。'};
  });
}
