import * as THREE from './vendor/three.module.js';
import {makeGeometry} from './engine.js?v=20261130-learning-v21-r2';
import {makeProjectedTriangleIndex} from './projection-geometry.js';

const EPS = 1e-7;
const vec = point => new THREE.Vector3(...point);
const dot = (a, b) => a.dot(b);
const lerp = (a, b, t) => a.clone().lerp(b, t);
const key3 = p => p.toArray().map(v => Math.round(v * 1e5)).join(',');
const key2 = p => p.map(v => Math.round(v * 1e5)).join(',');
const bounds = points => {
  const min = [...points[0]], max = [...points[0]];
  for (const point of points) point.forEach((v, i) => {
    min[i] = Math.min(min[i], v);
    max[i] = Math.max(max[i], v);
  });
  return {min, max};
};

export const DIRECTIONS = {
  front: {normal: [0, 1, 0], label: '从前方看（+Y）'},
  rear: {normal: [0, -1, 0], label: '从后方看（−Y）'},
  left: {normal: [1, 0, 0], label: '从左侧看（+X）'},
  right: {normal: [-1, 0, 0], label: '从右侧看（−X）'},
  top: {normal: [0, 0, 1], label: '从上方看（+Z）'}
};

export function viewFrame(normal, vertical) {
  const n = vec(normal).normalize();
  const up = vertical ? vec(vertical) : Math.abs(n.z) > .999 ? vec([0, -1, 0]) : vec([0, 0, 1]);
  const u = up.cross(n).normalize();
  const v = u.clone().cross(n).normalize();
  return {u, v, n};
}

export function firstAngleFrames(direction) {
  const front = viewFrame(DIRECTIONS[direction].normal);
  return {
    front,
    top: {u: front.u, v: front.n, n: front.v.clone().negate()},
    left: {u: front.n, v: front.v, n: front.u.clone().negate()}
  };
}

export const projectPoint = (frame, point) => [dot(frame.u, point), dot(frame.v, point), dot(frame.n, point)];
const unproject = (frame, [u, v, n]) => frame.u.clone().multiplyScalar(u).addScaledVector(frame.v, v).addScaledVector(frame.n, n);
export const projectionDepthTolerance = ({min,max}) => Math.max(EPS, (max[2] - min[2]) * 1e-5);

export function projectionPointVisibility(view, point, projected=projectPoint(view.frame,point)) {
  const hit=view.nearest(projected);
  const gap=hit.depth-projected[2];
  if(!hit.face||gap<=projectionDepthTolerance(view.extent))return {visible:true,blocker:null,ray:null,projected};
  return {visible:false,blocker:hit.face,ray:[point,point.clone().addScaledVector(view.frame.n,gap)],projected};
}

export function inspectModel(model) {
  const geometry = makeGeometry(model);
  const position = geometry.attributes.position;
  const index = geometry.index;
  const triangles = [];
  const read = i => new THREE.Vector3().fromBufferAttribute(position, i);
  for (let i = 0; i < (index?.count ?? position.count); i += 3) {
    const points = [i, i + 1, i + 2].map(j => read(index ? index.getX(j) : j));
    const cross = points[1].clone().sub(points[0]).cross(points[2].clone().sub(points[0]));
    const area = cross.length() / 2;
    if (area > EPS) triangles.push({points, normal: cross.normalize(), area});
  }
  const edges = [];
  if (model.edgePositions) {
    for (let i = 0; i < model.edgePositions.length; i += 6) edges.push([
      vec(model.edgePositions.slice(i, i + 3)), vec(model.edgePositions.slice(i + 3, i + 6))
    ]);
  } else {
    const edgeGeometry = new THREE.EdgesGeometry(geometry, 1);
    const positions = edgeGeometry.attributes.position;
    for (let i = 0; i < positions.count; i += 2) {
      edges.push([new THREE.Vector3().fromBufferAttribute(positions, i), new THREE.Vector3().fromBufferAttribute(positions, i + 1)]);
    }
    edgeGeometry.dispose();
  }
  geometry.dispose();
  if (!triangles.length) throw new Error('请选择一个包含实体表面的模型。');
  return {triangles, edges, smooth: model.smooth, analytic: model.analytic,
    holeCenters: model.workshopHoleCenters ?? [], axes: model.workshopAxes ?? []};
}

export function planesOf(mesh) {
  const planes = new Map();
  for (const face of mesh.triangles) {
    const offset = dot(face.normal, face.points[0]);
    const key = `${key3(face.normal)},${Math.round(offset * 1e5)}`;
    if (!planes.has(key)) planes.set(key, {normal: face.normal, offset, faces: [], area: 0});
    const plane = planes.get(key);
    plane.faces.push(face);
    plane.area += face.area;
  }
  return [...planes.values()].sort((a, b) => b.area - a.area);
}

function keyEdge(a, b) {
  const one = key3(a), two = key3(b);
  return one < two ? `${one}|${two}` : `${two}|${one}`;
}

function outlineEdges(mesh, frame) {
  const features = new Map(mesh.edges.map(edge => [keyEdge(...edge), {edge, type: '棱线'}]));
  if (!mesh.smooth) return [...features.values()];
  const adjacency = new Map();
  for (const {points, normal} of mesh.triangles) {
    const sign = Math.sign(dot(normal, frame.n));
    for (let i = 0; i < 3; i++) {
      const edge = [points[i], points[(i + 1) % 3]], key = keyEdge(...edge);
      if (features.has(key)) continue;
      const other = adjacency.get(key);
      if (other !== undefined && other !== sign && (other > 0 || sign > 0)) {
        features.set(key, {edge, type: '曲面轮廓'});
      }
      adjacency.set(key, sign);
    }
  }
  return [...features.values()];
}

function projectedSurfaces(mesh, frame) {
  const triangles = mesh.triangles.map(face=>({face,points:face.points.map(p=>projectPoint(frame,p))}));
  const extent = bounds(triangles.flatMap(t=>t.points));
  return {extent,...makeProjectedTriangleIndex(triangles,extent)};
}

export function inspectProjection(mesh, frame) {
  const {extent, nearest, visibilityIntervals} = projectedSurfaces(mesh, frame);
  const lines = [];
  const projected = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const tolerance = projectionDepthTolerance(extent);
  for (const {edge, type} of outlineEdges(mesh, frame)) {
    const edgeId = keyEdge(...edge);
    const [a, b] = edge.map(p => projectPoint(frame, p));
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < EPS) continue;
    for (const {from,to,visible} of visibilityIntervals(a,b,tolerance)) {
      lines.push({a: projected(a, b, from).slice(0, 2), b: projected(a, b, to).slice(0, 2), visible,
        span: [lerp(...edge, from), lerp(...edge, to)], type, edgeId});
    }
  }
  return {lines, extent, nearest, visibilityIntervals, frame};
}

function positionOnLine(line, point) {
  const delta = line.b.map((value, i) => value - line.a[i]);
  const length = Math.hypot(...delta);
  const scaled = delta.map(value => value / length);
  const along = scaled.reduce((sum, value, i) => sum + value * (point[i] - line.a[i]), 0);
  const t = Math.min(1, Math.max(0, along / length));
  const distance = Math.hypot(...line.a.map((value, i) => point[i] - value - t * delta[i]));
  return {t, distance, scaled};
}

export function coincidentProjectionEdges(view, index, t, tolerance) {
  const first = view.lines[index];
  if (!first) return [];
  const point = first.a.map((value, i) => value + (first.b[i] - value) * t);
  const {scaled: direction} = positionOnLine(first, point);
  const matches = new Map();
  view.lines.forEach((line, i) => {
    const hit = positionOnLine(line, point);
    const parallel = Math.abs(hit.scaled[0] * direction[1] - hit.scaled[1] * direction[0]) < .025;
    if (!parallel || hit.distance > tolerance) return;
    const space = lerp(...line.span, hit.t);
    const candidate = {index: i, t: hit.t, distance: hit.distance, depth: dot(view.frame.n, space), visible: line.visible};
    const old = matches.get(line.edgeId);
    if (!old || i === index || (old.index !== index && candidate.distance < old.distance)) matches.set(line.edgeId, candidate);
  });
  return [...matches.values()].sort((a, b) => b.depth - a.depth);
}

export function blockerAt(mesh, view, line, t) {
  const point = lerp(...line.span, t);
  const hit = projectionPointVisibility(view,point);
  if (!hit.blocker) return {point, blocker: [], ray: null};
  const normal = hit.blocker.normal;
  const plane = dot(normal, hit.blocker.points[0]);
  const blocker = mesh.triangles.filter(face => dot(normal, face.normal) > 1 - 1e-5 && Math.abs(dot(normal, face.points[0]) - plane) < 1e-5);
  return {point, blocker, ray:hit.ray};
}

function trianglePlane(points, n, depth) {
  const distances = points.map(p => dot(n, p) - depth);
  if (distances.every(d => Math.abs(d) < EPS)) return null;
  const cuts = [];
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3;
    if (Math.abs(distances[i]) < EPS) cuts.push(points[i]);
    if (Math.abs(distances[i]) > EPS && Math.abs(distances[j]) > EPS && distances[i] * distances[j] < 0) {
      cuts.push(lerp(points[i], points[j], distances[i] / (distances[i] - distances[j])));
    }
  }
  return cuts.length === 2 && cuts[0].distanceToSquared(cuts[1]) > EPS * EPS ? cuts : null;
}

function gatherLoops(segments) {
  const edges = new Map(), nodes = new Map();
  for (const [a, b] of segments) {
    const ka = key2(a), kb = key2(b);
    const key = [ka, kb].sort().join('|');
    if (ka === kb || edges.has(key)) continue;
    const edge = {key, ends: [ka, kb]};
    edges.set(key, edge);
    for (const [end, point] of [[ka, a], [kb, b]]) {
      if (!nodes.has(end)) nodes.set(end, {point, edges: []});
      nodes.get(end).edges.push(edge);
    }
  }
  const loops = [], open = [];
  const terminals = [...nodes].filter(([, node]) => node.edges.length === 1);
  let terminalIndex = 0;
  while (edges.size) {
    while (terminalIndex < terminals.length && !edges.has(terminals[terminalIndex][1].edges[0].key)) terminalIndex++;
    const terminal = terminals[terminalIndex];
    const edge = terminal ? terminal[1].edges[0] : edges.values().next().value;
    const start = terminal?.[0] ?? edge.ends[0];
    const end = edge.ends.find(key => key !== start);
    let current = end;
    edges.delete(edge.key);
    const chain = [nodes.get(start).point];
    while (current !== start) {
      const node = nodes.get(current);
      chain.push(node.point);
      const next = node.edges.find(candidate => edges.has(candidate.key));
      if (!next) break;
      edges.delete(next.key);
      current = next.ends.find(key => key !== current);
    }
    if (current === start && chain.length >= 3) loops.push(chain);
    else if (chain.length >= 2) open.push(chain);
  }
  return {loops, open};
}

function contains(loop, [px, py]) {
  let odd = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [x, y] = loop[i], [u, v] = loop[j];
    if ((y > py) !== (v > py) && px < (u - x) * (py - y) / (v - y) + x) odd = !odd;
  }
  return odd;
}

function capTriangles(loops) {
  const sorted = loops.map(loop => ({loop, area: Math.abs(THREE.ShapeUtils.area(loop.map(p => new THREE.Vector2(...p)))), parent: null, level: 0})).filter(entry => entry.area > EPS).sort((a, b) => b.area - a.area);
  sorted.forEach((entry, i) => {
    entry.parent = sorted.slice(0, i).reverse().find(parent => contains(parent.loop, entry.loop[0]));
    if (entry.parent) entry.level = entry.parent.level + 1;
  });
  return sorted.filter(entry => entry.level % 2 === 0).flatMap(entry => {
    const holes = sorted.filter(candidate => candidate.parent === entry).map(candidate => candidate.loop);
    const all = [entry.loop, ...holes].flat(1);
    const toVectors = loop => loop.map(p => new THREE.Vector2(...p));
    return THREE.ShapeUtils.triangulateShape(toVectors(entry.loop), holes.map(toVectors)).map(tri => tri.map(i => all[i]));
  });
}

export function contourAt(mesh, frame, depth) {
  const segments = [], faces = [];
  for (const face of mesh.triangles) {
    const segment = trianglePlane(face.points, frame.n, depth);
    if (!segment) continue;
    segments.push(segment);
    faces.push(face);
  }
  const {loops, open} = gatherLoops(segments.map(segment => segment.map(point => projectPoint(frame, point).slice(0, 2))));
  const caps = capTriangles(loops);
  const area = caps.reduce((sum, p) => sum + Math.abs(THREE.ShapeUtils.area(p.map(q => new THREE.Vector2(...q)))), 0);
  return {loops, open, caps, area, segments, faces, frame, depth};
}

function clipPolygon(points, normal, offset) {
  const output = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const da = dot(normal, a) - offset, db = dot(normal, b) - offset;
    if (da <= EPS) output.push(a);
    if ((da < -EPS && db > EPS) || (da > EPS && db < -EPS)) output.push(lerp(a, b, da / (da - db)));
  }
  return output;
}

function appendFace(output, points, expected) {
  for (let i = 1; i < points.length - 1; i++) {
    const triangle = [points[0], points[i], points[i + 1]];
    const normal = triangle[1].clone().sub(triangle[0]).cross(triangle[2].clone().sub(triangle[0]));
    if (normal.lengthSq() < EPS * EPS) continue;
    if (expected && dot(normal, expected) < 0) triangle.reverse();
    output.push(...triangle.flatMap(p => p.toArray()));
  }
}

export function sectionAt(mesh, frame, ratio, mode = 'full', secondRatio = .65, splitRatio = .5) {
  const {min, max} = bounds(mesh.triangles.flatMap(face => face.points.map(p => projectPoint(frame, p))));
  const offset = t => min[2] + t * (max[2] - min[2]);
  const split = min[0] + splitRatio * (max[0] - min[0]);
  const depth = offset(ratio), second = offset(secondRatio);
  const negativeU = frame.u.clone().negate();
  const plans = mode === 'full' ? [{depth}] : [
    {depth: mode === 'half' ? null : depth, half: 'left', normal: frame.u, offset: split},
    {depth: mode === 'half' ? depth : second, half: 'right', normal: negativeU, offset: -split}
  ];
  const positions = [], caps = [], capFaces = [];
  for (const plan of plans) {
    for (const {points} of mesh.triangles) {
      const half = plan.half ? clipPolygon(points, plan.normal, plan.offset) : points;
      appendFace(positions, plan.depth === null ? half : clipPolygon(half, frame.n, plan.depth));
    }
    if (plan.depth === null) continue;
    const contour = contourAt(mesh, frame, plan.depth);
    caps.push({...contour, half: plan.half});
    for (const triangle of contour.caps) {
      const points = triangle.map(p => unproject(frame, [...p, plan.depth]));
      const portion = plan.half ? clipPolygon(points, plan.normal, plan.offset) : points;
      appendFace(positions, portion, frame.n);
      for (let i = 1; i < portion.length - 1; i++) capFaces.push({points: [portion[0], portion[i], portion[i + 1]]});
    }
  }
  if (mode !== 'full') {
    const limits = plans.map(plan => plan.depth ?? max[2]);
    if (Math.abs(limits[0] - limits[1]) > EPS) {
      const side = limits[0] > limits[1] ? frame.u : negativeU;
      const sideFrame = {u: frame.n, v: frame.v, n: frame.u};
      const contour = contourAt(mesh, sideFrame, split);
      for (const triangle of contour.caps) {
        const points = triangle.map(p => unproject(sideFrame, [...p, split]));
        const portion = clipPolygon(clipPolygon(points, frame.n, Math.max(...limits)), frame.n.clone().negate(), -Math.min(...limits));
        appendFace(positions, portion, side);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return {model: {geometry, name: '剖切结果'}, caps, capFaces, frame, extent: {min, max}, split, mode};
}

export function tiltedFrame(direction, degrees, azimuth = 0) {
  const frame = viewFrame(DIRECTIONS[direction].normal);
  const angle = degrees * Math.PI / 180;
  const around = azimuth * Math.PI / 180;
  const tiltVector = frame.v.clone().negate().multiplyScalar(Math.cos(around)).addScaledVector(frame.u, Math.sin(around));
  const n = frame.n.clone().multiplyScalar(Math.cos(angle)).addScaledVector(tiltVector, Math.sin(angle));
  return viewFrame(n.toArray(), frame.v.clone().negate().toArray());
}

export function fractionDepth(mesh, frame, ratio) {
  const values = projectionBounds(mesh, frame);
  return values.min[2] + ratio * (values.max[2] - values.min[2]);
}

export function projectionBounds(mesh, frame) {
  return bounds(mesh.triangles.flatMap(face => face.points.map(p => projectPoint(frame, p))));
}

function insideMesh(mesh, point) {
  const ray = new THREE.Ray(point, vec([.872, .319, .373]).normalize());
  const scratch = new THREE.Vector3(), distances = [];
  for (const {points} of mesh.triangles) {
    const hit = ray.intersectTriangle(...points, false, scratch);
    if (hit) distances.push(point.distanceToSquared(hit));
  }
  distances.sort((a, b) => a - b);
  const unique = distances.filter((dist, i) => dist > 1e-12 && (!i || dist - distances[i - 1] > 1e-8));
  return unique.length % 2 !== 0;
}

function holeRings(mesh) {
  const junctions = new Map(), visited = new Set(), holes = [];
  for (const [a, b] of mesh.edges) {
    for (const [point, other] of [[a, b], [b, a]]) {
      const key = key3(point);
      if (!junctions.has(key)) junctions.set(key, {point, links: new Set()});
      junctions.get(key).links.add(key3(other));
    }
  }
  for (const [start, node] of junctions) {
    if (visited.has(start) || node.links.size !== 2) continue;
    const points = [];
    let current = start, previous = null;
    while (!visited.has(current) && junctions.get(current)?.links.size === 2) {
      const entry = junctions.get(current);
      points.push(entry.point);
      visited.add(current);
      const next = [...entry.links].find(key => key !== previous);
      previous = current;
      current = next;
    }
    if (current !== start || points.length < 10) continue;
    const a = points[0], b = points[Math.floor(points.length / 3)], c = points[Math.floor(points.length * 2 / 3)];
    const x = b.clone().sub(a), y = c.clone().sub(a), normal = x.clone().cross(y);
    if (normal.lengthSq() < EPS) continue;
    const center = y.clone().cross(normal).multiplyScalar(x.lengthSq())
      .add(normal.clone().cross(x).multiplyScalar(y.lengthSq())).multiplyScalar(.5 / normal.lengthSq()).add(a);
    const radius = center.distanceTo(a);
    const axis = normal.normalize();
    const tolerance = Math.max(1e-5, radius * .007);
    if (points.some(point => Math.abs(axis.dot(point.clone().sub(center))) > tolerance || Math.abs(point.distanceTo(center) - radius) > tolerance)) continue;
    if ([-1, 1].some(sign => insideMesh(mesh, center.clone().addScaledVector(axis, sign * Math.max(.001, radius * .02))))) continue;
    holes.push({center, axis});
    if (holes.length >= 16) break;
  }
  return holes;
}

function resemblesSymmetry(mesh, normal, coordinate, span) {
  const tolerance = Math.max(2e-5, span * .002);
  const scratch = new THREE.Vector3(), triangle = new THREE.Triangle();
  const minimum = tolerance * tolerance;
  const stride = Math.max(1, Math.floor(mesh.triangles.length / 80));
  for (let i = 0; i < mesh.triangles.length; i += stride) {
    const {points} = mesh.triangles[i];
    const center = points[0].clone().add(points[1]).add(points[2]).multiplyScalar(1 / 3);
    center.addScaledVector(normal, 2 * (coordinate - normal.dot(center)));
    const found = mesh.triangles.some(face => {
      if (Math.abs(face.normal.dot(center) - face.normal.dot(face.points[0])) > tolerance) return false;
      triangle.set(...face.points).closestPointToPoint(center, scratch);
      return scratch.distanceToSquared(center) < minimum;
    });
    if (!found) return false;
  }
  return true;
}

export function sectionSnapPoints(mesh, frame, extent = projectionBounds(mesh, frame)) {
  const min = extent.min[2], max = extent.max[2], span = max - min;
  const mid = (min + max) / 2;
  const symmetric = resemblesSymmetry(mesh, frame.n, mid, span);
  mesh.detectedHoleRings ??= holeRings(mesh);
  const analyticCenters = mesh.analytic?.type === 'tube' ? [mesh.analytic.size.map(size => size / 2)] : [];
  const knownCenters = [...mesh.holeCenters, ...mesh.axes.filter(axis => axis.kind === 'hole').map(axis => axis.point), ...analyticCenters]
    .filter(p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite)).map(p => vec(p));
  const observedCenters = mesh.detectedHoleRings.flatMap(({center, axis}) => {
    if (Math.abs(axis.dot(frame.n)) < .8) return [center];
    const other = mesh.detectedHoleRings.find(ring => ring.center !== center && Math.abs(ring.axis.dot(axis)) > .99 &&
      ring.center.clone().sub(center).cross(axis).lengthSq() < 1e-5);
    return other ? [center.clone().lerp(other.center, .5)] : [];
  });
  const holeDepths = [...knownCenters, ...observedCenters].map(p => frame.n.dot(p));
  const distinct = holeDepths.filter((depth, index) => depth > min + 1e-5 && depth < max - 1e-5 &&
    holeDepths.findIndex(value => Math.abs(value - depth) < 1e-5) === index).sort((a, b) => b - a);
  return [{depth: mid, label: symmetric ? '对称面' : '包围尺寸中点'},
    ...distinct.map((depth, i) => ({depth, label: `孔中心 ${i + 1}`}))];
}

export function analyticCutBounds(analytic, n) {
  if (!analytic?.size?.every(Number.isFinite)) return null;
  const [width, length, height] = analytic.size;
  const baseCenter = vec([width / 2, length / 2, 0]);
  const radius = vec([n.x * width / 2, n.y * length / 2, 0]).length();
  const ends = [];
  if (['sphere', 'ellipsoid'].includes(analytic.type)) {
    const center = baseCenter.clone().add(vec([0, 0, height / 2]));
    const rms = vec([n.x * width / 2, n.y * length / 2, n.z * height / 2]).length();
    if (rms < EPS) return null;
    const offset = vec([n.x * width * width / 4, n.y * length * length / 4, n.z * height * height / 4]).divideScalar(rms);
    ends.push(center.clone().sub(offset), center.clone().add(offset));
  } else if (['cylinder', 'elliptic-cylinder', 'tube', 'cone', 'frustum'].includes(analytic.type)) {
    const rad = radius > EPS ? vec([n.x * width * width / 4, n.y * length * length / 4, 0]).divideScalar(radius) : vec([0, 0, 0]);
    const ratio = analytic.type === 'cone' ? 0 : analytic.type === 'frustum' ? analytic.topRatio ?? .5 : 1;
    const top = baseCenter.clone().add(vec([0, 0, height]));
    ends.push(baseCenter.clone().sub(rad), baseCenter.clone().add(rad), top.clone().addScaledVector(rad, -ratio), top.clone().addScaledVector(rad, ratio));
  }
  return ends.length ? ends.sort((a, b) => n.dot(a) - n.dot(b)) : null;
}

export function contourMilestones(mesh, frame) {
  const extent = projectionBounds(mesh, frame);
  const low = extent.min[2], high = extent.max[2], n = frame.n;
  const analytic = analyticCutBounds(mesh.analytic, n);
  const endpoints = analytic ?? [null, null];
  const minimum = endpoints[0] ? n.dot(endpoints[0]) : low;
  const maximum = endpoints.at(-1) ? n.dot(endpoints.at(-1)) : high;
  const span = Math.max(EPS, maximum - minimum);
  const tolerance = span * .001;
  const milestones = [{depth: minimum, point: endpoints[0], label: '首次接触形体'}, {depth: maximum, point: endpoints.at(-1), label: '离开前最后接触'}];
  const add = (depth, label, point = null) => {
    if (milestones.every(item => Math.abs(item.depth - depth) > tolerance)) milestones.push({depth, point, label});
  };
  for (const point of endpoints.slice(1, -1).filter(Boolean)) add(n.dot(point), '接触端面边缘', point);
  if (!analytic) {
    const divisions = new Set();
    for (const edge of mesh.edges) for (const p of edge) divisions.add(Math.round(n.dot(p) / tolerance) * tolerance);
    const middle = [...divisions].filter(value => value > minimum + tolerance && value < maximum - tolerance).sort((a, b) => a - b);
    const stride = Math.max(1, Math.ceil(middle.length / 48));
    for (let i = 0; i < middle.length; i += stride) {
      const depth = middle[i];
      const before = contourAt(mesh, frame, depth - tolerance * 1.5).loops.length;
      const after = contourAt(mesh, frame, depth + tolerance * 1.5).loops.length;
      if (before !== after) add(depth, `闭合截线由 ${before} 条变为 ${after} 条`);
    }
  }
  return {min: minimum, max: maximum, milestones: milestones.sort((a, b) => a.depth - b.depth)};
}
