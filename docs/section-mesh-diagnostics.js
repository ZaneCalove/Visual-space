import {analyticCutBounds,contourAt,projectPoint,projectionBounds} from './workshop-views-core.js?v=20261202-v29';

const grids=new WeakMap();
const MAX_MARKERS=18;

const world=(frame,local,depth)=>frame.u.clone().multiplyScalar(local[0]).addScaledVector(frame.v,local[1]).addScaledVector(frame.n,depth);

function weldKey(point,tolerance){
  return point.toArray().map(value=>Math.round(value/tolerance)).join(',');
}

function topology(mesh,span) {
  if(grids.has(mesh))return grids.get(mesh);
  const tolerance=Math.max(1e-7,span*1e-6);
  const edges=new Map(),vertices=new Map();
  for(const {points} of mesh.triangles){
    const keys=points.map(point=>weldKey(point,tolerance));
    for(let i=0;i<3;i++){
      vertices.set(keys[i],points[i]);
      const j=(i+1)%3;
      if(keys[i]===keys[j])continue;
      const key=[keys[i],keys[j]].sort().join('|');
      const entry=edges.get(key)??{edge:[points[i],points[j]],count:0};
      entry.count++;
      edges.set(key,entry);
    }
  }
  const counts={boundary:0,nonManifold:0};
  const suspect=[];
  for(const item of edges.values()){
    if(item.count===2)continue;
    if(item.count===1)counts.boundary++;
    else counts.nonManifold++;
    suspect.push(item);
  }
  const result={nodes:[...vertices.values()],suspect,tolerance,counts};
  grids.set(mesh,result);
  return result;
}

function localContact(data,mesh,contour,type,tolerance) {
  const {frame,depth}=contour;
  const signed=point=>frame.n.dot(point)-depth;
  const contacts=data.nodes.filter(point=>Math.abs(signed(point))<=tolerance);
  const planes=mesh.triangles.filter(({points})=>points.every(point=>Math.abs(signed(point))<=tolerance));
  if(type==='point'||type==='line'){
    const candidates=analyticCutBounds(mesh.analytic,frame.n)?.filter(point=>Math.abs(signed(point))<=tolerance)??[];
    if(candidates.length)return {kind:type==='line'?'edge':'point',points:type==='point'?candidates.slice(0,1):candidates.slice(0,2),exact:true};
  }
  if(type==='face'||planes.length)return {kind:'face',points:contacts.slice(0,MAX_MARKERS),exact:type==='face'};
  if(contacts.length===1||type==='point')return {kind:'point',points:contacts.slice(0,1),exact:false};
  if(contacts.length>1||type==='line')return {kind:'edge',points:contacts.slice(0,MAX_MARKERS),exact:false};
  return null;
}

function distanceToSegment(point,edge) {
  const [a,b]=edge;
  const delta=b.clone().sub(a);
  const t=Math.max(0,Math.min(1,point.clone().sub(a).dot(delta)/Math.max(1e-18,delta.lengthSq())));
  const near=a.clone().addScaledVector(delta,t);
  return {nearest:near,distance:point.distanceTo(near)};
}

function closeEdges(data,contour,epsilon) {
  const {n}=contour.frame;
  return data.suspect.flatMap(item=>{
    const [a,b]=item.edge;
    const low=n.dot(a)-contour.depth,high=n.dot(b)-contour.depth;
    if(low>epsilon&&high>epsilon||low<-epsilon&&high<-epsilon)return [];
    const crossing=Math.abs(low-high)>epsilon?a.clone().lerp(b,Math.max(0,Math.min(1,low/(low-high)))):null;
    return [{...item,crossing}];
  });
}

function endpointReport(contour,top,threshold){
  const chains=new Map();
  const degree=new Map(),seen=new Set();
  const key=point=>point.map(value=>Math.round(value*1e5)).join(',');
  for(const span of contour.segments){
    const [a,b]=span.map(point=>key(projectPoint(contour.frame,point).slice(0,2)));
    const id=[a,b].sort().join('|');
    if(a===b||seen.has(id))continue;
    seen.add(id);
    for(const end of [a,b])degree.set(end,(degree.get(end)??0)+1);
  }
  contour.open.forEach((chain,index)=>{
    for(const [end,local] of [['start',chain[0]],['end',chain.at(-1)]]){
      const k=key(local);
      const existing=chains.get(k);
      if(existing){existing.paths.push({index,end});continue;}
      chains.set(k,{local,paths:[{index,end}],degree:degree.get(k)??0});
    }
  });
  const candidates=closeEdges(top,contour,threshold);
  const hits=[...chains.values()].map(item=>{
    const point=world(contour.frame,item.local,contour.depth);
    let closest=null;
    for(const match of candidates){
      const proximity=match.crossing?{nearest:match.crossing,distance:point.distanceTo(match.crossing)}:distanceToSegment(point,match.edge);
      if(!closest||proximity.distance<closest.distance)closest={...proximity,nearbyEdge:match.edge,count:match.count};
    }
    const nearVertex=top.nodes.find(node=>node.distanceToSquared(point)<=threshold**2);
    const linked=closest&&closest.distance<=threshold;
    const kind=linked?(closest.count===1?'free-edge':'non-manifold'):item.degree>2?'branched':nearVertex?'near-contact':'unmatched';
    return {point,local:item.local,kind,degree:item.degree,paths:item.paths,
      ...(linked?{distance:closest.distance,nearest:closest.nearest,nearbyEdge:closest.nearbyEdge}:{}),
      ...(!linked&&nearVertex?{nearest:nearVertex}:{}),
    };
  });
  return {count:hits.length,endpoints:hits.slice(0,MAX_MARKERS)};
}

function nearbyCuts(mesh,contour,bounds,step) {
  return [-1,1].map(sign=>{
    const delta=step*sign;
    const depth=contour.depth+delta;
    if(depth<bounds.min[2]||depth>bounds.max[2])return {delta,depth,state:'outside',loops:0,open:0};
    const trial=contourAt(mesh,contour.frame,depth);
    return {delta,depth,state:trial.open.length?'open':trial.loops.length&&trial.area>0?'closed':'empty',
      loops:trial.loops.length,open:trial.open.length};
  });
}

const descriptions={
  closed:'截平面形成了闭合轮廓，可以核对剖面材料与孔洞。',
  outside:'截平面位于形体范围外。把切面移向实体后再检查。',
  point:'切面只接触一点，目前没有可填充的断面。',
  edge:'切面擦过棱边或母线，目前没有可填充的断面。',
  face:'切面落在一块现有表面上。略微移入后可查看内部断面。',
  empty:'这一位置没有形成截线。切面可能从不相连的形体之间穿过。',
};

export function diagnoseSectionMesh(mesh,contour,classification=null) {
  const bounds=projectionBounds(mesh,contour.frame);
  const span=Math.max(1e-6,...bounds.max.map((value,i)=>value-bounds.min[i]));
  const step=Math.max(span*.002,2e-5);
  const epsilon=Math.max(2e-5,span*5e-6);
  const contactType=classification?.contact;
  const onSupport=Math.min(Math.abs(contour.depth-bounds.min[2]),Math.abs(contour.depth-bounds.max[2]))<=epsilon;
  const completelyOutside=contour.depth<bounds.min[2]-epsilon||contour.depth>bounds.max[2]+epsilon;
  if(contactType==='outside'||(!contactType&&completelyOutside))return {state:'outside',bounds,endpoints:[],contactPoints:[],trials:[],message:descriptions.outside};
  if(!contour.open.length&&contour.loops.length&&!contactType&&!onSupport){
    return {state:'closed',bounds,endpoints:[],contactPoints:[],trials:[],message:descriptions.closed};
  }
  const data=topology(mesh,span);
  const contact=(onSupport||contactType)&&localContact(data,mesh,contour,contactType,epsilon);
  const observed=contour.open.length?endpointReport(contour,data,epsilon):{count:0,endpoints:[]};
  const evidence=observed.endpoints.some(entry=>['free-edge','non-manifold','branched'].includes(entry.kind));
  const state=contact&&(contact.exact||onSupport&&!evidence)?contact.kind:
    contour.open.length?'open':contour.loops.length?'closed':'empty';
  const trials=['open','point','edge','face','empty'].includes(state)?nearbyCuts(mesh,contour,bounds,step):[];
  const suggest=trials.filter(trial=>trial.state==='closed').sort((a,b)=>b.loops-a.loops)[0]??null;
  const message=state==='open'?evidence
    ?'标记处与网格边界或分支相接。可以定位原网格，再决定是否修理模型。'
    :suggest?'邻近位置可以闭合。请对照当前切面是否正好擦过棱边、顶点或模型接缝。'
      :'截线未闭合。标记显示实际断口，建议回到原网格核对。'
    :descriptions[state];
  return {state,bounds,...observed,counts:data.counts,contactPoints:contact?.points??[],trials,suggest,message};
}
