import * as THREE from './vendor/three.module.js';
import {
  coincidentProjectionEdges, firstAngleFrames, inspectModel, inspectProjection, projectPoint,
} from './workshop-views-core.js?v=20261202-v29';

const views = [
  ['front','主视图','X、Z'], ['top','俯视图','X、Y'], ['left','左视图','Y、Z'],
];
const viewDirections = {front:'前方（+Y）',top:'上方（+Z）',left:'左侧（+X）'};
const axisNames = ['X','Y','Z'];
const modes = [['point','点'], ['edge','棱线／轮廓'], ['face','面']];
const relationColors = ['#a8521e','#487446','#2c6391'];
const markerColor = '#aa4c28';
const eps = 1e-6;
const number = value => Number(value.toFixed(3));
const labelPoint = p => p.toArray().map(number).join('，');
const coordKey = p => p.toArray().map(v=>Math.round(v*1e5)).join(',');
const edgeKey = edge => edge.map(coordKey).sort().join('|');
const triangleKey = points => points.map(coordKey).sort().join('|');
const stop = value => Math.max(0, Math.min(1,value));
const deltaLength = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const escape = value => String(value).replace(/[&<>"']/g, character => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
}[character]));

function straightEdges(edges) {
  const original = new Map();
  const nodes = new Map();
  for (const edge of edges) {
    const keys=edge.map(coordKey);
    if (keys[0]===keys[1]) continue;
    const id=edgeKey(edge);
    if (original.has(id)) continue;
    original.set(id,{edge,keys});
    for (let i=0;i<2;i++) {
      if (!nodes.has(keys[i])) nodes.set(keys[i],{point:edge[i],adjacent:[]});
      nodes.get(keys[i]).adjacent.push(id);
    }
  }
  const straight = (one,two,key) => {
    const node=nodes.get(key);
    const direction=id=>{
      const {edge,keys}=original.get(id);
      return edge[keys[0]===key ? 1 : 0].clone().sub(node.point).normalize();
    };
    return direction(one).dot(direction(two)) < -1+1e-8;
  };
  const visited = new Set();
  function extend(start, previous) {
    let key=start;
    while (nodes.get(key).adjacent.length===2) {
      const next=nodes.get(key).adjacent.find(id=>id!==previous);
      if (visited.has(next) || !straight(previous,next,key)) break;
      visited.add(next);
      const keys=original.get(next).keys;
      key=keys[keys[0]===key ? 1 : 0];
      previous=next;
    }
    return nodes.get(key).point;
  }
  const merged=[];
  for (const [id,{keys}] of original) {
    if (visited.has(id)) continue;
    visited.add(id);
    merged.push(keys.map(key=>extend(key,id)));
  }
  return merged;
}

function markSurfaceKinds(mesh,model) {
  if (!mesh.smooth) return;
  const geometry=model.geometry;
  const positions=geometry?.attributes.position;
  const normals=geometry?.attributes.normal;
  if (!positions || !normals) {
    mesh.triangles.forEach(triangle=>{ triangle.curved=true; });
    return;
  }
  const index=geometry.index;
  const surfaces=geometry.userData.surfaces;
  const lookup=new Map(mesh.triangles.map(triangle=>[triangleKey(triangle.points),triangle]));
  for (let offset=0;offset<(index?.count??positions.count);offset+=3) {
    const indices=[offset,offset+1,offset+2].map(i=>index?index.getX(i):i);
    const points=indices.map(i=>new THREE.Vector3().fromBufferAttribute(positions,i));
    const triangle=lookup.get(triangleKey(points));
    if (!triangle) continue;
    triangle.curved=surfaces?.[offset/3]?.smooth??indices.some(i=>{
      const normal=new THREE.Vector3().fromBufferAttribute(normals,i).normalize();
      return Math.abs(normal.dot(triangle.normal))<1-1e-5;
    });
    if (!triangle.curved) {
      const normal=new THREE.Vector3().fromBufferAttribute(normals,indices[0]).normalize();
      if (normal.dot(triangle.normal)>1-1e-5) triangle.normal=normal;
    }
  }
}

function holeBoundaries(model) {
  return (model.workshopHoles??[]).flatMap(hole=>{
    if (!['through','blind'].includes(hole.type)) return [];
    const axis=new THREE.Vector3(...hole.direction).normalize();
    const start=new THREE.Vector3(...hole.entry);
    const radius=hole.diameter/2;
    const rings=[{center:start,axis,radius,label:`${hole.type==='through'?'通孔':'盲孔'}孔口边界`}];
    if (hole.depth>0 && !hole.uncertainDepth) {
      rings.push({center:start.clone().addScaledVector(axis,hole.depth),axis,radius,
        label:hole.type==='through'?'通孔出口边界':'盲孔孔底边界'});
    }
    return rings;
  });
}

function edgeOrigin(span,model,rings) {
  const ring=rings.find(({center,axis,radius})=>
    span[0].distanceTo(span[1])<radius*.33&&span.every(p=>{
      const fromCenter=p.clone().sub(center);
      const axial=fromCenter.dot(axis);
      return Math.abs(axial)<.001&&Math.abs(fromCenter.length()-radius)<Math.max(.0001,radius*.006);
    }));
  if (ring) return {type:ring.label,source:'hole-boundary',sampled:true};
  if (model.sourceOrientation || (!model.edgePositions&&!model.heights&&!model.type&&!model.workshopMachining)) {
    return {type:'网格边',source:'mesh-edge',sampled:true};
  }
  if (model.smooth) return {type:'实体边界段',source:'feature',sampled:true};
  return {type:'实体棱边',source:'feature',sampled:false};
}

function connectedFaces(triangles,fromImport) {
  const parents=triangles.map((_,index)=>index);
  const shared=new Map();
  function find(index) {
    while (parents[index]!==index) {
      parents[index]=parents[parents[index]];
      index=parents[index];
    }
    return index;
  }
  triangles.forEach(({points,normal},index)=>{
    const plane=coordKey(normal)+' '+Math.round(normal.dot(points[0])*1e5)+' '+Boolean(triangles[index].curved);
    for (let side=0;side<3;side++) {
      const key=plane+' '+edgeKey([points[side],points[(side+1)%3]]);
      if (shared.has(key)) parents[find(index)]=find(shared.get(key));
      else shared.set(key,index);
    }
  });
  const groups=new Map();
  triangles.forEach((triangle,index)=>{
    const root=find(index);
    if (!groups.has(root)) groups.set(root,[]);
    groups.get(root).push(triangle);
  });
  const list=[...groups.values()].map(members=>{
    const representative=members.reduce((a,b)=>a.area>=b.area?a:b);
    const normal=representative.normal;
    const point=representative.points.reduce((sum,p)=>sum.add(p),new THREE.Vector3()).multiplyScalar(1/3);
    const area=members.reduce((sum,triangle)=>sum+triangle.area,0);
    const curved=Boolean(representative.curved);
    const edges=new Map();
    for (const {points} of members) {
      for (let side=0;side<3;side++) {
        const edge=[points[side],points[(side+1)%3]], key=edgeKey(edge);
        if (edges.has(key)) edges.delete(key);
        else edges.set(key,edge);
      }
    }
    return {members,normal,point,area,curved,fromImport,edges:[...edges.values()]};
  }).sort((a,b)=>b.area-a.area);
  const byTriangle=new Map();
  list.forEach(({members},index)=>{
    members.forEach(triangle=>byTriangle.set(triangleKey(triangle.points),index));
  });
  return {list,byTriangle};
}

export function createProjectionInspection(model) {
  const mesh=inspectModel(model);
  markSurfaceKinds(mesh,model);
  mesh.edges=straightEdges(mesh.edges);
  const frames=firstAngleFrames('front');
  const projected=Object.fromEntries(views.map(([key])=>[key,inspectProjection(mesh,frames[key])]));
  const rings=holeBoundaries(model);
  const edges=mesh.edges.map(span=>({span,...edgeOrigin(span,model,rings)}));
  const byEdge=new Map(edges.map(({span},index)=>[edgeKey(span),index]));
  for (const [key,view] of Object.entries(projected)) {
    view.lineIndex=new Map();
    for (const [index,line] of view.lines.entries()) {
      if (!byEdge.has(line.edgeId)) {
        if (line.type!=='曲面轮廓') continue;
        edges.push({span:null,type:'曲面轮廓',source:'silhouette',sampled:true,origin:key});
        byEdge.set(line.edgeId,edges.length-1);
      }
      const feature=edges[byEdge.get(line.edgeId)];
      if (feature.type==='曲面轮廓'&&feature.origin===key) {
        const first=feature.span?.[0]??line.span[0];
        feature.span=[first,line.span[1]];
      }
      if (!view.lineIndex.has(line.edgeId)) view.lineIndex.set(line.edgeId,[]);
      view.lineIndex.get(line.edgeId).push(index);
    }
  }
  edges.forEach(feature=>{
    feature.id=edgeKey(feature.span);
  });
  const points=new Map();
  for (const {span,sampled} of edges) {
    for (const point of span) {
      const key=coordKey(point);
      if (!points.has(key)) points.set(key,{point,sampled});
      else if (!sampled) points.get(key).sampled=false;
    }
  }
  const faces=connectedFaces(mesh.triangles,Boolean(model.sourceOrientation));
  const sizes=projected.front.extent;
  const depthTolerance=Math.max(eps,Math.max(...sizes.max.map((value,i)=>value-sizes.min[i]))*1e-5);
  return {mesh,projected,byEdge,byTriangle:faces.byTriangle,depthTolerance,mmPerUnit:model.mmPerUnit,entities:{
    point:[...points.values()],edge:edges,face:faces.list,
  }};
}

function validateSelection(selection,data) {
  if (!selection || !Object.hasOwn(data.entities,selection.kind)) return null;
  const {kind,index}=selection;
  if (!Number.isInteger(index) || !data.entities[kind][index]) return null;
  const view=views.some(([key])=>key===selection.view) ? selection.view : 'front';
  const t=Number.isFinite(selection.t) ? number(stop(selection.t)) : .5;
  return {kind,index,view,...(kind==='edge' ? {t} : {})};
}

function pointOnFeature(selection,feature) {
  return selection.kind==='edge' ? feature.span[0].clone().lerp(feature.span[1],selection.t) : feature.point;
}

function positionOnSegment(a,b,point) {
  const dx=b[0]-a[0], dy=b[1]-a[1];
  const length2=dx*dx+dy*dy;
  const t=length2>0 ? stop(((point[0]-a[0])*dx+(point[1]-a[1])*dy)/length2) : 0;
  return {t,distance:Math.hypot(point[0]-a[0]-t*dx,point[1]-a[1]-t*dy)};
}

function sourceFraction(feature,point) {
  const from=feature.span[0], direction=feature.span[1].clone().sub(from);
  return stop(point.clone().sub(from).dot(direction)/direction.lengthSq());
}

function getHit(data,key,point) {
  const view=data.projected[key], projected=projectPoint(view.frame,point);
  const closest=view.nearest(projected);
  const distance=closest.depth-projected[2];
  const blocked=closest.face&&distance>data.depthTolerance;
  if (!blocked) return {projected,face:null,ray:null};
  const hit=point.clone().addScaledVector(view.frame.n,distance);
  const faceIndex=data.byTriangle.get(triangleKey(closest.face.points));
  return {projected,face:closest.face,faceIndex,distance,ray:[point,hit]};
}

function planeType(face,view) {
  if (face.curved || face.fromImport) return '局部网格的投影（近似）';
  const perpendicular=Math.abs(face.normal.dot(view.frame.n));
  if (perpendicular<eps) return '积聚成线';
  if (perpendicular>1-eps) return '反映实形';
  return '反映缩小的形状';
}

function edgeParts(feature,view) {
  return (view.lineIndex.get(feature.id)??[]).map(index=>view.lines[index]);
}

function viewResult(data,key,selection,feature,point) {
  const view=data.projected[key];
  const {face:obstruction}=getHit(data,key,point);
  if (selection.kind==='point') return obstruction ? '投影点被遮挡' : '投影点可见';
  if (selection.kind==='face') return `${planeType(feature,view)} · 取样点${obstruction?'被遮挡':'可见'}`;
  const [a,b]=feature.span.map(p=>projectPoint(view.frame,p));
  if (deltaLength(a,b)<eps) return `积聚成点 · ${obstruction?'被遮挡':'可见'}`;
  const parts=edgeParts(feature,view);
  if (!parts.length) return '曲面上的对应轨迹';
  const ends=parts.some(part=>part.visible);
  const hidden=parts.some(part=>!part.visible);
  const name=feature.type==='曲面轮廓'?'轮廓':'棱线';
  return ends&&hidden ? `${name}局部被挡` : ends ? `可见${name}` : `被遮挡的${name}`;
}

function displayName(kind,index,feature) {
  if (kind==='point') return `${index+1} · ${feature.sampled?'网格采样点':'端点'}（${labelPoint(feature.point)}）`;
  if (kind==='edge') return `${index+1} · ${feature.type}${feature.origin? '（'+views.find(([key])=>key===feature.origin)[1]+'）':''}`;
  return `${index+1} · ${faceName(feature)}`;
}

function faceName(feature) {
  if (feature.curved) return '曲面网格片';
  if (feature.fromImport) return '导入网格面片';
  const labels=['垂直于 X 的面','垂直于 Y 的面','水平面'];
  const axis=feature.normal.toArray().findIndex(value=>Math.abs(value)>1-eps);
  return labels[axis]??'斜面';
}

function availableViews(stage) {
  return views.slice(0,Math.max(0,Math.min(3,stage))).map(([key])=>key);
}

export function layoutFor(svg) {
  const {projectionScale,projectionOx,projectionOy,projectionGap}=svg.dataset;
  const [scale,ox,oy,gap]=[projectionScale,projectionOx,projectionOy,projectionGap].map(Number);
  if (![scale,ox,oy,gap].every(Number.isFinite) || scale<=0) return null;
  const offsets={front:[ox-gap,oy-gap],top:[ox-gap,oy+gap],left:[ox+gap,oy-gap]};
  return {scale,offsets,
    map:(key,point)=>offsets[key].map((origin,i)=>origin+point[i]*scale),
    invert:(key,point)=>offsets[key].map((origin,i)=>(point[i]-origin)/scale),
  };
}

const svgPoint = point => point.map(number).join(' ');
function drawSegments(segments,className) {
  return segments.length
    ? `<path d="${segments.map(([a,b])=>`M${svgPoint(a)}L${svgPoint(b)}`).join(' ')}" class="${className}"/>`
    : '';
}

function drawProjection(data,selection,stage,layout) {
  const feature=data.entities[selection.kind][selection.index];
  const point=pointOnFeature(selection,feature);
  const ready=availableViews(stage);
  const placed={};
  let markup='';
  for (const key of ready) {
    const view=data.projected[key];
    const map=p=>layout.map(key,projectPoint(view.frame,p));
    const hit=getHit(data,key,point);
    const uv=layout.map(key,hit.projected);
    placed[key]=uv;
    if (selection.kind==='edge') {
      const parts=edgeParts(feature,view);
      if (parts.length) {
        const visible=parts.filter(part=>part.visible);
        const hidden=parts.filter(part=>!part.visible);
        markup+=drawSegments(visible.map(line=>[layout.map(key,line.a),layout.map(key,line.b)]),'pi-visible');
        markup+=drawSegments(hidden.map(line=>[layout.map(key,line.a),layout.map(key,line.b)]),'pi-hidden-line');
      } else if (deltaLength(...feature.span.map(map))>eps) {
        markup+=drawSegments([feature.span.map(map)],'pi-reference');
      }
    } else if (selection.kind==='face') {
      if (planeType(feature,view)!=='积聚成线') {
        const fills=feature.members.map(({points})=>`M${points.map(map).map(svgPoint).join('L')}Z`);
        markup+=`<path d="${fills.join(' ')}" class="pi-face"/>`;
      }
      markup+=drawSegments(feature.edges.map(edge=>edge.map(map)),'pi-face-border');
    }
    markup+=`<circle cx="${number(uv[0])}" cy="${number(uv[1])}" r="4.2" class="pi-projection-dot${hit.ray?' pi-probe-hidden':''}"/>`;
    markup+=`<text x="${number(uv[0]+6)}" y="${number(uv[1]-6)}" class="pi-marker-label">${{front:'P′',top:'P',left:'P″'}[key]}</text>`;
  }
  const guides=[];
  if (placed.front&&placed.top) guides.push([placed.front,placed.top,relationColors[0]]);
  if (placed.front&&placed.left) guides.push([placed.front,placed.left,relationColors[1]]);
  if (placed.top&&placed.left) {
    const turn=[placed.left[0],placed.top[1]];
    guides.push([placed.top,turn,relationColors[2]],[turn,placed.left,relationColors[2]]);
  }
  const lines=guides.map(([a,b,color])=>`<path d="M${svgPoint(a)}L${svgPoint(b)}" class="pi-guide" stroke="${color}"/>`).join('');
  return lines+markup;
}

function closestInProjection(data,key,kind,point,tolerance,showHidden) {
  const view=data.projected[key];
  if (kind==='face') {
    const {face}=view.nearest(point);
    if (!face) return null;
    const index=data.byTriangle.get(triangleKey(face.points));
    return index===undefined ? null : {kind,index,view:key};
  }
  if (kind==='point') {
    const matches=[];
    data.entities.point.forEach((feature,index)=>{
      const p=projectPoint(view.frame,feature.point);
      const distance=deltaLength(point,p);
      if (distance<=tolerance) matches.push({index,distance,depth:p[2]});
    });
    matches.sort((a,b)=>Math.abs(a.distance-b.distance)>eps ? a.distance-b.distance : b.depth-a.depth);
    return matches.length ? {kind,index:matches[0].index,view:key} : null;
  }
  let best=null;
  view.lines.forEach((line,index)=>{
    if (!showHidden&&!line.visible) return;
    const hit=positionOnSegment(line.a,line.b,point);
    if (hit.distance>tolerance) return;
    if (!best || hit.distance<best.distance-eps || (Math.abs(hit.distance-best.distance)<eps&&line.visible&&!best.line.visible)) {
      best={line,index,...hit};
    }
  });
  if (!best) return null;
  const coincident=coincidentProjectionEdges(view,best.index,best.t,tolerance*.15).find(hit=>showHidden||hit.visible);
  const line=coincident ? view.lines[coincident.index] : best.line;
  const t=coincident?.t??best.t;
  const index=data.byEdge.get(line.edgeId);
  if (index===undefined) return null;
  return {kind,index,view:key,t:sourceFraction(data.entities.edge[index],line.span[0].clone().lerp(line.span[1],t))};
}

function overlapChoices(data,selection,feature,point) {
  const view=data.projected[selection.view];
  if (selection.kind==='point') {
    const origin=projectPoint(view.frame,point);
    return data.entities.point.flatMap(({point},index)=>{
      const p=projectPoint(view.frame,point);
      return deltaLength(p,origin)<eps ? [{...selection,index,depth:p[2],label:labelPoint(point)}] : [];
    }).sort((a,b)=>b.depth-a.depth);
  }
  if (selection.kind!=='edge') return [];
  const projected=projectPoint(view.frame,point);
  let current;
  for (const index of view.lineIndex.get(feature.id)??[]) {
    const line=view.lines[index];
    const hit=positionOnSegment(line.a,line.b,projected);
    if (hit.distance<eps) { current={index,t:hit.t}; break; }
  }
  if (!current) return [];
  return coincidentProjectionEdges(view,current.index,current.t,eps*8).flatMap(choice=>{
    const line=view.lines[choice.index];
    const index=data.byEdge.get(line.edgeId);
    if (index===undefined) return [];
    const target=data.entities.edge[index];
    return [{...selection,index,t:sourceFraction(target,line.span[0].clone().lerp(line.span[1],choice.t)),
      label:`${index+1} · ${target.type} · ${choice.visible?'可见':'被挡'}`}];
  });
}

function rayFromCanvas(viewer,ray,x,y) {
  const canvas=viewer.renderer.domElement;
  const bounds=canvas.getBoundingClientRect();
  viewer.scene.updateMatrixWorld();
  viewer.camera.updateMatrixWorld();
  const ndc=new THREE.Vector2((x-bounds.left)/bounds.width*2-1,-(y-bounds.top)/bounds.height*2+1);
  ray.setFromCamera(ndc,viewer.camera);
  return ray.intersectObject(viewer.mesh,false)[0];
}

export function closestInSpace(viewer,data,kind,x,y,tolerance) {
  const ray=new THREE.Raycaster();
  const hit=rayFromCanvas(viewer,ray,x,y);
  if (kind==='face') {
    if (!hit?.face) return null;
    const position=viewer.mesh.geometry.attributes.position;
    const points=['a','b','c'].map(key=>new THREE.Vector3().fromBufferAttribute(position,hit.face[key]));
    const index=data.byTriangle.get(triangleKey(points));
    return index===undefined ? null : {kind,index,view:'front'};
  }
  const bounds=viewer.renderer.domElement.getBoundingClientRect();
  const screen=point=>{
    const p=viewer.mesh.localToWorld(point.clone()).project(viewer.camera);
    return [bounds.left+(p.x+1)*bounds.width/2,bounds.top+(1-p.y)*bounds.height/2];
  };
  const pointer=[x,y], matches=[];
  for (const [index,feature] of data.entities[kind].entries()) {
    let result,point;
    if (kind==='point') {
      point=feature.point;
      result={distance:deltaLength(pointer,screen(point))};
    } else {
      const [a,b]=feature.span;
      result=positionOnSegment(screen(a),screen(b),pointer);
      point=a.clone().lerp(b,result.t);
    }
    if (result.distance<=tolerance) matches.push({index,point,...result});
  }
  matches.sort((a,b)=>a.distance-b.distance);
  for (const result of matches.slice(0,24)) {
    const screenPoint=screen(result.point);
    const obstruction=rayFromCanvas(viewer,ray,...screenPoint);
    if (obstruction) {
      const world=viewer.mesh.localToWorld(result.point.clone());
      const depth=world.sub(ray.ray.origin).dot(ray.ray.direction);
      if (depth-obstruction.distance>viewer.size*.004) continue;
    }
    return {kind,index:result.index,view:'front',t:result.t};
  }
  return null;
}

function createHighlight(viewer,data,selection,feature,point) {
  if (!viewer?.mesh || viewer.disposed) return null;
  const group=new THREE.Group();
  const size=viewer.size;
  const marker=new THREE.Mesh(new THREE.SphereGeometry(size*.018,16,12),
    new THREE.MeshBasicMaterial({color:markerColor,depthTest:false}));
  marker.position.copy(point);
  marker.renderOrder=55;
  group.add(marker);
  function stick([a,b],color) {
    const length=a.distanceTo(b);
    if (length<eps) return;
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(size*.006,size*.006,length,7),
      new THREE.MeshBasicMaterial({color,depthTest:false}));
    mesh.position.copy(a).lerp(b,.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),b.clone().sub(a).normalize());
    mesh.renderOrder=54;
    group.add(mesh);
  }
  function shade(triangles,color) {
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(triangles.flatMap(({points})=>points.flatMap(p=>p.toArray())),3));
    const material=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.30,depthTest:false,depthWrite:false,side:THREE.DoubleSide});
    const mesh=new THREE.Mesh(geometry,material);
    mesh.renderOrder=52;
    group.add(mesh);
  }
  if (selection.kind==='edge') stick(feature.span,markerColor);
  if (selection.kind==='face') shade(feature.members,markerColor);
  const hit=getHit(data,selection.view,point);
  if (hit.ray) {
    const index=data.byTriangle.get(triangleKey(hit.face.points));
    const blocker=data.entities.face[index];
    shade(blocker?.members??[hit.face],0x326b98);
    stick(hit.ray,0x326b98);
  }
  viewer.mesh.add(group);
  return group;
}

function disposeGroup(group) {
  if (!group) return;
  group.removeFromParent();
  group.traverse(object=>{object.geometry?.dispose();object.material?.dispose();});
}

export function listenForClick(element,handler,listeners) {
  if (!element) return;
  let start=null;
  element.addEventListener('pointerdown',event=>{
    if (event.button!==0||!event.isPrimary) { start=null; return; }
    start={id:event.pointerId,point:[event.clientX,event.clientY]};
  },{signal:listeners});
  element.addEventListener('pointercancel',()=>{start=null;},{signal:listeners});
  element.addEventListener('pointerup',event=>{
    const pointer=[event.clientX,event.clientY];
    const click=start&&start.id===event.pointerId&&deltaLength(pointer,start.point)<7;
    start=null;
    if (click) handler(event);
  },{signal:listeners});
}

export function viewWithKeys(viewer,event) {
  if (event.ctrlKey||event.metaKey||event.altKey) return;
  const {camera,controls}=viewer;
  const angle=event.shiftKey ? .24 : .12;
  const turns={
    ArrowLeft:[-angle,0], ArrowRight:[angle,0], ArrowUp:[0,-angle], ArrowDown:[0,angle],
  };
  const zoomIn=event.key==='+'||event.key==='=';
  const zoomOut=event.key==='-'||event.key==='−';
  const turn=Object.hasOwn(turns,event.key)?turns[event.key]:null;
  if (!turn&&!zoomIn&&!zoomOut&&event.key!=='Home') return;
  event.preventDefault();
  viewer.auto=false;
  if (event.key==='Home') {
    viewer.reset();
  } else if (turn) {
    const basis=new THREE.Quaternion().setFromUnitVectors(camera.up.clone().normalize(),new THREE.Vector3(0,1,0));
    const offset=camera.position.clone().sub(controls.target).applyQuaternion(basis);
    const direction=new THREE.Spherical().setFromVector3(offset);
    direction.theta+=turn[0];
    direction.phi+=turn[1];
    direction.makeSafe();
    offset.setFromSpherical(direction).applyQuaternion(basis.invert());
    camera.position.copy(controls.target).add(offset);
    controls.update();
  } else {
    const zoom=camera.zoom*(zoomIn?1.14:1/1.14);
    camera.zoom=Math.min(controls.maxZoom,Math.max(controls.minZoom,zoom));
    camera.updateProjectionMatrix();
  }
}

const hints = {
  point:'点三视图或立体中的端点，也可从列表选择。橙色 P 是选中的实际几何位置。',
  edge:'点三视图中的一条线，或轻点立体上的棱。拖动仍可旋转立体。',
  face:'点立体表面或三视图内的面。结果显示这个面的投影形状和取样点的遮挡情况。',
};

function explainFeature(data,selection,feature,hit,overlaps) {
  const view=data.projected[selection.view];
  const viewLabel=views.find(([key])=>key===selection.view)[1];
  const {kind}=selection;
  let origin;
  if(kind==='edge'){
    origin={
      silhouette:'这条轮廓随观察方向改变，来自曲面朝向的过渡处。',
      'hole-boundary':feature.type+'来自孔壁与相邻表面的边界。圆边在此用短线段近似。',
      'mesh-edge':'这段线来自网格上的边。原始 CAD 的特征名称需要另行核对。',
      feature:feature.sampled?'这段线来自实体边界。曲线用若干网格线段近似。':'这段线来自模型的实体棱边，可切换标准方向追踪同一条棱。',
    }[feature.source];
  }else if(kind==='face'){
    origin=feature.curved||feature.fromImport?'当前以局部网格面片的投影和取样点判断。':`${faceName(feature)}在${viewLabel}${planeType(feature,view)}。`;
  }else origin=feature.sampled?'P 是从网格边取到的端点。':'P 是模型中的端点。观察另外两幅图中的 P 可以查出三个坐标。';

  const activePart=kind==='edge'?edgeParts(feature,view).find(line=>positionOnSegment(line.a,line.b,hit.projected).distance<eps):null;
  const gap=hit.ray?data.mmPerUnit?`约 ${number(hit.distance*data.mmPerUnit)} mm`:`约 ${number(hit.distance)} 模型单位`:'';
  const blocked=hit.ray?`外侧视线先碰到${data.entities.face[hit.faceIndex]?faceName(data.entities.face[hit.faceIndex]):'网格表面'}，与 P 相距${gap}。蓝色射线连到这处遮挡。`
    :'沿当前观察方向，P 前方未找到更近的表面。';
  const display=kind==='edge'?(activePart?
    activePart.visible?'取样处存在可见实线。':'取样处被遮挡，对应虚线。'
    :'这处在当前视图可积聚成点，或只作为追踪参考显示。'):'';
  const coincidence=overlaps.length>1?`这里有 ${overlaps.length} 处几何投到同一位置。图样通常优先画近处的可见线，可用「同处重影」列表查看各自来源。`:'';
  return `<div class="pi-provenance">
    <p><strong>几何来源</strong> ${escape(origin??'当前对象来自模型几何。')}</p>
    <p><strong>${viewLabel}如何显示</strong> ${display}${escape(blocked)}</p>
    ${coincidence?`<p><strong>重影</strong> ${coincidence}</p>`:''}
  </div>`;
}

export function mountProjectionInspector(host,{projection,model,viewer,initialSelection,onChange,onMeasure,createInspection=createProjectionInspection}={}) {
  const events=new AbortController();
  const {signal}=events;
  let data,selection,highlight,pickEvents,listMode,stage=4,mode='edge',overlaps=[];
  host.classList.add('projection-inspector');
  host.innerHTML=`<div class="pi-heading"><h3>追踪点、棱线和面</h3>
    <div class="pi-mode" role="group" aria-label="追踪对象类型">${modes.map(([kind,label])=>
      `<button type="button" data-pi-mode="${kind}" aria-pressed="false">${label}</button>`).join('')}</div></div>
    <p class="pi-hint" data-pi-hint></p>
    <div class="pi-pickers"><label>从要素列表选择<select data-pi-choice></select></label>
      <label data-pi-overlap-row hidden>同处重影<select data-pi-overlap></select></label>
      <button type="button" data-pi-clear disabled>清除选择</button></div>
    <p class="pi-note" data-pi-message role="status" aria-live="polite"></p>
    <div class="pi-result" data-pi-result hidden></div>`;
  const find=key=>host.querySelector(`[data-pi-${key}]`);
  const choice=find('choice');
  const message=find('message');
  const output=find('result');
  const listPlaceholder=()=>{listMode=null; choice.replaceChildren(new Option('打开要素列表',''));};
  const candidateModes=[...host.querySelectorAll('[data-pi-mode]')];

  function ensureData() {
    if (data) return true;
    try { data=createInspection(model); return true; }
    catch {
      message.textContent='当前模型没有可追踪的实体表面。可选择另一个模型或回到投影观察。';
      return false;
    }
  }

  function updateList() {
    if (listMode===mode) return;
    if (!ensureData()) return;
    const list=data.entities[mode];
    const items=list.map((feature,index)=>new Option(displayName(mode,index,feature),String(index)));
    choice.replaceChildren(new Option(items.length?'请选择要素':'当前没有此类要素',''),...items);
    choice.value=selection?.kind===mode ? String(selection.index) : '';
    listMode=mode;
  }

  function updateMode() {
    find('hint').textContent=hints[mode];
    candidateModes.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.piMode===mode)));
  }

  function refresh(nextStage=stage) {
    stage=nextStage;
    projection.dataset.piSelectable=String(stage>0);
    const svg=projection.querySelector('svg');
    if (!svg) return;
    svg.querySelector('.pi-overlay')?.remove();
    if (!selection || !svg.dataset.projectionScale) return;
    const layout=layoutFor(svg);
    if (!layout) return;
    const group=document.createElementNS('http://www.w3.org/2000/svg','g');
    group.setAttribute('class','pi-overlay');
    group.setAttribute('aria-hidden','true');
    group.innerHTML=drawProjection(data,selection,stage,layout);
    svg.append(group);
  }

  function present() {
    const clear=find('clear');
    output.hidden=clear.disabled=!selection;
    find('overlap-row').hidden=true;
    choice.value=selection?.kind===mode ? String(selection.index) : '';
    disposeGroup(highlight);
    highlight=null;
    if (!selection) { output.innerHTML=''; refresh(); return; }
    const feature=data.entities[selection.kind][selection.index];
    const point=pointOnFeature(selection,feature);
    const hit=getHit(data,selection.view,point);
    overlaps=overlapChoices(data,selection,feature,point);
    if (overlaps.length>1) {
      find('overlap-row').hidden=false;
      const list=find('overlap');
      list.replaceChildren(...overlaps.map(({label},i)=>new Option(`${i+1} · ${label}`,String(i))));
      list.value=String(overlaps.findIndex(candidate=>candidate.index===selection.index));
    }
    const title=escape(displayName(selection.kind,selection.index,feature));
    const approximate=feature.sampled||feature.curved||feature.fromImport;
    output.innerHTML=`<p><strong>${title}</strong>${selection.kind!=='point'?` · 取样点 P（${labelPoint(point)}）`:''}
      <span>坐标为模型单位${approximate?'，曲面按网格近似':''}</span></p>
      <div class="pi-view-list" role="group" aria-label="切换观察方向的遮挡说明">
        ${views.map(([key,label,axes])=>`<button type="button" data-pi-view="${key}" aria-pressed="${key===selection.view}"><strong>${label}</strong>
          <span>保留 ${axes} · ${viewResult(data,key,selection,feature,point)}</span></button>`).join('')}</div>
      ${explainFeature(data,selection,feature,hit,overlaps)}
      ${onMeasure&&selection.kind==='edge'&&feature.source!=='silhouette'?'<button type="button" class="measure-edge" data-measure-edge>量这段的实长与倾角</button>':''}`;
    output.querySelector('[data-measure-edge]')?.addEventListener('click',()=>onMeasure(data,feature.span));
    highlight=createHighlight(viewer,data,selection,feature,point);
    message.textContent=`已选择${modes.find(([kind])=>kind===selection.kind)[1]}，P 的坐标为（${labelPoint(point)}）。`;
    refresh();
  }

  function setSelection(next,user=false) {
    const valid=next&&ensureData()?validateSelection(next,data):null;
    if (JSON.stringify(selection??null)===JSON.stringify(valid)) return;
    selection=valid;
    if (selection) { mode=selection.kind; updateMode(); updateList(); }
    else message.textContent='';
    present();
    if (user) onChange?.(selection?{...selection}:null);
  }


  function projectionClick(event) {
    const svg=projection.querySelector('svg'), ctm=svg?.getScreenCTM();
    const layout=svg&&layoutFor(svg);
    const ready=availableViews(stage);
    if (!ready.length || !layout || !ctm || !ensureData()) return;
    const p=svg.createSVGPoint();
    p.x=event.clientX; p.y=event.clientY;
    const local=p.matrixTransform(ctm.inverse());
    const radius=event.pointerType==='touch'?15:9;
    const tolerance=radius/Math.hypot(ctm.a,ctm.b)/layout.scale;
    for (const key of ready) {
      const point=layout.invert(key,[local.x,local.y]);
      const {min,max}=data.projected[key].extent;
      if (point.some((value,i)=>value<min[i]-tolerance||value>max[i]+tolerance)) continue;
      const found=closestInProjection(data,key,mode,point,tolerance,svg.dataset.projectionHidden!=='false');
      if (found) { setSelection(found,true); return; }
    }
    message.textContent='这次没有点中当前类型的要素。可换一种类型，或在下拉列表选择。';
  }

  function attachViewer() {
    pickEvents?.abort();
    pickEvents=new AbortController();
    const canvas=viewer?.renderer?.domElement;
    if (!canvas) return;
    canvas.setAttribute('data-pi-canvas','');
    canvas.setAttribute('aria-label','三维模型。拖动或用方向键旋转。用加减键缩放，Home 键复位。');
    canvas.addEventListener('keydown',event=>viewWithKeys(viewer,event),{signal:pickEvents.signal});
    listenForClick(canvas,event=>{
      if (!ensureData()) return;
      const radius=event.pointerType==='touch'?15:9;
      const found=closestInSpace(viewer,data,mode,event.clientX,event.clientY,radius);
      if (found) setSelection(found,true);
      else message.textContent='附近没有可点选的要素。可以转动立体、切换类型，或从列表选择。';
    },pickEvents.signal);
  }

  find('choice').addEventListener('focus',updateList,{signal});
  find('choice').addEventListener('change',()=>{
    const index=choice.value;
    setSelection(index===''?null:{kind:mode,index:Number(index),view:selection?.view},true);
  },{signal});
  find('overlap').addEventListener('change',()=>setSelection(overlaps[Number(find('overlap').value)],true),{signal});
  host.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if (!button) return;
    const {piMode,piView}=button.dataset;
    if (piMode&&piMode!==mode) { mode=piMode; updateMode(); updateList(); }
    if (piView&&selection) {
      const restoreFocus=document.activeElement===button;
      setSelection({...selection,view:piView},true);
      if (restoreFocus) host.querySelector(`[data-pi-view="${piView}"]`)?.focus({preventScroll:true});
    }
    if (button.hasAttribute('data-pi-clear')) setSelection(null,true);
  },{signal});
  listenForClick(projection,projectionClick,signal);
  updateMode();
  listPlaceholder();
  attachViewer();
  if (initialSelection) setSelection(initialSelection);
  return {
    refresh,
    setModel(next,nextViewer) {
      const nextDiff=next!==model;
      if (nextDiff) { data=null; selection=null; listPlaceholder(); message.textContent=''; }
      model=next; viewer=nextViewer;
      attachViewer();
      if (nextDiff&&document.activeElement===choice) updateList();
      present();
    },
    inspection:()=>ensureData()?data:null,
    getSelection:()=>selection?{...selection}:null,
    setSelection,
    dispose() {
      events.abort();
      pickEvents.abort();
      disposeGroup(highlight);
      projection.querySelector('.pi-overlay')?.remove();
      delete projection.dataset.piSelectable;
      viewer?.renderer?.domElement?.removeAttribute('data-pi-canvas');
    },
  };
}
