import {directions,parallelCamera,renderFaces} from './completion-sheet-viewer.js?v=20261213-v33';

// Keep the original drawing frame. Recentering the occupied fragment after
// cutting a slice would make the same cell appear to move between layers.
const axes=['x','y','z'];
const axisNumber=a=>axes.indexOf(a);
export function sliceSpace(study,size){
  const n=axes.map(a=>study.grid[a]),span=axes.map(a=>size[a]);
  const step=span.map((length,i)=>length/n[i]);
  const stride=[1,n[0],n[0]*n[1]];
  const position=p=>p.map((x,i)=>x*step[i]-span[i]/2);
  const {axis,u,v}=study;
  const index=axisNumber(axis),col=axisNumber(u),row=axisNumber(v);
  function at(i,j,s){
    const p=[];
    p[col]=i;p[row]=j;p[index]=s;
    return position(p);
  }
  return {n,span,step,stride,position,index,col,row,at,material:study.candidate.bits,
    diagonal:Math.hypot(...span),key:study.key};
}

// Scan only exposed faces. Coplanar runs have one plane ID, so internal
// voxel boundaries disappear. The two cut faces are exposed for a lone slice.
export function sliceSurface(space,s=null){
  const {index,n,material,stride,position,diagonal}=space;
  const lo=[0,0,0],hi=n.slice();
  if(s!==null){lo[index]=s;hi[index]=s+1;}
  const faces=[];
  const pitch=Math.max(...n)+1;
  for(let a=0;a<3;a++){
    const b=(a+1)%3,c=(a+2)%3;
    for(const sign of [-1,1])for(let l=lo[a];l<hi[a];l++){
      const planePosition=l+Number(sign>0);
      const plane=(a*pitch+planePosition)*2+(sign>0?2:1);
      const end=l+sign<lo[a]||l+sign>=hi[a];
      for(let j=lo[c];j<hi[c];j++){
        const offset=l*stride[a]+j*stride[c];
        let start=-1;
        for(let i=lo[b];i<=hi[b];i++){
          const k=offset+i*stride[b];
          if(i<hi[b]&&material[k]&&(end||!material[k+sign*stride[a]])){
            if(start<0)start=i;
          }else if(start>=0){
            const p=[];
            p[a]=planePosition;p[b]=start;p[c]=j;
            const from=position(p);
            p[b]=i;
            const to=position(p);
            p[b]=start;p[c]++;
            faces.push({a:from,b:to,d:position(p),axis:a,sign,plane});
            start=-1;
          }
        }
      }
    }
  }
  return s===null?{faces,diagonal}:{faces,diagonal,shades:[[36,81,167],[59,123,220],[115,179,254]],edge:[18,62,134]};
}

export function sliceCamera(space,yaw,pitch,width,height,focus=null){
  const {span:[x,y,z]}=space;
  const c=Math.abs(Math.cos(yaw)),s=Math.abs(Math.sin(yaw));
  const w=x*s+y*c,h=(x*c+y*s)*Math.abs(Math.sin(pitch))+z*Math.abs(Math.cos(pitch));
  const scale=Math.min(.91*width/w,.92*height/h);
  if(!focus)return parallelCamera(yaw,pitch,width,height,scale);
  const zoom=Math.min(4.5,Math.max(2.1,22/(scale*Math.min(...space.step))));
  const camera=parallelCamera(yaw,pitch,width,height,scale*zoom);
  const [cx,cy]=camera.project(focus);
  const dx=cx-width/2,dy=cy-height/2;
  return {
    direction:camera.direction,
    project(point){const [x,y,z]=camera.project(point);return [x-dx,y-dy,z];},
    unproject(x,y,z){return camera.unproject(x+dx,y+dy,z);}
  };
}

// Pick the frontmost face of the highlighted slice, ignoring the translucent
// context. In an empty patch intersect its mid-plane instead. When seen
// edge-on there is no unique empty patch, so leave that selection unchanged.
export function pickSlice(space,camera,s,x,y,depth){
  const {index,col,row,n,span,step}=space;
  const {direction,unproject}=camera;
  let p;
  if(Number.isFinite(depth)){
    p=unproject(x,y,depth-Math.min(...step)*1e-4);
  }else{
    if(Math.abs(direction[index])<1e-4)return null;
    const center=(s+.5)*step[index]-span[index]/2;
    const shift=(center-unproject(x,y,0)[index])/direction[index];
    p=unproject(x,y,shift);
  }
  const cell=p.map((v,a)=>Math.floor((v+span[a]/2)/step[a]));
  if(cell[col]<0||cell[col]>=n[col]||cell[row]<0||cell[row]>=n[row])return null;
  return cell[row]*n[col]+cell[col];
}

function drawSelection(ctx,space,camera,cell,s,filled,ratio){
  const {at,n,index}=space;
  const {project,direction}=camera;
  const point=(i,j,k)=>project(at(i,j,k)).slice(0,2);
  const start=point(cell.i+.5,cell.j+.5,0);
  const end=point(cell.i+.5,cell.j+.5,n[index]);
  const red='#be1051';
  ctx.save();
  ctx.lineJoin='round';
  ctx.lineCap='round';
  ctx.beginPath();
  ctx.moveTo(...start);ctx.lineTo(...end);
  ctx.lineWidth=4*ratio;ctx.strokeStyle='rgba(255,255,255,.9)';ctx.stroke();
  ctx.lineWidth=1.9*ratio;ctx.strokeStyle=red;ctx.setLineDash([4*ratio,3*ratio]);ctx.stroke();
  ctx.setLineDash([]);
  for(const p of [start,end]){
    ctx.beginPath();ctx.arc(...p,2.6*ratio,0,Math.PI*2);
    ctx.fillStyle=red;ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=ratio;ctx.stroke();
  }
  const faceColor=['#9f164b','#df2765','#ff6588'];
  for(let a=0;a<3;a++){
    if(Math.abs(direction[a])<1e-7)continue;
    const b=(a+1)%3,c=(a+2)%3;
    const v=[];
    v[index]=s;v[space.col]=cell.i;v[space.row]=cell.j;
    if(direction[a]>0)v[a]++;
    ctx.beginPath();
    for(const [k,[i,j]] of [[0,0],[1,0],[1,1],[0,1]].entries()){
      const p=v.slice();
      p[b]+=i;p[c]+=j;
      const q=project(space.position(p));
      if(k===0)ctx.moveTo(q[0],q[1]);else ctx.lineTo(q[0],q[1]);
    }
    ctx.closePath();
    ctx.fillStyle=filled?faceColor[a]:'rgba(255,255,255,.56)';
    ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=2.8*ratio;ctx.stroke();
    ctx.lineWidth=1.32*ratio;ctx.strokeStyle=red;ctx.stroke();
  }
  ctx.restore();
}

const iso=[Math.atan2(2.2,1.8),.57];
const limit=p=>Math.max(-Math.PI/2,Math.min(Math.PI/2,p));
function buffer(width,height,scene,camera){
  const element=document.createElement('canvas');
  element.width=width;element.height=height;
  const ctx=element.getContext('2d');
  const frame=ctx.createImageData(width,height);
  const depths=renderFaces(scene,0,0,1,frame,camera);
  ctx.putImageData(frame,0,0);
  return {element,depths};
}

export function mountSlice(root,study,size,{state,onPick,onMove}){
  const canvas=root.querySelector('canvas'),ctx=canvas.getContext('2d');
  const space=sliceSpace(study,size);
  const context=sliceSurface(space);
  const events=new AbortController();
  const listen=(node,name,fn)=>node.addEventListener(name,fn,{signal:events.signal});
  const overlay=root.querySelector('[data-slice-overlay]');
  const magnify=root.querySelector('[data-slice-zoom]');
  const poseButtons=root.querySelectorAll('[data-slice-camera]');
  let {yaw=iso[0],pitch=iso[1],ghost=true,zoom=false}=state??{};
  let s=0,cell,drag,pending=0,camera,cachedPose,whole,layer,layerIndex;
  let turning=0;
  const read=()=>({yaw,pitch,ghost,zoom});
  function paint(){
    pending=0;
    if(!cell||!canvas.isConnected||root.hidden)return;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const ratio=Math.min(2,window.devicePixelRatio||1,960/Math.max(w,h));
    const width=Math.round(w*ratio),height=Math.round(h*ratio);
    const focus=zoom?space.at(cell.i+.5,cell.j+.5,s+.5):null;
    const pose=[width,height,yaw,pitch,focus].join('/');
    if(cachedPose!==pose){
      canvas.width=width;canvas.height=height;
      camera=sliceCamera(space,yaw,pitch,width,height,focus);
      cachedPose=pose;
      whole=null;layer=null;
    }
    ctx.clearRect(0,0,width,height);
    if(ghost){
      whole??=buffer(width,height,context,camera).element;
      ctx.globalAlpha=.38;ctx.drawImage(whole,0,0);ctx.globalAlpha=1;
    }
    if(!layer||layerIndex!==s){
      layer=buffer(width,height,sliceSurface(space,s),camera);
      layerIndex=s;
    }
    ctx.drawImage(layer.element,0,0);
    drawSelection(ctx,space,camera,cell,s,study.bands[s].material[cell.k],ratio);
  }
  function schedule(){
    if(!pending)pending=requestAnimationFrame(paint);
  }
  function updateControls(){
    overlay.setAttribute('aria-pressed',String(ghost));
    magnify.setAttribute('aria-pressed',String(zoom));
    magnify.textContent=zoom?'−':'＋';
    magnify.title=zoom?'恢复整体视野':'放大选中格';
    magnify.setAttribute('aria-label',magnify.title);
    for(const button of poseButtons){
      const [a,b]=button.dataset.sliceCamera==='iso'?iso:directions[study.key];
      button.setAttribute('aria-pressed',String(a===yaw&&b===pitch));
    }
  }
  function turn(a,b){
    cancelAnimationFrame(turning);turning=0;
    yaw=a;pitch=limit(b);updateControls();schedule();
  }
  function face(a,b){
    cancelAnimationFrame(turning);
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches||yaw===a&&pitch===b){
      turn(a,b);return;
    }
    const dyaw=Math.atan2(Math.sin(a-yaw),Math.cos(a-yaw)),dpitch=b-pitch;
    const start=performance.now();
    function advance(now){
      const t=Math.max(0,(now-start)/440);
      if(t>=1||!root.isConnected||root.hidden){turn(a,b);return;}
      const remaining=1-t*t*(3-2*t);
      yaw=a-remaining*dyaw;pitch=b-remaining*dpitch;
      schedule();
      turning=requestAnimationFrame(advance);
    }
    turning=requestAnimationFrame(advance);
  }
  for(const button of poseButtons)listen(button,'click',()=>{
    face(...(button.dataset.sliceCamera==='iso'?iso:directions[study.key]));
  });
  listen(overlay,'click',()=>{ghost=!ghost;updateControls();schedule();});
  listen(magnify,'click',()=>{zoom=!zoom;updateControls();schedule();});
  listen(canvas,'pointerdown',e=>{
    if(drag||!e.isPrimary||e.button!==0)return;
    cancelAnimationFrame(turning);turning=0;updateControls();
    onMove();
    canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch,moving:false};
  });
  listen(canvas,'pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moving&&Math.hypot(dx,dy)<4)return;
    drag.moving=true;
    turn(drag.yaw-dx*.014,drag.pitch+dy*.014);
  });
  listen(canvas,'pointerup',e=>{
    if(drag?.id!==e.pointerId)return;
    const {moving}=drag;
    drag=null;
    if(moving||!layer)return;
    if(pending){cancelAnimationFrame(pending);paint();}
    const box=canvas.getBoundingClientRect();
    const x=Math.floor((e.clientX-box.left)*canvas.width/box.width);
    const y=Math.floor((e.clientY-box.top)*canvas.height/box.height);
    if(x<0||x>=canvas.width||y<0||y>=canvas.height)return;
    const k=pickSlice(space,camera,s,x+.5,y+.5,layer.depths[y*canvas.width+x]);
    if(k!==null)onPick(k);
  });
  listen(canvas,'lostpointercapture',()=>{drag=null;});
  listen(canvas,'keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey)return;
    if(e.key==='Home'){zoom=false;turn(...iso);}
    else if(e.key==='ArrowLeft')turn(yaw+.14,pitch);
    else if(e.key==='ArrowRight')turn(yaw-.14,pitch);
    else if(e.key==='ArrowUp')turn(yaw,pitch+.14);
    else if(e.key==='ArrowDown')turn(yaw,pitch-.14);
    else return;
    e.preventDefault();e.stopPropagation();onMove();
  });
  const observer=new ResizeObserver(schedule);
  observer.observe(canvas);
  updateControls();
  return {
    read,
    show(next,number){
      s=number;cell=next;schedule();
      const here=study.bands[s].material[cell.k]?'有材料':'为空';
      canvas.setAttribute('aria-label',`立体分层，第 ${s+1} 层，红框位置${here}。拖动或按方向键旋转，按 Home 复位。`);
    },
    dispose(){observer.disconnect();events.abort();cancelAnimationFrame(turning);cancelAnimationFrame(pending);whole=null;layer=null;}
  };
}
