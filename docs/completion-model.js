import * as THREE from 'three';
import {newCompletion,knownViews,VIEW_AXES,candidateMesh,copy,layoutGrid,rasterizeView} from './completion-core.js?v=20261130-learning-v22';
import {validateProject} from './builder-core.js';
import {getProjectionData,makeGeometry} from './engine.js?v=20261130-learning-v21-r2';
// A visible edge takes precedence over a hidden edge on the same projected line.
function cleanProjectedLines(lines){
 const solid=lines.filter(l=>l.visible),out=[],seen=new Set();
 for(const line of lines){const a=line.a,b=line.b,dx=b[0]-a[0],dy=b[1]-a[1],length2=dx*dx+dy*dy;if(length2<1e-12)continue;let intervals=[[0,1]];
  if(!line.visible)for(const s of solid){const cross=p=>Math.abs((p[0]-a[0])*dy-(p[1]-a[1])*dx);if(cross(s.a)>1e-5*Math.sqrt(length2)||cross(s.b)>1e-5*Math.sqrt(length2))continue;const t=p=>((p[0]-a[0])*dx+(p[1]-a[1])*dy)/length2,lo=Math.max(0,Math.min(t(s.a),t(s.b))),hi=Math.min(1,Math.max(t(s.a),t(s.b)));if(hi<=lo)continue;intervals=intervals.flatMap(([u,v])=>hi<=u||lo>=v?[[u,v]]:[[u,Math.min(v,lo)],[Math.max(u,hi),v]].filter(([p,q])=>q-p>1e-7));}
  for(const [u,v] of intervals){if((v-u)*Math.sqrt(length2)<1e-4)continue;const p=[a[0]+dx*u,a[1]+dy*u],q=[a[0]+dx*v,a[1]+dy*v],key=[p,q].map(p=>p.map(v=>v.toFixed(5)).join(',')).sort().join('|')+'|'+line.visible;if(!seen.has(key)){seen.add(key);out.push({...line,a:p,b:q});}}
 }return out;
}
export function modelQuestion(model,target){const data=getProjectionData(model),d=newCompletion();d.title=model.name+' · 两视图补全';d.target=target;d.size={x:data.d.l,y:data.d.w,z:data.d.h};const views={};for(const key of ['front','top','left'])views[key]=cleanProjectedLines(data.views[key]).map((l,i)=>({id:key+'-ref-'+i,type:'line',points:[l.a,l.b].map(p=>key==='front'?[-p[0],-p[1]]:key==='top'?[-p[0],p[1]]:[p[0],-p[1]]),style:l.visible?'solid':'hidden',role:'detail',clockwise:false,text:''}));
 const g=makeGeometry(model),pos=g.attributes.position,ind=g.index,masks={};for(const key of ['front','top','left']){const [a,b]=VIEW_AXES[key],w=64,h=64,bits=new Array(w*h).fill(0),scale=[d.size[a],d.size[b]];const project=p=>key==='front'?[p.x,p.z]:key==='top'?[p.x,p.y]:[p.y,p.z];for(let i=0;i<(ind?ind.count:pos.count);i+=3){const ps=[0,1,2].map(j=>project(new THREE.Vector3().fromBufferAttribute(pos,ind?ind.getX(i+j):i+j))),[a,b,c]=ps,den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(den)<1e-10)continue;const x0=Math.max(0,Math.floor(Math.min(...ps.map(p=>p[0]))/scale[0]*w)),x1=Math.min(w-1,Math.ceil(Math.max(...ps.map(p=>p[0]))/scale[0]*w)),y0=Math.max(0,Math.floor(Math.min(...ps.map(p=>p[1]))/scale[1]*h)),y1=Math.min(h-1,Math.ceil(Math.max(...ps.map(p=>p[1]))/scale[1]*h));for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){if(bits[y*w+x])continue;const px=(x+.5)/w*scale[0],py=(y+.5)/h*scale[1],u=((b[1]-c[1])*(px-c[0])+(c[0]-b[0])*(py-c[1]))/den,v=((c[1]-a[1])*(px-c[0])+(a[0]-c[0])*(py-c[1]))/den;if(u>=-1e-7&&v>=-1e-7&&u+v<=1+1e-7)bits[y*w+x]=1;}}masks[key]={w,h,bits};}g.dispose();d.reference={name:model.name,views,masks};for(const k of knownViews(d))d.views[k].entities=JSON.parse(JSON.stringify(views[k]));return d;}
export function candidateModel(c,d){const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(candidateMesh(c,d.size),3));geometry.computeVertexNormals();geometry.computeBoundingBox();const min=geometry.boundingBox.min.clone();geometry.translate(-min.x,-min.y,-min.z);return {id:'inferred',name:c.name+' · 轮廓候选',level:'推导候选',geometry};}
export function editableCandidate(c,doc,sourceHash){
 const state=validateProject({version:1,name:c.name+' · 推导立体',size:[doc.size.x,doc.size.y,doc.size.z],cells:[],operations:[],baseVoxels:{grid:[c.grid.x,c.grid.y,c.grid.z],bits:Array.from(c.bits)}});
 return {state,original:copy(state),candidateName:c.name,sourceHash};
}
export function modelViewEntities(model,key){
 const origin=model.origin||[0,0,0],offset=key==='front'?[origin[0],origin[2]]:key==='top'?[origin[0],origin[1]]:[origin[1],origin[2]];
 return cleanProjectedLines(getProjectionData(model).views[key]).map((line,i)=>({id:'solid-'+key+'-'+i,type:'line',points:[line.a,line.b].map(p=>{const q=key==='front'?[-p[0],-p[1]]:key==='top'?[-p[0],p[1]]:[p[0],-p[1]];return q.map((n,i)=>+(n+offset[i]).toFixed(6));}),style:line.visible?'solid':'hidden',role:'detail',text:'',clockwise:false}));
}
export function frameMask(model,key,size,w,h){
 const bits=new Uint8Array(w*h),g=makeGeometry(model),pos=g.attributes.position,ind=g.index,origin=model.origin||[0,0,0],[u,v]=VIEW_AXES[key],scale=[size[u],size[v]],indices={x:0,y:1,z:2};
 const project=i=>{const p=[pos.getX(i)+origin[0],pos.getY(i)+origin[1],pos.getZ(i)+origin[2]];return [p[indices[u]],p[indices[v]]];};
 for(let i=0;i<(ind?ind.count:pos.count);i+=3){const ps=[0,1,2].map(j=>project(ind?ind.getX(i+j):i+j)),[a,b,c]=ps,den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(den)<1e-12)continue;
  const x0=Math.max(0,Math.floor(Math.min(...ps.map(p=>p[0]))/scale[0]*w)),x1=Math.min(w-1,Math.ceil(Math.max(...ps.map(p=>p[0]))/scale[0]*w)),y0=Math.max(0,Math.floor(Math.min(...ps.map(p=>p[1]))/scale[1]*h)),y1=Math.min(h-1,Math.ceil(Math.max(...ps.map(p=>p[1]))/scale[1]*h));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){if(bits[y*w+x])continue;const px=(x+.5)/w*scale[0],py=(y+.5)/h*scale[1],s=((b[1]-c[1])*(px-c[0])+(c[0]-b[0])*(py-c[1]))/den,t=((c[1]-a[1])*(px-c[0])+(a[0]-c[0])*(py-c[1]))/den;if(s>=-1e-7&&t>=-1e-7&&s+t<=1+1e-7)bits[y*w+x]=1;}
 }g.dispose();return {w,h,bits};
}
export function compareEditedSolid(model,doc,resolution=32,{views=knownViews(doc),reference=true}={}){
 const grid=layoutGrid(doc,resolution),checks=[],origin=model.origin||[0,0,0];model.geometry.computeBoundingBox();const extent=model.geometry.boundingBox.getSize(new THREE.Vector3()),outside=['x','y','z'].some((k,i)=>origin[i]<-1e-5||origin[i]+extent[k]>doc.size[k]+1e-5);
 for(const key of views){const [u,v]=VIEW_AXES[key],expected=rasterizeView(doc,key,grid[u],grid[v],reference);if(!expected.ready||!expected.bits.some(Boolean))return {ready:false,missing:key};const actual=frameMask(model,key,doc.size,grid[u],grid[v]);let missed=0,added=0,total=0,matched=0;
  for(let i=0;i<expected.bits.length;i++){if(expected.bits[i]){total++;if(actual.bits[i])matched++;else missed++;}else if(actual.bits[i])added++;}
  checks.push({key,missed,added,total,coverage:total?Math.round(matched/total*100):0});
 }return {ready:true,matches:!outside&&checks.every(c=>!c.missed&&!c.added),outside,checks};
}
