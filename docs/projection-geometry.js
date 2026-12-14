const PARAMETER_EPS = 1e-9;
const BOUNDS_EPS = 1e-7;
const BUCKET_COUNT = 24;

const pointAt = (a,b,t) => a.map((value,i)=>value+t*(b[i]-value));

function union(intervals) {
  const result = [];
  for (const [from,to] of intervals.sort((a,b)=>a[0]-b[0])) {
    if (to-from<=PARAMETER_EPS) continue;
    const previous = result.at(-1);
    if (previous && from<=previous[1]+PARAMETER_EPS) previous[1] = Math.max(previous[1],to);
    else result.push([from,to]);
  }
  return result;
}

function complement(intervals) {
  const result = [];
  let previous = 0;
  for (const [from,to] of intervals) {
    if (from-previous>PARAMETER_EPS) result.push([previous,from]);
    previous = to;
  }
  if (1-previous>PARAMETER_EPS) result.push([previous,1]);
  return result;
}

function limit(range,from,to,minimum) {
  if (from>=minimum && to>=minimum) return true;
  if (from<minimum && to<minimum) return false;
  const crossing = (minimum-from)/(to-from);
  if (from<minimum) range[0] = Math.max(range[0],crossing);
  else range[1] = Math.min(range[1],crossing);
  return range[1]-range[0]>PARAMETER_EPS;
}

function projectedBuckets(min,max,size=BUCKET_COUNT) {
  const buckets = Array.from({length:size*size},()=>[]);
  const index = (value,axis)=>Math.max(0,Math.min(size-1,Math.floor((value-min[axis])/Math.max(BOUNDS_EPS,max[axis]-min[axis])*size)));
  const visit = (x0,y0,x1,y1,callback)=>{
    const hiX = index(x1+BOUNDS_EPS,0), hiY = index(y1+BOUNDS_EPS,1);
    for (let x=index(x0-BOUNDS_EPS,0);x<=hiX;x++) {
      for (let y=index(y0-BOUNDS_EPS,1);y<=hiY;y++) callback(buckets[y*size+x]);
    }
  };
  return {buckets,index,visit};
}

export function makeProjectedTriangleIndex(triangles,{min,max}) {
  const {buckets,index,visit} = projectedBuckets(min,max);
  for (const {points:[a,b,c],face} of triangles) {
    const dxA = a[0]-c[0], dyA = a[1]-c[1], dxB = b[0]-c[0], dyB = b[1]-c[1];
    const denominator = dyB*dxA-dxB*dyA;
    if (Math.abs(denominator)<1e-12) continue;
    const weights = ([x,y])=>{
      const vx = x-c[0], vy = y-c[1];
      const u = (dyB*vx-dxB*vy)/denominator;
      const v = (dxA*vy-dyA*vx)/denominator;
      return [u,v,1-u-v];
    };
    const depthAt = ([u,v])=>c[2]+u*(a[2]-c[2])+v*(b[2]-c[2]);
    const bounds = [Math.min(a[0],b[0],c[0]),Math.min(a[1],b[1],c[1]),Math.max(a[0],b[0],c[0]),Math.max(a[1],b[1],c[1])];
    const triangle = {weights,depthAt,bounds,face};
    visit(...bounds,cell=>cell.push(triangle));
  }

  function nearest(point) {
    let depth = -Infinity, face = null;
    for (const triangle of buckets[index(point[1],1)*BUCKET_COUNT+index(point[0],0)]) {
      const weights = triangle.weights(point);
      if (weights.some(value=>value<-PARAMETER_EPS)) continue;
      const candidate = triangle.depthAt(weights);
      if (candidate>depth) { depth = candidate; face = triangle.face; }
    }
    return {depth,face};
  }

  function visibilityIntervals(a,b,tolerance=BOUNDS_EPS) {
    const x0 = Math.min(a[0],b[0]), y0 = Math.min(a[1],b[1]);
    const x1 = Math.max(a[0],b[0]), y1 = Math.max(a[1],b[1]);
    const candidates = new Set();
    visit(x0,y0,x1,y1,cell=>{ for (const triangle of cell) candidates.add(triangle); });
    const hidden = [];
    for (const triangle of candidates) {
      const [left,bottom,right,top] = triangle.bounds;
      if (x0>right+BOUNDS_EPS || x1<left-BOUNDS_EPS || y0>top+BOUNDS_EPS || y1<bottom-BOUNDS_EPS) continue;
      const first = triangle.weights(a), last = triangle.weights(b), interval = [0,1];
      // Triangle inclusion and front-to-back depth difference are linear along the edge.
      if (!first.every((weight,i)=>limit(interval,weight,last[i],-PARAMETER_EPS))) continue;
      const near = triangle.depthAt(first)-a[2], far = triangle.depthAt(last)-b[2];
      if (Math.max(near,far)<=tolerance || !limit(interval,near,far,tolerance)) continue;
      if (interval[0]<=PARAMETER_EPS && 1-interval[1]<=PARAMETER_EPS) return [{from:0,to:1,visible:false}];
      hidden.push(interval);
    }
    const occluded = union(hidden);
    return [...occluded.map(([from,to])=>({from,to,visible:false})),
      ...complement(occluded).map(([from,to])=>({from,to,visible:true}))].sort((a,b)=>a.from-b.from);
  }

  return {nearest,visibilityIntervals};
}

const drawingCache = new WeakMap();
const lineBounds = ({a,b})=>[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])];

export function drawingLinework(lines) {
  if (!lines.length) return lines;
  if (drawingCache.has(lines)) return drawingCache.get(lines);
  const byInput = new Array(lines.length);
  const low = [Infinity,Infinity], high = [-Infinity,-Infinity];
  const ordered = lines.map((line,index)=>{
    const bounds = lineBounds(line);
    for (let axis=0;axis<2;axis++) {
      low[axis] = Math.min(low[axis],bounds[axis]);
      high[axis] = Math.max(high[axis],bounds[axis+2]);
    }
    return {line,index,bounds,length:Math.hypot(line.b[0]-line.a[0],line.b[1]-line.a[1])};
  });
  const {visit} = projectedBuckets(low,high,Math.min(BUCKET_COUNT,Math.ceil(Math.sqrt(lines.length)/2)));
  ordered.sort((a,b)=>Number(b.line.visible)-Number(a.line.visible)||b.length-a.length);
  // Finish visible lines first, keeping the longest line where same-style edges also overlap.
  for (const {line,index,bounds,length} of ordered) {
    if (length<=BOUNDS_EPS) continue;
    const {a,b} = line, dx = b[0]-a[0], dy = b[1]-a[1];
    const [x0,y0,x1,y1] = bounds;
    const candidates = new Set();
    visit(...bounds,cell=>{ for (const entry of cell) candidates.add(entry); });
    const overlap = [];
    const parameter = p=>((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(length*length);
    const distance = p=>Math.abs((p[0]-a[0])*dy-(p[1]-a[1])*dx)/length;
    for (const {line:{a:p,b:q},bounds:[left,bottom,right,top]} of candidates) {
      if (x0>right+BOUNDS_EPS || x1<left-BOUNDS_EPS || y0>top+BOUNDS_EPS || y1<bottom-BOUNDS_EPS) continue;
      if (distance(p)>BOUNDS_EPS || distance(q)>BOUNDS_EPS) continue;
      const u = parameter(p), v = parameter(q);
      overlap.push([Math.max(0,Math.min(u,v)),Math.min(1,Math.max(u,v))]);
    }
    const parts = [];
    for (const [start,end] of complement(union(overlap))) {
      if ((end-start)*length<=BOUNDS_EPS) continue;
      const whole = start===0&&end===1;
      const part = whole ? line : {...line,a:pointAt(a,b,start),b:pointAt(a,b,end)};
      const entry = {line:part,bounds:whole?bounds:lineBounds(part)};
      parts.push(part);
      visit(...entry.bounds,cell=>cell.push(entry));
    }
    byInput[index] = parts;
  }
  // Emit the surviving fragments in their original order so arc samples remain adjacent.
  const output = byInput.flat();
  drawingCache.set(lines,output);
  return output;
}
