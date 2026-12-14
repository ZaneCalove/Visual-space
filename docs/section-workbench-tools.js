import * as THREE from './vendor/three.module.js';
import {projectPoint} from './workshop-views-core.js?v=20261202-v29';

const magnitude=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const avg=(a,b)=>a.map((n,i)=>(n+b[i])/2);
const key=p=>p.map(n=>Math.round(n*1e5)).join(',');
const world=p=>new THREE.Vector3(...p);
const linePoint=(a,b,t)=>a.map((n,i)=>n+(b[i]-n)*t);
const escapeText=text=>String(text).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const displayNumber=n=>Number(n.toFixed(3));

export function closestOnLine(point,a,b) {
  const [dx,dy]=b.map((n,i)=>n-a[i]);
  const length=dx*dx+dy*dy;
  const t=length?Math.max(0,Math.min(1,((point[0]-a[0])*dx+(point[1]-a[1])*dy)/length)):0;
  const position=linePoint(a,b,t);
  return {position,distance:magnitude(point,position)};
}

export function sectionSnapTargets(mesh,view,model) {
  const points=[], axes=[], used=new Set();
  const project=point=>projectPoint(view.frame,point).slice(0,2);
  function addPoint(uv,label,kind) {
    if(used.has(key(uv)))return;
    used.add(key(uv));
    points.push({uv,label,kind});
  }
  function axis(a,b,label,center=true) {
    const start=project(a),end=project(b);
    if(center)addPoint(start,'孔口圆心','center');
    if(magnitude(start,end)>1e-7) {
      axes.push({a:start,b:end,label});
      addPoint(avg(start,end),label+'中点','axis');
    }else addPoint(start,'轴线投影点','center');
  }
  for(const hole of model.workshopHoles??[]) {
    if(!Array.isArray(hole.entry)||!Array.isArray(hole.direction)||!Number.isFinite(hole.depth))continue;
    const start=world(hole.entry);
    axis(start,start.clone().addScaledVector(world(hole.direction),hole.depth),'孔轴线');
  }
  const analytic=mesh.analytic;
  if(analytic?.size&&['cylinder','elliptic-cylinder','cone','frustum','tube','sphere','ellipsoid','hemisphere'].includes(analytic.type)){
    const [l,w,h]=analytic.size;
    const a=world([l/2,w/2,0]), b=world([l/2,w/2,h]);
    axis(a,b,'形体中心轴',false);
    addPoint(project(a.clone().lerp(b,.5)),'形体中心投影','center');
    if(!['sphere','ellipsoid'].includes(analytic.type)){
      addPoint(project(a),'底面中心','center');
      if(analytic.type!=='cone')addPoint(project(b),'上端面中心','center');
    }
  }
  const edges=mesh.edges??[];
  for(const [a,b] of edges.slice(0,6000)){
    const p=project(a),q=project(b);
    addPoint(p,'轮廓端点','vertex');
    addPoint(q,'轮廓端点','vertex');
    if(magnitude(p,q)>1e-5)addPoint(avg(p,q),'棱线中点','midpoint');
  }
  return {points,axes};
}

export function snapSectionPoint(targets,point,radius,filter='all') {
  if(filter==='off')return null;
  let best=null;
  function consider(position,label,kind,distance,weight) {
    if(distance>radius)return;
    const score=distance+weight*radius;
    if(!best||score<best.score)best={position,label,kind,distance,score};
  }
  for(const {uv,label,kind} of targets.points){
    if(filter==='axis'&&!['center','axis'].includes(kind))continue;
    if(filter==='edge'&&!['vertex','midpoint'].includes(kind))continue;
    consider(uv,label,kind,magnitude(point,uv),kind==='midpoint'?.24:kind==='vertex'?.18:0);
  }
  if(filter!=='edge')for(const {a,b,label} of targets.axes){
    const {position,distance}=closestOnLine(point,a,b);
    consider(position,label,'axis',distance,.13);
  }
  return best;
}

function projectedSegments(contour,frame) {
  return contour.segments.map(segment=>segment.map(p=>projectPoint(frame,p).slice(0,2))).filter(([a,b])=>magnitude(a,b)>1e-8);
}

function cellsFor(a,b,tolerance,cellSize) {
  const result=[];
  const start=a.map((n,i)=>Math.floor((Math.min(n,b[i])-tolerance)/cellSize));
  const end=a.map((n,i)=>Math.floor((Math.max(n,b[i])+tolerance)/cellSize));
  for(let x=start[0];x<=end[0];x++)for(let y=start[1];y<=end[1];y++)result.push(x+','+y);
  return result;
}

function sampledDiff(lines,other,tolerance,span) {
  const cellSize=Math.max(span/28,4*tolerance);
  const grid=new Map();
  other.forEach(([a,b],index)=>{
    for(const key of cellsFor(a,b,tolerance,cellSize)){
      const cell=grid.get(key)??[];
      cell.push(index);
      grid.set(key,cell);
    }
  });
  const parts={shared:[],changed:[]};
  for(const [a,b] of lines){
    const count=Math.min(12,Math.max(1,Math.ceil(magnitude(a,b)/(tolerance*8))));
    const direction=b.map((n,i)=>(n-a[i])/magnitude(a,b));
    const coincides=p=>{
      const index=Math.floor(p[0]/cellSize)+','+Math.floor(p[1]/cellSize);
      return (grid.get(index)??[]).some(i=>{
        const [q,r]=other[i], l=magnitude(q,r);
        const cross=Math.abs(direction[0]*(r[1]-q[1])-direction[1]*(r[0]-q[0]))/l;
        return cross<.045&&closestOnLine(p,q,r).distance<=tolerance;
      });
    };
    let start=0,previous=coincides(linePoint(a,b,.5/count));
    for(let i=1;i<=count;i++){
      const next=i<count?coincides(linePoint(a,b,(i+.5)/count)):!previous;
      if(next===previous)continue;
      parts[previous?'shared':'changed'].push([linePoint(a,b,start/count),linePoint(a,b,i/count)]);
      start=i;
      previous=next;
    }
  }
  return parts;
}

export function compareSectionProjections(a,b,view) {
  const [linesA,linesB]=[a,b].map(contour=>projectedSegments(contour,view.frame));
  const span=Math.max(1,...view.extent.max.slice(0,2).map((n,i)=>n-view.extent.min[i]));
  const tolerance=span*.0009;
  const limited=linesA.length+linesB.length>8000;
  return {linesA,linesB,tolerance,limited,
    first:limited?null:sampledDiff(linesA,linesB,tolerance,span),
    second:limited?null:sampledDiff(linesB,linesA,tolerance,span)};
}

export function renderContourComparison(a,b,view,{overlay=false,units=1,labels=['A','B'],viewLabel='主视图'}={}) {
  const result=compareSectionProjections(a,b,view);
  const {min,max}=view.extent,width=360,height=235;
  const sx=max[0]-min[0],sy=max[1]-min[1];
  const scale=Math.min((width-42)/Math.max(.01,sx),(height-42)/Math.max(.01,sy));
  const map=p=>p.map((n,i)=>displayNumber((i===0?width:height)/2+(n-(min[i]+max[i])/2)*scale)).join(' ');
  const lines=(parts,cls)=>parts.length?`<path class="${cls}" d="${parts.map(([p,q])=>'M'+map(p)+'L'+map(q)).join(' ')}" />`:'';
  const d=lines(view.lines.filter(line=>line.visible).map(({a,b})=>[a,b]),'section-compare-base');
  const stats=contour=>`${contour.loops.length} 圈闭合边界 · ${displayNumber(contour.area*units**2)} mm²${contour.open.length?' · 含开放边界':''}`;
  function figure(title,markup,detail) {
    return `<figure><figcaption>${escapeText(title)}</figcaption><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeText(title)}">${d}${markup}</svg><p>${escapeText(detail)}</p></figure>`;
  }
  const images=overlay?
    figure(viewLabel+' · 同尺度叠图',
      result.limited?lines(result.linesA,'section-compare-a')+lines(result.linesB,'section-compare-b'):
        lines(result.first.shared,'section-compare-shared')+lines(result.first.changed,'section-compare-a')+lines(result.second.changed,'section-compare-b'),
      labels[0]+' · '+stats(a)+'。'+labels[1]+' · '+stats(b)+'。'):
    figure(labels[0]+' · '+viewLabel,lines(result.linesA,'section-compare-a'),stats(a))+
    figure(labels[1]+' · '+viewLabel,lines(result.linesB,'section-compare-b'),stats(b));
  return `<div class="section-compare-legend"><span class="a">A 的截线</span><span class="b">B 的截线</span>${overlay&&!result.limited?'<span class="shared">投影重合</span>':''}</div>
    <div class="section-compare-images${overlay?' overlay':''}">${images}</div>
    <p class="wk-note">${result.limited?'模型截线较多，叠图先显示两条原始投影。':overlay?'投影重合按当前线段和图幅容差判断，可切换另一幅图核对空间变化。':'两幅图共用同一观察方向、范围和比例。图中细灰线是原模型轮廓。'}</p>`;
}
