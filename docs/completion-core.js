import {validateEditableSolid} from './voxel-base.js';
export const VIEW_NAMES={front:'主视图',top:'俯视图',left:'左视图'};
export const VIEW_AXES={front:['x','z'],top:['x','y'],left:['y','z']};
export const KEYS=['front','top','left'];
const TYPES=['line','polyline','polygon','rect','circle','ellipse','arc','freehand','text'];
const STYLES=['solid','hidden','center','construction'],ROLES=['outline','detail','hole'];
export const copy=x=>JSON.parse(JSON.stringify(x));
export function newCompletion(){return {type:'two-view-project',version:1,title:'我的两视图题目',target:'top',size:{x:6,y:6,z:6},views:Object.fromEntries(KEYS.map(k=>[k,{entities:[],image:null}])),solutions:[],records:[],reference:null,solid:null};}
export function knownViews(doc){return KEYS.filter(k=>k!==doc.target);}
export function viewSize(doc,key){return VIEW_AXES[key].map(a=>doc.size[a]);}
function finite(n,min=-60,max=60){return Number.isFinite(n)&&n>=min&&n<=max;}
export function sanitizeEntity(e){if(!e||!TYPES.includes(e.type)||!Array.isArray(e.points)||e.points.length>1000||!e.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>finite(n))))throw new Error('绘图元素格式无效。');const minimum=['line','rect','circle','ellipse'].includes(e.type)?2:e.type==='arc'?3:e.type==='text'?1:2;if(e.points.length<minimum)throw new Error('绘图元素缺少端点。');return {id:String(e.id||'e').slice(0,90),type:e.type,points:copy(e.points),style:STYLES.includes(e.style)?e.style:'solid',role:ROLES.includes(e.role)?e.role:'outline',clockwise:!!e.clockwise,text:String(e.text||'').slice(0,100)};}
function cleanMask(m){if(!m)return null;if(!Number.isInteger(m.w)||!Number.isInteger(m.h)||m.w<1||m.h<1||m.w>256||m.h>256||!Array.isArray(m.bits)||m.bits.length!==m.w*m.h||!m.bits.every(v=>v===0||v===1))throw new Error('图像轮廓格式无效。');return {w:m.w,h:m.h,bits:[...m.bits]};}
function cleanImage(im){if(!im)return null;if(typeof im.data!=='string'||im.data.length>5000000||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(im.data))throw new Error('题图须为 PNG、JPG 或 WebP。');if(!finite(im.u,-30,30)||!finite(im.v,-30,30)||!finite(im.w,.01,60)||!finite(im.h,.01,60))throw new Error('题图位置或比例无效。');return {data:im.data,u:im.u,v:im.v,w:im.w,h:im.h,opacity:finite(im.opacity,0,1)?im.opacity:.45,useMask:!!im.useMask,mask:cleanMask(im.mask)};}
export function validateCompletion(input){if(!input||input.type!=='two-view-project'||input.version!==1||!KEYS.includes(input.target)||!['x','y','z'].every(k=>finite(input.size?.[k],.5,30)))throw new Error('请选择有效的两视图工程，尺寸范围为 0.5–30。');const d=newCompletion();d.title=String(input.title||d.title).slice(0,80);d.target=input.target;d.size={...input.size};for(const k of KEYS){const v=input.views?.[k];if(!v||!Array.isArray(v.entities)||v.entities.length>3000)throw new Error('视图绘图过于复杂或格式无效。');d.views[k]={entities:v.entities.map(sanitizeEntity),image:cleanImage(v.image)};if(v.modelContour&&typeof v.modelContour.signature==='string'&&v.modelContour.signature.length<2000000)d.views[k].modelContour={signature:v.modelContour.signature,mask:cleanMask(v.modelContour.mask)};}
 if(Array.isArray(input.solutions))d.solutions=input.solutions.slice(0,30).filter(s=>KEYS.includes(s.target)&&Array.isArray(s.entities)&&s.entities.length<=3000).map(s=>({name:String(s.name||'补全方案').slice(0,60),target:s.target,entities:s.entities.map(sanitizeEntity),...(s.modelContour&&typeof s.modelContour.signature==='string'&&s.modelContour.signature.length<2000000?{modelContour:{signature:s.modelContour.signature,mask:cleanMask(s.modelContour.mask)}}:{})}));
 if(Array.isArray(input.records))d.records=input.records.slice(-50).filter(r=>typeof r.at==='string'&&typeof r.message==='string').map(r=>({at:r.at,message:r.message.slice(0,200)}));
 if(input.reference){const r=input.reference;if(!KEYS.every(k=>Array.isArray(r.views?.[k])&&r.views[k].length<=3000&&r.masks?.[k]))throw new Error('参考模型数据无效。');d.reference={name:String(r.name||'参考模型').slice(0,60),views:Object.fromEntries(KEYS.map(k=>[k,r.views[k].map(sanitizeEntity)])),masks:Object.fromEntries(KEYS.map(k=>[k,cleanMask(r.masks[k])]))};}
 d.solid=validateEditableSolid(input.solid);
 return d;
}
export function entityPoints(e,detail=96){const p=e.points;if(e.type==='text')return p;
 if(e.type==='rect'){const [[a,b],[c,d]]=p;return [[a,b],[c,b],[c,d],[a,d],[a,b]];}
 if(e.type==='circle'||e.type==='ellipse'){const circle=e.type==='circle',cx=circle?p[0][0]:(p[0][0]+p[1][0])/2,cy=circle?p[0][1]:(p[0][1]+p[1][1])/2,rx=circle?Math.hypot(p[1][0]-cx,p[1][1]-cy):Math.abs(p[1][0]-p[0][0])/2,ry=circle?rx:Math.abs(p[1][1]-p[0][1])/2;return Array.from({length:detail+1},(_,i)=>[cx+rx*Math.cos(i/detail*Math.PI*2),cy+ry*Math.sin(i/detail*Math.PI*2)]);}
 if(e.type==='arc'){const [c,a,b]=p,r=Math.hypot(a[0]-c[0],a[1]-c[1]),start=Math.atan2(a[1]-c[1],a[0]-c[0]),end=Math.atan2(b[1]-c[1],b[0]-c[0]);let span=((end-start)%(2*Math.PI)+2*Math.PI)%(2*Math.PI);if(e.clockwise)span=span-2*Math.PI;else if(span<1e-9)span=2*Math.PI;return Array.from({length:detail+1},(_,i)=>[c[0]+r*Math.cos(start+span*i/detail),c[1]+r*Math.sin(start+span*i/detail)]);}
 return e.type==='polygon'?[...p,p[0]]:p;
}
export function segmentsOf(e){if(e.type==='text')return [];const p=entityPoints(e);return p.slice(1).map((b,i)=>({a:p[i],b,style:e.style,role:e.role}));}
export function distanceToSegment(p,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],dd=dx*dx+dy*dy;if(!dd)return Math.hypot(p[0]-a[0],p[1]-a[1]);const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/dd));return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dy*t);}
export function entityDistance(p,e){if(e.type==='text')return Math.hypot(p[0]-e.points[0][0],p[1]-e.points[0][1]);return Math.min(...segmentsOf(e).map(l=>distanceToSegment(p,l.a,l.b)));}
export function moveEntity(e,du,dv){return {...e,points:e.points.map(p=>[p[0]+du,p[1]+dv])};}
export function pointInPolygon(p,polygon){let inside=false;for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){const a=polygon[i],b=polygon[j];if(((a[1]>p[1])!==(b[1]>p[1]))&&(p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0]))inside=!inside;}return inside;}
function area(p){return p.reduce((a,v,i)=>{const n=p[(i+1)%p.length];return a+v[0]*n[1]-n[0]*v[1];},0)/2;}
function pointKey(p){return p.map(v=>Math.round(v*10000)).join(',');}
export function contourRegions(view){const result=[],open={outline:[],hole:[]};for(const e of view.entities){if(!['solid'].includes(e.style)||e.role==='detail'||e.type==='text')continue;const pts=entityPoints(e);if(['rect','circle','ellipse','polygon'].includes(e.type)||pointKey(pts[0])===pointKey(pts.at(-1))){if(Math.abs(area(pts))>1e-8)result.push({points:pts,role:e.role});}else open[e.role==='hole'?'hole':'outline'].push(...segmentsOf(e));}
 for(const role of ['outline','hole']){const list=open[role],adj=new Map(),seen=new Set();for(let i=0;i<list.length;i++)for(const p of [list[i].a,list[i].b]){const k=pointKey(p);if(!adj.has(k))adj.set(k,[]);adj.get(k).push(i);}for(let i=0;i<list.length;i++){if(seen.has(i))continue;let idx=i,current=list[i].a,first=pointKey(current),pts=[current],closed=false;for(let n=0;n<=list.length;n++){if(seen.has(idx))break;seen.add(idx);const line=list[idx],next=pointKey(line.a)===pointKey(current)?line.b:line.a;pts.push(next);const nk=pointKey(next);if(nk===first){closed=true;break;}const edges=(adj.get(nk)||[]).filter(j=>!seen.has(j));if(edges.length!==1)break;current=next;idx=edges[0];}if(closed&&Math.abs(area(pts))>1e-8)result.push({points:pts,role});}}
 return result;
}
export function entitySignature(es){return JSON.stringify(es.map(e=>({type:e.type,points:e.points.map(p=>p.map(n=>+n.toFixed(5))),style:e.style,role:e.role,clockwise:!!e.clockwise,text:e.text||''})));}
export function referenceActive(d){return !!d.reference&&knownViews(d).every(k=>!d.views[k].image&&entitySignature(d.views[k].entities)===entitySignature(d.reference.views[k]));}
export function imagePoint(im,p,key){if(!im?.useMask||!im.mask)return false;const a=(p[0]-im.u)/im.w,b=(p[1]-im.v)/im.h;if(a<0||a>=1||b<0||b>=1)return false;const x=key==='left'?a:1-a,y=key==='top'?b:1-b,m=im.mask;return !!m.bits[Math.min(m.h-1,Math.floor(y*m.h))*m.w+Math.min(m.w-1,Math.floor(x*m.w))];}
function maskPoint(m,p,w,h){const x=Math.min(m.w-1,Math.max(0,Math.floor(p[0]/w*m.w))),y=Math.min(m.h-1,Math.max(0,Math.floor(p[1]/h*m.h)));return !!m.bits[y*m.w+x];}
export function rasterizeView(d,key,nx,ny,reference=true){const [w,h]=viewSize(d,key),view=d.views[key],regions=contourRegions(view),useReference=reference&&referenceActive(d)&&knownViews(d).includes(key),derived=view.modelContour&&view.modelContour.signature===entitySignature(view.entities)?view.modelContour.mask:null;const bits=new Uint8Array(nx*ny);if(!useReference&&!derived&&!regions.some(r=>r.role==='outline')&&!(view.image?.useMask&&view.image.mask))return {w:nx,h:ny,bits,ready:false};for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const p=[(x+.5)/nx*w,(y+.5)/ny*h];let value=useReference?maskPoint(d.reference.masks[key],p,w,h):derived?maskPoint(derived,p,w,h):imagePoint(view.image,p,key)||regions.some(r=>r.role!=='hole'&&pointInPolygon(p,r.points));if(regions.some(r=>r.role==='hole'&&pointInPolygon(p,r.points)))value=false;bits[y*nx+x]=value?1:0;}return {w:nx,h:ny,bits,ready:true};}
export function extentCheck(d){
 const bounds={};for(const k of KEYS){let b=[Infinity,Infinity,-Infinity,-Infinity];const add=p=>{b[0]=Math.min(b[0],p[0]);b[1]=Math.min(b[1],p[1]);b[2]=Math.max(b[2],p[0]);b[3]=Math.max(b[3],p[1]);};
 for(const e of d.views[k].entities)if(!['construction','center'].includes(e.style)&&e.type!=='text')for(const p of entityPoints(e))add(p);
 const im=d.views[k].image;if(im?.useMask&&im.mask){const m=im.mask;let x0=m.w,y0=m.h,x1=-1,y1=-1;for(let y=0;y<m.h;y++)for(let x=0;x<m.w;x++)if(m.bits[y*m.w+x]){x0=Math.min(x0,x);x1=Math.max(x1,x+1);y0=Math.min(y0,y);y1=Math.max(y1,y+1);}if(x1>=0){for(const x of [x0,x1])for(const y of [y0,y1])add([im.u+(k==='left'?x/m.w:1-x/m.w)*im.w,im.v+(k==='top'?y/m.h:1-y/m.h)*im.h]);}}
 if(Number.isFinite(b[0]))bounds[k]=b;
 }const rows=[];for(const [a,b,ia,ib,label]of [['front','top',0,0,'长对正'],['front','left',1,1,'高平齐'],['top','left',1,0,'宽相等']]){if(!bounds[a]||!bounds[b])continue;const delta=Math.max(Math.abs(bounds[a][ia]-bounds[b][ib]),Math.abs(bounds[a][ia+2]-bounds[b][ib+2]));rows.push({label,a,b,delta,ok:delta<Math.max(...Object.values(d.size))*.012});}return rows;
}
export function layoutGrid(d,resolution=20){const max=Math.max(...Object.values(d.size));return Object.fromEntries(['x','y','z'].map(k=>[k,Math.max(1,Math.ceil(d.size[k]/max*resolution))]));}

const AXIS_EPSILON = 1e-7;
const AXIS_VIEW_PAIRS = [['x','front','top'], ['y','top','left'], ['z','front','left']];

function unionIntervals(intervals) {
  const result = [];
  for (const [from, to] of intervals.sort((a,b)=>a[0]-b[0])) {
    if (to - from <= AXIS_EPSILON) continue;
    const last = result.at(-1);
    if (last && from <= last[1] + AXIS_EPSILON) last[1] = Math.max(last[1],to);
    else result.push([from,to]);
  }
  return result;
}

function intervalDifference(source, excluded) {
  const result = [];
  for (const [from,to] of source) {
    let start = from;
    for (const [lo,hi] of excluded) {
      if (lo >= to) break;
      if (hi <= start) continue;
      if (lo - start > AXIS_EPSILON) result.push([start,lo]);
      start = Math.min(to,hi);
    }
    if (to - start > AXIS_EPSILON) result.push([start,to]);
  }
  return result;
}

function vectorAxisIntervals(doc,key,axis,useReference) {
  const view = doc.views[key];
  const derived = view.modelContour?.mask && view.modelContour.signature === entitySignature(view.entities);
  if (derived || (view.image?.useMask && view.image.mask)) return null;
  if (useReference && knownViews(doc).includes(key) && referenceActive(doc)) return null;
  // Arc contours are rendered as polylines. Their extrema need a separate analytic calculation.
  if (view.entities.some(e=>e.type==='arc' && e.style==='solid' && e.role!=='detail')) return null;
  const regions = contourRegions(view);
  const outlines = regions.filter(r=>r.role==='outline');
  const holes = regions.filter(r=>r.role==='hole');
  const axisIndex = VIEW_AXES[key].indexOf(axis);
  const limits = viewSize(doc,key);
  if (!outlines.length || regions.some(r=>r.points.some(p=>p.some((v,i)=>v < -AXIS_EPSILON || v > limits[i]+AXIS_EPSILON)))) return null;
  if (!holes.length) return unionIntervals(outlines.map(({points})=>{
    let from = Infinity, to = -Infinity;
    for (const p of points) {
      from = Math.min(from,p[axisIndex]);
      to = Math.max(to,p[axisIndex]);
    }
    return [from,to];
  }));

  // Orthogonal cutouts can remove an entire axis slice. Slice between exact vertices,
  // and check for material after taking the union of the holes out of the outlines.
  const orthogonal = regions.every(({points})=>points.every((p,i)=>{
    const next = points[(i+1)%points.length];
    return Math.abs(p[0]-next[0])<=AXIS_EPSILON || Math.abs(p[1]-next[1])<=AXIS_EPSILON;
  }));
  if (!orthogonal || regions.reduce((sum,r)=>sum+r.points.length,0)>4096) return null;
  const vertices = [...new Set(regions.flatMap(({points})=>points.map(p=>p[axisIndex])))].sort((a,b)=>a-b);
  if (vertices.length>256) return null;
  const slices = vertices.slice(1).map((to,i)=>[vertices[i],to]).filter(([a,b])=>b-a>AXIS_EPSILON);
  const spans = (items,at) => unionIntervals(items.flatMap(({points})=>{
    const crossings = [];
    for (let i=0;i<points.length;i++) {
      const a = points[i], b = points[(i+1)%points.length];
      if ((a[axisIndex]>at)!==(b[axisIndex]>at)) crossings.push(a[1-axisIndex]);
    }
    crossings.sort((a,b)=>a-b);
    return Array.from({length:Math.floor(crossings.length/2)},(_,i)=>crossings.slice(i*2,i*2+2));
  }));
  return unionIntervals(slices.filter(([a,b])=>{
    const at = (a+b)/2;
    return intervalDifference(spans(outlines,at),spans(holes,at)).length>0;
  }));
}

export function compareAxisOccupancy(doc,a,b,axis,useReference=true) {
  const first = vectorAxisIntervals(doc,a,axis,useReference);
  const second = vectorAxisIntervals(doc,b,axis,useReference);
  if (!first?.length || !second?.length) return null;
  const differences = (from,to,present,missing) => intervalDifference(from,to).map(([from,to])=>({from,to,present,missing}));
  return {axis,bands:[...differences(first,second,a,b),...differences(second,first,b,a)].sort((a,b)=>a.from-b.from)};
}

export function sharedAxisConflicts(doc,useReference=true) {
  return AXIS_VIEW_PAIRS.map(([axis,a,b])=>compareAxisOccupancy(doc,a,b,axis,useReference)).filter(item=>item?.bands.length);
}

function gridViews(d,grid,reference=true){return Object.fromEntries(KEYS.map(k=>{const [a,b]=VIEW_AXES[k];return [k,rasterizeView(d,k,grid[a],grid[b],reference)];}));}
const index3=(p,n)=>(p.z*n.y+p.y)*n.x+p.x;
export function projectedMask(bits,n,key){const [a,b]=VIEW_AXES[key],w=n[a],h=n[b],out=new Uint8Array(w*h);for(let z=0;z<n.z;z++)for(let y=0;y<n.y;y++)for(let x=0;x<n.x;x++){const p={x,y,z};if(bits[index3(p,n)])out[p[b]*w+p[a]]=1;}return {w,h,bits:out};}
function coverage(m,projected){let needed=0,matched=0;for(let i=0;i<m.bits.length;i++)if(m.bits[i]){needed++;if(projected.bits[i])matched++;}return {needed,matched,ratio:needed?matched/needed:0};}
export function countComponents(bits,n){const visited=new Uint8Array(bits.length),stack=[];let count=0;for(let i=0;i<bits.length;i++){if(!bits[i]||visited[i])continue;count++;visited[i]=1;stack.push(i);while(stack.length){const id=stack.pop(),x=id%n.x,y=Math.floor(id/n.x)%n.y,z=Math.floor(id/(n.x*n.y));for(const [dx,dy,dz]of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]){const p={x:x+dx,y:y+dy,z:z+dz};if(p.x<0||p.y<0||p.z<0||p.x>=n.x||p.y>=n.y||p.z>=n.z)continue;const j=index3(p,n);if(bits[j]&&!visited[j]){visited[j]=1;stack.push(j);}}}}return count;}
export function inferCandidates(d,resolution=20){const n=layoutGrid(d,resolution),masks=gridViews(d,n),known=knownViews(d);for(const k of known)if(!masks[k].ready||!masks[k].bits.some(Boolean))throw new Error(VIEW_NAMES[k]+'还没有有效外轮廓。请绘制封闭轮廓，或提取题图轮廓后再推导。');const shared=VIEW_AXES[known[0]].find(a=>VIEW_AXES[known[1]].includes(a)),a=VIEW_AXES[known[0]].find(a=>a!==shared),b=VIEW_AXES[known[1]].find(a=>a!==shared),candidates=[];
 const axisEvidence=compareAxisOccupancy(d,...known,shared);
 for(let variant=0;variant<3;variant++){const bits=new Uint8Array(n.x*n.y*n.z);for(let s=0;s<n[shared];s++){const allowed=(key,v)=>{const p={[shared]:s,[a]:0,[b]:0,...v},[u,w]=VIEW_AXES[key],m=masks[key];return !!m.bits[p[w]*m.w+p[u]];};const aa=Array.from({length:n[a]},(_,i)=>i).filter(i=>allowed(known[0],{[a]:i})),bb=Array.from({length:n[b]},(_,i)=>i).filter(i=>allowed(known[1],{[b]:i}));for(const u of aa)for(const v of bb){if(variant===1&&u!==aa[0]&&v!==bb[0])continue;if(variant===2&&u!==aa.at(-1)&&v!==bb.at(-1))continue;bits[index3({[shared]:s,[a]:u,[b]:v},n)]=1;}}
 const targetMask=projectedMask(bits,n,d.target),id=Array.from(targetMask.bits).join('');if(candidates.some(c=>c.signature===id))continue;const checks=known.map(k=>coverage(masks[k],projectedMask(bits,n,k))),compatible=!axisEvidence?.bands.length&&checks.every(v=>v.needed>0&&v.needed===v.matched);candidates.push({name:variant===0?'最大包络':variant===1?'连接方案一':'连接方案二',bits,grid:n,mask:targetMask,signature:id,compatible,coverage:Math.round(checks.reduce((s,r)=>s+r.ratio,0)/2*100),components:countComponents(bits,n),count:bits.reduce((s,b)=>s+b,0)});}
 return {candidates,ambiguous:candidates.length>1,grid:n,known,axis:shared,axisEvidence,knownMasks:Object.fromEntries(known.map(key=>[key,masks[key]]))};}
export function checkThreeSilhouettes(d,resolution=24){
 const n=layoutGrid(d,resolution),masks=gridViews(d,n);
 for(const k of KEYS)if(!masks[k].ready||!masks[k].bits.some(Boolean))return {ready:false,missing:k};
 const bits=new Uint8Array(n.x*n.y*n.z);
 for(let z=0;z<n.z;z++)for(let y=0;y<n.y;y++)for(let x=0;x<n.x;x++){
  const p={x,y,z};
  if(KEYS.every(k=>{const [u,v]=VIEW_AXES[k],m=masks[k];return m.bits[p[v]*m.w+p[u]];}))bits[index3(p,n)]=1;
 }
 const checks=KEYS.map(k=>({key:k,...coverage(masks[k],projectedMask(bits,n,k))}));
 const conflicts=sharedAxisConflicts(d);
 return {ready:true,compatible:!conflicts.length&&checks.every(r=>r.needed===r.matched&&r.needed>0),checks,conflicts,coverage:Math.round(checks.reduce((a,b)=>a+b.ratio,0)/3*100)};
}
export function maskToEntities(mask,size,prefix='candidate'){const {w,h,bits}=mask,edges=[];const has=(x,y)=>x>=0&&y>=0&&x<w&&y<h&&bits[y*w+x];for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(has(x,y)){if(!has(x,y-1))edges.push([[x,y],[x+1,y]]);if(!has(x+1,y))edges.push([[x+1,y],[x+1,y+1]]);if(!has(x,y+1))edges.push([[x+1,y+1],[x,y+1]]);if(!has(x-1,y))edges.push([[x,y+1],[x,y]]);}const byStart=new Map();edges.forEach((e,i)=>{const k=e[0].join(',');if(!byStart.has(k))byStart.set(k,[]);byStart.get(k).push(i);});const seen=new Set(),entities=[];for(let i=0;i<edges.length;i++){if(seen.has(i))continue;let id=i,loop=[];for(let n=0;n<=edges.length;n++){if(seen.has(id))break;seen.add(id);const e=edges[id];loop.push(e[0]);if(e[1].join(',')===edges[i][0].join(','))break;const next=(byStart.get(e[1].join(','))||[]).find(j=>!seen.has(j));if(next===undefined)break;id=next;}if(loop.length<3)continue;loop=loop.filter((p,i)=>{const a=loop[(i+loop.length-1)%loop.length],b=loop[(i+1)%loop.length];return Math.abs((p[0]-a[0])*(b[1]-p[1])-(p[1]-a[1])*(b[0]-p[0]))>1e-8;});const points=loop.map(p=>[p[0]/w*size[0],p[1]/h*size[1]]);entities.push({id:prefix+'-'+entities.length,type:'polygon',points,style:'solid',role:area(points)>0?'outline':'hole',text:'',clockwise:false});}return entities;}
export function candidateMesh(candidate,size){const {bits,grid:n}=candidate,positions=[],dirs=[{d:[1,0,0],c:[[1,0,0],[1,1,0],[1,1,1],[1,0,1]]},{d:[-1,0,0],c:[[0,0,0],[0,0,1],[0,1,1],[0,1,0]]},{d:[0,1,0],c:[[0,1,0],[0,1,1],[1,1,1],[1,1,0]]},{d:[0,-1,0],c:[[0,0,0],[1,0,0],[1,0,1],[0,0,1]]},{d:[0,0,1],c:[[0,0,1],[1,0,1],[1,1,1],[0,1,1]]},{d:[0,0,-1],c:[[0,0,0],[0,1,0],[1,1,0],[1,0,0]]}];const has=(x,y,z)=>x>=0&&y>=0&&z>=0&&x<n.x&&y<n.y&&z<n.z&&bits[index3({x,y,z},n)];for(let z=0;z<n.z;z++)for(let y=0;y<n.y;y++)for(let x=0;x<n.x;x++)if(has(x,y,z))for(const {d,c}of dirs)if(!has(x+d[0],y+d[1],z+d[2]))for(const j of [0,1,2,0,2,3])positions.push((x+c[j][0])/n.x*size.x,(y+c[j][1])/n.y*size.y,(z+c[j][2])/n.z*size.z);return new Float32Array(positions);}
export function extractImageMask(rgba,w,h,threshold=170,solid=false){const dark=new Uint8Array(w*h);for(let i=0;i<dark.length;i++)dark[i]=rgba[i*4+3]>20&&(.2126*rgba[i*4]+.7152*rgba[i*4+1]+.0722*rgba[i*4+2])<threshold?1:0;const barrier=new Uint8Array(dark);for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++)if(dark[y*w+x])for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)barrier[(y+dy)*w+x+dx]=1;const outside=new Uint8Array(w*h),stack=[];if(!solid){for(let y=0;y<h;y++)for(const x of [0,w-1])if(!barrier[y*w+x]){outside[y*w+x]=1;stack.push(y*w+x);}for(let x=0;x<w;x++)for(const y of [0,h-1])if(!barrier[y*w+x]){outside[y*w+x]=1;stack.push(y*w+x);}while(stack.length){const i=stack.pop(),x=i%w,y=Math.floor(i/w);for(const [dx,dy]of [[1,0],[-1,0],[0,1],[0,-1]]){const a=x+dx,b=y+dy,j=b*w+a;if(a>=0&&b>=0&&a<w&&b<h&&!outside[j]&&!barrier[j]){outside[j]=1;stack.push(j);}}}}
 const raw=solid?dark:new Uint8Array(outside.map(v=>v?0:1)),seen=new Uint8Array(w*h),bits=new Uint8Array(w*h);let components=0;for(let i=0;i<raw.length;i++){if(!raw[i]||seen[i])continue;const q=[i],part=[];seen[i]=1;let interior=0;while(q.length){const j=q.pop();part.push(j);if(!barrier[j])interior++;const x=j%w,y=Math.floor(j/w);for(const [dx,dy]of [[1,0],[-1,0],[0,1],[0,-1]]){const a=x+dx,b=y+dy,k=b*w+a;if(a>=0&&b>=0&&a<w&&b<h&&raw[k]&&!seen[k]){seen[k]=1;q.push(k);}}}if(part.length>=Math.max(6,w*h*.002)&&(solid||interior>=3)){components++;for(const j of part)bits[j]=1;}}return {w,h,bits:Array.from(bits),components};}
export function gradeReference(d){
 if(!referenceActive(d))return null;
 const expected=d.reference.views[d.target].flatMap(segmentsOf).filter(l=>['solid','hidden'].includes(l.style)),drawn=d.views[d.target].entities.flatMap(segmentsOf).filter(l=>['solid','hidden'].includes(l.style)),tol=Math.max(...Object.values(d.size))/180;
 const samples=l=>Array.from({length:9},(_,i)=>[l.a[0]+(l.b[0]-l.a[0])*(i+.5)/9,l.a[1]+(l.b[1]-l.a[1])*(i+.5)/9]);
 const parallel=(a,b)=>{const u=[a.b[0]-a.a[0],a.b[1]-a.a[1]],v=[b.b[0]-b.a[0],b.b[1]-b.a[1]],den=Math.hypot(...u)*Math.hypot(...v);return den>1e-10&&Math.abs(u[0]*v[0]+u[1]*v[1])/den>.995;};
 const near=(p,a,b)=>parallel(a,b)&&distanceToSegment(p,b.a,b.b)<tol;
 const styleAt=(p,l)=>expected.some(s=>s.style==='solid'&&near(p,l,s))?'solid':'hidden';
 let total=0,covered=0,extra=0,wrongStyle=0;const missing=[];
 for(const l of expected){let good=0;for(const p of samples(l)){total++;if(drawn.some(s=>s.style===styleAt(p,l)&&near(p,l,s))){covered++;good++;}}if(good<9)missing.push(l);}
 for(const l of drawn){const pts=samples(l);if(pts.some(p=>!expected.some(s=>near(p,l,s))))extra++;else if(pts.some(p=>styleAt(p,l)!==l.style))wrongStyle++;}
 return {coverage:total?Math.round(covered/total*100):100,extra,wrongStyle,missing,passed:covered===total&&!extra&&!wrongStyle&&total>0};
}
