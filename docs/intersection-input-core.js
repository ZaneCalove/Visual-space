import {AXES,VIEWS,TYPES,basis,world,newScene,validateScene,copy,dot} from './intersection-core.js';
import {sanitizeEntity,contourRegions,pointInPolygon,entityPoints} from './completion-core.js?v=20261130-site-flow-v25';

export const INPUT_VIEWS=Object.keys(VIEWS);
const finite=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi;
export function newIntersectionInput(){return {type:'intersection-three-view-input',version:1,title:'我的三视图',range:5,tolerance:.12,mode:'assembly',constraints:[{type:'auto',axis:'auto',diameter:null},{type:'auto',axis:'auto',diameter:null}],views:Object.fromEntries(INPUT_VIEWS.map(k=>[k,{entities:[],image:null,coverage:['closed','closed']}]))};}
export function validateIntersectionInput(raw){
 if(raw?.type!=='intersection-three-view-input'||raw.version!==1)throw new Error('请选择“三视图生成”导出的输入工程。');
 const d=newIntersectionInput();d.title=String(raw.title||d.title).slice(0,80);d.range=finite(raw.range,2,12)?raw.range:5;d.tolerance=finite(raw.tolerance,.01,1)?raw.tolerance:.12;
 d.mode=['assembly','union','subtract','reverse','intersect'].includes(raw.mode)?raw.mode:'assembly';
 d.constraints=[0,1].map(i=>{const c=raw.constraints?.[i]||{};return {type:c.type==='auto'||TYPES[c.type]?c.type:'auto',axis:['auto','x','y','z','-x','-y','-z'].includes(c.axis)?c.axis:'auto',diameter:finite(c.diameter,.6,6)?c.diameter:null};});
 for(const key of INPUT_VIEWS){const v=raw.views?.[key];if(!v||!Array.isArray(v.entities)||v.entities.length>80)throw new Error('每幅视图最多保留 80 个绘图元素。');d.views[key].entities=v.entities.map(e=>{if(e.body!==0&&e.body!==1)throw new Error('每个轮廓须归属形体 A 或 B。');return {...sanitizeEntity(e),body:e.body};});d.views[key].coverage=[0,1].map(i=>['partial','unknown'].includes(v.coverage?.[i])?v.coverage[i]:'closed');
  if(v.image){const im=v.image;if(typeof im.data!=='string'||im.data.length>2500000||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(im.data)||!finite(im.width,1,2048)||!finite(im.height,1,2048)||![im.u,im.v].every(n=>finite(n,-12,12))||![im.w,im.h].every(n=>finite(n,.1,24)))throw new Error('底图格式或物理尺寸无效。');const crop=im.crop||[0,0,100,100];if(crop.length!==4||!crop.every(n=>finite(n,0,100))||crop[2]<1||crop[3]<1||crop[0]+crop[2]>100.001||crop[1]+crop[3]>100.001)throw new Error('底图裁切范围应位于 0–100%。');d.views[key].image={data:im.data,width:im.width,height:im.height,u:im.u,v:im.v,w:im.w,h:im.h,crop:[...crop],opacity:finite(im.opacity,0,1)?im.opacity:.4};}
 }return d;
}
export function convexHull(points){const sorted=points.map(p=>[...p]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]),p=sorted.filter((q,i)=>!i||Math.hypot(q[0]-sorted[i-1][0],q[1]-sorted[i-1][1])>1e-9);if(p.length<3)return p;const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]),half=ps=>{const h=[];for(const q of ps){while(h.length>1&&cross(h.at(-2),h.at(-1),q)<=1e-10)h.pop();h.push(q);}return h;};return [...half(p).slice(0,-1),...half([...p].reverse()).slice(0,-1)];}
export function bodyProjection(o,key,detail=160){const a=AXES[key];if(o.type==='sphere')return Array.from({length:detail},(_,i)=>[o.center[a[0]]+o.r*Math.cos(i/detail*Math.PI*2),o.center[a[1]]+o.r*Math.sin(i/detail*Math.PI*2)]);const ratio=o.type==='cylinder'?1:o.type==='cone'?0:o.topRatio,points=[];for(const sign of [-1,1])for(let i=0;i<detail;i++){const r=o.r*(sign===1?ratio:1),t=i/detail*Math.PI*2,p=world(o,[r*Math.cos(t),r*Math.sin(t),sign*o.h/2]);points.push(a.map(j=>p[j]));}return convexHull(points);}
export function inputFromScene(scene){const s=validateScene(scene),d=newIntersectionInput();d.title=s.title+' · 三视图输入';d.mode=s.mode;for(const key of INPUT_VIEWS)for(let b=0;b<2;b++)d.views[key].entities.push({id:`${key}-${b}`,body:b,type:'polygon',points:bodyProjection(s.objects[b],key),style:'solid',role:'outline',text:'',clockwise:false});const extent=Math.max(...INPUT_VIEWS.flatMap(k=>d.views[k].entities.flatMap(e=>e.points.flatMap(p=>p.map(Math.abs)))));d.range=Math.min(12,Math.max(5,Math.ceil(extent+.5)));return d;}
export function outlineData(input){
  const d=validateIntersectionInput(input);
  return [0,1].map(body=>Object.fromEntries(INPUT_VIEWS.map(key=>{
    const view=d.views[key],coverage=view.coverage[body];
    const entities=view.entities.filter(entity=>entity.body===body);
    const centerlines=entities.filter(entity=>entity.style==='center'&&entity.type==='line').map(entity=>entity.points)
      .filter(([start,end])=>Math.hypot(end[0]-start[0],end[1]-start[1])>.01).slice(0,6);
    const outlines=entities.filter(entity=>entity.role==='outline'&&!['center','construction'].includes(entity.style));
    if(coverage==='unknown')return [key,{coverage,centerlines}];
    if(coverage==='partial'){
      const points=outlines.flatMap(entity=>{
        const path=entityPoints(entity),stride=Math.max(1,Math.ceil(path.length/10));
        return entity.type==='line'&&path.length===2?[path[0],[(path[0][0]+path[1][0])/2,(path[0][1]+path[1][1])/2],path[1]]:path.filter((_,i)=>i%stride===0);
      });
      if(!points.length)throw new Error(`${VIEWS[key]}的形体 ${body?'B':'A'} 还没有可见边界。请描线，或将轮廓设为「未知」。`);
      const stride=Math.ceil(points.length/24);
      return [key,{coverage,centerlines,points:points.filter((_,i)=>i%stride===0)}];
    }
    const regions=contourRegions({entities:outlines.map(entity=>({...entity,style:'solid'}))}).filter(region=>region.role!=='hole');
    if(!regions.length)throw new Error(`${VIEWS[key]}缺少形体 ${body?'B':'A'} 的闭合轮廓。可绘制闭合形状，或把该视图标为部分可见／未知。`);
    const points=regions.flatMap(region=>region.points),hull=convexHull(points);
    if(hull.length<3)throw new Error('轮廓没有有效面积。');
    const area=hull.reduce((sum,point,i)=>sum+point[0]*hull[(i+1)%hull.length][1]-point[1]*hull[(i+1)%hull.length][0],0);
    if(Math.abs(area)<.001)throw new Error('轮廓面积过小。');
    const min=[0,1].map(i=>Math.min(...points.map(point=>point[i]))),max=[0,1].map(i=>Math.max(...points.map(point=>point[i])));
    let inside=0,missing=0;
    for(let y=0;y<32;y++)for(let x=0;x<32;x++){
      const point=[min[0]+(x+.5)/32*(max[0]-min[0]),min[1]+(y+.5)/32*(max[1]-min[1])];
      if(pointInPolygon(point,hull)){inside++;if(!regions.some(region=>pointInPolygon(point,region.points)))missing++;}
    }
    return [key,{coverage,centerlines,points,hull,min,max,regions:regions.length,concavity:missing/Math.max(1,inside)}];
  })));
}
export function alignmentReport(groups,tolerance=.12){
  const out=[];
  for(let body=0;body<2;body++)for(let axis=0;axis<3;axis++){
    const views=INPUT_VIEWS.filter(key=>AXES[key].includes(axis));
    if(views.some(key=>groups[body][key].coverage!=='closed')){out.push({body,axis,views,delta:null,ok:null});continue;}
    const spans=views.map(key=>{const i=AXES[key].indexOf(axis),view=groups[body][key];return [view.min[i],view.max[i]];});
    const delta=Math.max(...[0,1].map(i=>Math.abs(spans[0][i]-spans[1][i])));
    out.push({body,axis,views,delta,ok:delta<=tolerance*2});
  }
  return out;
}
function support(o,dir){const a=basis(o).z,d=dot(dir,a),rad=Math.sqrt(Math.max(0,1-d*d)),shift=dot(dir,o.center);if(o.type==='sphere')return shift+o.r;const q=o.type==='cylinder'?1:o.type==='cone'?0:o.topRatio;return shift+Math.max(-d*o.h/2+o.r*rad,d*o.h/2+o.r*q*rad);}
function sampleSupport(views,count=48){
  return INPUT_VIEWS.map(key=>{
    const view=views[key], axes=AXES[key], directions=Array.from({length:count},(_,i)=>{
      const t=i/count*Math.PI*2, u=Math.cos(t), v=Math.sin(t), dir=[0,0,0];
      dir[axes[0]]=u;dir[axes[1]]=v;
      return {u,v,dir};
    });
    const targets=view.hull?directions.map(({u,v})=>Math.max(...view.hull.map(point=>point[0]*u+point[1]*v))):[];
    const partial=(view.coverage==='partial'?view.points:[]).map(point=>directions.map(({u,v})=>point[0]*u+point[1]*v));
    const centerlines=(view.centerlines??[]).map(([start,end])=>{
      const du=end[0]-start[0],dv=end[1]-start[1],length=Math.hypot(du,dv);
      return {start,normal:[-dv/length,du/length],tangent:[du/length,dv/length]};
    });
    return {key,axes,directions,targets,partial,centerlines};
  });
}
function viewResidual(body,view,axis){
  const supportValues=view.targets.length||view.partial.length?view.directions.map(({dir})=>support(body,dir)):[];
  const errors=view.targets.map((target,i)=>supportValues[i]-target);
  for(const point of view.partial)errors.push(Math.max(...point.map((distance,i)=>distance-supportValues[i])));
  for(const {start,normal,tangent} of view.centerlines){
    const [u,v]=view.axes;
    errors.push((body.center[u]-start[0])*normal[0]+(body.center[v]-start[1])*normal[1]);
    if(body.type!=='sphere'){
      errors.push((axis[u]*normal[0]+axis[v]*normal[1])*body.h/2);
      errors.push(Math.max(0,.1-Math.abs(axis[u]*tangent[0]+axis[v]*tangent[1]))*body.h/2);
    }
  }
  return errors;
}
function solve(a,b){const n=b.length,m=a.map((r,i)=>[...r,b[i]]);for(let i=0;i<n;i++){let pivot=i;for(let j=i+1;j<n;j++)if(Math.abs(m[j][i])>Math.abs(m[pivot][i]))pivot=j;if(Math.abs(m[pivot][i])<1e-12)return null;[m[i],m[pivot]]=[m[pivot],m[i]];const f=m[i][i];for(let k=i;k<=n;k++)m[i][k]/=f;for(let j=0;j<n;j++)if(j!==i){const f=m[j][i];for(let k=i;k<=n;k++)m[j][k]-=f*m[i][k];}}return m.map(r=>r[n]);}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function axisAngles(axis){return axis==='x'?[Math.PI/2,0]:axis==='-x'?[Math.PI/2,Math.PI]:axis==='y'?[Math.PI/2,Math.PI/2]:axis==='-y'?[Math.PI/2,-Math.PI/2]:axis==='-z'?[Math.PI,0]:[0,0];}
function asBody(type,p){const t=p[5],a=p[6],z=[Math.sin(t)*Math.cos(a),Math.sin(t)*Math.sin(a),Math.cos(t)];return {type,r:p[0],h:p[1],center:p.slice(2,5),tilt:Math.acos(clamp(z[2],-1,1))*180/Math.PI,azimuth:Math.atan2(z[1],z[0])*180/Math.PI,topRatio:p[7]};}
function fitOne(type,data,initial,axis,diameter){
  let p=[...initial],lambda=.003;
  const ids=[...(diameter?[]:[0]),...(type==='sphere'?[2,3,4]:[1,2,3,4,...(axis==='auto'?[5,6]:[]),...(type==='frustum'?[7]:[])])];
  const limits=[[.3,3],[1,8],[-4,4],[-4,4],[-4,4],[-100,100],[-100,100],[.1,.9]];
  const errorsFor=q=>{const body=asBody(type,q),axis=basis(body).z;return data.map(view=>viewResidual(body,view,axis));};
  const residual=q=>errorsFor(q).flat(), cost=r=>r.reduce((sum,value)=>sum+value*value,0)/r.length;
  let r=residual(p),best=cost(r);
  for(let iteration=0;iteration<65;iteration++){
    const jac=ids.map(id=>{const q=[...p],e=1e-4;q[id]+=e;const rr=residual(q);return rr.map((n,i)=>(n-r[i])/e);});
    const a=ids.map((_,i)=>ids.map((_,j)=>jac[i].reduce((s,v,k)=>s+v*jac[j][k],0)));
    const b=ids.map((_,i)=>-jac[i].reduce((s,v,k)=>s+v*r[k],0));
    for(let i=0;i<ids.length;i++)a[i][i]+=lambda*Math.max(1,a[i][i]);
    const step=solve(a,b);if(!step)break;
    const q=[...p];ids.forEach((id,i)=>q[id]=clamp(q[id]+clamp(step[i],id===5||id===6?-.45:-1,id===5||id===6?.45:1),...limits[id]));
    const rr=residual(q),next=cost(rr);
    if(next<best){const improvement=best-next;p=q;r=rr;best=next;lambda=Math.max(1e-7,lambda/3);if(improvement<1e-12)break;}
    else{lambda*=6;if(lambda>1e9)break;}
  }
  const errors=Object.fromEntries(errorsFor(p).map((values,i)=>[data[i].key,{rms:values.length?Math.sqrt(cost(values)):null,max:values.length?Math.max(...values.map(Math.abs)):null}]));
  return {body:asBody(type,p),rms:Math.sqrt(best),max:Math.max(...r.map(Math.abs)),errors};
}
function similar(a,b){if(a.body.type!==b.body.type)return false;const x=a.body,y=b.body;if(Math.hypot(...x.center.map((n,i)=>n-y.center[i]))>.04||Math.abs(x.r-y.r)>.04)return false;if(x.type==='sphere')return true;const d=dot(basis(x).z,basis(y).z);return (x.type==='cylinder'?Math.abs(d):d)>.998&&Math.abs(x.h-y.h)<.07&&Math.abs(x.topRatio-y.topRatio)<.04;}
export function fitBody(views,constraint={type:'auto',axis:'auto'}){
  const data=sampleSupport(views),spans=[0,1,2].map(axis=>{
    const axes=INPUT_VIEWS.filter(key=>AXES[key].includes(axis)),closed=axes.filter(key=>views[key].min);
    if(closed.length)return [0,1].map(i=>closed.reduce((sum,key)=>sum+views[key][i?'max':'min'][AXES[key].indexOf(axis)],0)/closed.length);
    const points=axes.flatMap(key=>(views[key].points??[]).map(point=>point[AXES[key].indexOf(axis)]));
    return points.length?[Math.min(...points),Math.max(...points)]:[-1,1];
  });
  const extent=spans.map(span=>span[1]-span[0]),center=spans.map(span=>clamp((span[0]+span[1])/2,-4,4));
  const types=constraint.type==='auto'?Object.keys(TYPES):[constraint.type],all=[];
  for(const type of types){
    const seeds=constraint.axis!=='auto'?[axisAngles(constraint.axis)]:type==='sphere'?[[0,0]]:[[0,0],[.015,Math.PI/2],[Math.PI/2,0],[Math.PI/2,Math.PI/2],...[Math.PI/4,Math.PI*3/4].flatMap(t=>[0,Math.PI/2,Math.PI,-Math.PI/2].map(a=>[t,a])),...(type==='cone'||type==='frustum'?[[Math.PI,0],[Math.PI/2,Math.PI],[Math.PI/2,-Math.PI/2]]:[])];
    for(const [t,a] of seeds){
      const axis=[Math.sin(t)*Math.cos(a),Math.sin(t)*Math.sin(a),Math.cos(t)];
      const dominant=axis.map(Math.abs).indexOf(Math.max(...axis.map(Math.abs)));
      const r=constraint.diameter?constraint.diameter/2:clamp(Math.min(...extent.filter((_,i)=>i!==dominant))/2,.3,3);
      const h=clamp(extent[dominant],1,8);
      all.push(fitOne(type,data,[r,h,...center,t,a,.5],constraint.axis,constraint.diameter));
    }
  }
  all.sort((a,b)=>a.rms-b.rms);
  const unique=[];
  for(const candidate of all)if(!unique.some(other=>similar(candidate,other))){unique.push(candidate);if(unique.length===3)break;}
  return unique;
}
export function inferIntersectionInput(input){
  const d=validateIntersectionInput(input),groups=outlineData(d),alignment=alignmentReport(groups,d.tolerance),warnings=[];
  const incomplete=groups.some(views=>INPUT_VIEWS.some(key=>views[key].coverage!=='closed'));
  groups.forEach((views,body)=>{
    if(INPUT_VIEWS.filter(key=>views[key].points?.length>=2).length<2)throw new Error(`形体 ${body?'B':'A'} 至少需要两幅图提供轮廓或可见边界。可补充另一方向的轮廓。`);
    for(const key of INPUT_VIEWS)if(views[key].concavity>.02)warnings.push(`${VIEWS[key]}的形体 ${body?'B':'A'} 轮廓含明显凹陷或分离部分，基本曲面体只能提供凸轮廓近似。`);
  });
  const fits=groups.map((views,i)=>fitBody(views,d.constraints[i])),candidates=[];
  for(const a of fits[0])for(const b of fits[1]){
    const scene=newScene();scene.title=d.title+' · 相贯模型';scene.mode=d.mode;scene.objects=[a.body,b.body];
    scene.memo=incomplete?'从已标记的可见边界与约束推导。遮挡或缺失区域仍需尺寸或补图核对。':'由分别标记的 A/B 原始形体轮廓拟合。可用回投叠加核对。';
    candidates.push({scene:validateScene(scene),rms:Math.sqrt((a.rms*a.rms+b.rms*b.rms)/2),max:Math.max(a.max,b.max),bodies:[a,b]});
  }
  candidates.sort((a,b)=>a.rms-b.rms);
  const top=candidates.slice(0,3);
  return {alignment,warnings,candidates:top,incomplete,acceptable:!incomplete&&!warnings.length&&alignment.every(item=>item.ok)&&top[0].max<=d.tolerance,convexOnly:true};
}
