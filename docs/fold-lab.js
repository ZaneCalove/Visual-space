import {getProjectionData} from './engine.js?v=20261130-learning-v21-r2';
import {beginnerPoint,beginnerModel,beginnerLabAddress} from './beginner-path.js?v=20261130-site-flow-v25';
import {foldFrame,foldPose,foldLessons,foldStops,advanceFold} from './plane-fold.js';
import {sheets,foldLines,solidLayer,foldAnnotations} from './fold-drawing.js';
import {mountDemoLink,shareButton,sharePanel,unfoldAddress} from './demo-links.js';
import {openLabWindow} from './lab-window.js';

const steps=['空间三面','放下 H','打开 W','正对图纸'];
const frames=[['V','正面','保持不动'],['H','水平面','绕 OX'],['W','侧面','绕 OZ']];
const coordText=n=>String(Number(n.toFixed(3)));
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
function markup(data,onClose){
  const heading=onClose?'h2':'h1';
  return `<section class="fold-lab" aria-labelledby="fold-title">
    <header class="fold-header">
      <div><${heading} id="fold-title">三面投影展开</${heading}><p>俯视图为什么在下方，左视图为什么在右边？</p></div>
      <div class="fold-actions">${onClose?'<button type="button" data-fl-close>返回实验室</button>':shareButton+'<a href="#lab">用自己的模型展开</a>'}</div>
    </header>
    ${onClose?'':sharePanel}
    <div class="fold-body">
      <section class="fold-main" aria-label="投影面与轴">
        <div class="fold-toolbar">
          <strong data-fl-name></strong>
          <label><input type="checkbox" data-fl-hidden checked>虚线</label>
          <label><input type="checkbox" data-fl-track checked>追踪 A</label>
          <button type="button" data-fl-home>复位</button>
        </div>
        <div class="fold-stage" data-fl-stage tabindex="0" role="img">
          <svg data-fl-planes aria-hidden="true" fill="none">
            ${sheets.map(([key,,ink,fill])=>`<polygon data-fl-leaf="${key}" stroke="${ink}" stroke-opacity=".35" fill="${fill}"/>`).join('')}
            ${sheets.map(([key,,ink])=>`<g data-fl-lines="${key}" stroke="${ink}" stroke-linejoin="round" stroke-linecap="round">${foldLines(data.views[key])}</g>`).join('')}
          </svg>
          <canvas data-fl-solid aria-hidden="true"></canvas>
          <svg data-fl-labels aria-hidden="true"></svg>
        </div>
        <div class="fold-hint">
          <span data-fl-hint></span><button type="button" data-fl-ghost>隐去立体</button>
        </div>
        <div class="fold-time">
          <div class="fold-controls">
            <button type="button" class="fold-play" data-fl-play>播放展开</button>
            <button type="button" data-fl-reverse>合起</button>
            <input type="range" min="0" max="220" step="1" value="0" aria-label="三面展开进度" data-fl-time>
            <select data-fl-speed aria-label="展开速度"><option value=".5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option></select>
          </div>
          <div class="fold-stops" role="group" aria-label="选择展开步骤">${steps.map((title,i)=>`<button type="button" data-fl-stop="${i}"><span>${i+1}</span>${title}</button>`).join('')}</div>
        </div>
      </section>
      <aside class="fold-explain" aria-label="展开过程说明">
        <div class="fold-summary" aria-live="polite" aria-atomic="true"><h2 data-fl-title></h2><p data-fl-detail></p></div>
        <div class="fold-angles">${frames.map(([id,name,axis],i)=>`<div data-fl-status="${i}"><b style="color:${sheets[i][2]};background:${sheets[i][3]}">${id}</b><span>${name}</span><span>${axis}</span><strong data-fl-angle="${i}"></strong></div>`).join('')}</div>
        <div class="fold-read" data-fl-read>
          <p data-fl-tip></p>
          <label>沿前后移动 A <output data-fl-y></output><input type="range" data-fl-point aria-label="展开演示中 A 的前后距离"></label>
          <small data-fl-coords></small>
        </div>
        <p class="fold-note" data-fl-note></p>
      </aside>
    </div>
    <footer class="fold-links">
      ${onClose?'<a href="#unfold">换开槽体看展开</a>':'<a data-fl-ox href="#lab/intro/ox">带着 A 点读 OX 上下距离</a>'}
      <a href="#finals/ch2/point-two-to-three">回看第 2 章 · 点的三面投影</a>
      <a href="#course/first-angle?lab=projection-angles">比较第一角与第三角</a>
    </footer>
  </section>`;
}

export function mountPlaneFold(host,{model=beginnerModel,point=beginnerPoint(2),onClose,hidden=true,demo,onAddress}={}){
  const data=getProjectionData(model),d=data.d;
  const slot=model.id===beginnerModel.id&&model.projectionFrame&&point.x===2&&point.z===1&&point.y>=1&&point.y<=3;
  const original={x:point.x,y:point.y,z:point.z};
  const dims={l:Math.max(d.l,point.x),w:Math.max(d.w,point.y),h:Math.max(d.h,point.z)};
  const unit=model.mmPerUnit>0&&Number.isFinite(model.mmPerUnit)?model.mmPerUnit:null;
  const value=n=>coordText(n*(unit??1));
  const events=new AbortController(),{signal}=events;
  const listen=(node,event,handler)=>node.addEventListener(event,handler,{signal});
  host.innerHTML=markup(data,onClose);
  const find=name=>host.querySelector('[data-fl-'+name+']');
  const nodes=name=>[...host.querySelectorAll('[data-fl-'+name+']')];
  const stage=find('stage'),labels=find('labels'),canvas=find('solid'),planes=find('planes');
  const leaves=nodes('leaf'),lines=nodes('lines'),angles=nodes('angle'),stops=nodes('stop');
  const slider=find('time'),range=find('point'),play=find('play'),reverse=find('reverse'),ghost=find('ghost');
  const track=find('track'),dashed=find('hidden');
  let p={...original},progress=0,azimuth=34,elevation=27,direction=0,frameID=0,lastTime=null,currentPhase=-1,solid,drag=null,showBody=true;
  let width=680,height=480,renderKey='';
  const updateLink=mountDemoLink(host,signal,()=>{halt();draw();remember();});
  function remember(){
    if(!onClose&&onAddress){
      onAddress(unfoldAddress({progress,y:p.y,azimuth,elevation,tracking:track.checked,hidden:dashed.checked,showBody}));
      updateLink();
    }
  }
  if(onClose)listen(find('close'),'click',onClose);
  find('name').textContent=model.name||'当前模型';
  dashed.checked=hidden;
  if(demo&&!onClose){
    progress=demo.progress;azimuth=demo.azimuth;elevation=demo.elevation;
    showBody=demo.showBody;dashed.checked=demo.hidden;track.checked=demo.tracking;
    find('read').hidden=!track.checked;
    p.y=demo.y;
  }
  const setHidden=()=>planes.classList.toggle('fold-no-dashes',!dashed.checked);
  setHidden();
  range.min=slot?1:0;range.max=slot?3:dims.w;
  range.step=slot ? .25 : 'any';
  range.disabled=!(dims.w>0);
  find('note').textContent=slot?'A 沿槽底棱移动。展开时实体淡出，留下它在三个面上的投影。':'这里只改变观察点和投影面。点 A 可以离开实体，返回实验室时保留原来的模型与坐标。';
  try{solid=solidLayer(canvas,model);}
  catch{
    canvas.hidden=true;ghost.hidden=true;
    find('note').textContent='设备无法绘制实体。三幅投影、投影线与展开步骤仍可使用。';
  }
  function coordinate(){
    range.value=String(p.y);
    const unitText=unit?' mm':slot?' 格':' 模型单位';
    find('y').textContent='Y = '+value(p.y)+unitText;
    range.setAttribute('aria-valuetext',value(p.y)+unitText);
    find('coords').textContent=`X = ${value(p.x)}，Z = ${value(p.z)}。只改 Y，主视点 a′ 不动。`;
    if(!onClose)find('ox').href='#'+beginnerLabAddress('ox',p.y);
  }
  const setText=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
  function draw(){
    const pose=foldPose(progress,azimuth,elevation);
    const frame=foldFrame(dims,pose,width,height);
    const {phase}=pose;
    for(const [index,[key]] of sheets.entries()){
      leaves[index].setAttribute('points',frame.corners[key].map(frame.project).join(' '));
      lines[index].setAttribute('transform','matrix('+frame.matrix(key).join(' ')+')');
      setText(angles[index],index===0?'固定':Math.round(index===1?pose.h:pose.w)+'°');
    }
    if(solid){
      const opacity=showBody ? .77*Math.max(0,1-progress/10) : 0;
      canvas.style.opacity=String(opacity);
      const key=[width,height,azimuth,elevation].join('/');
      if(opacity&&key!==renderKey){solid.render(frame);renderKey=key;}
      setText(ghost,progress>=10?'回到立体':showBody?'隐去立体':'显示立体');
    }
    labels.innerHTML=foldAnnotations(frame,pose,p,track.checked);
    const stageText=`${foldLessons[phase][0]}。H 面已转 ${Math.round(pose.h)}°，W 面已转 ${Math.round(pose.w)}°。${progress===220?'已正对图纸。':'可拖动或按方向键调整视角。'}`;
    stage.setAttribute('aria-label',stageText);
    slider.value=Math.round(progress);slider.setAttribute('aria-valuetext',stageText);
    if(phase!==currentPhase){
      currentPhase=phase;
      const [title,detail,tip]=foldLessons[phase];
      find('title').textContent=title;find('detail').textContent=detail;find('tip').textContent=tip;
      stops.forEach((button,i)=>button.setAttribute('aria-pressed',String(phase===i)));
    }
    setText(find('hint'),progress===220?'主视图在上，俯视图在下，左视图在右。':'拖动图形换视角，拖动进度条看展开。');
    setText(play,direction===1?'暂停展开':progress===220?'再看一遍':progress>0?'继续展开':'播放展开');
    setText(reverse,direction===-1?'暂停合起':'合起');
    reverse.disabled=progress===0;
  }
  function halt(){
    if(frameID)cancelAnimationFrame(frameID);
    frameID=0;direction=0;lastTime=null;
  }
  function seek(next,save=true){halt();progress=clamp(next,0,220);draw();if(save)remember();}
  function tick(time){
    if(!direction)return;
    const dt=lastTime===null?0:Math.max(0,time-lastTime);
    lastTime=time;
    progress=advanceFold(progress,direction,dt,Number(find('speed').value));
    if(direction>0?progress>=220:progress<=0)halt();
    draw();
    if(direction)frameID=requestAnimationFrame(tick);
    else remember();
  }
  function run(sign){
    if(direction===sign){halt();draw();remember();return;}
    halt();
    if(sign===1&&progress===220)progress=0;
    direction=sign;lastTime=performance.now();draw();frameID=requestAnimationFrame(tick);
  }
  function reset(){
    p={...original};azimuth=34;elevation=27;showBody=true;
    dashed.checked=hidden;track.checked=true;find('read').hidden=false;
    setHidden();coordinate();seek(0);
  }
  function resize(){
    const w=stage.clientWidth;
    if(!w)return;
    width=w<490?445:680;
    const target=window.innerWidth>850?clamp(window.innerHeight-(onClose?345:389),304,494):445;
    height=w<490?396:Math.round(clamp(680*target/w,296,520));
    stage.style.aspectRatio=width+' / '+height;
    for(const svg of [planes,labels])svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
    draw();
  }
  const observer=new ResizeObserver(resize);
  coordinate();resize();observer.observe(stage);
  listen(window,'resize',resize);
  listen(play,'click',()=>run(1));
  listen(reverse,'click',()=>run(-1));
  listen(slider,'input',()=>seek(slider.valueAsNumber,false));
  listen(slider,'change',remember);
  stops.forEach((button,i)=>listen(button,'click',()=>seek(foldStops[i])));
  listen(find('home'),'click',reset);
  listen(ghost,'click',()=>{
    if(progress>=10){showBody=true;seek(0);}else{showBody=!showBody;draw();remember();}
  });
  listen(track,'change',()=>{find('read').hidden=!track.checked;draw();remember();});
  listen(dashed,'change',()=>{setHidden();remember();});
  listen(range,'change',remember);
  listen(range,'input',()=>{p.y=range.valueAsNumber;coordinate();draw();});
  listen(stage,'pointerdown',e=>{
    if(e.button!==0||!e.isPrimary||progress===220)return;
    halt();draw();
    drag={x:e.clientX,y:e.clientY,azimuth,elevation,id:e.pointerId};
    stage.setPointerCapture(e.pointerId);
  });
  listen(stage,'pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    azimuth=clamp(drag.azimuth+(e.clientX-drag.x)*.35,8,75);
    elevation=clamp(drag.elevation+(e.clientY-drag.y)*.35,8,68);
    draw();
  });
  listen(stage,'lostpointercapture',()=>{drag=null;remember();});
  listen(stage,'keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.key==='Home'){e.preventDefault();reset();return;}
    if(e.key===' '){e.preventDefault();run(direction||1);return;}
    const move={ArrowLeft:[-4,0],ArrowRight:[4,0],ArrowDown:[0,4],ArrowUp:[0,-4]};
    if(!Object.hasOwn(move,e.key)||progress===220)return;
    e.preventDefault();halt();
    azimuth=clamp(azimuth+move[e.key][0],8,75);
    elevation=clamp(elevation+move[e.key][1],8,68);draw();remember();
  });
  return ()=>{events.abort();observer.disconnect();halt();solid?.dispose();};
}

export function openPlaneFold(options){
  return openLabWindow(mountPlaneFold,options,'fold-title','fold-dialog');
}
