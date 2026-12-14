import {KEYS, VIEW_AXES, contourRegions, distanceToSegment, entityPoints, entitySignature, layoutGrid, pointInPolygon, rasterizeView, segmentsOf, sharedAxisConflicts, viewSize} from './completion-core.js?v=20261130-learning-v22';

const AXES = ['x', 'y', 'z'];
const CORNERS = [
  [1, 1, 1], [-1, -1, 1], [-1, 1, 1], [1, -1, 1],
  [-1, -1, -1], [1, 1, -1], [-1, 1, -1], [1, -1, -1],
];
const NEIGHBORS = [
  [-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1],
];
const ALIGNMENTS = [
  {axis: 'x', a: 'front', b: 'top', label: '长对正'},
  {axis: 'z', a: 'front', b: 'left', label: '高平齐'},
  {axis: 'y', a: 'top', b: 'left', label: '宽相等'},
];
const DIRECTIONS = {
  front: {x: ['左', '右'], z: ['上', '下']},
  top: {x: ['左', '右'], y: ['下', '上']},
  left: {y: ['右', '左'], z: ['上', '下']},
};

const cellIndex = (x, y, z, grid) => (z * grid.y + y) * grid.x + x;
const rayIndex = (key, x, y, z, grid) => {
  if (key === 'front') return z * grid.x + x;
  if (key === 'top') return y * grid.x + x;
  return z * grid.y + y;
};

function countRays(bits, grid, masks) {
  const counts = Object.fromEntries(KEYS.map(key => [key, new Uint16Array(masks[key].bits.length)]));
  for (let z = 0; z < grid.z; z++) for (let y = 0; y < grid.y; y++) for (let x = 0; x < grid.x; x++) {
    if (bits[cellIndex(x, y, z, grid)]) {
      for (const key of KEYS) counts[key][rayIndex(key, x, y, z, grid)]++;
    }
  }
  return counts;
}

function checkRays(masks, counts) {
  return KEYS.map(key => {
    const {w, h, bits} = masks[key];
    const lost = new Uint8Array(bits.length);
    let required = 0;
    let missed = 0;
    let extra = 0;
    for (let i = 0; i < bits.length; i++) {
      required += bits[i];
      if (bits[i] && counts[key][i] === 0) {
        missed++;
        lost[i] = 1;
      }
      if (!bits[i] && counts[key][i]) extra++;
    }
    return {key, required, missed, extra, lost: {w, h, bits: lost}};
  });
}

function countComponents(bits, grid) {
  const visited = new Uint8Array(bits.length);
  let groups = 0;
  for (let i = 0; i < bits.length; i++) {
    if (!bits[i] || visited[i]) continue;
    groups++;
    const stack = [i];
    visited[i] = 1;
    while (stack.length) {
      const index = stack.pop();
      const point = [index % grid.x, Math.floor(index / grid.x) % grid.y, Math.floor(index / (grid.x * grid.y))];
      for (const offset of NEIGHBORS) {
        const p = point.map((v, axis) => v + offset[axis]);
        if (!p.every((v, axis) => v >= 0 && v < grid[AXES[axis]])) continue;
        const next = cellIndex(...p, grid);
        if (!bits[next] || visited[next]) continue;
        visited[next] = 1;
        stack.push(next);
      }
    }
  }
  return groups;
}

function cornerVariant(bits, grid, bounds, counts, signs, fraction) {
  const ranges = signs.map((sign, i) => {
    const [lo, hi] = bounds[i];
    const span = Math.max(1, Math.floor((hi - lo + 1) * fraction));
    return sign < 0 ? [lo, lo + span - 1] : [hi - span + 1, hi];
  });
  const deltas = Object.fromEntries(KEYS.map(key => [key, new Uint16Array(counts[key].length)]));
  const removed = [];
  for (let z = ranges[2][0]; z <= ranges[2][1]; z++) for (let y = ranges[1][0]; y <= ranges[1][1]; y++) for (let x = ranges[0][0]; x <= ranges[0][1]; x++) {
    const index = cellIndex(x, y, z, grid);
    if (!bits[index]) continue;
    removed.push(index);
    for (const key of KEYS) {
      const ray = rayIndex(key, x, y, z, grid);
      deltas[key][ray]++;
      if (deltas[key][ray] >= counts[key][ray]) return null;
    }
  }
  if (!removed.length) return null;
  const result = bits.slice();
  for (const index of removed) result[index] = 0;
  return {bits: result, removed};
}

export function reconstructionHole(raw, size){
  if(!raw||!KEYS.includes(raw.view)||!['through','blind'].includes(raw.kind)||!['near','far'].includes(raw.side))return null;
  const [u,v]=VIEW_AXES[raw.view],axis=AXES.find(key=>key!==u&&key!==v);
  if(![raw.u,raw.v,raw.diameter].every(Number.isFinite)||raw.u<0||raw.u>size[u]||raw.v<0||raw.v>size[v]||
     raw.diameter<=0||raw.diameter>Math.min(size[u],size[v])||
     raw.kind==='blind'&&(!Number.isFinite(raw.depth)||raw.depth<=0||raw.depth>=size[axis]))return null;
  return {view:raw.view,kind:raw.kind,side:raw.side,u:raw.u,v:raw.v,diameter:raw.diameter,depth:raw.kind==='blind'?raw.depth:null};
}

function holeOutline(doc,hole,step){
  const view=doc.views[hole.view], center=[hole.u,hole.v];
  const loops=contourRegions(view);
  const circles=view.entities.filter(entity=>entity.type==='circle'&&entity.style==='solid'&&entity.role==='hole')
    .map(({points:[[u,v],[x,y]]})=>({u,v,diameter:2*Math.hypot(x-u,y-v)}));
  const tolerance=Math.max(...Object.values(doc.size))*1e-5;
  const offset=circle=>Math.hypot(circle.u-hole.u,circle.v-hole.v);
  const matched=circles.some(circle=>offset(circle)<=tolerance&&Math.abs(circle.diameter-hole.diameter)<=tolerance);
  const overlaps=circles.filter(circle=>offset(circle)<(circle.diameter+hole.diameter)/2-tolerance);
  const closest=[...circles].sort((a,b)=>offset(a)-offset(b))[0];
  if (hole.kind==='blind') return matched||overlaps.length ? {blindMarkedThrough:true} : {};
  const outlined=loops.filter(region=>region.role==='outline');
  if (outlined.length&&!outlined.some(region=>pointInPolygon(center,region.points))) return {openingUnconfirmed:true};
  if (matched) return {openingConfirmed:true};
  if (overlaps.length) return {outlineMismatch:closest};
  const matchingPolygon=loops.some(({role,points})=>role==='hole'&&pointInPolygon(center,points)&&points.every(([u,v])=>
    Math.abs(Math.hypot(u-hole.u,v-hole.v)-hole.diameter/2)<=step*.35));
  if (matchingPolygon) return {openingConfirmed:true};
  return closest ? {outlineMismatch:closest} : {};
}

function removeHoleCells(bits,grid,doc,hole){
  if(!hole)return null;
  const {size}=doc;
  const [u,v]=VIEW_AXES[hole.view],axis=AXES.find(key=>key!==u&&key!==v),near=hole.side==='near';
  const steps=Object.fromEntries(AXES.map(key=>[key,size[key]/grid[key]]));
  const cell=(col,row,i)=>{
    const coords={[u]:col,[v]:row,[axis]:near?i:grid[axis]-1-i};
    return cellIndex(coords.x,coords.y,coords.z,grid);
  };
  const radius=hole.diameter/2;
  const inside=(col,row)=>Math.hypot((col+.5)*steps[u]-hole.u,(row+.5)*steps[v]-hole.v)<=radius;
  const cut={removed:0};
  const minDiameter=Math.max(steps[u],steps[v]);
  const blind=hole.kind==='blind';
  const evidence=holeOutline(doc,hole,minDiameter);
  if (evidence.openingUnconfirmed||evidence.blindMarkedThrough||evidence.outlineMismatch) return {...cut,...evidence};
  if (hole.diameter<minDiameter||blind&&hole.depth<steps[axis]) return {...cut,tooFine:true};
  let scanned=0, emptyRays=0, available=Infinity, bottomUnconfirmed=false;
  const depthCells=blind?Math.floor(hole.depth/steps[axis]+.5+1e-9):grid[axis];
  const removed=[];
  const channel=[], rim=new Set(), bottom=[];
  for(let col=0;col<grid[u];col++)for(let row=0;row<grid[v];row++){
    if(!inside(col,row))continue;
    scanned++;
    const address=i=>cell(col,row,i);
    let start=0;
    if (blind) {
      while (start<grid[axis]&&!bits[address(start)]) start++;
      if (start===grid[axis]) { emptyRays++; continue; }
      let end=start+1;
      while (end<grid[axis]&&bits[address(end)]) end++;
      available=Math.min(available,(end-start)*steps[axis]);
      if (start+depthCells>=end) { bottomUnconfirmed=true; continue; }
      for (let i=start+depthCells;i<end;i++) bottom.push(address(i));
    }
    const stop=start+depthCells;
    for (let i=start;i<stop;i++) {
      const index=address(i);
      channel.push(index);
      if (bits[index]) removed.push(index);
    }
    // Adjacent occupied cells preserve the round opening and wall in the sampled solid.
    for (const [x,y] of [[col-1,row],[col+1,row],[col,row-1],[col,row+1]]) {
      if (x<0||x>=grid[u]||y<0||y>=grid[v]||inside(x,y)) continue;
      for (let i=start;i<stop;i++) {
        const index=cell(x,y,i);
        if (bits[index]) rim.add(index);
      }
    }
  }
  if (!scanned) return {...cut,tooFine:true};
  if (blind&&emptyRays) return {...cut,openingUnconfirmed:true};
  if (bottomUnconfirmed) return {...cut,bottomUnconfirmed:true,available};
  if (!rim.size||(!removed.length&&!evidence.openingConfirmed)) return {...cut,openingUnconfirmed:true};
  for (const cell of removed) bits[cell]=0;
  return {...cut,...evidence,removed:removed.length,witness:{hole,channel,rim:[...rim],bottom}};
}

function checkCandidateHole(bits,witness) {
  if (!witness) return null;
  const {hole:{view,side,kind,diameter,depth},channel,rim,bottom}=witness;
  return {view,side,kind,diameter,depth,channel:channel.every(i=>!bits[i]),rim:rim.every(i=>bits[i]===1),
    bottom:kind==='blind'?bottom.every(i=>bits[i]===1):null};
}

// Each retained candidate reproduces all occupied input rays and preserves any confirmed hole.
export function reconstructThreeViews(doc, precision = 20, generate = true, rawHole = null) {
  const grid = layoutGrid(doc, Math.min(32, Math.max(4, Math.round(precision) || 20)));
  const masks = Object.fromEntries(KEYS.map(key => {
    const [u, v] = VIEW_AXES[key];
    return [key, rasterizeView(doc, key, grid[u], grid[v], false)];
  }));
  const missing = KEYS.filter(key => !masks[key].ready || !masks[key].bits.some(Boolean));
  if (missing.length) return {missing, checks: [], candidates: [], compatible: false};
  const bits = new Uint8Array(grid.x * grid.y * grid.z);
  const bounds = AXES.map(axis => [grid[axis], -1]);
  let volume = 0;
  for (let z = 0; z < grid.z; z++) for (let y = 0; y < grid.y; y++) for (let x = 0; x < grid.x; x++) {
    if (!KEYS.every(key => masks[key].bits[rayIndex(key, x, y, z, grid)])) continue;
    bits[cellIndex(x, y, z, grid)] = 1;
    volume++;
    [x, y, z].forEach((v, axis) => {
      bounds[axis][0] = Math.min(bounds[axis][0], v);
      bounds[axis][1] = Math.max(bounds[axis][1], v);
    });
  }
  const hole=reconstructionHole(rawHole,doc.size);
  const applied=removeHoleCells(bits,grid,doc,hole);
  const {witness,...cutReport}=applied||{};
  const cut=applied?cutReport:null;
  if(cut)volume-=cut.removed;
  const counts = countRays(bits, grid, masks);
  const checks = checkRays(masks, counts);
  const conflicts = sharedAxisConflicts(doc, false);
  const holeConflict=cut&&(cut.tooFine||cut.bottomUnconfirmed||cut.openingUnconfirmed||cut.outlineMismatch||cut.blindMarkedThrough);
  const compatible = !holeConflict&&!conflicts.length&&checks.every(check => !check.missed && !check.extra);
  const candidates = [];
  let rejectedForHole=0;
  if (generate && compatible) {
    const components = countComponents(bits, grid);
    candidates.push({name:hole?'按已知孔条件生成':'完整包络', bits, grid, volume, components,holeCheck:checkCandidateHole(bits,witness)});
    const signatures = new Set();
    for (const signs of CORNERS) {
      for (const fraction of [.35, .22, .12]) {
        const variant = cornerVariant(bits, grid, bounds, counts, signs, fraction);
        if (!variant) continue;
        const signature = variant.removed.join(',');
        if (signatures.has(signature) || countComponents(variant.bits, grid) !== components) continue;
        signatures.add(signature);
        const holeCheck=checkCandidateHole(variant.bits,witness);
        if (holeCheck&&(!holeCheck.channel||!holeCheck.rim||holeCheck.bottom===false)) {
          rejectedForHole++;
          continue;
        }
        candidates.push({
          name: '局部缺角方案 ' + (candidates.length),
          bits: variant.bits,
          grid,
          volume: volume - variant.removed.length,
          components,
          holeCheck,
        });
        break;
      }
      if (candidates.length === 3) break;
    }
  }
  return {missing, checks, candidates, compatible, conflicts,cut,rejectedForHole};
}

export const RECONSTRUCTION_DRAFT_LIMIT = 4;
export const LINE_EVIDENCE_LIMIT = 48;

function hashParts(parts) {
  let hash = 2166136261;
  for (const part of parts) {
    for (const character of part) hash = Math.imul(hash ^ character.codePointAt(0),16777619);
    hash = Math.imul(hash ^ 0xff,16777619);
  }
  return (hash>>>0).toString(16).padStart(8,'0');
}

export function reconstructionSourceKey(doc,hole=null) {
  const sources = KEYS.map(key=>{
    const view = doc.views[key];
    const im = view.image?.useMask ? view.image : null;
    return JSON.stringify([entitySignature(view.entities),view.modelContour,
      im && [im.u,im.v,im.w,im.h,im.mask]]);
  });
  return hashParts(hole?[JSON.stringify(doc.size),...sources,JSON.stringify(hole)]:[JSON.stringify(doc.size),...sources]);
}

export function reconstructionDraftKey(state) {
  if (!state.baseVoxels) return '';
  return hashParts([JSON.stringify(state.size),JSON.stringify(state.baseVoxels.grid),state.baseVoxels.bits.join('')]);
}

export function restoreReconstructionDrafts(input,validateProject) {
  if (!Array.isArray(input)) return [];
  const drafts = new Map();
  for (const item of input.slice(0,RECONSTRUCTION_DRAFT_LIMIT)) {
    try {
      if (!item || typeof item.source !== 'string' || !/^[0-9a-f]{8}$/.test(item.source)) continue;
      const state = validateProject(item.state);
      const key = reconstructionDraftKey(state);
      if (key && state.operations.length && !drafts.has(key)) drafts.set(key,{key,source:item.source,state});
    } catch { /* A damaged draft should not discard the other candidates or the drawing. */ }
  }
  return [...drafts.values()];
}

function lineProbes(entity) {
  const points = segmentsOf(entity);
  const segments = points.length>16 ? points.filter((_,i)=>i%Math.ceil(points.length/16)===0) : points;
  return segments.flatMap(({a,b})=>{
    const dx = b[0]-a[0], dy = b[1]-a[1], length = Math.hypot(dx,dy);
    if (length<1e-8) return [];
    const steps = Math.max(1,Math.floor(12/segments.length));
    return Array.from({length:steps},(_,i)=>{
      const t = (i+.5)/steps;
      return {point:[a[0]+dx*t,a[1]+dy*t],direction:[dx/length,dy/length]};
    });
  });
}

function projectionLineEvidence(entity,projections,tolerance) {
  if (entity.style==='center') return {status:'axis'};
  if (!projections) return {status:'pending'};
  const probes = lineProbes(entity);
  let matched = 0, wrong = 0;
  for (const {point,direction:[u,v]} of probes) {
    let sameStyle = false, differentStyle = false;
    for (const line of projections) {
      const dx = line.b[0]-line.a[0], dy = line.b[1]-line.a[1], length = Math.hypot(dx,dy);
      if (Math.abs(dx*u+dy*v)<length*.92 || distanceToSegment(point,line.a,line.b)>tolerance) continue;
      if (line.style===entity.style) { sameStyle = true; break; }
      differentStyle = true;
    }
    if (sameStyle) matched++;
    else if (differentStyle) wrong++;
  }
  const n = probes.length;
  const status = !n ? 'pending' : matched===n ? 'matched' : wrong===n ? 'style' : matched+wrong ? 'partial' : 'missing';
  return {status,matched,wrong,samples:n};
}

export function reconstructionLineEvidence(doc,modelViews,precision=20) {
  const tolerance = Math.max(...Object.values(doc.size))/precision*.3;
  const source = KEYS.flatMap(view=>doc.views[view].entities.flatMap((entity,index)=>{
    if (entity.type==='text' || !(entity.style==='center' || entity.style==='hidden' || (entity.style==='solid' && entity.role==='detail'))) return [];
    return [{view,index,entity}];
  }));
  const linework = modelViews && Object.fromEntries(KEYS.map(key=>[key,modelViews[key]?.flatMap(line=>segmentsOf(line).filter(({a,b})=>Math.hypot(b[0]-a[0],b[1]-a[1])>1e-8))]));
  const rows = source.slice(0,LINE_EVIDENCE_LIMIT).map(({entity,index,view})=>({
    key:`${view}-${index}`,view,style:entity.style,points:entityPoints(entity),
    ...projectionLineEvidence(entity,linework?.[view],tolerance),
  }));
  return {rows,total:source.length,tolerance};
}

export function correlatePoint(first, second = null, depth = null) {
  const axes = VIEW_AXES[first.view];
  const coordinates = {[axes[0]]: first.point[0], [axes[1]]: first.point[1]};
  const unknown = AXES.find(axis => !axes.includes(axis));
  let difference = null;
  if (second && second.view !== first.view) {
    const otherAxes = VIEW_AXES[second.view];
    const common = axes.find(axis => otherAxes.includes(axis));
    coordinates[unknown] = second.point[otherAxes.indexOf(unknown)];
    difference = {axis: common, value: second.point[otherAxes.indexOf(common)] - coordinates[common]};
  } else if (Number.isFinite(depth)) coordinates[unknown] = depth;
  const points = Object.fromEntries(KEYS.map(key => [key, VIEW_AXES[key].map(axis => coordinates[axis] ?? null)]));
  return {coordinates, unknown, difference, points};
}

export function alignmentAdjustment(view, axis, actualDelta) {
  const directions = DIRECTIONS[view]?.[axis];
  if (!directions || !Number.isFinite(actualDelta) || actualDelta === 0) return null;
  return {direction: directions[actualDelta < 0 ? 0 : 1], amount: Math.abs(actualDelta)};
}

export function alignmentRule(axis) {
  return ALIGNMENTS.find(rule => rule.axis === axis);
}

function outlinePoints(doc, key) {
  const view = doc.views[key];
  const points = [];
  for (const entity of view.entities) {
    if (entity.style === 'solid' && entity.role === 'outline' && entity.type !== 'text') {
      points.push(...entityPoints(entity));
    }
  }
  const modelContour = view.modelContour?.signature === entitySignature(view.entities) ? view.modelContour : null;
  const source = view.image?.useMask ? view.image : modelContour ? {
    mask: view.modelContour.mask, u: 0, v: 0, w: viewSize(doc, key)[0], h: viewSize(doc, key)[1],
  } : null;
  if (!source?.mask) return points;
  const {w, h, bits} = source.mask;
  const imageAxes = Boolean(view.image?.useMask);
  const directions = [imageAxes && key !== 'left' ? -1 : 1, imageAxes && key !== 'top' ? -1 : 1];
  const low = [w, h], high = [0, 0];
  const limits = [[], []];
  for (let i = 0; i < bits.length; i++) {
    if (!bits[i]) continue;
    const pixel = [i % w, Math.floor(i / w)];
    for (let axis = 0; axis < 2; axis++) {
      if (pixel[axis] < low[axis]) {
        low[axis] = pixel[axis];
        limits[axis][0] = pixel.map((p, coordinate) => p + (coordinate === axis ? 0 : .5));
      }
      if (pixel[axis] + 1 > high[axis]) {
        high[axis] = pixel[axis] + 1;
        limits[axis][1] = pixel.map((p, coordinate) => p + (coordinate === axis ? 1 : .5));
      }
    }
  }
  for (const [x,y] of limits.flat()) {
    const px = directions[0] > 0 ? x / w : 1 - x / w;
    const py = directions[1] > 0 ? y / h : 1 - y / h;
    points.push([source.u + px * source.w, source.v + py * source.h]);
  }
  return points;
}

function extrema(points, index) {
  let min = Infinity, max = -Infinity, minPoint, maxPoint;
  for (const point of points) {
    if (point[index] < min) { min = point[index]; minPoint = point; }
    if (point[index] > max) { max = point[index]; maxPoint = point; }
  }
  return [{value: min, point: minPoint}, {value: max, point: maxPoint}];
}

export function outlineAlignments(doc) {
  const tolerance = Math.max(...Object.values(doc.size)) * .012;
  const outlines = Object.fromEntries(KEYS.map(key => [key, outlinePoints(doc, key)]));
  return ALIGNMENTS.filter(({a, b}) => outlines[a].length && outlines[b].length).map(rule => {
    const ia = VIEW_AXES[rule.a].indexOf(rule.axis);
    const ib = VIEW_AXES[rule.b].indexOf(rule.axis);
    const base = extrema(outlines[rule.a], ia);
    const other = extrema(outlines[rule.b], ib);
    const edges = other.map(({value, point}, i) => {
      const delta = value - base[i].value;
      const expected = [...point];
      expected[ib] = base[i].value;
      return {
        boundary: i === 0 ? '最小坐标边' : '最大坐标边', actual: point, reference: base[i].point, expected, delta,
        adjustment: Math.abs(delta) >= tolerance ? alignmentAdjustment(rule.b, rule.axis, delta) : null,
      };
    });
    return {...rule, edges, ok: edges.every(edge => !edge.adjustment)};
  });
}

export function compareOccupancy(first, second, size) {
  const grid = first.grid;
  if (AXES.some(axis => grid[axis] !== second.grid[axis]) || first.bits.length !== second.bits.length) {
    throw new Error('两种候选需使用同一重建精度。');
  }
  const volume = grid.x * grid.y * grid.z;
  const onlyA = new Uint8Array(volume), onlyB = new Uint8Array(volume);
  const slices = AXES.map(axis => new Uint32Array(grid[axis]));
  let countA = 0, countB = 0;
  for (let i = 0; i < volume; i++) {
    const a = first.bits[i], b = second.bits[i];
    if (a === b) continue;
    if (a) { onlyA[i] = 1; countA++; }
    else { onlyB[i] = 1; countB++; }
    const xyz = [i % grid.x, Math.floor(i / grid.x) % grid.y, Math.floor(i / (grid.x * grid.y))];
    xyz.forEach((coordinate, axis) => slices[axis][coordinate]++);
  }
  let plane = null;
  for (const [i, axis] of AXES.entries()) {
    const inPlane = AXES.filter(entry => entry !== axis);
    const cellArea = inPlane.reduce((area, entry) => area * size[entry] / grid[entry], 1);
    for (let index = 0; index < grid[axis]; index++) {
      const area = slices[i][index] * cellArea;
      if (!area || (plane && area <= plane.area + 1e-9)) continue;
      plane = {axis, inPlane, index, position: (index + .5) * size[axis] / grid[axis], area};
    }
  }
  return {onlyA, onlyB, countA, countB, grid, plane};
}

export function candidateSection(candidate, plane) {
  const {grid, bits} = candidate;
  const [u, v] = plane.inPlane;
  const width = grid[u], height = grid[v], cells = new Uint8Array(width * height);
  for (let iy = 0; iy < height; iy++) for (let ix = 0; ix < width; ix++) {
    const p = {[plane.axis]: plane.index, [u]: ix, [v]: iy};
    cells[iy * width + ix] = bits[cellIndex(p.x, p.y, p.z, grid)];
  }
  return {width, height, cells};
}

export function normalizeCrop(start, end, width, height) {
  const clamp = (value, limit) => Math.max(0, Math.min(limit, Math.round(value)));
  const x = clamp(Math.min(start[0], end[0]), width);
  const y = clamp(Math.min(start[1], end[1]), height);
  const w = clamp(Math.max(start[0], end[0]), width) - x;
  const h = clamp(Math.max(start[1], end[1]), height) - y;
  return w >= 4 && h >= 4 ? {x, y, w, h} : null;
}

export function calibrateCrop(crop, points, length, view, origin) {
  if (!crop || points.length !== 2 || !KEYS.includes(view) || !Number.isFinite(length) || length <= 0) return null;
  const [[ax, ay], [bx, by]] = points;
  const pixels = Math.hypot(bx - ax, by - ay);
  if (pixels < 2 || !Number.isFinite(pixels)) return null;
  const scale = length / pixels;
  const w = crop.w * scale, h = crop.h * scale;
  if (w < .01 || h < .01 || w > 60 || h > 60) return null;
  const [x, y] = origin || [view === 'left' ? crop.x : crop.x + crop.w, view === 'top' ? crop.y : crop.y + crop.h];
  const u = (view === 'left' ? crop.x - x : x - crop.x - crop.w) * scale;
  const v = (view === 'top' ? crop.y - y : y - crop.y - crop.h) * scale;
  if (u < -30 || u > 30 || v < -30 || v > 30) return null;
  return {u, v, w, h, scale};
}
