import * as THREE from './vendor/three.module.js';
import {makeGeometry} from './engine.js?v=20261130-learning-v21-r2';
import {drawingLinework} from './projection-geometry.js';
import {foldPoint} from './plane-fold.js';

export const sheets=[
  ['front','V 主视图','#1956b0','#edf4ff','a′'],
  ['top','H 俯视图','#007a67','#e5f8f2','a'],
  ['left','W 左视图','#a84c12','#fff1de','a″']
];
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const coords=p=>p.map(n=>Number(n.toFixed(3))).join(' ');
const path=(points,stroke,width=2,dash='')=>`<path d="M${points.map(coords).join('L')}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${dash?'stroke-dasharray="'+dash+'"':''}/>`;
const dot=(p,fill,r=5)=>`<circle cx="${p[0]}" cy="${p[1]}" r="${r}" fill="${fill}" stroke="#fff" stroke-width="2"/>`;

export function foldLines(lines){
  const pieces=drawingLinework(lines);
  const stroke=visible=>pieces.filter(e=>e.visible===visible).map(e=>
    'M'+e.a.join(' ')+'L'+e.b.join(' ')).join('');
  return `<path data-fold-hidden d="${stroke(false)}" stroke-dasharray="5 4" stroke-width="1.4" opacity=".67" vector-effect="non-scaling-stroke"/>
    <path d="${stroke(true)}" stroke-width="2.15" vector-effect="non-scaling-stroke"/>`;
}

// The renderer shares the SVG's orthographic basis. The original solid stays
// in its initial position and fades before either projection plane moves.
export function solidLayer(canvas,model){
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera();
  const geometry=makeGeometry(model);
  const solid=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:0x81afea,side:THREE.DoubleSide,flatShading:!model.smooth,roughness:.8}));
  const edges=model.edgePositions?new THREE.BufferGeometry():new THREE.EdgesGeometry(geometry,24);
  if(model.edgePositions)edges.setAttribute('position',new THREE.Float32BufferAttribute(model.edgePositions,3));
  scene.add(solid,new THREE.LineSegments(edges,new THREE.LineBasicMaterial({color:0x123875})));
  const key=new THREE.DirectionalLight(0xffffff,2.4);
  key.position.set(3,5,9);
  scene.add(key,new THREE.HemisphereLight(0xffffff,0xb4c8dd,1.93));
  const size=new THREE.Vector2();
  return {
    render({width,height,scale,tx,ty,eye,size:extent}){
      renderer.getSize(size);
      if(size.x!==width||size.y!==height)renderer.setSize(width,height,false);
      camera.up.set(0,0,1);
      camera.position.fromArray(eye).multiplyScalar(extent*5);
      camera.lookAt(0,0,0);
      Object.assign(camera,{left:-tx/scale,right:(width-tx)/scale,top:ty/scale,bottom:(ty-height)/scale,near:extent*.01,far:extent*10});
      camera.updateProjectionMatrix();
      renderer.render(scene,camera);
    },
    dispose(){
      scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
      renderer.dispose();
    },
  };
}

function annotationLayout(width,height){
  const boxes=[];
  return (p,text,ink,offsets,font=17,chip=false)=>{
    const w=text.replace(/[^\x00-\xff]/g,'aa').length*font*.52+(chip?12:4);
    let x,y;
    for(const [dx,dy] of offsets){
      x=clamp(p[0]+dx,w/2+3,width-w/2-3);
      y=clamp(p[1]+dy,font*.76+2,height-font*.76-2);
      if(!boxes.some(t=>Math.abs(x-t.x)<(w+t.w)/2+4&&Math.abs(y-t.y)<(font+t.font)/2+6))break;
    }
    boxes.push({x,y,w,font});
    return `<g transform="translate(${x} ${y})">${chip?`<rect x="${-w/2}" y="-14" width="${w}" height="28" rx="9" fill="white" stroke="${ink}" stroke-opacity=".32"/>`:''}
      <text fill="${ink}" y="${font*.34}" font-weight="680" font-size="${font}" text-anchor="middle" paint-order="stroke" stroke="white" stroke-width="4" stroke-linejoin="round">${text}</text></g>`;
  };
}

export function foldAnnotations(frame,pose,point,track){
  const {project,corners,width,height}=frame;
  const {time,phase}=pose;
  const tag=annotationLayout(width,height);
  const sheetPoints=sheets.map(([id])=>project(foldPoint(id,point,pose)));
  const [aV,aH,aW]=sheetPoints;
  const at=project([point.x,point.y,point.z]);
  const [o,x,,z]=corners.front.map(project);
  const yh=project(corners.top[3]),yw=project(corners.left[1]);
  const navy='#344d70',orange='#b24810',pink='#b32458';
  let guides='',labels='',markers='';
  if(track){
    if(time<=10)for(const p of sheetPoints)guides+=path([p,at],pink,1.65,'5 4');
    if(time>10&&time<190&&point.y>0){
      const top=phase===1;
      const trail=Array.from({length:25},(_,i)=>project(foldPoint(top?'top':'left',point,{h:90*i/24,w:90*i/24})));
      guides+=path(trail,top?'#007a67':orange,2.1,'4 5');
    }
    if(time>=190){
      const corner=project([-point.y,0,-point.y]),size=corners.top[3][2];
      const end=project([size,0,size]);
      guides+=path([aH,aV,aW],'#345b9c',1.8,'6 4');
      guides+=path([o,end],'#95652d',1.55,'5 5')+path([aH,corner,aW],orange,2,'6 4')+dot(corner,orange,4);
      if(time===220)labels+=tag(end,'45°',orange,[[13,7],[0,-19]],15);
    }
  }
  guides+=path([o,x],phase===1?'#007a67':navy,phase===1?3.2:1.45)+path([o,z],phase===2?orange:navy,phase===2?3.2:1.45);
  guides+=path([o,yh],'#007a67',1.45)+path([o,yw],orange,1.45);
  labels+=tag(x,'X',navy,[[-15,0],[-14,-15]])+tag(z,'Z',navy,[[0,-15],[14,-15]])+tag(o,'O',navy,[[13,15],[13,-13],[-13,14]],15);
  const apart=Math.hypot(yh[0]-yw[0],yh[1]-yw[1])>48;
  if(apart)labels+=tag(yh,'Yₕ','#007a67',[[0,15],[-17,12]],16)+tag(yw,'Yw',orange,[[21,0],[0,-16]],16);
  else labels+=tag(yw,'Y',navy,[[17,8],[0,17]]);
  const positions=[[[7,-22],[27,-22],[-14,21]],[[7,22],[34,22],[13,-22]],[[0,-22],[33,21],[-19,-22]]];
  for(const [i,[key,title,ink]] of sheets.entries()){
    const v=project(corners[key][2]);
    labels+=tag(v,title,ink,positions[i],15,true);
  }
  if(track){
    const tags=sheetPoints.map((p,i)=>[p,sheets[i][4],sheets[i][2]]);
    if(time<=10)tags.unshift([at,'A',pink]);
    const groups=[];
    for(const [p,label,ink] of tags){
      const joined=groups.find(g=>Math.hypot(p[0]-g.p[0],p[1]-g.p[1])<1);
      if(joined)joined.text+=' · '+label;
      else groups.push({p,text:label,ink});
    }
    for(const {p,text,ink} of groups){
      markers+=dot(p,ink,text==='A'?6.5:5.8);
      labels+=tag(p,text,ink,[[14,-14],[-14,-14],[17,18],[-18,18],[0,28]],19);
    }
  }
  return guides+markers+labels;
}
