import {entityPoints} from './completion-core.js?v=20261130-learning-v22';

const EPS = 1e-9;
const LABELS = {end: '端点', midpoint: '中点', intersection: '交点', center: '圆心'};
const PRIORITY = {intersection: 0, end: 1, center: 2, midpoint: 3};
const distanceSquared = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const difference = (a, b) => [a[0] - b[0], a[1] - b[1]];

function intersection(a, b, c, d) {
  const r = difference(b, a), s = difference(d, c), offset = difference(c, a);
  const divisor = cross(r, s);
  if (Math.abs(divisor) < EPS) return null;
  const t = cross(offset, s) / divisor, u = cross(offset, r) / divisor;
  if (t < -EPS || t > 1 + EPS || u < -EPS || u > 1 + EPS) return null;
  return [a[0] + t * r[0], a[1] + t * r[1]];
}

function closestSegmentDistance(point, segment) {
  const [x, y] = point;
  if (x < segment.minX || x > segment.maxX || y < segment.minY || y > segment.maxY) {
    const dx = Math.max(0, segment.minX - x, x - segment.maxX);
    const dy = Math.max(0, segment.minY - y, y - segment.maxY);
    if (dx * dx + dy * dy > segment.toleranceSquared) return Infinity;
  }
  const {a, b} = segment;
  const ab = difference(b, a);
  const t = Math.max(0, Math.min(1, ((x - a[0]) * ab[0] + (y - a[1]) * ab[1]) / (ab[0] * ab[0] + ab[1] * ab[1])));
  return distanceSquared(point, [a[0] + t * ab[0], a[1] + t * ab[1]]);
}

export function featureGeometry(entities) {
  const points = [], segments = [];
  for (const entity of entities) {
    if (entity.type === 'text') continue;
    const {type, id, points: source} = entity;
    const vertices = entityPoints(entity);
    const add = (point, kind) => { if (point?.every(Number.isFinite)) points.push({point, kind, id}); };
    const continuousCurve = ['arc', 'ellipse', 'circle'].includes(type);
    if (continuousCurve) {
      add(type === 'ellipse' ? mid(...source) : source[0], 'center');
      if (type === 'arc') {
        add(vertices[0], 'end');
        add(vertices.at(-1), 'end');
        add(vertices[Math.floor(vertices.length / 2)], 'midpoint');
      }
    } else if (type === 'freehand') {
      add(vertices[0], 'end');
      add(vertices.at(-1), 'end');
      if (vertices.length > 2) add(vertices[Math.floor(vertices.length / 2)], 'midpoint');
    } else {
      for (const point of vertices) add(point, 'end');
    }
    for (let i = 1; i < vertices.length; i++) {
      const a = vertices[i - 1], b = vertices[i];
      if (distanceSquared(a, b) < EPS) continue;
      const minX = Math.min(a[0], b[0]), minY = Math.min(a[1], b[1]);
      const maxX = Math.max(a[0], b[0]), maxY = Math.max(a[1], b[1]);
      segments.push({a, b, id, i, minX, minY, maxX, maxY});
      if (!continuousCurve && type !== 'freehand') add(mid(a, b), 'midpoint');
    }
  }
  return {points, segments};
}

export function nearestFeature(geometry, point, radius, excludedId = null) {
  if (!(radius > 0)) return null;
  const limit = radius * radius;
  let best = null, bestDistance = limit;
  function check(candidate) {
    const distance = distanceSquared(point, candidate.point);
    if (distance > limit) return;
    if (!best || distance < bestDistance - 1e-7 || (Math.abs(distance - bestDistance) <= 1e-7 && PRIORITY[candidate.kind] < PRIORITY[best.kind])) {
      best = candidate;
      bestDistance = distance;
    }
  }
  for (const entry of geometry.points) {
    if (entry.id !== excludedId) check(entry);
  }
  const nearby = [];
  for (const segment of geometry.segments) {
    if (segment.id === excludedId) continue;
    if (point[0] < segment.minX - radius || point[0] > segment.maxX + radius ||
        point[1] < segment.minY - radius || point[1] > segment.maxY + radius) continue;
    const distance = closestSegmentDistance(point, {...segment, toleranceSquared: limit});
    if (distance <= limit) nearby.push({segment, distance});
  }
  // A dense import may contain thousands of overlapping lines at one pixel.
  // Keep the closest lines to bound the work done by each pointer event.
  nearby.sort((a, b) => a.distance - b.distance);
  const spans = nearby.slice(0, 48).map(item => item.segment);
  for (let i = 0; i < spans.length; i++) for (let j = i + 1; j < spans.length; j++) {
    const a = spans[i], b = spans[j];
    if (a.id === b.id && Math.abs(a.i - b.i) <= 1) continue;
    const crossing = intersection(a.a, a.b, b.a, b.b);
    if (crossing) check({point: crossing, kind: 'intersection'});
  }
  return best ? {...best, label: LABELS[best.kind]} : null;
}
