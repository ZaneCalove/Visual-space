import * as THREE from './vendor/three.module.js';
import {analyticProjections} from './primitives.js';
import {OrbitControls} from './vendor/OrbitControls.js';
import {createImportedMesh,prepareMeshImport,disposeMeshImport,modelUploadLimit,readMeshGeometry} from './model-import.js?v=20261202-v29';

import {drawingLinework,makeProjectedTriangleIndex} from './projection-geometry.js';

export const MODELS=[
 {id:'step',name:'阶梯体',level:'入门',desc:'从一层到三层，观察高度的变化',heights:[[1,1,1],[2,2,2],[3,3,3]]},
 {id:'lblock',name:'L 形组合体',level:'基础',desc:'长度与宽度不对称，练习前后对应',heights:[[3,1,1],[3,1,1],[3,3,3]]},
 {id:'slot',name:'开槽体',level:'进阶',desc:'看清槽底与遮挡，判断虚实棱线',heights:[[3,3,3],[3,1,3],[3,1,3]]},
 {id:'ramp',name:'斜面体',level:'进阶',desc:'斜面在不同方向上的实形与积聚',type:'ramp'},
 {id:'cube',name:'长方体',level:'入门',desc:'最简单的三视图与长宽高关系',heights:[[2,2,2],[2,2,2]]},
 {id:'corner',name:'缺角体',level:'基础',desc:'注意相同外轮廓下的内部棱线',heights:[[3,3,3],[3,2,2],[3,2,1]]},
 {id:'bridge',name:'门形体',level:'挑战',desc:'下方贯通空间与不可见轮廓',type:'bridge'},
 {id:'pyramid',name:'四棱锥',level:'挑战',desc:'顶点重合投影与斜棱的判断',type:'pyramid'}
];
export const COLORS={length:'#c7824d',height:'#6c9167',width:'#6591ad'};
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
function modelEdges(model,g,key){if(model.edgePositions){let positions=model.edgePositions;if(key&&model.silhouetteEdges?.[key]?.length){positions=new Float32Array(model.edgePositions.length+model.silhouetteEdges[key].length);positions.set(model.edgePositions);positions.set(model.silhouetteEdges[key],model.edgePositions.length);}const e=new THREE.BufferGeometry();e.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));return e;}return new THREE.EdgesGeometry(g,1);}
function geometryFromFaces(faces){const arr=[];for(const f of faces)for(let i=1;i<f.length-1;i++)for(const p of [f[0],f[i],f[i+1]])arr.push(...p);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(arr,3));g.computeVertexNormals();return g;}
export function makeGeometry(model){
 if(model.geometry)return model.geometry.clone();
 if(model.type==='ramp')return geometryFromFaces([[[0,0,0],[0,3,0],[3,3,0],[3,0,0]],[[0,0,0],[3,0,0],[3,0,1],[0,0,1]],[[0,3,0],[0,3,3],[3,3,3],[3,3,0]],[[0,0,1],[3,0,1],[3,3,3],[0,3,3]],[[0,0,0],[0,0,1],[0,3,3],[0,3,0]],[[3,0,0],[3,3,0],[3,3,3],[3,0,1]]]);
 if(model.type==='pyramid')return geometryFromFaces([[[0,0,0],[0,3,0],[3,3,0],[3,0,0]],[[0,0,0],[3,0,0],[1.5,1.5,3]],[[3,0,0],[3,3,0],[1.5,1.5,3]],[[3,3,0],[0,3,0],[1.5,1.5,3]],[[0,3,0],[0,0,0],[1.5,1.5,3]]]);
 const cells=new Set();if(model.type==='bridge'){for(let x=0;x<3;x++)for(let y=0;y<2;y++)for(let z=0;z<3;z++)if(x===0||x===2||z===2)cells.add([x,y,z].join(','));}
 else model.heights.forEach((row,y)=>row.forEach((h,x)=>{for(let z=0;z<h;z++)cells.add([x,y,z].join(','));}));
 const faces=[];const dirs=[{d:[1,0,0],c:[[1,0,0],[1,1,0],[1,1,1],[1,0,1]]},{d:[-1,0,0],c:[[0,0,0],[0,0,1],[0,1,1],[0,1,0]]},{d:[0,1,0],c:[[0,1,0],[0,1,1],[1,1,1],[1,1,0]]},{d:[0,-1,0],c:[[0,0,0],[1,0,0],[1,0,1],[0,0,1]]},{d:[0,0,1],c:[[0,0,1],[1,0,1],[1,1,1],[0,1,1]]},{d:[0,0,-1],c:[[0,0,0],[0,1,0],[1,1,0],[1,0,0]]}];
 for(const cell of cells){const p=cell.split(',').map(Number);for(const {d,c}of dirs)if(!cells.has(p.map((v,i)=>v+d[i]).join(',')))faces.push(c.map(q=>q.map((v,i)=>v+p[i])));}
 return geometryFromFaces(faces);
}
export function dimensions(g){g.computeBoundingBox();const size=g.boundingBox.getSize(new THREE.Vector3());return {l:size.x,w:size.y,h:size.z};}
export async function prepareModelImport(file){
 if(file.size>modelUploadLimit)throw new Error('模型大小最多 2 MB。请先简化网格后重试。');
 const ext=file.name.split('.').pop().toLowerCase();
 let geometry;
 if(ext==='json'){
  let data;
  try { data=JSON.parse(await file.text()); } catch { throw new Error('无法读取 JSON。请使用高度矩阵或网站导出的定制模型文件。'); }
  if(data?.type==='view-lab-builder'){
   const {buildProject}=await import('./builder-core.js');
   const result=buildProject(data.state);
   if(result.empty){result.geometry.dispose();throw new Error('模型为空，请先添加实体。');}
   return {builderModel:{id:'custom-import-'+Date.now(),name:result.state.name,level:'自定义',geometry:result.geometry,
    edgePositions:result.edgePositions,silhouetteEdges:result.silhouetteEdges,analytic:result.analytic,smooth:result.smooth,builderState:result.state}};
  }
  const heights=data?.heights;
  if(!Array.isArray(heights)||!heights.length||heights.length>8||!heights.every(row=>Array.isArray(row)&&row.length===heights[0].length&&row.length>0&&row.length<=8&&row.every(n=>Number.isInteger(n)&&n>=0&&n<=8))||!heights.flat().some(n=>n>0)){
   throw new Error('高度矩阵需要 1–8 行、每行 1–8 个 0–8 的整数，且至少有一个方块。');
  }
  geometry=makeGeometry({heights});
 }else if(ext==='obj'||ext==='stl')geometry=await readMeshGeometry(file,ext);
 else throw new Error('请选择 OBJ、STL 或视界工坊的模型 JSON。');
 try {
  return prepareMeshImport(geometry,file.name.slice(0,60));
 } catch(error) {
  geometry.dispose();
  throw error;
 }
}

export async function parseModel(file,options){
 const source=await prepareModelImport(file);
 if(source.builderModel)return source.builderModel;
 try { return createImportedMesh(source,options); }
 finally { disposeMeshImport(source); }
}
export class ModelViewer{
 constructor(container,model,{study=false,onDemand=false}={}){this.container=container;this.study=study;this.onDemand=onDemand;this.scene=new THREE.Scene();this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:onDemand});this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));this.renderer.setClearColor(0x000000,0);container.prepend(this.renderer.domElement);this.renderer.domElement.setAttribute('aria-label','可旋转三维模型，拖动查看，滚轮缩放');this.renderer.domElement.tabIndex=0;this.camera=new THREE.OrthographicCamera(-3,3,3,-3,.1,100);this.camera.up.set(0,0,1);this.controls=new OrbitControls(this.camera,this.renderer.domElement);this.controls.enableDamping=true;this.controls.enablePan=false;this.controls.minZoom=.55;this.controls.maxZoom=2.8;this.scene.add(new THREE.HemisphereLight(0xffffff,study?0xb3c4e0:0x9caa8d,2.4));const light=new THREE.DirectionalLight(0xffffff,2.7);light.position.set(2,6,12);this.scene.add(light);const light2=new THREE.DirectionalLight(study?0xd2e3ff:0xffe8cc,1);light2.position.set(-5,-5,2);this.scene.add(light2);this.group=new THREE.Group();this.scene.add(this.group);const grid=new THREE.GridHelper(9,18,study?0xb9ccee:0xdce2cf,study?0xe3ecfa:0xe5ead9);grid.rotation.x=Math.PI/2;grid.position.z=-.03;this.scene.add(grid);this.grid=grid;this.clock=new THREE.Clock();this.auto=false;this.setModel(model);this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(container);
 this.visible=true;
 if(typeof IntersectionObserver==='function'){
  this.visibilityObserver=new IntersectionObserver(entries=>{this.visible=entries[0]?.isIntersecting!==false;});
  this.visibilityObserver.observe(container);
 }
 // Static educational views also need a complete frame after a resize or a
 // camera snap when requestAnimationFrame is throttled in an embedded browser.
 if(onDemand){
  this.controls.enableDamping=false;
  this.drawFrame=()=>{if(!this.disposed)this.renderer.render(this.scene,this.camera);};
  this.controls.addEventListener('change',this.drawFrame);
 }
 this.resize();
 if(!onDemand)this.animate();}
 setModel(model){this.model=model;if(this.projectionGroup){this.scene.remove(this.projectionGroup);this.projectionGroup.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});this.projectionGroup=null;this.projectionParts=null;this.grid.visible=true;}if(this.marker){this.scene.remove(this.marker);this.marker.geometry.dispose();this.marker.material.dispose();this.marker=null;}while(this.group.children.length){const o=this.group.children.pop();o.geometry?.dispose();o.material?.dispose();o.parent=null;}this.geometry=makeGeometry(model);const {l,w,h}=dimensions(this.geometry);this.mesh=new THREE.Mesh(this.geometry,new THREE.MeshStandardMaterial({color:this.study?0x84b5f4:0xcbd9af,roughness:.78,metalness:0,side:THREE.DoubleSide,flatShading:!model.smooth}));this.mesh.position.set(-l/2,-w/2,0);this.group.add(this.mesh);const edges=new THREE.LineSegments(modelEdges(this.model,this.geometry),new THREE.LineBasicMaterial({color:this.study?0x244b94:0x6f845b,transparent:true,opacity:.72}));edges.position.copy(this.mesh.position);this.group.add(edges);this.size=Math.max(l,w,h);this.camera.far=Math.max(100,10*this.size);this.controls.target.set(0,0,h*.43);this.defaultPosition=V(this.size*1.8,this.size*2.2,this.size*1.7);this.camera.position.copy(this.defaultPosition);this.camera.zoom=1;this.controls.update();this.controls.saveState();this.d={l,w,h};this.addAxes();}
 addAxes(){if(this.axes){this.scene.remove(this.axes);this.axes.traverse(o=>{o.geometry?.dispose();if(o.material?.map)o.material.map.dispose();o.material?.dispose();});}this.axes=new THREE.Group();const {l,w}=this.d;const origin=V(-l/2-.6,-w/2-.6,.02),len=.7;for(const [dir,color,label]of [[V(1,0,0),0xc7824d,'X 长'],[V(0,1,0),0x6591ad,'Y 宽'],[V(0,0,1),0x6c9167,'Z 高']]){this.axes.add(new THREE.ArrowHelper(dir,origin,len,color,.12,.07));const c=document.createElement('canvas');c.width=160;c.height=64;const ctx=c.getContext('2d');ctx.fillStyle='#'+color.toString(16);ctx.font='26px Microsoft YaHei';ctx.fillText(label,6,40);const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),depthTest:false}));sprite.scale.set(.7,.28,1);sprite.position.copy(origin.clone().addScaledVector(dir,len+.2));this.axes.add(sprite);}this.scene.add(this.axes);}
 resize(){const w=this.container.clientWidth,h=this.container.clientHeight;if(!w||!h)return;const s=this.study?Math.max(this.size*.84+.55,Math.hypot(this.d.l,this.d.w,this.d.h)*.55*h/w):this.size*.92+1;this.camera.left=-s*w/h;this.camera.right=s*w/h;this.camera.top=s;this.camera.bottom=-s;this.camera.updateProjectionMatrix();this.renderer.setSize(w,h);this.drawFrame?.();}
 projectionDemo(stage,t=1){
  if(!this.projectionGroup&&(stage<=0||stage>=4))return;
  if(!this.projectionGroup){this.projectionGroup=new THREE.Group();this.scene.add(this.projectionGroup);this.projectionParts=[];const {l,w,h}=this.d;
   for(const [key,color]of [['front',0xc7824d],['top',0x6591ad],['left',0x6c9167]]){
    const edges=modelEdges(this.model,this.geometry,key),pos=edges.attributes.position;
    const sources=[],targets=[],rays=[];
    for(let i=0;i<pos.count;i++){
     const p=V().fromBufferAttribute(pos,i).add(this.mesh.position),q=p.clone();
     if(key==='front')q.y=-w/2-.48;else if(key==='top')q.z=-.48;else q.x=-l/2-.48;
     sources.push(p);targets.push(q);
     if(i%2===0)rays.push(...p.toArray(),...q.toArray());
    }
    edges.dispose();
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(sources.flatMap(p=>p.toArray()),3));
    const lines=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color,transparent:true,opacity:.9}));
    const rayG=new THREE.BufferGeometry();
    rayG.setAttribute('position',new THREE.Float32BufferAttribute(rays,3));
    const rayLines=new THREE.LineSegments(rayG,new THREE.LineDashedMaterial({color,dashSize:.05,gapSize:.05,transparent:true,opacity:.35}));
    rayLines.computeLineDistances();
    // The side plane rotates its local horizontal direction onto Z and keeps local Y along world Y.
    const planeWidth=(key==='left'?h:l)+.55,planeHeight=(key==='front'?h:w)+.55;
    const plane=new THREE.Mesh(new THREE.PlaneGeometry(planeWidth,planeHeight),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.065,side:THREE.DoubleSide,depthWrite:false}));
    if(key==='front'){plane.rotation.x=Math.PI/2;plane.position.set(0,-w/2-.5,h/2);}
    else if(key==='top'){plane.position.set(0,0,-.5);}
    else{plane.rotation.y=Math.PI/2;plane.position.set(-l/2-.5,0,h/2);}
    const group=new THREE.Group();
    group.add(plane,rayLines,lines);
    this.projectionGroup.add(group);
    this.projectionParts.push({group,lines,sources,targets,rayLines});
   }
  }
  this.projectionGroup.visible=stage>0&&stage<4;this.grid.visible=stage===0||stage>=4;
  this.projectionParts.forEach((part,i)=>{
    part.group.visible=i<stage;
    part.rayLines.visible=i===stage-1;
    const progress=i===stage-1?t:1;
    if(!part.group.visible||part.progress===progress||!this.projectionGroup.visible)return;
    const arr=part.lines.geometry.attributes.position;
    part.sources.forEach((p,j)=>{
      const q=part.targets[j];
      arr.setXYZ(j,p.x+(q.x-p.x)*progress,p.y+(q.y-p.y)*progress,p.z+(q.z-p.z)*progress);
    });
    part.progress=progress;
    arr.needsUpdate=true;
    part.lines.frustumCulled=false;
  });
 }
 view(which){const t=this.controls.target.clone(),d=this.size*4;this.camera.up.set(0,0,1);if(which==='front')this.camera.position.copy(t).add(V(0,d,.0001));else if(which==='top'){this.camera.up.set(0,-1,0);this.camera.position.copy(t).add(V(0,0,d));}else if(which==='left')this.camera.position.copy(t).add(V(d,0,.0001));else this.camera.position.copy(this.defaultPosition);this.camera.lookAt(t);this.controls.update();}
 reset(){this.camera.up.set(0,0,1);this.controls.reset();this.auto=false;}
 point(p){
   if(!p){
     if(this.marker){
       this.scene.remove(this.marker);
       this.marker.geometry.dispose();
       this.marker.material.dispose();
       this.marker=null;
     }
     return;
   }
   if(!this.marker){
     this.marker=new THREE.Mesh(new THREE.SphereGeometry(this.study?this.size*.021:.07,16,12),
       new THREE.MeshBasicMaterial({color:this.study?0xbb205f:0xc97444,depthTest:false}));
     this.marker.renderOrder=10;
     this.scene.add(this.marker);
   }
   this.marker.position.set(p.x-this.d.l/2,p.y-this.d.w/2,p.z);
 }
 wire(on){this.mesh.material.wireframe=on;this.mesh.material.opacity=on?.15:1;this.mesh.material.transparent=on;this.drawFrame?.();}
 animate(){if(this.disposed)return;this.frame=requestAnimationFrame(()=>this.animate());if(this.visible===false)return;this.controls.autoRotate=this.auto;this.controls.autoRotateSpeed=1.4;this.controls.update();this.renderer.render(this.scene,this.camera);}
 dispose(){this.disposed=true;cancelAnimationFrame(this.frame);this.resizeObserver.disconnect();this.visibilityObserver?.disconnect();if(this.drawFrame)this.controls.removeEventListener('change',this.drawFrame);this.controls.dispose();this.scene.traverse(o=>{o.geometry?.dispose();if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material?.dispose();});this.renderer.dispose();this.renderer.domElement.remove();}
}
export function getProjectionData(model){
 if(model.projections)return model.projections;
 if(model.analytic){model.projections=analyticProjections(model.analytic);return model.projections;}
 const g=makeGeometry(model),d=dimensions(g),vertices=g.attributes.position,indices=g.index,data={d,views:{}};
 const bounds=g.boundingBox,count=indices?indices.count:vertices.count;
 for(const key of ['front','top','left']){
  const edge=modelEdges(model,g,key),pos=edge.attributes.position;
  const project=p=>key==='front'?[-p.x,-p.z,p.y]:key==='top'?[-p.x,p.y,p.z]:[p.y,-p.z,p.x];
  const corners=[project(bounds.min),project(bounds.max)];
  const extent={min:corners[0].map((value,i)=>Math.min(value,corners[1][i])),max:corners[0].map((value,i)=>Math.max(value,corners[1][i]))};
  const projectedVertices=Array.from({length:vertices.count},(_,i)=>project(V().fromBufferAttribute(vertices,i)));
  const triangles=Array.from({length:count/3},(_,i)=>({points:[0,1,2].map(j=>projectedVertices[indices?indices.getX(i*3+j):i*3+j])}));
  const {visibilityIntervals}=makeProjectedTriangleIndex(triangles,extent);
  const tolerance=Math.max(1e-7,(extent.max[2]-extent.min[2])*1e-5),lines=[];
  for(let i=0;i<pos.count;i+=2){
   const a=project(V().fromBufferAttribute(pos,i)),b=project(V().fromBufferAttribute(pos,i+1));
   if(Math.hypot(a[0]-b[0],a[1]-b[1])<1e-6)continue;
   const point=t=>a.slice(0,2).map((value,j)=>value+(b[j]-value)*t);
   for(const {from,to,visible} of visibilityIntervals(a,b,tolerance))lines.push({a:point(from),b:point(to),visible});
  }
  data.views[key]=lines;edge.dispose();
 }
 g.dispose();model.projections=data;return data;
}
const fmt=n=>Number(n.toFixed(2));
// This sheet is drawn in a single coordinate frame. The ordinary drawing
// separates its views for readability, but that margin is never a distance
// to the projection axis. Here the zero planes actually meet on OX.
function readAxisProjection(data,model,point,hidden){
 const {l,w,h}=model.projectionFrame??data.d;
 const scale=Math.min(185/l,122/h,125/w),ox=305,oy=201;
 const px=ox-point.x*scale,upper=oy-point.z*scale,lower=oy+point.y*scale,side=ox+point.y*scale;
 const orange='#ab4405',blue='#075db5',ink='#1e365b',purple='#563fb3';
 const label=(x,y,word,color=ink,anchor='middle',size=19)=>
   `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" stroke="white" stroke-width="4" paint-order="stroke" font-weight="650" text-anchor="${anchor}">${word}</text>`;
 const dot=(x,y,color)=>`<circle cx="${x}" cy="${y}" r="5" fill="${color}" stroke="white" stroke-width="1.6"/>`;
 const outlines=['front','top','left'].map(key=>{
   const lines=drawingLinework(data.views[key]);
   return [false,true].map(visible=>{
     if(!hidden&&!visible)return '';
     const path=lines.filter(segment=>segment.visible===visible).map(({a,b})=>
       `M${fmt(ox+a[0]*scale)} ${fmt(oy+a[1]*scale)}L${fmt(ox+b[0]*scale)} ${fmt(oy+b[1]*scale)}`).join('');
     return `<path d="${path}" stroke="${visible?'#8299b6':'#b29480'}" stroke-width="${visible?1.8:1.3}" ${visible?'':'stroke-dasharray="5 4"'}/>`;
   }).join('');
 }).join('');
 const millimeters=Number.isFinite(model.mmPerUnit)&&model.mmPerUnit>0;
 const reading=n=>Number((n*(millimeters?model.mmPerUnit:1)).toFixed(3));
 const height=reading(point.z),width=reading(point.y);
 const bar=(y,color,axis)=>`<g data-ox-distance="${axis}" stroke="${color}">
   <path d="M${px} ${oy}V${y}" stroke-width="3.2"/>
   <path d="M90 ${oy}V${y} M83 ${y}H97" stroke-width="2.5"/>
   <path d="M90 ${y}H${px}" stroke-dasharray="4 4" stroke-width="1.4"/></g>`;
 return `<svg viewBox="0 0 560 405" role="img" fill="none" data-projection-scale="${scale}" data-projection-ox="${ox}" data-projection-oy="${oy}" data-projection-gap="0" data-projection-hidden="${hidden}"
   aria-label="沿 OX 读数。主视图高度 Z 为 ${height}，俯视图前后距离 Y 为 ${width}。${millimeters?'单位为毫米。':''}">
   <path d="M90 64H${ox}V${oy}H90Z" fill="#fff8ef"/><path d="M90 ${oy}H${ox}V343H90Z" fill="#eff7ff"/>
   <path d="M${ox} 46V355 M${ox} ${oy}l138 138" stroke="#9eb2cf" stroke-width="1.2" stroke-dasharray="5 5"/>
   ${outlines}
   <g data-projection-rule="ox" pointer-events="none">
     <path d="M${ox} ${oy}H22 M32 ${oy-6}L22 ${oy}L32 ${oy+6}" stroke="${purple}" stroke-width="2.6"/>
     <path d="M${ox} ${oy}H518" stroke="#6a80a4" stroke-dasharray="5 4"/>
     <path d="M${px} ${upper}H${side}" stroke="${orange}" stroke-width="1.6" stroke-dasharray="5 4"/>
     <path d="M${px} ${lower}H${side}V${upper}" stroke="${blue}" stroke-width="1.6" stroke-dasharray="5 4"/>
     ${bar(upper,orange,'z')}${bar(lower,blue,'y')}
     ${dot(px,upper,orange)}${dot(px,lower,blue)}${dot(side,upper,ink)}
     ${label(20,190,'X',purple)}${label(ox+12,oy+23,'O',purple)}
     ${label(195,44,'主视图')}${label(195,377,'俯视图')}${label(378,44,'左视图')}
     ${label(px-8,upper-10,'a′',orange,'end',21)}${label(px-8,lower+22,'a',blue,'end',21)}${label(side+9,upper-10,'a″',ink,'start',21)}
     ${label(44,112,'高度 Z',orange,'middle',17)}${label(44,139,height,orange)}
     ${label(44,267,'宽度 Y',blue,'middle',17)}${label(44,294,width,blue)}
     ${millimeters?label(487,45,'单位 mm',ink,'middle',16):''}
     ${label(450,363,'45°',ink,'middle',16)}
   </g>
 </svg>`;
}
export function projectionSVG(model,opts={}){const data=getProjectionData(model),{l,w,h}=data.d;
 if(opts.study&&opts.relation==='ox'&&opts.guides!==false&&opts.point&&(opts.stage??4)===4&&!opts.hide)
   return readAxisProjection(data,model,opts.point,opts.hidden!==false);
 const frame=model.projectionFrame;
 const bounds=frame??data.d;
 const s=Math.min(220/bounds.l,139/bounds.h,140/bounds.w),ox=frame?280:330,oy=216,gap=frame?0:24;
 const p={front:[ox-gap,oy-gap],top:[ox-gap,oy+gap],left:[ox+gap,oy-gap]};
 const stages=opts.stage??4;const allowed=stages===0?[]:stages===1?['front']:stages===2?['front','top']:['front','top','left'];
 const pointKeys=allowed.filter(key=>key!==opts.hide);
 const A=opts.point;
 const points=A?Object.fromEntries(Object.entries({front:[-A.x,-A.z],top:[-A.x,A.y],left:[A.y,-A.z]}).map(([key,[u,v]])=>[key,[p[key][0]+u*s,p[key][1]+v*s]])):null;
 const study=opts.study===true;
 const color=study?'#19345b':'#435344';const line=(a,b,stroke,width=1,dash='')=>`<line x1="${fmt(a[0])}" y1="${fmt(a[1])}" x2="${fmt(b[0])}" y2="${fmt(b[1])}" stroke="${stroke}" stroke-width="${width}" ${dash?`stroke-dasharray="${dash}"`:''}/>`;const text=(x,y,t,c='#9ba68f',size=10)=>`<text x="${x}" y="${y}" fill="${study&&c==='#9ba68f'?'#546e91':c}" font-size="${study?Math.max(13,size):size}" font-family="Microsoft YaHei,sans-serif">${t}</text>`;
 let svg=`<svg viewBox="0 0 560 405" role="img" data-projection-scale="${s}" data-projection-ox="${ox}" data-projection-oy="${oy}" data-projection-gap="${gap}" data-projection-hidden="${opts.hidden!==false}" aria-label="第一角投影三视图：主视图上方、俯视图下方、左视图右侧"><defs><pattern id="draft-grid" width="14" height="14" patternUnits="userSpaceOnUse"><path d="M14 0H0V14" fill="none" stroke="#f2f4ed" stroke-width=".6"/></pattern></defs><rect x="0" y="0" width="560" height="405" fill="url(#draft-grid)"/>`;
 svg+=line([25,oy],[542,oy],'#c6cebd',.8,'6 4')+line([ox,15],[ox,387],'#c6cebd',.8,'6 4')+text(ox+5,oy+13,'O')+text(14,oy-5,'X')+text(ox+6,13,'Z')+text(535,oy+14,'Yw')+text(ox+6,390,'Yh');
 if(opts.guides!==false&&frame){
  const turnLength=bounds.w*s;
  svg+=line([ox,oy],[ox+turnLength,oy+turnLength],'#8da4b2',.8,'3 4')+text(ox+turnLength+6,oy+turnLength,'45° 转向线','#657f92',9);
  if(points){
   const {front,top,left}=points;
   if(pointKeys.includes('front')&&pointKeys.includes('top'))svg+=line(front,top,COLORS.length,1.05,'4 4');
   if(pointKeys.includes('front')&&pointKeys.includes('left'))svg+=line(front,left,COLORS.height,1.05,'4 4');
   if(pointKeys.includes('top')&&pointKeys.includes('left')){
    const turn=[left[0],top[1]];
    svg+=line(top,turn,COLORS.width,1.05,'4 4')+line(turn,left,COLORS.width,1.05,'4 4');
   }
  }
 }else if(opts.guides!==false){const xs=[0,l],zs=[0,h],ys=[0,w];for(const x of xs){let xx=p.front[0]-x*s;svg+=line([xx,p.front[1]-h*s-9],[xx,p.top[1]+w*s+8],'#c6a582',.7,'3 4');}for(const z of zs){let yy=p.front[1]-z*s;svg+=line([p.front[0]-l*s-10,yy],[p.left[0]+w*s+8,yy],'#9ab08f',.7,'3 4');}for(const y of ys){let yy=p.top[1]+y*s,xx=p.left[0]+y*s;svg+=`<path d="M${p.top[0]+5} ${yy}H${xx}V${p.left[1]+5}" fill="none" stroke="#a0b9c9" stroke-width=".7" stroke-dasharray="3 4"/>`;}svg+=line([ox+gap,oy+gap],[ox+gap+w*s+12,oy+gap+w*s+12],'#c9d6d8',.65,'3 4')+text(ox+gap+w*s*(study ? .61 : .7),oy+gap+w*s*.8+15,'45° 转向线',study?'#58749a':'#afbbb0',8);}
 for(const key of ['front','top','left']){const [dx,dy]=p[key],label={front:'主视图 V',top:'俯视图 H',left:'左视图 W'}[key];svg+=text(key==='left'?dx+7:dx-l*s/2-28,key==='top'?dy+w*s+(study?18:24):29,label,study?'#395779':'#859578',study?16:10);if(opts.hide===key){svg+=`<rect x="${key==='left'?dx:dx-l*s}" y="${key==='top'?dy:dy-h*s}" width="${key==='left'?w*s:l*s}" height="${key==='top'?w*s:h*s}" rx="5" fill="#f0f4e9" stroke="#b6c5a7" stroke-dasharray="5 4"/>`+text(key==='left'?dx+w*s/2-10:dx-l*s/2-10,key==='top'?dy+w*s/2:dy-h*s/2,'?','#94a67d',25);continue;}if(!allowed.includes(key)){svg+=text(key==='left'?dx+10:dx-l*s/2-28,key==='top'?dy+30:dy-40,'等待投影…','#b1bba4',10);continue;}
 for(const vis of [false,true]){if(!vis&&opts.hidden===false)continue;for(const ln of drawingLinework(data.views[key]).filter(v=>v.visible===vis)){svg+=line(ln.a.map((v,i)=>v*s+[dx,dy][i]),ln.b.map((v,i)=>v*s+[dx,dy][i]),vis?color:study?'#9e521e':'#85947e',vis?(study?1.92:1.55):(study?1.28:.95),vis?'':'5 3');}}
 }
 if(points&&study&&opts.guides!==false){
  const {front,top,left}=points;
  const paths={
   length:['front','top',`M${front.join(' ')}V${top[1]}`],
   height:['front','left',`M${front.join(' ')}H${left[0]}`],
   width:['top','left',`M${top.join(' ')}H${left[0]}V${left[1]}`],
  };
  for(const [name,[from,to,path]] of Object.entries(paths)){
    if(!pointKeys.includes(from)||!pointKeys.includes(to)||opts.relation&&opts.relation!==name)continue;
    if(frame&&!opts.relation)continue;
    const accent=opts.relation?'#ba205c':COLORS[name];
    svg+=`<g data-projection-rule="${name}" fill="none" pointer-events="none">
      <path d="${path}" stroke="#fff" stroke-opacity=".75" stroke-width="${opts.relation?4:2.2}"/>
      <path d="${path}" stroke="${accent}" stroke-width="${opts.relation?2.3:1.35}" stroke-dasharray="5 3"/>
      </g>`;
  }
 }
 if(points)for(const key of pointKeys){const [cx,cy]=points[key];svg+=`<circle cx="${cx}" cy="${cy}" r="${study?5:4}" fill="${study?'#ba205c':'#ca7847'}" stroke="#fff" stroke-width="1.5"/>`+text(cx+7,cy-7,key==='front'?'a′':key==='top'?'a':'a″',study?'#9c134d':'#bf7646',study?16:11);}
 if(opts.diagnosticLocations?.length){
  const local={front:([x,,z])=>[-x,-z],top:([x,y])=>[-x,y],left:([,y,z])=>[y,-z]};
  svg+='<g data-import-issue-overlay aria-label="当前选中网格问题在三幅图的位置">';
  for(const key of pointKeys){
   const map=point=>local[key](point).map((value,i)=>value*s+p[key][i]);
   for(const span of opts.diagnosticLocations){
    const [a,b]=span.map(map);
    svg+=b&&Math.hypot(b[0]-a[0],b[1]-a[1])>.5
     ?line(a,b,'#b33f22',2.5)
     :`<circle cx="${fmt(a[0])}" cy="${fmt(a[1])}" r="4" fill="#fff4e9" stroke="#b33f22" stroke-width="2"/>`;
   }
  }
  svg+='</g>';
 }
 svg+=text(p.front[0]-l*s/2-15,oy-8,'长 X',COLORS.length,8)+text(p.left[0]+w*s+9,p.left[1]-h*s/2,'高 Z',COLORS.height,8)+text(p.top[0]-l*s-(study?38:28),p.top[1]+w*s/2,'宽 Y',COLORS.width,8);return svg+'</svg>';
}
export function singleViewSVG(model,key='front',variant=0){const data=getProjectionData(model),lines=drawingLinework(data.views[key]),{l,w,h}=data.d,dx=key==='left'?w:l,dy=key==='top'?w:h;const s=Math.min(112/dx,83/dy);const minX=key==='left'?0:-dx,minY=key==='top'?0:-dy;const map=p=>{let x=(p[0]-minX-dx/2)*s,y=(p[1]-minY-dy/2)*s;if(variant===1)x=-x;if(variant===2)y=-y;if(variant===3){x*=.62;y*=.85;}return [x+90,y+57];};let t='<svg viewBox="0 0 180 114" aria-label="投影选项" role="img">';for(const vis of [false,true])for(const ln of lines.filter(v=>v.visible===vis)){if(variant===4&&!vis)continue;const a=map(ln.a),b=map(ln.b);t+=`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${vis?'#455740':'#91a385'}" stroke-width="${vis?1.6:1}" ${vis?'':'stroke-dasharray="4 3"'}/>`;}return t+'</svg>';}
export function thumbnailSVG(model){const g=makeGeometry(model),pos=g.attributes.position,faces=[],{l,w,h}=dimensions(g);const project=p=>[(p.y-p.x)*.87,(p.x+p.y)*.42-p.z];const scale=Math.min(23/Math.max(l,w)*3,20);for(let i=0;i<pos.count;i+=3){const points=[0,1,2].map(j=>V().fromBufferAttribute(pos,i+j));const n=points[1].clone().sub(points[0]).cross(points[2].clone().sub(points[0])).normalize();if(n.dot(V(1,1,1))<.01)continue;const depth=points.reduce((a,p)=>a+p.x+p.y+p.z*.1,0);faces.push({points,depth,color:n.z>.5?'#d6dfbd':n.x>.5?'#b9c9a0':'#99af82'});}faces.sort((a,b)=>a.depth-b.depth);let svg='<svg viewBox="0 0 160 100" aria-hidden="true">';for(const f of faces){svg+=`<polygon points="${f.points.map(p=>{const [x,y]=project(V(p.x-l/2,p.y-w/2,p.z-h/2));return `${80+x*scale},${51+y*scale}`;}).join(' ')}" fill="${f.color}" stroke="${f.color}" stroke-width=".6"/>`;}const ed=modelEdges(model,g).attributes.position;for(let i=0;i<ed.count;i+=2){const a=V().fromBufferAttribute(ed,i),b=V().fromBufferAttribute(ed,i+1);const pa=project(V(a.x-l/2,a.y-w/2,a.z-h/2)),pb=project(V(b.x-l/2,b.y-w/2,b.z-h/2));svg+=`<line x1="${80+pa[0]*scale}" y1="${51+pa[1]*scale}" x2="${80+pb[0]*scale}" y2="${51+pb[1]*scale}" stroke="#718a5b" stroke-width=".65" opacity=".45"/>`;}g.dispose();return svg+'</svg>';}
