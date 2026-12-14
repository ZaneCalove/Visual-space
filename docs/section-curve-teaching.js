import {projectPoint,projectionDepthTolerance,projectionPointVisibility} from './workshop-views-core.js?v=20261202-v29';

const viewsNames={front:'主视图',top:'俯视图',left:'左视图'};
const axisNames={front:'X / Z',top:'X / Y',left:'Y / Z'};
const sourceNames={wall:'回转侧面',cap:'端面',bore:'孔壁',bottom:'孔底',plane:'实体平面',mesh:'网格面片'};
const axes=['x','y','z'];
const extremumLabels=[['X 最小点','X 最大点'],['Y 最小点','Y 最大点'],['最低点','最高点']];
const EPS=1e-6;
const fmt=value=>Number(value.toFixed(3));
const originKey=point=>point.map(value=>Math.round(value*1e5)).join(',');
const edgeKey=(a,b)=>[originKey(a),originKey(b)].sort().join('|');

export const SECTION_TEACHING_STEPS=[
  ['定切面','比较截平面与各投影面的方向。沿截平面看过去时，整条截交线积聚到一条直线上。'],
  ['找特殊点','先找截交线的坐标极值、端面交点或棱交点。点一个编号，同时观察它在立体、三视图和实形上的位置。'],
  ['补一般点','沿实际闭合边界补点。回转侧面可用相应的母线求点，平面立体可在同一面内用直线连接棱交点。'],
  ['判虚实并连线','按同一条边界的顺序连点。切换视图查看截线的来源、遮挡和重影，再对照原实体与保留侧图样。'],
];

function holeSurface(pair, normal, holes, tolerance) {
  for (const hole of holes) {
    if (!hole.entry||!hole.direction||!Number.isFinite(hole.diameter)||!Number.isFinite(hole.depth))continue;
    const sample=pair[0].clone().lerp(pair[1],.5);
    const offset=sample.clone().fromArray(hole.entry);
    const direction=sample.clone().fromArray(hole.direction).normalize();
    const delta=sample.sub(offset);
    const depth=delta.dot(direction);
    if(depth < -tolerance || depth > hole.depth+tolerance)continue;
    const radial=delta.addScaledVector(direction,-depth);
    const r=radial.length();
    const normalAlong=Math.abs(normal.dot(direction));
    const radius=hole.diameter/2;
    if(hole.type==='blind'&&!hole.uncertainDepth&&Math.abs(depth-hole.depth)<=tolerance&&r<=radius+tolerance&&normalAlong>.99)return 'bottom';
    const shoulder=hole.counterDepth;
    const radiusAtDepth=shoulder>0&&depth<shoulder
      ? hole.type==='countersink'?radius+(hole.counterDiameter/2-radius)*(1-depth/shoulder):hole.counterDiameter/2
      : radius;
    if(Math.abs(r-radiusAtDepth)<=Math.max(radiusAtDepth*.02,tolerance)&&radial.dot(normal)<-.1*Math.max(r,EPS))return 'bore';
  }
  return null;
}

function segmentSource(mesh, face, pair, model) {
  if(!face)return 'mesh';
  const {normal}=face;
  const analytic=mesh.analytic;
  const {type,size}=analytic??{};
  const sweep=['cylinder','elliptic-cylinder','cone','frustum','tube','hemisphere'].includes(type);
  const hole=holeSurface(pair,normal,model?.workshopHoles??[],EPS*20);
  if(hole)return hole;
  if(sweep&&Math.abs(normal.z)>.99999)return 'cap';
  if(type==='tube'&&size){
    const midpoint=pair[0].clone().lerp(pair[1],.5);
    if(normal.x*(midpoint.x-size[0]/2)+normal.y*(midpoint.y-size[1]/2)<0)return 'bore';
  }
  if(sweep||['sphere','ellipsoid'].includes(type))return 'wall';
  return mesh.smooth||model?.sourceOrientation?'mesh':'plane';
}

function pointOnPlane({frame,depth},[u,v]){
  return frame.n.clone().multiplyScalar(depth).addScaledVector(frame.u,u).addScaledVector(frame.v,v);
}

function guideFor(sample, mesh, reference) {
  const shape=mesh.analytic;
  if(!shape?.size||!['wall','bore'].includes(reference?.source))return null;
  const {type,size:[w,d,h],topRatio=.5}=shape;
  const {x,y,z}=sample;
  if(['cylinder','elliptic-cylinder','tube'].includes(type))return [sample.clone().setZ(0),sample.clone().setZ(h)];
  if(!['cone','frustum'].includes(type))return null;
  const ratio=type==='cone'?0:topRatio;
  const local=1-z/h*(1-ratio);
  if(local<EPS)return null;
  const base=sample.clone().set(w/2+(x-w/2)/local,d/2+(y-d/2)/local,0);
  return [base,base.clone().set(w/2+(base.x-w/2)*ratio,d/2+(base.y-d/2)*ratio,h)];
}

function orientationText(normal, view) {
  const cosine=Math.abs(normal.dot(view.frame.n));
  if(cosine<1e-6)return '积聚成直线';
  if(cosine>1-1e-6)return '显示实形';
  return '投影有缩短';
}

function chainPoints(chain, chainIndex, closed, context) {
  const {contour,mesh,byEdge}=context;
  const samples=chain.map(uv=>pointOnPlane(contour,uv));
  const next=i=>closed?(i+1)%samples.length:i+1;
  const prev=i=>closed?(i+samples.length-1)%samples.length:i-1;
  const edgeIndex=(a,b)=>chain[a]&&chain[b]?byEdge.get(edgeKey(chain[a],chain[b])):undefined;
  const labels=new Map();
  const add=(i,label)=>{
    if(!labels.has(i))labels.set(i,new Set());
    labels.get(i).add(label);
  };
  axes.forEach((axis,index)=>{
    let low=0,high=0;
    for(let i=1;i<samples.length;i++){
      if(samples[i][axis]<samples[low][axis]-EPS)low=i;
      if(samples[i][axis]>samples[high][axis]+EPS)high=i;
    }
    if(samples[high][axis]-samples[low][axis]>EPS){
      add(low,extremumLabels[index][0]);
      add(high,extremumLabels[index][1]);
    }
  });
  if(!closed){add(0,'边界端点');add(samples.length-1,'边界端点');}
  for(let i=0;i<samples.length;i++){
    const before=prev(i),after=next(i);
    if(!samples[before]||!samples[after])continue;
    const first=context.segments[edgeIndex(before,i)],second=context.segments[edgeIndex(i,after)];
    if(first&&second&&first.source!==second.source&&(first.source==='cap'||second.source==='cap'))add(i,'端面交点');
    if(!mesh.smooth&&!mesh.analytic){
      const toward=samples[i].clone().sub(samples[before]).normalize();
      const away=samples[after].clone().sub(samples[i]).normalize();
      if(toward.dot(away)<1-1e-5)add(i,'棱交点');
    }
  }

  const wantsGuide=Boolean(mesh.analytic||mesh.smooth);
  const selected=[...labels.entries()].sort(([a],[b])=>a-b).slice(0,24);
  const points=selected.map(([i,names])=>{
    const segment=context.segments[edgeIndex(i,next(i))??edgeIndex(prev(i),i)];
    return {id:'p'+chainIndex+'-'+i,kind:'special',point:samples[i],labels:[...names],
      guide:guideFor(samples[i],mesh,segment),segmentIndex:segment?.index,chainIndex};
  });
  if(!wantsGuide||samples.length<2)return points;

  const spans=[];
  let perimeter=0;
  for(let i=0;i<(closed?samples.length:samples.length-1);i++){
    const from=samples[i],to=samples[next(i)],length=from.distanceTo(to);
    spans.push({from,to,length,start:perimeter,i});
    perimeter+=length;
  }
  const parts=16;
  for(let part=0;part<parts;part++){
    const distance=perimeter*(part+.5)/parts;
    const span=spans.find(({start,length})=>distance>=start&&distance<start+length);
    if(!span)continue;
    const point=span.from.clone().lerp(span.to,(distance-span.start)/span.length);
    if(points.some(existing=>existing.point.distanceTo(point)<perimeter/70))continue;
    const segment=context.segments[edgeIndex(span.i,next(span.i))];
    points.push({id:'g'+chainIndex+'-'+part,kind:'regular',point,labels:['一般点'],
      guide:guideFor(point,mesh,segment),segmentIndex:segment?.index,chainIndex});
  }
  return points;
}

export function createSectionTeaching(mesh,contour,views,{model}={}){
  const segments=contour.segments.map((span,index)=>({index,span,source:segmentSource(mesh,contour.faces?.[index],span,model)}));
  const byEdge=new Map();
  for(const {index,span} of segments){
    const [a,b]=span.map(point=>projectPoint(contour.frame,point).slice(0,2));
    const key=edgeKey(a,b);
    if(!byEdge.has(key))byEdge.set(key,index);
  }
  const chains=[...contour.loops.map(loop=>({chain:loop,closed:true})),...contour.open.map(chain=>({chain,closed:false}))];
  const points=chains.slice(0,5).flatMap(({chain,closed},index)=>chainPoints(chain,index,closed,{contour,mesh,segments,byEdge}));
  let special=0,regular=0;
  for(const point of points)point.badge=point.kind==='special'?'S'+(++special):'P'+(++regular);
  return {mesh,contour,views,segments,points,chainCount:chains.length,
    orientation:Object.fromEntries(Object.entries(views).map(([key,view])=>[key,orientationText(contour.frame.n,view)]))};
}

export function sectionTeachingPoints(lesson,stage){
  if(Number(stage)===0)return [];
  if(Number(stage)===1)return lesson.points.filter(point=>point.kind==='special');
  return lesson.points;
}

// The drawing retains the cut plane's negative half-space.
const looksIntoRemovedSide=(lesson,view,mode)=>mode==='drawing'&&lesson.contour.frame.n.dot(view.frame.n)>EPS;

export function sectionPointVisibility(lesson,key,point,mode='observation'){
  const view=lesson.views[key];
  if(!view)return {visible:true,blocker:null,ray:null,projected:null};
  const projected=projectPoint(view.frame,point);
  return looksIntoRemovedSide(lesson,view,mode)
    ?{visible:true,blocker:null,ray:null,projected}:projectionPointVisibility(view,point,projected);
}

export function sectionProjectedSegments(lesson,key,mode='observation'){
  const view=lesson.views[key];
  if(!view)return [];
  const cache=lesson.projectedSegments??=new Map();
  const lane=key+'/'+mode;
  if(cache.has(lane))return cache.get(lane);
  const showAll=looksIntoRemovedSide(lesson,view,mode);
  const tolerance=projectionDepthTolerance(view.extent);
  const output=[];
  for(const item of lesson.segments){
    const [start,end]=item.span;
    const p=projectPoint(view.frame,start),q=projectPoint(view.frame,end);
    const dx=q[0]-p[0],dy=q[1]-p[1];
    if(Math.hypot(dx,dy)<=EPS)continue;
    const intervals=showAll?[{from:0,to:1,visible:true}]:view.visibilityIntervals(p,q,tolerance);
    for(const [partIndex,{from,to,visible}] of intervals.entries()){
      const span=[start.clone().lerp(end,from),start.clone().lerp(end,to)];
      output.push({...item,span,from,to,visible,partIndex,partId:item.index+':'+partIndex,
        a:[p[0]+dx*from,p[1]+dy*from],b:[p[0]+dx*to,p[1]+dy*to]});
    }
  }
  cache.set(lane,output);
  return output;
}

export function sectionTeachingInspection(lesson,{stage=0,segmentIndex,partId,partAt,pointId,view='front',mode='observation'}={}){
  if(!lesson.views[view])return null;
  const segment=stage===3?lesson.segments[segmentIndex]:null;
  const sample=sectionTeachingPoints(lesson,stage).find(point=>point.id===pointId);
  if(!segment&&!sample)return null;
  const parts=segment?sectionProjectedSegments(lesson,view,mode).filter(part=>part.index===segment.index):[];
  const explicit=parts.find(item=>item.partId===partId);
  const part=explicit??parts.find(item=>!item.visible)??parts[0];
  const t=explicit&&Number.isFinite(partAt)?Math.max(.001,Math.min(.999,partAt)):.5;
  const stroke=part??segment;
  const point=stroke?stroke.span[0].clone().lerp(stroke.span[1],t):sample.point;
  return {view,segment,source:stroke??lesson.segments[sample?.segmentIndex],part,parts,point,
    hit:sectionPointVisibility(lesson,view,point,mode)};
}

export function sectionSourceClass(source) {
  return 'section-source-'+(Object.hasOwn(sourceNames,source)?source:'mesh');
}

function projectedCoincidence(lesson,key,item,mode) {
  const view=lesson.views[key];
  const [a,b]=item.span.map(point=>projectPoint(view.frame,point));
  const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
  if(length<EPS)return '该段在此视图积聚成一个点。';
  const u=(a[0]+b[0])/2,v=(a[1]+b[1])/2;
  const span=Math.max(1,view.extent.max[0]-view.extent.min[0],view.extent.max[1]-view.extent.min[1]);
  const tolerance=span*1e-5;
  const near=([ax,ay],[bx,by])=>{
    const x=bx-ax,y=by-ay,len=Math.hypot(x,y);
    if(len<EPS||Math.abs(dx*y-dy*x)>length*len*.001)return false;
    const along=(u-ax)*x+(v-ay)*y;
    return along>=-tolerance*len&&along<=len*(len+tolerance)&&Math.abs(x*(v-ay)-y*(u-ax))<tolerance*len;
  };
  if(lesson.segments.some(other=>other.index!==item.index
    && near(...other.span.map(point=>projectPoint(view.frame,point)))
    && other.span[0].clone().lerp(other.span[1],.5).distanceTo(item.span[0].clone().lerp(item.span[1],.5))>tolerance)){
    return '本段与另一处截线投在同一位置。重合时优先表达可见线，可在其他视图核对两处来源。';
  }
  if(mode==='observation'&&view.lines.some(line=>line.visible&&near(line.a,line.b)))return '原实体的可见轮廓在此重合。画图时可见轮廓优先，使用其他视图分辨两处来源。';
  return '';
}

export function renderSectionPointMarkers(points,project,selectedId){
  const focusId=points.some(point=>point.id===selectedId)?selectedId:points[0]?.id;
  return points.map(point=>{
    const [x,y]=project(point.point);
    const selected=point.id===selectedId;
    return `<g class="section-point ${point.kind}${selected?' selected':''}" role="button" tabindex="${point.id===focusId?0:-1}" aria-label="${point.badge} ${point.labels.join('、')}" data-section-teaching-point="${point.id}">
      <title>${point.badge} · ${point.labels.join('、')}</title><circle cx="${fmt(x)}" cy="${fmt(y)}" r="${selected?5:3.1}"/>
      ${selected?`<text x="${fmt(x+7)}" y="${fmt(y-7)}">${point.badge}</text>`:''}</g>`;
  }).join('');
}

export function renderSectionProjectionGuides({front,top,left}){
  if(!front||!top||!left)return '';
  const [x,y]=front, [_,yt]=top, [xl]=left;
  return `<g class="section-project-guides" pointer-events="none" aria-hidden="true">
    <path d="M ${fmt(x)},${fmt(y)} V ${fmt(yt)}"/><path d="M ${fmt(x)},${fmt(y)} H ${fmt(xl)}"/>
    <path d="M ${fmt(x)},${fmt(yt)} H ${fmt(xl)} V ${fmt(y)}"/>
    <circle cx="${fmt(xl)}" cy="${fmt(yt)}" r="2.3"/></g>`;
}

export function renderSectionTeaching(lesson,{stage=0,pointId,segmentIndex,partId,partAt,view='front',mode='observation',units=1,unitLabel='模型单位',courseCenter=null,inspection}={}){
  const points=sectionTeachingPoints(lesson,stage);
  const selected=points.find(point=>point.id===pointId);
  const ratio=Number.isFinite(units)?units:1;
  const values=point=>point.toArray().map(value=>fmt(value*ratio)).join('，');
  const options=lesson.segments.length>96
    ? lesson.segments.filter((item,i)=>i%Math.ceil(lesson.segments.length/80)===0||item.index===segmentIndex)
    : lesson.segments;
  const markerHint=lesson.chainCount>5?'点选面板展示前 5 条边界。完整交线仍显示于图中。':'';
  const detail=inspection??sectionTeachingInspection(lesson,{stage,pointId,segmentIndex,partId,partAt,view,mode});
  const hit=stage===3?detail?.hit:null;
  const observation=hit?.ray?` 沿此视向，前方约 ${fmt(hit.ray[0].distanceTo(hit.ray[1])*ratio)} ${unitLabel} 处的蓝色表面挡住这里。`:'';
  const overlap=detail?.source?projectedCoincidence(lesson,view,detail.source,mode):'';
  return `<section class="section-teaching" aria-label="截交线逐点作图">
    <h3>一步一步作出截交线</h3>
    <div class="section-teaching-steps" role="group" aria-label="截交线作图步骤">${SECTION_TEACHING_STEPS.map(([label],index)=>`<button type="button" data-section-teaching-action="stage" data-section-teaching-stage="${index}" aria-pressed="${index===stage}">${label}</button>`).join('')}</div>
    <p>${SECTION_TEACHING_STEPS[stage]?.[1]??''}</p>
    ${stage===0?`<p>${Object.entries(lesson.orientation).map(([key,name])=>`${viewsNames[key]} · ${name}`).join('　')}</p>`:''}
    ${!lesson.segments.length?'<p>当前还没有可追踪的截交线。可移动切面，查看接触前后。</p>':''}
    ${stage>0&&points.length?`<div class="section-teaching-fields"><label>截交点<select data-section-teaching-field="point"><option value="">选择编号</option>${points.map(point=>`<option value="${point.id}"${point.id===pointId?' selected':''}>${point.badge} · ${point.labels.join('、')}</option>`).join('')}</select></label></div>`:''}
    ${selected?`<p class="section-teaching-reading"><strong>${selected.badge} · ${selected.labels.join('、')}</strong>　工作坐标 X、Y、Z 为（${values(selected.point)}）${unitLabel}。${selected.guide?' 三维和投影中的浅蓝线是从形体表面取点的母线。':''}</p>
      ${courseCenter?`<p>换成讲义坐标后，以圆柱轴心作为 X、Y 的零点。该点为（${selected.point.toArray().map((value,i)=>fmt((value-courseCenter[i])*ratio)).join('，')}）${unitLabel}。</p>`:''}
      <ul class="section-teaching-coordinates">${Object.entries(viewsNames).map(([key,name])=>{
        const picked=sectionPointVisibility(lesson,key,selected.point,mode);
        const aligned=points.filter(point=>point.id!==selected.id&&projectPoint(lesson.views[key].frame,point.point).slice(0,2)
          .every((value,i)=>Math.abs(value-picked.projected[i])<EPS));
        const coords=selected.point.toArray();
        const values=({front:[coords[0],coords[2]],top:[coords[0],coords[1]],left:[coords[1],coords[2]]})[key].map(value=>fmt(value*ratio)).join('，');
        return `<li><b>${name}</b> ${axisNames[key]}（${values}）${aligned.length?' · 与 '+aligned.map(point=>point.badge).join('、')+' 重合':''}</li>`;
      }).join('')}<li><b>实形</b> u / v（${projectPoint(lesson.contour.frame,selected.point).slice(0,2).map(value=>fmt(value*ratio)).join('，')}）</li></ul>`:''}
    ${stage>0&&markerHint?`<p>${markerHint}</p>`:''}
    ${stage===3&&options.length?`<div class="section-teaching-fields">
      <label>表达方式<select data-section-teaching-field="mode"><option value="observation"${mode==='observation'?' selected':''}>观察原实体</option><option value="drawing"${mode==='drawing'?' selected':''}>保留切面负侧后观察</option></select></label>
      <label>观察方向<select data-section-teaching-field="view">${Object.entries(viewsNames).map(([key,name])=>`<option value="${key}"${view===key?' selected':''}>${name}</option>`).join('')}</select></label>
      <label>查看线段来源<select data-section-teaching-field="segment"><option value="">从图上点选或选择线段</option>${options.map(item=>`<option value="${item.index}"${item.index===segmentIndex?' selected':''}>${item.index+1} · ${sourceNames[item.source]}</option>`).join('')}</select></label>
      ${detail?.parts.length>1?`<label>此视图的子段<select data-section-teaching-field="part">${detail.parts.map(item=>`<option value="${item.partId}"${item===detail.part?' selected':''}>第 ${item.partIndex+1} 段 · ${item.visible?'可见':'遮挡'}</option>`).join('')}</select></label>`:''}
      </div><p>实线表示可见，虚线表示在所选表达方式下被遮挡。保留侧模式用于对照截线虚实，三视图中原模型的细线仍供定位参考。</p>
      <ul class="section-teaching-legend">${[...new Set(lesson.segments.map(item=>item.source))].map(source=>`<li class="${sectionSourceClass(source)}">${sourceNames[source]}</li>`).join('')}</ul>`:''}
    ${hit?`<p class="section-teaching-reading" data-section-visibility-result role="status"><strong>${sourceNames[detail.source?.source]??'截交点'} · ${viewsNames[view]}</strong>　${detail.part?`线段 ${detail.part.index+1} 的第 ${detail.part.partIndex+1} 子段`:detail.segment?'线段中点':'所选截交点'}${hit.visible?'可见。':'被遮挡。'}${observation}${overlap}</p>`:''}
  </section>`;
}
