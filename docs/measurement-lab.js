import {mountDemoLink,shareButton,sharePanel,measureAddress} from './demo-links.js';
import {openLabWindow} from './lab-window.js';
import * as THREE from './vendor/three.module.js';
import {ModelViewer,makeGeometry,MODELS,getProjectionData} from './engine.js?v=20261130-learning-v21-r2';
import {createProjectionInspection,closestInSpace,layoutFor,listenForClick,viewWithKeys} from './projection-inspector.js?v=20261130-workbench-v24';
import {auxiliaryBasis,controlExamples,measurementAxes,measurementPlanes,measureSegment,measureExplanation,measuresFor,triangleGraphic} from './line-measure.js';
import {measureProjection,spatialGuide,drawingGuide,drawingCandidates,measureSheet} from './measure-drawing.js';

const axes=measurementAxes,planes=measurementPlanes;
const copy=p=>({x:p.x,y:p.y,z:p.z});
const same=(a,b)=>axes.every(k=>Math.abs(a[k]-b[k])<1e-7);
const vector=p=>new THREE.Vector3(p.x,p.y,p.z);
const svgNS='http://www.w3.org/2000/svg';

export function lessonRamp(){
  // The end face has the textbook example's 12 mm run and 5 mm rise.
  const geometry=makeGeometry(MODELS.find(m=>m.type==='ramp')).scale(8/3,4,2.5);
  return {name:'斜面体',type:'ramp',geometry,mmPerUnit:1};
}

export function startingPair(points,bounds,span){
  const coords=points.map(p=>p.point);
  if(span?.length===2)return span.map(copy);
  if(coords.length<2)return [{x:0,y:0,z:0},{x:bounds.l,y:bounds.w,z:bounds.h}];
  const a=coords[0];
  let b=coords[1],score=-1;
  for(const p of coords){
    const diff=axes.map(k=>Math.abs(p[k]-a[k]));
    // Prefer a general line, then the longest segment for the available directions.
    const rank=diff.filter(d=>d>1e-7).length+Math.hypot(...diff)/(2*Math.hypot(bounds.l,bounds.w,bounds.h)||1);
    if(rank>score){score=rank;b=p;}
  }
  return [copy(a),copy(b)];
}

function markup(lesson,dialog){
  const title=dialog?'h2':'h1';
  return `<section class="measure-lab" aria-labelledby="ml-title">
    <header class="ml-heading">
      <div><${title} id="ml-title">实长与倾角</${title}>
      <p data-ml-question>${lesson?'一条斜棱，为什么三幅图量出了三个长度？':'在当前模型上选两点，看哪幅图能量出实长。'}</p></div>
      <div class="ml-tools">${lesson?shareButton:''}<button type="button" data-ml-save aria-expanded="false" aria-controls="ml-sheet">预览与保存图解</button>
        ${dialog?'<button type="button" class="ml-close" data-ml-close autofocus>返回实验室</button>':'<a href="#lab">去量自己的模型</a>'}
      </div>
    </header>
    ${lesson?sharePanel:''}
    <section class="ml-sheet" id="ml-sheet" data-ml-sheet aria-label="测量图解预览" hidden>
      <div class="ml-bar"><b>当前两点 · 完整作图</b><a data-ml-download>下载 SVG</a><button type="button" data-ml-hide>收起预览</button></div>
      <img data-ml-preview alt="完整测量图解">
      <p>改变端点或投影方向，图解跟着更新。下载保留坐标和三视图，请留意自有模型的内容。</p>
    </section>
    <div class="ml-studio">
      <div class="ml-options">
        ${lesson?`<div class="ml-tabs" role="group" aria-label="同一斜面体的四种线段">${controlExamples.map(({name},i)=>`<button type="button" data-ml-example="${i}">${name}</button>`).join('')}</div>`:
          '<strong data-ml-name></strong>'}
        <div class="ml-units"><span data-ml-unit></span><button type="button" data-ml-reset>还原两点</button></div>
      </div>
      <div class="ml-panes">
        <section class="ml-space" aria-label="立体选点">
          <div class="ml-bar"><b>立体选点</b><button type="button" data-ml-aux aria-pressed="false">正看作图面</button><label><input type="checkbox" data-ml-wire> 透视内部</label><button type="button" data-ml-home>复位视角</button></div>
          <div class="ml-scene" data-ml-scene><svg data-ml-space aria-hidden="true"></svg><span class="ml-parallel" data-ml-parallel hidden>AB 与屏幕平行 · 显实长</span></div>
          <div class="ml-picks" role="group" aria-label="选择要移动的端点">
            ${['A','B'].map((key,i)=>`<button type="button" data-ml-end="${i}"><b>${key}</b><span data-ml-coord="${i}"></span></button>`).join('')}
            <button type="button" data-ml-swap title="交换端点">互换</button>
          </div>
          <div class="ml-tip" data-ml-status role="status"></div>
          <details class="ml-adjust">
            <summary>选模型端点或调整坐标</summary>
            <div class="ml-adjust-body">
              <label class="ml-vertex"><span data-ml-selected></span><select data-ml-vertex aria-label="从模型端点中选择"></select></label>
              ${axes.map(k=>`<div class="ml-axis"><label for="ml-${k}">${k.toUpperCase()}</label>
                <input type="range" step="any" data-ml-range="${k}" aria-label="移动 ${k.toUpperCase()} 坐标">
                <input id="ml-${k}" type="number" step="any" data-ml-number="${k}" aria-label="输入 ${k.toUpperCase()} 坐标"></div>`).join('')}
              <p>坐标顺序为 X、Y、Z。自由点限于模型的包围盒，可以离开实体表面。</p>
            </div>
          </details>
        </section>
        <section class="ml-paper" aria-label="三视图量取投影">
          <div class="ml-bar"><b>三视图联动</b><span>第一角投影 · 同比例</span></div>
          <div class="ml-drawing" data-ml-drawing></div>
          <div class="ml-overlap" data-ml-overlap hidden role="status"></div>
          <div class="ml-planes" role="group" aria-label="选一幅投影作底边">${planes.map(p=>`<button type="button" data-ml-plane="${p.id}"><span>${p.name} ${p.plane}</span><strong></strong><small></small></button>`).join('')}</div>
        </section>
      </div>
      <div class="ml-trace" data-ml-notice></div>
    </div>
    <section class="ml-construction" aria-label="直角三角形法">
      <div class="ml-graph"><div class="ml-bar"><b>直角三角形法</b><button type="button" data-ml-play>播放作图</button></div><div data-ml-triangle></div></div>
      <div class="ml-teach">
        <div class="ml-answer" aria-live="polite" aria-atomic="true"></div>
        <div class="ml-steps" role="group" aria-label="手动查看作图步骤">${['量投影','补差值','求实长'].map((s,i)=>`<button type="button" data-ml-step="${i+1}"><span>${i+1}</span>${s}</button>`).join('')}</div>
        <p data-ml-step-note></p>
        <details class="ml-math"><summary>从三视图读数到计算式</summary><div data-ml-math></div></details>
      </div>
    </section>
    <footer class="ml-footer">
      ${lesson?'<a href="#finals/ch2/line-position-projection">回看第 2 章 · 位置直线</a><a href="#course/point-line-plane?lab=change-plane">用换面法再看一次</a>':'<a href="#measure">打开课件里的 5、12、13 例题</a>'}
      <a href="#lab/intro/ox">动手读 OX 轴上下的距离</a>
    </footer>
  </section>`;
}

export function mountLineMeasure(host,{model,data,span,onClose,demo,onAddress}={}){
  const lesson=!model;
  if(lesson)model=lessonRamp();
  const events=new AbortController(),{signal}=events;
  const listen=(node,type,fn)=>node.addEventListener(type,fn,{signal});
  const q=s=>host.querySelector(s),all=s=>[...host.querySelectorAll(s)],get=k=>q('[data-ml-'+k+']');
  const units=measuresFor(model),f=units.length,coordinates=p=>axes.map(k=>f(p[k])).join('，');
  const bounds=getProjectionData(model).d;
  const limits={x:bounds.l,y:bounds.w,z:bounds.h};
  if(data===undefined){
    try{data=createProjectionInspection(model);}
    catch{data=null;}
  }
  const points=data?.entities.point??[];
  const initial=lesson?[controlExamples[0].a,controlExamples[0].b]:startingPair(points,bounds,span);
  let pair=(demo?.pair??initial).map(copy),selected=demo?.selected??1,plane=demo?.plane??'top',step=3,segment,view,playing=0,viewer,approximate=false;
  host.innerHTML=markup(lesson,!!onClose);
  let auxiliary=Boolean(demo?.auxiliary),savedView=null;
  const updateLink=mountDemoLink(host,signal,()=>{stop();remember();});
  function remember(){
    if(lesson&&onAddress){onAddress(measureAddress(pair,plane,step,selected,auxiliary));updateLink();}
  }
  const drawing=get('drawing'),space=get('space'),scene=get('scene'),status=get('status'),choice=get('vertex'),overlap=get('overlap');
  if(onClose)listen(get('close'),'click',onClose);
  if(!lesson)get('name').textContent=model.name||'当前模型';
  get('unit').textContent=units.unit==='mm'?'单位 · mm':'按模型单位测量';
  drawing.innerHTML=measureProjection(getProjectionData(model));
  const svg=drawing.querySelector('svg'),layout=layoutFor(svg);
  layout.width=Number(svg.dataset.projectionWidth);
  const sketch=document.createElementNS(svgNS,'g');
  svg.append(sketch);
  const item=p=>points.findIndex(({point})=>same(point,p));
  choice.add(new Option('自由点',''));
  const list=document.createDocumentFragment();
  for(const [i,{point,sampled}] of points.entries()){
    list.append(new Option(`${sampled?'采样点':'端点'} ${i+1} （${coordinates(point)}）`,String(i)));
  }
  choice.append(list);
  choice.disabled=!points.length;
  const press=(node,on)=>node.setAttribute('aria-pressed',String(on));
  const guide=()=>viewer&&points.length?`拖动旋转。点立体或图中的端点，移动 ${selected?'B':'A'}。`:
    points.length?'点三视图中的端点，或从下方列表选择。':'未找到可选端点，请展开下方坐标调整。';
  function drawSpace(){
    if(!viewer||!segment)return;
    const w=scene.clientWidth,h=scene.clientHeight;
    if(!w||!h)return;
    viewer.camera.updateMatrixWorld();
    viewer.mesh.updateWorldMatrix(true,false);
    space.setAttribute('viewBox',`0 0 ${w} ${h}`);
    const project=p=>{
      const v=viewer.mesh.localToWorld(vector(p)).project(viewer.camera);
      return [(v.x+1)*w/2,(1-v.y)*h/2];
    };
    space.innerHTML=spatialGuide(segment,view,step,project,w,h);
  }
  function alignCamera(){
    const basis=auxiliaryBasis(segment,view);
    if(!basis||!viewer)auxiliary=false;
    get('aux').disabled=!basis||!viewer;
    get('aux').textContent=auxiliary?'返回立体':'正看作图面';
    press(get('aux'),auxiliary);
    get('parallel').hidden=!auxiliary;
    scene.classList.toggle('ml-aligned',auxiliary);
    if(!viewer)return;
    const {camera,controls}=viewer;
    viewer.grid.visible=viewer.axes.visible=!auxiliary;
    if(auxiliary){
      if(!savedView){
        savedView={position:camera.position.clone(),up:camera.up.clone(),zoom:camera.zoom,target:controls.target.clone()};
        controls.enableDamping=false;
        controls.update();
        controls.enabled=false;
      }
      const extent=dir=>Math.max(1e-8,dir.reduce((sum,v,i)=>sum+Math.abs(v)*limits[axes[i]],0));
      const fit=Math.min((camera.right-camera.left)/extent(basis.right),(camera.top-camera.bottom)/extent(basis.up));
      camera.zoom=Math.max(.55,Math.min(2.6,.76*fit));
      controls.target.set(0,0,bounds.h/2);
      camera.up.fromArray(basis.up);
      camera.position.fromArray(basis.eye).multiplyScalar(viewer.size*3).add(controls.target);
    }else if(savedView){
      camera.position.copy(savedView.position);camera.up.copy(savedView.up);
      camera.zoom=savedView.zoom;controls.target.copy(savedView.target);
      controls.enableDamping=false;controls.enabled=true;
      savedView=null;
    }else return;
    camera.updateProjectionMatrix();
    camera.lookAt(controls.target);controls.update();viewer.drawFrame();
  }
  function resetCamera(){
    if(!viewer)return;
    auxiliary=false;alignCamera();viewer.reset();drawSpace();remember();status.textContent=guide();
  }
  let resize;
  try{
    viewer=new ModelViewer(scene,model,{study:true,onDemand:true});
    if(lesson){
      viewer.camera.zoom=1.32;viewer.camera.updateProjectionMatrix();
      viewer.camera.position.copy(viewer.controls.target).add(new THREE.Vector3(24,16,29));
      viewer.controls.update();viewer.controls.saveState();
    }
    // The model has its own frame. The guide and points share the mesh transform.
    if(points.length>0&&points.length<=360){
      const markers=new THREE.Points(new THREE.BufferGeometry().setFromPoints(points.map(v=>v.point)),
        new THREE.PointsMaterial({color:0x174e89,size:6,sizeAttenuation:false,depthWrite:false}));
      viewer.mesh.add(markers);
    }
    viewer.controls.addEventListener('change',drawSpace);
    viewer.drawFrame();
    resize=new ResizeObserver(()=>{if(auxiliary&&segment)alignCamera();drawSpace();});resize.observe(scene);
  }catch{
    scene.innerHTML='<p>此设备无法显示三维模型。仍可在右侧或下方的三视图中选点，也可以改坐标。</p>';
    get('wire').disabled=get('home').disabled=true;
  }
  if(viewer){
    const canvas=viewer.renderer.domElement;
    canvas.setAttribute('aria-label','拖动或用方向键旋转，加减键缩放，Home 复位。点击模型端点或展开下方的端点列表。');
    listen(canvas,'keydown',event=>{
      if(event.key==='Home'){event.preventDefault();resetCamera();}
      else if(!auxiliary)viewWithKeys(viewer,event);
    });
    listen(get('aux'),'click',()=>{
      auxiliary=!auxiliary;alignCamera();drawSpace();remember();
      status.textContent=auxiliary?'从垂直于作图面的方向看，底边向右，差值向上。点「返回立体」可继续旋转。':guide();
    });
    listenForClick(canvas,event=>{
      const hit=data&&closestInSpace(viewer,data,'point',event.clientX,event.clientY,event.pointerType==='touch'?19:13);
      if(hit)choose(hit.index);
      else status.textContent='没有点中可见端点。转动模型，或从下方列表选择。';
    },signal);
    listen(get('home'),'click',resetCamera);
    listen(get('wire'),'change',()=>viewer.wire(get('wire').checked));
  }
  function refreshInputs(){
    all('[data-ml-end]').forEach((node,i)=>{
      press(node,i===selected);
      node.querySelector('span').textContent=coordinates(pair[i]);
    });
    const index=item(pair[selected]);
    choice.value=index<0?'':String(index);
    get('selected').textContent='移动 '+(selected?'B':'A');
    for(const key of axes){
      for(const type of ['range','number']){
        const input=q(`[data-ml-${type}="${key}"]`);
        input.min=0;
        input.max=limits[key]*units.scale;
        input.disabled=!(limits[key]>0);
        input.value=Number((pair[selected][key]*units.scale).toPrecision(9));
      }
    }
  }
  function drawConstruction(saveStep=true){
    const info=measureExplanation(segment,view,units);
    get('triangle').innerHTML=triangleGraphic(segment,view,units,step);
    q('.ml-answer').innerHTML=`<h2>${info.title}</h2><p>${info.line}</p>`;
    get('step-note').textContent=info.steps[step-1];
    const k=view.lost;
    const calc=`${info.change} = |${f(segment.b[k])} − ${f(segment.a[k])}| ${segment.b[k]===segment.a[k]?'=':'≈'} ${f(view.missing)}`;
    const angle=view.kind==='shortened'?`${view.symbol} = arctan（${info.change} ÷ 投影长）≈ ${info.tilt}`:
      view.kind==='same'?'倾角无定义':`${view.symbol} = ${info.tilt}`;
    get('math').innerHTML=`<p>${view.name}保留 ${view.keep.join(' 和 ').toUpperCase()}，缺少的${view.difference}由${view.source}求出。</p>
      <p>${calc}</p><p>实长 = √（投影长² ＋ ${info.change}²）≈ ${f(segment.length)} ${units.unit}</p><p>${angle}</p>
      <p>把投影移到经过 A 且平行于 ${view.plane} 面的平面上。B 到这个平面的垂足记作 C，AC 是投影长，BC 是${view.difference}。${view.kind==='shortened'?'AC 与 BC 垂直，所以可以用勾股定理。':'此时有的点重合，三角形退化。'}</p>
      <p>显示值经过舍入，计算使用原始坐标。</p>`;
    all('[data-ml-step]').forEach((node,i)=>press(node,i+1===step));
    drawSpace();
    if(saveStep)remember();
  }
  function stop(){
    window.clearInterval(playing);playing=0;
    get('play').textContent='播放作图';
  }
  let sheetURL=null;
  function clearSheet(){
    if(sheetURL)URL.revokeObjectURL(sheetURL);
    sheetURL=null;
    get('preview').removeAttribute('src');
    get('download').removeAttribute('href');
  }
  function showSheet(){
    const file=measureSheet(svg.outerHTML,segment,view,units,{approximate});
    clearSheet();
    sheetURL=URL.createObjectURL(new Blob([file],{type:'image/svg+xml;charset=utf-8'}));
    get('preview').src=sheetURL;
    get('preview').alt=`${view.name}图解，投影长 ${f(view.projected)}，实长 ${f(segment.length)} ${units.unit}。`;
    get('download').href=sheetURL;
    get('download').download=`实长与倾角-${view.name}.svg`;
  }
  function refresh(message,{saveStep=true,initialStep=3}={}){
    stop();step=initialStep;
    overlap.hidden=true;overlap.replaceChildren();
    segment=measureSegment(...pair);
    view=segment.views.find(v=>v.id===plane);
    alignCamera();
    const matches=pair.map(item);
    approximate=Boolean(model.sourceOrientation||model.smooth||matches.some(i=>points[i]?.sampled));
    const edge=!matches.includes(-1)&&data?.entities.edge.some(({span,source})=>span&&source!=='silhouette'&&(
      same(span[0],pair[0])&&same(span[1],pair[1])||same(span[1],pair[0])&&same(span[0],pair[1])));
    const overlapView=segment.views.find(v=>v.kind==='point');
    const text=!segment.length?'两点坐标完全相同，空间距离为零。':
      overlapView?`${overlapView.name}上两点重影，括号里的点离观察者更远。`:
      matches.includes(-1)?'含自由点，连线可能穿过或离开实体。':
      approximate?'网格取样只量直线距离。若两点在同一圆弧上，量得的是弦长。':
      edge?'AB 是一条实体棱。图中 a、b 等小写字母是两端的投影。':'AB 是两点间的连线，可能穿过或离开实体。';
    if(lesson){
      const example=controlExamples.findIndex(({a,b})=>same(a,pair[0])&&same(b,pair[1]));
      get('question').textContent=['一条斜棱，为什么三幅图量出了三个长度？','三幅投影都变短了，怎样还原斜面的对角线？',
        '从上面看，为什么一整条竖棱只剩一个点？','哪两幅图都能直接量出这条水平棱的实长？'][example]??'移动端点，比较三幅图中的投影长度和空间实长。';
    }
    get('notice').innerHTML=`<span><i></i>AB 实长 <strong>${f(segment.length)} ${units.unit}</strong></span><span>${text}</span>`;
    all('[data-ml-example]').forEach((node,i)=>{
      const ex=controlExamples[i];press(node,same(pair[0],ex.a)&&same(pair[1],ex.b));
    });
    all('[data-ml-plane]').forEach((node,i)=>{
      const v=segment.views[i];
      press(node,v.id===plane);
      node.querySelector('strong').textContent=f(v.projected);
      node.querySelector('small').textContent=measureExplanation(segment,v,units).short;
    });
    refreshInputs();
    sketch.innerHTML=drawingGuide(segment,view,layout,units);
    svg.setAttribute('aria-label',segment.views.map(v=>v.name+'投影长 '+f(v.projected)).join('，')+'。已选'+view.name);
    drawConstruction(saveStep);
    if(!get('sheet').hidden)showSheet();
    status.textContent=message||(auxiliary?'AB 在这个方向显实长。点「返回立体」恢复原视角。':guide());
  }
  function choose(index){
    const fromOverlap=!overlap.hidden;
    if(!points[index])return;
    pair[selected]=copy(points[index].point);
    selected=1-selected;
    refresh(`已选 ${selected?'A':'B'}。再选一个端点，移动 ${selected?'B':'A'}。`);
    if(fromOverlap&&window.matchMedia('(max-width:760px)').matches)drawing.scrollIntoView({block:'center',behavior:'instant'});
  }
  listenForClick(drawing,event=>{
    const matrix=svg.getScreenCTM();
    if(!matrix)return;
    const p=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
    const target=drawingCandidates(points,planes,layout,[p.x,p.y],(event.pointerType==='touch'?19:14)/Math.hypot(matrix.a,matrix.b));
    if(!target){
      status.textContent='请点图线端点。只想切换底边时，点下方的视图名称。';
      return;
    }
    const {view:v,indices}=target;
    plane=v.id;
    if(indices.length===1){choose(indices[0]);return;}
    refresh(`${v.name}这里有 ${indices.length} 个点重影。选一个 ${v.lost.toUpperCase()} 坐标给 ${selected?'B':'A'}。`);
    overlap.hidden=false;
    const prompt=document.createElement('p');
    prompt.textContent=`${v.name}重影 · 从近到远，选一个点给 ${selected?'B':'A'}`;
    overlap.append(prompt);
    for(const index of indices){
      const candidate=document.createElement('button');
      candidate.type='button';
      candidate.dataset.mlCandidate=String(index);
      candidate.textContent=`${v.lost.toUpperCase()} = ${f(points[index].point[v.lost])}`;
      overlap.append(candidate);
    }
    overlap.scrollIntoView({block:'nearest',behavior:'instant'});
  },signal);
  listen(overlap,'click',event=>{
    const button=event.target.closest('[data-ml-candidate]');
    if(button)choose(Number(button.dataset.mlCandidate));
  });
  listen(choice,'change',()=>{if(choice.value!=='')choose(Number(choice.value));else refreshInputs();});
  all('[data-ml-end]').forEach((node,i)=>listen(node,'click',()=>{selected=i;refresh();}));
  all('[data-ml-plane]').forEach(node=>listen(node,'click',()=>{plane=node.dataset.mlPlane;refresh();}));
  all('[data-ml-example]').forEach((node,i)=>listen(node,'click',()=>{
    const ex=controlExamples[i];
    pair=[copy(ex.a),copy(ex.b)];plane=ex.view;selected=1;refresh();
  }));
  listen(get('swap'),'click',()=>{pair.reverse();refresh();});
  listen(get('reset'),'click',()=>{pair=initial.map(copy);selected=1;plane='top';refresh();});
  for(const key of axes){
    const range=q(`[data-ml-range="${key}"]`),number=q(`[data-ml-number="${key}"]`);
    function edit(value,saveStep=true){
      pair[selected][key]=value/units.scale;
      refresh('移动了 '+(selected?'B':'A')+'。把两点的某一项坐标调成相同，再看三幅图。',{saveStep});
    }
    listen(range,'input',()=>{
      const value=range.valueAsNumber;
      const digits=Math.max(0,2-Math.floor(Math.log10(units.scale*limits[key]||1)));
      const rounded=Number(value.toFixed(Math.min(15,digits)));
      edit(value===Number(range.max)?value:Math.min(rounded,Number(range.max)),false);
    });
    listen(range,'change',remember);
    listen(number,'change',()=>{
      if(!number.value||!number.validity.valid){
        const max=f(limits[key]);refreshInputs();
        status.textContent=`${key.toUpperCase()} 可在 0 到 ${max} 之间调整，已恢复原值。`;
        return;
      }
      edit(number.valueAsNumber);
    });
  }
  all('[data-ml-step]').forEach((node,i)=>listen(node,'click',()=>{
    stop();step=i+1;drawConstruction();
  }));
  listen(get('play'),'click',()=>{
    if(playing){stop();return;}
    step=1;drawConstruction();
    get('play').textContent='暂停作图';
    playing=window.setInterval(()=>{
      step++;drawConstruction();
      if(step===3)stop();
    },2250);
  });
  function toggleSheet(){
    const sheet=get('sheet'),button=get('save'),opening=sheet.hidden;
    button.setAttribute('aria-expanded',String(opening));
    sheet.hidden=!opening;
    if(opening){
      showSheet();
      sheet.scrollIntoView({block:'nearest',behavior:'instant'});
    }else{clearSheet();button.focus({preventScroll:true});}
  }
  listen(get('save'),'click',toggleSheet);
  listen(get('hide'),'click',toggleSheet);
  refresh('',{initialStep:demo?.step??3});
  return ()=>{
    stop();clearSheet();events.abort();resize?.disconnect();
    viewer?.controls.removeEventListener('change',drawSpace);
    viewer?.dispose();
    if(lesson)model.geometry.dispose();
  };
}

export function openLineMeasure(options){
  return openLabWindow(mountLineMeasure,options,'ml-title','measure-dialog');
}
