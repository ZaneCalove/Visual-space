import * as THREE from './vendor/three.module.js';
import CSG from './vendor/csg.js';
import {extractEdges, validatePolygon} from './builder-core.js';
import {getProjectionData, makeGeometry} from './engine.js?v=20261130-learning-v21-r2';
import {mapMeshDiagnostics,meshDiagnosticFindings} from './mesh-diagnostics.js';

const vec = ([x, y, z]) => new THREE.Vector3(x, y, z);
const normalOf = (a, b, c) => b.clone().sub(a).cross(c.clone().sub(a));
const EPS = 1e-7;
let modelSequence = 0;

function signedVolume(polygons) {
  let volume = 0;
  for (const {vertices} of polygons) {
    for (let i = 1; i + 1 < vertices.length; i++) {
      const [a, b, c] = [vertices[0], vertices[i], vertices[i + 1]].map(v => v.pos);
      volume += a.dot(b.cross(c)) / 6;
    }
  }
  return volume;
}

function toPolygons(geometry, source) {
  const {position, normal} = geometry.attributes;
  const {index} = geometry;
  const polygons = [];
  for (let i = 0; i < (index?.count ?? position.count); i += 3) {
    const ids = [i, i + 1, i + 2].map(j => index ? index.getX(j) : j);
    const points = ids.map(j => new THREE.Vector3().fromBufferAttribute(position, j));
    const face = normalOf(...points);
    if (face.lengthSq() < EPS * EPS) continue;
    face.normalize();
    const vertexNormals = ids.map(j => {
      if (!normal) return face;
      const n = new THREE.Vector3().fromBufferAttribute(normal, j).normalize();
      return n.dot(face) > 0 ? n : face;
    });
    const surface = geometry.userData.surfaces?.[i / 3];
    const smooth = surface?.smooth ?? vertexNormals.some(n => n.dot(face) < 0.99999);
    polygons.push(new CSG.Polygon(points.map((point, j) => new CSG.Vertex(
      new CSG.Vector(point.toArray()), new CSG.Vector(vertexNormals[j].toArray())
    )), {smooth, source:surface ? source + '/' + surface.source : source}));
  }
  if (signedVolume(polygons) < 0) polygons.forEach(polygon => polygon.flip());
  return polygons;
}

function modelFromPolygons(polygons, name, frameOrigin = [0, 0, 0], includeEdges = true) {
  if (!polygons.length || Math.abs(signedVolume(polygons)) < EPS) {
    throw new Error('操作后没有可显示的实体，请缩小切除范围。');
  }
  if (polygons.length > 7000) throw new Error('模型细节过多，请减少操作或简化轮廓。');
  const positions = [];
  const normals = [];
  const surfaces = [];
  for (const polygon of polygons) {
    for (let i = 1; i + 1 < polygon.vertices.length; i++) {
      surfaces.push(polygon.shared);
      for (const v of [polygon.vertices[0], polygon.vertices[i], polygon.vertices[i + 1]]) {
        const n = polygon.shared.smooth ? v.normal.unit() : polygon.plane.normal;
        positions.push(v.pos.x, v.pos.y, v.pos.z);
        normals.push(n.x, n.y, n.z);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.userData.surfaces = surfaces;
  geometry.computeBoundingBox();
  const origin = geometry.boundingBox.min.toArray();
  geometry.translate(...origin.map(value => -value));
  const {edges, silhouetteEdges} = includeEdges ? extractEdges(polygons, true)
    : {edges: new Float32Array(), silhouetteEdges: {}};
  for (const positions of [edges, ...Object.values(silhouetteEdges)]) {
    for (let i = 0; i < positions.length; i++) positions[i] -= origin[i % 3];
  }
  return {
    id: 'workshop-model-' + Date.now() + '-' + modelSequence++,
    name,
    geometry,
    edgePositions: edges,
    silhouetteEdges,
    smooth: polygons.some(polygon => polygon.shared.smooth),
    workshopFrameOrigin: origin.map((value, axis) => value + frameOrigin[axis]),
    volume: Math.abs(signedVolume(polygons)),
    level: '自定义'
  };
}

function cutterFrame(normal, angle = 0) {
  const z = vec(normal).normalize();
  const ref = Math.abs(z.z) > 0.97 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
  const x = ref.cross(z).normalize().applyAxisAngle(z, angle * Math.PI / 180);
  const y = z.clone().cross(x);
  return {x, y, z};
}

function transformAlong(geometry, point, normal, angle = 0) {
  const {x,y,z} = cutterFrame(normal, angle);
  geometry.applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z).setPosition(...point));
  return geometry;
}

function cylinderAlong(radius, upper, start, end, point, normal) {
  const depth = end - start;
  const geometry = new THREE.CylinderGeometry(radius, upper, depth, 48);
  geometry.rotateX(Math.PI / 2);
  geometry.translate(0, 0, -(start + end) / 2);
  return transformAlong(geometry, point, normal);
}

function validateNumber(value, label, min = .01, max = 50) {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new Error(label + '应在 ' + min + '–' + max + ' 之间。');
  }
}

function prepareCutter(geometry, options) {
  const {type, point, normal, depth, diameter, width, length, counterDiameter, counterDepth, angle} = options;
  if (!['through', 'blind', 'counterbore', 'countersink', 'slot'].includes(type)) {
    throw new Error('请选择开孔或开槽类型。');
  }
  if (!point.every(Number.isFinite) || !normal.every(Number.isFinite) || vec(normal).lengthSq() < EPS) {
    throw new Error('请先选择一个加工面和落点。');
  }
  geometry.computeBoundingBox();
  const {min, max} = geometry.boundingBox;
  const {x,y,z} = cutterFrame(normal, type === 'slot' ? angle : 0);
  const inward = z.clone().negate();
  const entry = vec(point);
  const support = inward.toArray().map((n, axis) => (n > 0 ? max : min).getComponent(axis));
  const through = Math.max(1,inward.dot(vec(support).sub(entry)) + .05);
  const overshoot = .005;
  let cutter, counter;
  if (type === 'slot') {
    validateNumber(width, '槽宽');
    validateNumber(length, '槽长');
    validateNumber(depth, '深度');
    validateNumber(angle, '转角', -180, 180);
    cutter = new THREE.BoxGeometry(length, width, depth + overshoot);
    cutter.translate(0, 0, (overshoot - depth) / 2);
    transformAlong(cutter, point, normal, angle);
  } else {
    validateNumber(diameter, '直径');
    if (type === 'blind') validateNumber(depth, '深度');
    if (type === 'counterbore' || type === 'countersink') {
      validateNumber(counterDiameter, '沉孔直径');
      validateNumber(counterDepth, '沉孔深度');
      if (counterDiameter <= diameter) throw new Error('沉孔直径必须大于通孔直径。');
      counter = cylinderAlong(counterDiameter / 2, (type === 'counterbore' ? counterDiameter : diameter) / 2,
        -overshoot, counterDepth, point, normal);
    }
    cutter = cylinderAlong(diameter / 2, diameter / 2, -overshoot, type === 'blind' ? depth : through, point, normal);
  }
  return {cutter,counter,entry,inward,x,y,through};
}

function uniqueHits(ray, mesh) {
  return ray.intersectObject(mesh).filter((hit,i,list) => i === 0 || hit.distance - list[i-1].distance > .0001);
}

function materialSpan(ray, mesh, entry, inward, lead, limit) {
  ray.set(entry.clone().addScaledVector(inward,-lead),inward);
  const hits = uniqueHits(ray,mesh);
  for (let i = 1; i < hits.length; i += 2) {
    const start = hits[i-1].distance - lead;
    const end = hits[i].distance - lead;
    if (end > .002 && start < Math.min(limit,end) - .002) return {start:Math.max(0,start),end,point:hits[i].point};
  }
  return null;
}

function boreExitPoints(mesh, frame, depth, radius, lead) {
  const {entry,inward,x,y} = frame;
  const ray = new THREE.Raycaster();
  const exits = [];
  const offsets = Array.from({length:16}, (_,i) => {
    const angle = i * Math.PI / 8;
    return x.clone().multiplyScalar(Math.cos(angle)).addScaledVector(y,Math.sin(angle));
  });
  for (const [direction,fraction] of [[x,0],...offsets.flatMap(dir => [[dir,.55],[dir,.97]])]) {
    const span = materialSpan(ray,mesh,entry.clone().addScaledVector(direction,radius*fraction),inward,lead,depth);
    if (span && span.end <= depth+.001) exits.push(span.point.toArray());
  }
  for (const fraction of [.08,.3,.55,.8,.98]) {
    const sample = entry.clone().addScaledVector(inward,depth*fraction);
    for (const direction of offsets) {
      ray.set(sample,direction);
      const hits = uniqueHits(ray,mesh);
      if (hits.length % 2 && hits[0].distance < radius-.001) exits.push(hits[0].point.toArray());
    }
  }
  return exits;
}

export function inspectCutter(model, options) {
  const geometry = makeGeometry(model);
  let frame, material;
  try {
    frame = prepareCutter(geometry, options);
    const {type, depth, diameter, length, width} = options;
    const finiteDepth = type === 'blind' || type === 'slot';
    const bottom = [];
    if (finiteDepth) {
      const center = frame.entry.clone().addScaledVector(frame.inward,depth);
      const profile = type === 'blind'
        ? Array.from({length:49},(_,i) => [Math.cos(i*Math.PI/24)*diameter/2,Math.sin(i*Math.PI/24)*diameter/2])
        : [[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]].map(([u,v]) => [u*length/2,v*width/2]);
      for (const [u,v] of profile) bottom.push(center.clone().addScaledVector(frame.x,u).addScaledVector(frame.y,v).toArray());
    }
    material = new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
    const mesh = new THREE.Mesh(geometry,material);
    const lead = geometry.boundingBox.getSize(new THREE.Vector3()).length()
      + geometry.boundingBox.getCenter(new THREE.Vector3()).distanceTo(frame.entry)+1;
    const exits = type === 'blind' ? boreExitPoints(mesh,frame,depth,diameter/2,lead) : [];
    return {geometries:[frame.cutter,frame.counter].filter(Boolean),bottom,exits};
  } catch (error) {
    frame?.cutter.dispose();
    frame?.counter?.dispose();
    throw error;
  } finally {
    geometry.dispose();
    material?.dispose();
  }
}

function meshAxes(model) {
  const known = model.workshopAxes ?? [];
  if (!['cylinder','tube'].includes(model.analytic?.type)) return known;
  const [length,width,height] = model.analytic.size;
  const shell = {kind:'shaft',point:[length/2,width/2,height/2],direction:[0,0,1],radius:length/2,depth:height};
  if (model.analytic.type === 'tube') {
    return [...known,shell,{...shell,kind:'hole',radius:length/2*(model.analytic.innerRatio ?? .5)}];
  }
  return [...known,shell];
}

const shifted = (point, offset) => point.map((value, axis) => value-offset[axis]);

function retainSourceMeshIssues(base,next){
  if(meshDiagnosticFindings(base.meshDiagnostics).length){
    const shift=shifted(next.workshopFrameOrigin,base.workshopFrameOrigin??[0,0,0]);
    next.meshDiagnostics=mapMeshDiagnostics(base.meshDiagnostics,point=>shifted(point,shift),'source');
  }
  return next;
}

export function machiningStep(model, {point, ...recipe}, removedVolume) {
  const origin = model.workshopFrameOrigin ?? [0,0,0];
  return {...recipe, normal:[...recipe.normal], framePoint:point.map((value,i) => value+origin[i]), removedVolume};
}

export function machiningRecipe(model, {framePoint, removedVolume, ...step}) {
  return {...step, point:shifted(framePoint,model.workshopFrameOrigin ?? [0,0,0])};
}

export function replayMachining(base, steps) {
  let model = base;
  const applied = [], changed = [];
  for (const [index,step] of steps.entries()) {
    let next;
    try { next = cutFeature(model,machiningRecipe(model,step)); }
    catch (error) { return {model,applied,changed,failure:{index,message:error.message}}; }
    const removed = next.workshopRemovedVolume;
    if (Number.isFinite(step.removedVolume) && Math.abs(removed-step.removedVolume) > Math.max(.00001,Math.abs(removed)*.001)) {
      changed.push(index);
    }
    applied.push({...step,removedVolume:removed});
    if (model !== base) model.geometry?.dispose();
    model = next;
  }
  return {model,applied,changed,failure:null};
}

export function cutFeature(model, options) {
  const geometry = makeGeometry(model);
  let frame;
  try {
    frame = prepareCutter(geometry, options);
    const {type, point, depth, diameter, counterDiameter, counterDepth} = options;
    const inputPolygons = toPolygons(geometry, 'base');
    if (inputPolygons.length > 6000) throw new Error('请使用面数较少的封闭实体进行开孔。');
    let output = subtract(inputPolygons, frame.cutter, 'tool');
    if (frame.counter) output = subtract(output, frame.counter, 'counter');
    const removedVolume = Math.abs(signedVolume(inputPolygons)) - Math.abs(signedVolume(output));
    if (removedVolume < 1e-5) {
      throw new Error('刀具没有切到实体，请移动落点或调整尺寸。');
    }
    const types = {through:'通孔', blind:'盲孔', counterbore:'阶梯沉孔', countersink:'锥形沉孔', slot:'开槽'};
    const original = model.workshopFrameOrigin ?? [0,0,0];
    const next = modelFromPolygons(output, model.name + ' · ' + types[type], original);
    next.workshopRemovedVolume = removedVolume;
    const shift = shifted(next.workshopFrameOrigin,original);
    next.workshopAxes = meshAxes(model).map(axis => ({...axis,point:shifted(axis.point,shift)}));
    next.workshopHoles = (model.workshopHoles ?? []).map(hole => ({...hole,entry:shifted(hole.entry,shift)}));
    next.workshopHoleCenters = (model.workshopHoleCenters ?? []).map(center => shifted(center,shift));
    if (type !== 'slot') {
      const requestedDepth = type === 'blind' ? depth : frame.through;
      const bodyDepth = getBoreDepth(geometry, frame, requestedDepth);
      const addAxis = (radius, axisDepth, start = 0) => {
        if (axisDepth <= .002) return;
        const center = frame.entry.clone().addScaledVector(frame.inward,start + axisDepth/2).toArray();
        next.workshopAxes.push({kind:'hole',point:shifted(center,shift),direction:frame.inward.toArray(),radius,depth:axisDepth});
      };
      const shoulder = type === 'counterbore' || type === 'countersink' ? Math.min(bodyDepth,counterDepth) : 0;
      addAxis(diameter/2,bodyDepth - shoulder,shoulder);
      if (type === 'counterbore') addAxis(counterDiameter/2,shoulder);
      next.workshopHoleCenters.push(shifted(point,shift),shifted(frame.entry.clone().addScaledVector(frame.inward,bodyDepth/2).toArray(),shift));
      const hole = {
        id:typeof options.featureId==='string'&&/^[\w-]{1,80}$/.test(options.featureId)?options.featureId:crypto.randomUUID(),
        type, diameter, depth:bodyDepth,
        entry:shifted(frame.entry.toArray(),shift), direction:frame.inward.toArray(),
      };
      if (shoulder) Object.assign(hole,{counterDiameter,counterDepth:shoulder});
      if (type === 'blind') hole.uncertainDepth = blindHoleBreaksOut(geometry,frame,depth,diameter/2);
      next.workshopHoles.push(hole);
    }
    return retainSourceMeshIssues(model,next);
  } finally {
    geometry.dispose();
    frame?.cutter.dispose();
    frame?.counter?.dispose();
  }
}

function subtract(polygons, tool, source) {
  return CSG.fromPolygons(polygons).subtract(CSG.fromPolygons(toPolygons(tool, source))).polygons;
}

function getBoreDepth(geometry, frame, requestedDepth) {
  const material = new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
  try {
    const lead = geometry.boundingBox.getSize(new THREE.Vector3()).length()
      + geometry.boundingBox.getCenter(new THREE.Vector3()).distanceTo(frame.entry)+1;
    const slice = materialSpan(new THREE.Raycaster(),new THREE.Mesh(geometry,material),frame.entry,frame.inward,lead,requestedDepth);
    return Math.min(requestedDepth,slice?.end ?? requestedDepth);
  } finally { material.dispose(); }
}

function blindHoleBreaksOut(geometry,frame,depth,radius) {
  const material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
  try {
    const lead=geometry.boundingBox.getSize(new THREE.Vector3()).length()
      + geometry.boundingBox.getCenter(new THREE.Vector3()).distanceTo(frame.entry)+1;
    return boreExitPoints(new THREE.Mesh(geometry,material),frame,depth,radius,lead).length>0;
  } finally {
    material.dispose();
  }
}

function sampleArc(a, b, c) {
  const bx = b[0] - a[0], by = b[1] - a[1], cx = c[0] - a[0], cy = c[1] - a[1];
  const det = 2 * (bx * cy - by * cx);
  if (Math.abs(det) < 0.0001) throw new Error('圆弧上的三个点不能共线。');
  const b2 = bx * bx + by * by, c2 = cx * cx + cy * cy;
  const x = a[0] + (cy * b2 - by * c2) / det, y = a[1] + (bx * c2 - cx * b2) / det;
  const [start, middle, end] = [a, b, c].map(p => Math.atan2(p[1] - y, p[0] - x));
  const turn = 2 * Math.PI;
  const positive = n => (n + turn) % turn;
  const ccw = positive(end - start);
  const sweep = positive(middle - start) <= ccw ? ccw : ccw - turn;
  const count = Math.max(4, Math.ceil(Math.abs(sweep) / (Math.PI / 20)));
  const r = Math.hypot(a[0] - x, a[1] - y);
  const points = Array.from({length: count}, (_, i) => {
    if (i === count - 1) return [...c];
    const angle = start + sweep * (i + 1) / count;
    return [x + r * Math.cos(angle), y + r * Math.sin(angle)];
  });
  return {points, center:[x, y]};
}

function traceProfile(sketch) {
  const points = sketch.start ? [sketch.start] : [];
  const edges = [];
  for (const [source, {end, via}] of sketch.segments.entries()) {
    const tail = points[points.length - 1];
    if (Math.hypot(end[0] - tail[0], end[1] - tail[1]) < EPS) throw new Error('相邻端点不能重合。');
    const section = via ? sampleArc(tail, via, end) : {points:[end], center:null};
    for (const b of section.points) {
      edges.push({a:points.at(-1), b, center:section.center, source});
      points.push(b);
    }
    if (points.length > 240) throw new Error('草图细节过多，请减少圆弧或分段成形。');
  }
  return {points, edges};
}

export function sampleSketch(sketch) {
  return traceProfile(sketch).points;
}

function closedProfile(sketch) {
  const {points, edges} = traceProfile(sketch);
  if (points.length < 3) throw new Error('请先画出有面积的闭合草图。');
  if (points[0].every((value, i) => Math.abs(value - points.at(-1)[i]) < EPS)) points.pop();
  else edges.push({a:points.at(-1), b:points[0], center:null, source:sketch.segments.length});
  if (points.length < 3) throw new Error('请先画出有面积的闭合草图。');
  validateSimpleProfile(points);
  const turn = edges.reduce((area, {a,b}) => area + a[0]*b[1] - a[1]*b[0], 0) >= 0 ? 1 : -1;
  return {points, edges, turn};
}

// Polygon validation accepts sampled circles as well as the simpler 16-point tool outlines.
function validateSimpleProfile(points) {
  if (points.length <= 16 && points.every(p => p.every(value => value >= 0 && value <= 30))) {
    validatePolygon(points, 30, .00001);
    return;
  }
  const orientation = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const on = (a, b, p, value) => Math.abs(value) < EPS
    && p.every((v, axis) => v >= Math.min(a[axis], b[axis]) - EPS && v <= Math.max(a[axis], b[axis]) + EPS);
  let twiceArea = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    if (!a.every(n => Number.isFinite(n) && Math.abs(n) <= 30)
      || Math.hypot(a[0] - b[0], a[1] - b[1]) < EPS) throw new Error('草图坐标无效或存在重合点。');
    twiceArea += a[0] * b[1] - a[1] * b[0];
    for (let j = i + 2; j < points.length; j++) {
      if (i === 0 && j === points.length - 1) continue;
      const c = points[j], d = points[(j + 1) % points.length];
      const one = orientation(a,b,c), two = orientation(a,b,d), three = orientation(c,d,a), four = orientation(c,d,b);
      if ((one * two < -EPS && three * four < -EPS)
        || on(a,b,c,one) || on(a,b,d,two) || on(c,d,a,three) || on(c,d,b,four)) {
        throw new Error('草图边界不能交叉，请调整端点顺序。');
      }
    }
  }
  if (Math.abs(twiceArea) < EPS) throw new Error('草图面积太小。');
}

function orientProfileGeometry(geometry, plane, offset) {
  const frames = {
    xy: [[1,0,0], [0,1,0], [0,0,1]],
    xz: [[1,0,0], [0,0,1], [0,1,0]],
    yz: [[0,1,0], [0,0,1], [1,0,0]]
  };
  const [x, y, z] = frames[plane].map(vec);
  geometry.applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z).setPosition(z.clone().multiplyScalar(offset)));
  if (plane === 'xz') {
    const first = new THREE.Vector3(), second = new THREE.Vector3();
    for (const attribute of [geometry.attributes.position,geometry.attributes.normal]) {
      for (let i=0; i<attribute.count; i+=3) {
        first.fromBufferAttribute(attribute,i+1);
        second.fromBufferAttribute(attribute,i+2);
        attribute.setXYZ(i+1,second.x,second.y,second.z);
        attribute.setXYZ(i+2,first.x,first.y,first.z);
      }
    }
  }
  return geometry;
}

function profileNormal(edge, point, turn) {
  const [nr,nz] = [turn * (edge.b[1] - edge.a[1]), turn * (edge.a[0] - edge.b[0])];
  if (!edge.center) {
    const size = Math.hypot(nr,nz);
    return [nr/size,nz/size];
  }
  const r = point[0] - edge.center[0], z = point[1] - edge.center[1];
  const len = Math.hypot(r,z);
  const sign = nr*r + nz*z >= 0 ? 1 : -1;
  return [sign*r/len,sign*z/len];
}

function revolveProfile({points, edges, turn}) {
  if (points.some(([x]) => x < -EPS)) throw new Error('旋转轮廓应位于轴线的同一侧。');
  const positions = [], normals = [], surfaces = [];
  const count = 48;
  for (const edge of edges) {
    if (edge.a[0] < EPS && edge.b[0] < EPS) continue;
    const smooth = !!edge.center || Math.abs(edge.a[1] - edge.b[1]) > EPS;
    for (let i = 0; i < count; i++) {
      const angles = [i, i + 1].map(j => j % count * 2 * Math.PI / count);
      const make = (point, angle) => {
        const [nr,nz] = profileNormal(edge, point, turn);
        const c = Math.cos(angle), s = Math.sin(angle);
        return {p:[point[0]*c,point[0]*s,point[1]], n:[nr*c,nr*s,nz]};
      };
      const [a,b,c,d] = [make(edge.a,angles[0]),make(edge.a,angles[1]),make(edge.b,angles[1]),make(edge.b,angles[0])];
      const faces = [];
      if (edge.a[0] >= EPS) faces.push([a,b,c]);
      if (edge.b[0] >= EPS) faces.push([a,c,d]);
      for (const face of faces) {
        if (turn < 0) face.reverse();
        surfaces.push({smooth,source:edge.source});
        face.forEach(v => { positions.push(...v.p); normals.push(...v.n); });
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals,3));
  geometry.userData.surfaces = surfaces;
  return geometry;
}

function extrudeProfile({points, edges, turn}, depth) {
  const geometry = new THREE.ExtrudeGeometry(
    new THREE.Shape(points.map(p => new THREE.Vector2(...p))), {depth, bevelEnabled:false}
  );
  const {position, normal} = geometry.attributes;
  const key = ([a,b]) => Math.round(a*1e5) + ':' + Math.round(b*1e5);
  const edgesByKey = new Map(edges.flatMap(edge => [
    [key(edge.a)+'/'+key(edge.b),edge], [key(edge.b)+'/'+key(edge.a),edge]
  ]));
  const surfaces = [];
  for (let i = 0; i < position.count; i += 3) {
    const ids = [i,i+1,i+2];
    const uv = ids.map(j => [position.getX(j),position.getY(j)]);
    const keys = [...new Set(uv.map(key))];
    const edge = keys.length === 2 ? edgesByKey.get(keys.join('/')) : null;
    if (!edge?.center) { surfaces.push({smooth:false,source:edge?.source ?? 'cap'}); continue; }
    ids.forEach((j,k) => normal.setXYZ(j,...profileNormal(edge,uv[k],turn),0));
    surfaces.push({smooth:true,source:edge.source});
  }
  geometry.userData.surfaces = surfaces;
  return geometry;
}

export function sketchShape(sketch, {method, plane, depth, offset, action, base}) {
  validateNumber(offset, '起点', -30, 30);
  const profile = closedProfile(sketch);
  if (method === 'extrude') validateNumber(depth, '拉伸长度');
  const tool = method === 'revolve'
    ? revolveProfile(profile).translate(0, 0, offset)
    : orientProfileGeometry(extrudeProfile(profile, depth), plane, offset);
  let geometry;
  try {
    const toolPolygons = toPolygons(tool, 'sketch');
    if (action === 'new') {
      const model = modelFromPolygons(toolPolygons, method === 'revolve' ? '草图旋转体' : '草图拉伸体');
      if (method === 'revolve') {
        model.workshopAxes = profile.edges.filter(edge => !edge.center && edge.a[0] > EPS
          && Math.abs(edge.a[0]-edge.b[0]) < EPS && Math.abs(edge.a[1]-edge.b[1]) > EPS).map(edge => ({
          kind:profileNormal(edge,edge.a,profile.turn)[0] > 0 ? 'shaft' : 'hole',
          point:shifted([0,0,offset+(edge.a[1]+edge.b[1])/2],model.workshopFrameOrigin),
          direction:[0,0,1],radius:edge.a[0],depth:Math.abs(edge.a[1]-edge.b[1])
        }));
        model.workshopHoleCenters = model.workshopAxes.filter(axis => axis.kind === 'hole').map(axis => axis.point);
      }
      return model;
    }
    geometry = makeGeometry(base);
    const polygons = toPolygons(geometry, 'base');
    if (polygons.length > 6000) throw new Error('请使用面数较少的封闭实体继续割补。');
    const solid = CSG.fromPolygons(polygons);
    const toolSolid = CSG.fromPolygons(toolPolygons);
    const next = (action === 'cut' ? solid.subtract(toolSolid) : solid.union(toolSolid)).polygons;
    if (Math.abs(Math.abs(signedVolume(next)) - Math.abs(signedVolume(polygons))) < 1e-5) {
      throw new Error('没有产生可见的改动，请检查草图与模型的位置。');
    }
    const edited=modelFromPolygons(next, base.name + (action === 'cut' ? ' · 草图挖除' : ' · 草图补体'), base.workshopFrameOrigin);
    return retainSourceMeshIssues(base,edited);
  } finally {
    tool.dispose();
    geometry?.dispose();
  }
}

function assemblyTransform(part, offset = [0,0,0]) {
  const center = part.center;
  const euler = new THREE.Euler(...part.rotation.map(n => n * Math.PI / 180), 'XYZ');
  return new THREE.Matrix4().makeTranslation(...part.position.map((n, i) => n + offset[i] + center[i]))
    .multiply(new THREE.Matrix4().makeRotationFromEuler(euler))
    .multiply(new THREE.Matrix4().makeTranslation(...center.map(n => -n)));
}

export function assemblyPart(model, position = [0, 0, 0]) {
  const geometry = makeGeometry(model);
  geometry.computeBoundingBox();
  const center = geometry.boundingBox.getCenter(new THREE.Vector3()).toArray();
  geometry.dispose();
  return {model, center, position: [...position], rotation: [0, 0, 0]};
}

export function partAxes(part) {
  const matrix = assemblyTransform(part);
  return meshAxes(part.model).map(axis => ({...axis,
    point:vec(axis.point).applyMatrix4(matrix).toArray(),
    direction:vec(axis.direction).transformDirection(matrix).toArray()
  }));
}

export function axisAtPoint(part, point) {
  let closest = -1, best = Infinity;
  for (const [index, axis] of partAxes(part).entries()) {
    const delta = vec(point).sub(vec(axis.point));
    const along = delta.dot(vec(axis.direction));
    const radial = delta.addScaledVector(vec(axis.direction),-along).length();
    const gap = Math.max(0,Math.abs(along)-axis.depth/2);
    const distance = Math.hypot(radial-axis.radius,gap);
    if (distance < Math.max(.02,axis.radius*.33) && distance < best) {
      best = distance;
      closest = index;
    }
  }
  return closest;
}

export function coaxialPlacement(part, axisIndex, target, targetIndex, alignEnds = false) {
  const source = partAxes(part)[axisIndex], goal = partAxes(target)[targetIndex];
  if (!source || !goal) throw new Error('请在两个零件上各选一条孔轴或圆柱轴。');
  const from = vec(source.direction), axis = vec(goal.direction);
  const nextDirection = axis.clone().multiplyScalar(axis.dot(from) < 0 ? -1 : 1);
  const adjust = new THREE.Quaternion().setFromUnitVectors(from,nextDirection);
  const originalRotation = new THREE.Euler(...part.rotation.map(n => THREE.MathUtils.degToRad(n)), 'XYZ');
  const nextRotation = adjust.multiply(new THREE.Quaternion().setFromEuler(originalRotation));
  const euler = new THREE.Euler().setFromQuaternion(nextRotation,'XYZ');
  const rotation = [euler.x,euler.y,euler.z].map(n => THREE.MathUtils.radToDeg(n));
  const moved = partAxes({...part,rotation})[axisIndex];
  const offset = vec(goal.point).sub(vec(moved.point));
  if (!alignEnds) offset.addScaledVector(axis,-offset.dot(axis));
  return {rotation,position:vec(part.position).add(offset).toArray()};
}

export function partBounds(part) {
  const geometry = makeGeometry(part.model);
  geometry.applyMatrix4(assemblyTransform(part, [0, 0, 0]));
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox.clone();
  geometry.dispose();
  return bounds;
}

export function alignedPosition(part, target, axis, mode, gap = 0) {
  const a = partBounds(part), b = partBounds(target);
  const coord = (box, side, index) => side === 'center'
    ? (box.min.getComponent(index) + box.max.getComponent(index)) / 2
    : box[side].getComponent(index);
  return part.position.map((value, index) => {
    if (mode === 'neighbor' && index === axis) return value + coord(b, 'max', index) - coord(a, 'min', index) + gap;
    const side = mode === 'center' ? 'center' : 'min';
    return value + coord(b, side, index) - coord(a, side, index);
  });
}

export function explodedOffsets(count, {explode = 0, axis = 0, order, progress = 1} = {}) {
  const configuredOrder = order?.length === count && new Set(order).size === count
    && order.every(index => Number.isInteger(index) && index >= 0 && index < count);
  return Array.from({length:count},(_,index) => {
    const offset = [0,0,0];
    const seat = index-(count-1)/2;
    const phase = configuredOrder ? Math.max(0,Math.min(1,progress*count-order.indexOf(index))) : 1;
    const eased = phase*phase*(3-2*phase);
    if (eased && explode) offset[axis] = (configuredOrder && seat === 0 ? .5 : seat)*explode*eased;
    return offset;
  });
}

export function assemblyModel(parts, {includeEdges = true,...options} = {}) {
  const palette = [0x86af97, 0x80a9cc, 0xdfaa78, 0xbaa7cf, 0xa9b678, 0xd49386];
  const colors = [];
  const polygons = [];
  const components = [];
  const itemNumbers = new Map();
  const offsets = explodedOffsets(parts.length, options);
  parts.forEach((part, index) => {
    const geometry = makeGeometry(part.model);
    geometry.applyMatrix4(assemblyTransform(part, offsets[index]));
    const partPolygons = toPolygons(geometry, index);
    const key=part.model.id ?? part.model;
    if (!itemNumbers.has(key)) itemNumbers.set(key,itemNumbers.size+1);
    const first=colors.length/9;
    polygons.push(...partPolygons);
    const color = new THREE.Color(palette[index % palette.length]);
    for (const p of partPolygons) for (let i = 0; i < (p.vertices.length - 2) * 3; i++) colors.push(color.r, color.g, color.b);
    if (colors.length/9>first) components.push({item:itemNumbers.get(key),
      name:(part.model.name || '零件').slice(0,80),first,count:colors.length/9-first});
    geometry.dispose();
  });
  const model = modelFromPolygons(polygons, '我的装配体', [0,0,0], includeEdges);
  model.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  model.workshopAssembly={components};
  return model;
}

export function assemblyInterference(parts) {
  const bodies = parts.map(part => {
    const geometry = makeGeometry(part.model);
    geometry.applyMatrix4(assemblyTransform(part));
    geometry.computeBoundingBox();
    return geometry;
  });
  const solids = [];
  const overlaps = [];
  let skipped = 0;
  try {
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i+1; j < bodies.length; j++) {
        const span = bodies[i].boundingBox.clone().intersect(bodies[j].boundingBox).getSize(new THREE.Vector3());
        if (Math.min(span.x,span.y,span.z) < .0001) continue;
        const polygonCount = geometry => (geometry.index?.count ?? geometry.attributes.position.count)/3;
        if (polygonCount(bodies[i])+polygonCount(bodies[j]) > 7500) { skipped++; continue; }
        solids[i] ??= CSG.fromPolygons(toPolygons(bodies[i],i));
        solids[j] ??= CSG.fromPolygons(toPolygons(bodies[j],j));
        try {
          const intersection = solids[i].intersect(solids[j]).polygons;
          const volume = Math.abs(signedVolume(intersection));
          if (volume <= .00001) continue;
          const solid = modelFromPolygons(intersection,'重叠区域',[0,0,0],false);
          solid.geometry.translate(...solid.workshopFrameOrigin);
          overlaps.push({parts:[i,j],volume,geometry:solid.geometry});
        } catch { skipped++; }
      }
    }
    return {overlaps,skipped};
  } finally { bodies.forEach(geometry => geometry.dispose()); }
}

const DISTANCE_TOLERANCE = .002;
const viewOrigin = (key, [x, y, z]) => key === 'front' ? [-x, -z] : key === 'top' ? [-x, y] : [y, -z];
function worldView(model, key) {
  const origin = viewOrigin(key, model.workshopFrameOrigin ?? [0, 0, 0]);
  const lines = getProjectionData(model).views[key].map(line => ({
    ...line, a: line.a.map((value, i) => value + origin[i]), b: line.b.map((value, i) => value + origin[i])
  }));
  const visible = lines.filter(line => line.visible);
  const hidden = lines.filter(line => !line.visible)
    .flatMap(line => splitAgainst(line, visible).filter(part => part.status === 'unique'));
  return [...visible, ...hidden];
}

function splitAgainst(line, other) {
  const length = Math.hypot(line.b[0] - line.a[0], line.b[1] - line.a[1]);
  if (length <= EPS) return [];
  const unit = [(line.b[0] - line.a[0]) / length, (line.b[1] - line.a[1]) / length];
  const t = p => (p[0] - line.a[0]) * unit[0] + (p[1] - line.a[1]) * unit[1];
  const distance = p => Math.abs((p[0] - line.a[0]) * unit[1] - (p[1] - line.a[1]) * unit[0]);
  const matches = [];
  for (const candidate of other) {
    if (distance(candidate.a) > DISTANCE_TOLERANCE || distance(candidate.b) > DISTANCE_TOLERANCE) continue;
    const ends = [t(candidate.a), t(candidate.b)].sort((a, b) => a - b);
    const lo = Math.max(ends[0], 0), hi = Math.min(ends[1], length);
    if (hi - lo > DISTANCE_TOLERANCE) matches.push({lo, hi, visible: candidate.visible});
  }
  const ends = [...new Set([0, length, ...matches.flatMap(o => [o.lo, o.hi])])].sort((a, b) => a - b);
  const pieces = [];
  for (let i = 1; i < ends.length; i++) {
    const from = ends[i - 1], to = ends[i];
    if (to - from <= DISTANCE_TOLERANCE) continue;
    const mid = (from + to) / 2;
    const included = matches.filter(m => m.lo <= mid && m.hi >= mid);
    const status = !included.length ? 'unique'
      : included.some(m => m.visible === line.visible) ? 'same' : 'changed';
    const point = along => line.a.map((value, j) => value + unit[j] * along);
    pieces.push({a: point(from), b: point(to), visible: line.visible, status});
  }
  return pieces;
}

export function compareModelViews(before, after) {
  return Object.fromEntries(['front', 'top', 'left'].map(key => {
    const old = worldView(before, key), next = worldView(after, key);
    return [key, {
      before: old.flatMap(line => splitAgainst(line, next)),
      after: next.flatMap(line => splitAgainst(line, old))
    }];
  }));
}
