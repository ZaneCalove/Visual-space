import {mountLayerPanel} from './completion-layer-panel.js';
import {knownViews,VIEW_NAMES} from './completion-core.js?v=20261130-learning-v22';
import {candidateModel} from './completion-model.js?v=20261130-learning-v22';
import {singleViewSVG} from './engine.js?v=20261130-learning-v21-r2';
import {normalizeDrawingImage} from './workshop-reconstruction-import.js?v=20261202-v29';
import {detectSheetViews,readSheetView} from './completion-sheet-core.js?v=20261213-v33';
import {mountSheetViewer} from './completion-sheet-viewer.js?v=20261213-v33';
import {sheetProject,fillSheetProjection,sheetResolution} from './completion-sheet-project.js?v=20261213-v33';

const pairRules={
  top:'高平齐。按相同高度逐层看，主视给出左右范围，左视给出前后范围。从上往下看这些层，就得到俯视图。',
  left:'长对正。主视和俯视的同一列描述同一处。把主视的高度和俯视的前后范围合在一起，从左侧观察。',
  front:'宽相等。俯视图下方和左视图右方都表示靠前。对齐同一深度，再把俯视的长与左视的高合起来，正对前方看。',
};
const colors=['#1c58c0','#a14b0b'];
const sampleNames={top:'台阶座',left:'薄底支座',front:'折角支座'};
const candidateNames=['完整包络','连接方案一','连接方案二'];
const initialThreshold=165;

function sheetMarkup(){
  return `<div class="sheet-intro">
    <div><h2>一张图生成立体</h2>
      <p>把含两幅视图的截图或照片拖到这里，自动生成可旋转的立体和第三视图。</p>
      <p class="sheet-meta">适合白底、轮廓闭合的线稿。支持 PNG、JPG、WebP，图片只在本机处理。</p>
    </div>
    <div class="sheet-actions">
      <button type="button" class="primary" data-sheet-upload>上传一张两视图</button>
      <div class="sheet-examples">
        <select data-sheet-sample aria-label="选择两视图示例">
          <option value="" disabled>选择站内示例</option>
          <option value="top">台阶座 · 补俯视图</option>
          <option value="left">薄底支座 · 补左视图</option>
          <option value="front">折角支座 · 补主视图</option>
        </select>
        <button type="button" data-sheet-demo>试用示例图</button>
      </div>
      <input type="file" accept="image/png,image/jpeg,image/webp" data-sheet-file hidden>
    </div>
  </div>
  <p data-sheet-status role="status"></p>
  <div data-sheet-work hidden>
    <div class="sheet-toolbar">
      <label>已知视图<select data-sheet-pair>
        <option value="top">主视图 ＋ 左视图</option>
        <option value="left">主视图 ＋ 俯视图</option>
        <option value="front">俯视图 ＋ 左视图</option>
      </select></label>
      <button type="button" data-sheet-swap>交换两图</button>
      <button type="button" data-sheet-adjust aria-expanded="false" aria-controls="sheet-crop-area">调整识别区域</button>
      <button type="button" data-sheet-close>关闭预览</button>
    </div>
    <div id="sheet-crop-area" hidden>
      <p>选择要调整的视图，再拖出一个新框。框内保留完整外边线，尽量避开图名、尺寸和其他视图。</p>
      <div class="sheet-actions">
        <button type="button" data-sheet-box="0"></button>
        <button type="button" data-sheet-box="1"></button>
        <button type="button" data-sheet-rotate>顺时针旋转图片</button>
        <button type="button" data-sheet-retry>重新自动识别</button>
      </div>
      <div class="sheet-canvas-wrap"><canvas data-sheet-source aria-label="原图及两个识别框"></canvas></div>
      <details class="sheet-manual"><summary>按像素填写框选范围</summary>
        <div class="sheet-toolbar">${[['x','左边距'],['y','上边距'],['w','宽度'],['h','高度']].map(([key,label])=>`<label>${label}<input type="number" min="${key==='w'||key==='h'?6:0}" step="1" data-sheet-field="${key}"></label>`).join('')}
        <button type="button" data-sheet-apply>应用范围</button></div>
      </details>
      <div class="sheet-toolbar">
        <label>线条识别阈值<input data-sheet-threshold type="range" min="45" max="235" value="${initialThreshold}"></label>
        <label><input type="checkbox" data-sheet-fill>实心剪影</label>
        <button type="button" class="primary" data-sheet-build>按选区重新生成</button>
      </div>
    </div>
    <p class="sheet-notice" data-sheet-warning role="alert" hidden></p>
    <section class="sheet-result" data-sheet-result hidden aria-label="两视图生成结果">
      <div class="sheet-options" data-sheet-options role="group" aria-label="选择候选立体"></div>
      <div class="sheet-output">
        <figure><figcaption>候选立体</figcaption>
          <div class="sheet-model" data-sheet-model></div>
          <div class="sheet-actions sheet-camera">
            <button type="button" data-sheet-view="iso">立体</button>
            <button type="button" data-sheet-view="front">主视</button>
            <button type="button" data-sheet-view="top">俯视</button>
            <button type="button" data-sheet-view="left">左视</button>
          </div>
        </figure>
        <figure><figcaption class="sheet-projection-title"><span data-sheet-third></span><button type="button" data-sheet-align>转到这个方向</button></figcaption>
          <div class="sheet-drawing" data-sheet-drawing></div>
          <label class="sheet-hidden-lines"><input type="checkbox" data-sheet-hidden checked>显示不可见棱线</label>
        </figure>
      </div>
      <p class="sheet-explain" data-sheet-explain></p>
      <div class="sheet-reads">
        <div data-sheet-thumbs></div>
        <div><h3>这幅图是怎么得到的？</h3><p data-sheet-rule></p>
          <p class="sheet-meta">着色区为识别到的外形，模型尺寸按图片比例估算。孔槽和内部虚线需对照原图判断，斜面和曲面采用网格近似。</p></div>
      </div>
      <div data-sheet-layers></div>
      <div class="sheet-actions sheet-footer">
        <button type="button" data-sheet-use="board" class="primary">带到画板</button>
        <button type="button" data-sheet-use="solid">割补此立体</button>
        <span class="sheet-meta">带入后可在工作台撤销。</span>
      </div>
    </section>
  </div>`;
}

function paper(width,height){
  const canvas=document.createElement('canvas');
  canvas.width=width;
  canvas.height=height;
  return canvas;
}

// The example passes through the exact same pixel recognition as an upload.
export function exampleSheet(createPaper=paper,target='top'){
  if(target==='front'||target==='left'){
    const side=target==='front';
    const canvas=createPaper(side?690:416,620),ctx=canvas.getContext('2d');
    ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.strokeStyle='#15243b';ctx.lineWidth=5;
    function draw(x,y,outline,creases=[]){
      ctx.beginPath();
      ctx.moveTo(x+outline[0][0],y+outline[0][1]);
      for(const [u,v] of outline.slice(1))ctx.lineTo(x+u,y+v);
      ctx.closePath();ctx.stroke();
      for(const [a,b,c,d] of creases){
        ctx.beginPath();ctx.moveTo(x+a,y+b);ctx.lineTo(x+c,y+d);ctx.stroke();
      }
    }
    if(side){
      // Plan at lower left. The raised front portion is to the right in W.
      draw(40,324,[[0,0],[320,0],[320,126],[144,126],[144,252],[0,252]],[[0,126,144,126]]);
      draw(398,36,[[0,120],[126,120],[126,0],[252,0],[252,240],[0,240]]);
    }else{
      // The low foot is one voxel high at the default teaching resolution.
      draw(48,36,[[0,0],[128,0],[128,225],[320,225],[320,240],[0,240]],[[128,225,128,240]]);
      draw(48,324,[[0,0],[320,0],[320,252],[128,252],[128,126],[0,126]],[[128,0,128,126]]);
    }
    return canvas;
  }
  const canvas=createPaper(780,330);
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='white';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.strokeStyle='#15243b';
  ctx.lineWidth=5;
  for(const points of [
    [[48,45],[191,45],[191,158],[366,158],[366,280],[48,280]],
    [[474,45],[602,45],[602,158],[730,158],[730,280],[474,280]],
  ]){
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for(const point of points.slice(1))ctx.lineTo(...point);
    ctx.closePath();
    ctx.stroke();
  }
  // The raised block meets the left side flush. Only the FRONT projection
  // shows an internal horizontal edge where the raised block meets the base.
  ctx.beginPath();
  ctx.moveTo(48,158);
  ctx.lineTo(191,158);
  ctx.stroke();
  return canvas;
}

async function fileSheet(file){
  const image=new Image();
  image.src=await normalizeDrawingImage(file,1650);
  await image.decode();
  const canvas=paper(image.naturalWidth,image.naturalHeight);
  canvas.getContext('2d').drawImage(image,0,0);
  return canvas;
}

function cropData(source,{x,y,w,h}){
  const ratio=Math.min(1,800/Math.max(w,h));
  const canvas=paper(Math.max(1,Math.round(w*ratio)),Math.max(1,Math.round(h*ratio)));
  canvas.getContext('2d').drawImage(source,x,y,w,h,0,0,canvas.width,canvas.height);
  return canvas.toDataURL('image/jpeg',.91);
}

function thumbnail(source,{box,mask},key,index){
  const {x,y,w,h}=box;
  const canvas=paper(264,164);
  const ctx=canvas.getContext('2d');
  const scale=Math.min(240/w,140/h);
  const dest=[(264-w*scale)/2,(164-h*scale)/2,w*scale,h*scale];
  ctx.drawImage(source,x,y,w,h,...dest);
  const overlay=paper(mask.w,mask.h),paint=overlay.getContext('2d');
  paint.fillStyle=colors[index];
  mask.bits.forEach((bit,i)=>{if(bit)paint.fillRect(i%mask.w,Math.floor(i/mask.w),1,1);});
  ctx.globalAlpha=.2;
  ctx.drawImage(overlay,...dest);
  const figure=document.createElement('figure');
  const caption=document.createElement('figcaption');
  caption.textContent=VIEW_NAMES[key];
  canvas.setAttribute('aria-label',VIEW_NAMES[key]+'的识别范围');
  figure.append(canvas,caption);
  return figure;
}

export function mountCompletionSheet(host,{onUse,signal,showExample=false,onExampleChange}){
  host.innerHTML=sheetMarkup();
  const get=selector=>host.querySelector(selector);
  const all=selector=>[...host.querySelectorAll(selector)];
  const listen=(element,event,fn)=>element.addEventListener(event,fn,{signal});
  const click=(selector,fn)=>listen(get(selector),'click',fn);
  const fileInput=get('[data-sheet-file]');
  const pair=get('[data-sheet-pair]');
  const sample=get('[data-sheet-sample]');
  const layers=get('[data-sheet-layers]');
  let layerPanel=null;
  const canvas=get('[data-sheet-source]');
  const threshold=get('[data-sheet-threshold]');
  const fill=get('[data-sheet-fill]');
  const status=get('[data-sheet-status]');
  const warning=get('[data-sheet-warning]');
  const work=get('[data-sheet-work]');
  const result=get('[data-sheet-result]');
  const crop=get('#sheet-crop-area');
  const modelHost=get('[data-sheet-model]');
  const drawing=get('[data-sheet-drawing]');
  let source=null,pixels=null,title='',boxes=[],active=0,gesture=null,request=0;
  let project=null,chosen=0,model=null,viewer=null,detectionNote='';
  const known=()=>knownViews({target:pair.value});
  const cutoff=()=>Number(threshold.value);
  function disposeModel(){
    viewer?.dispose();
    viewer=null;
    model?.geometry.dispose();
    model=null;
    modelHost.replaceChildren();
  }
  function invalidate(){
    layerPanel?.dispose();layerPanel=null;
    layers.replaceChildren();
    disposeModel();
    project=null;
    result.hidden=true;
    warning.hidden=true;
    status.textContent='';
  }
  function showCrop(visible){
    crop.hidden=!visible;
    get('[data-sheet-adjust]').setAttribute('aria-expanded',String(visible));
    if(visible)paint();
  }
  function showError(message){
    warning.textContent=message;
    warning.hidden=false;
  }
  function paint(temporary){
    if(!source)return;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(source,0,0);
    ctx.lineWidth=Math.max(2,source.width/320);
    const keys=known();
    all('[data-sheet-box]').forEach((button,index)=>{
      button.textContent='框选'+VIEW_NAMES[keys[index]];
      button.setAttribute('aria-pressed',String(index===active));
      const box=index===active&&temporary?temporary:boxes[index];
      if(!box)return;
      const {x,y,w,h}=box;
      ctx.fillStyle=colors[index]+'19';
      ctx.fillRect(x,y,w,h);
      ctx.strokeStyle=colors[index];
      ctx.strokeRect(x,y,w,h);
    });
    if(!temporary)for(const field of all('[data-sheet-field]')){
      field.value=boxes[active]?.[field.dataset.sheetField]??'';
    }
  }
  function drawProjection(){
    const key=project.doc.target;
    const hide=get('[data-sheet-hidden]').checked?0:4;
    drawing.innerHTML=singleViewSVG(model,key,hide);
    drawing.querySelector('svg').setAttribute('aria-label','当前候选立体的'+VIEW_NAMES[key]);
  }
  function updateChoices(){
    get('[data-sheet-options]').innerHTML=project.inferred.candidates.map((candidate,i)=>
      `<button type="button" data-sheet-candidate="${i}" aria-pressed="false">${candidate.comparison?'单格对照体':candidateNames[i]}</button>`).join('');
  }
  function selectCandidate(index,state=layerPanel?.read()){
    layerPanel?.dispose();
    disposeModel();
    chosen=index;
    const {doc,inferred}=project;
    const candidate=inferred.candidates[index];
    model=candidateModel(candidate,doc);
    result.hidden=false;
    get('[data-sheet-third]').textContent='补出的'+VIEW_NAMES[doc.target];
    drawProjection();
    for(const button of all('[data-sheet-candidate]')){
      button.setAttribute('aria-pressed',String(Number(button.dataset.sheetCandidate)===index));
    }
    const message=candidate.comparison?'单格对照体改变了所选格的投影，两幅已知外轮廓仍逐格吻合。':index===0?'完整包络保留两幅外形同时允许的全部材料。':'这个方案只保留部分连接材料，仍符合两幅已知外形。';
    const possibilities=inferred.ambiguous?'切换方案，比较同样的两幅轮廓能得到哪些不同的第三视图。':'两幅轮廓仍可能对应不同的内部结构。';
    const parts=candidate.components>1?`当前方案含 ${candidate.components} 个分离部分。`:'';
    get('[data-sheet-explain]').textContent=message+possibilities+parts;
    viewer=mountSheetViewer(modelHost,model);
    layerPanel=mountLayerPanel(layers,doc,inferred,chosen,{
      state,
      onAlternate(replacement,index,next){
        project.inferred=replacement;
        updateChoices();
        selectCandidate(index,next);
      },
      showModel(){get('[data-sheet-options]').scrollIntoView({block:'start'});}
    });
    status.textContent=`已根据${known().map(key=>VIEW_NAMES[key]).join('和')}生成${VIEW_NAMES[doc.target]}。拖动立体旋转，滚轮缩放。`;
  }
  function build(){
    if(!source)return;
    invalidate();
    paint();
    try{
      if(!boxes[0]||!boxes[1])throw new Error('请分别框出两幅视图，再生成立体。');
      const [a,b]=boxes;
      if(Math.min(a.x+a.w,b.x+b.w)>Math.max(a.x,b.x)&&Math.min(a.y+a.h,b.y+b.h)>Math.max(a.y,b.y)){
        throw new Error('两个识别框有重叠，请分别圈住两幅视图。');
      }
      const views=boxes.map((box,index)=>{
        try{
          const view=readSheetView(pixels,source.width,source.height,box,cutoff(),fill.checked);
          return {...view,data:cropData(source,view.box)};
        }catch(error){active=index;throw new Error(VIEW_NAMES[known()[index]]+'识别失败。'+error.message);}
      });
      project=sheetProject(pair.value,views,title);
      get('[data-sheet-rule]').textContent=pairRules[pair.value];
      get('[data-sheet-thumbs]').replaceChildren(...views.map((view,i)=>thumbnail(source,view,known()[i],i)));
      updateChoices();
      selectCandidate(0);
      if(project.scaled)showError('两图的共同尺寸差异较大，已按比例对齐。请核对图名和识别区域。');
      else if(detectionNote)showError(detectionNote);
    }catch(error){
      invalidate();
      showCrop(true);
      showError(error.message);
    }
  }
  function detect(){
    invalidate();
    active=0;
    boxes=[];
    detectionNote='';
    try{
      const detected=detectSheetViews(pixels,source.width,source.height,cutoff());
      boxes=detected.boxes;
      pair.value=detected.target;
      detectionNote=detected.warning||'';
      build();
    }catch(error){
      showCrop(true);
      showError(error.message);
    }
  }
  function setSource(image){
    source=image;
    canvas.width=source.width;
    canvas.height=source.height;
    canvas.style.aspectRatio=source.width+'/'+source.height;
    pixels=source.getContext('2d').getImageData(0,0,source.width,source.height).data;
    work.hidden=false;
    get('[data-sheet-hidden]').checked=true;
    showCrop(false);
    detect();
  }
  function close(){
    request++;
    invalidate();
    work.hidden=true;
    source=null;
    pixels=null;
    gesture=null;
    canvas.width=canvas.height=1;
    drawing.replaceChildren();
    get('[data-sheet-thumbs]').replaceChildren();
  }
  async function open(file){
    close();
    if(file)sample.value='';
    else if(!sample.value)sample.value='top';
    const example=file?null:sample.value;
    const id=request;
    status.textContent='正在识别两幅视图…';
    try{
      const image=file?await fileSheet(file):exampleSheet(paper,example);
      if(signal.aborted||id!==request)return;
      title=file?file.name.replace(/\.[^.]+$/,'')+' · 两视图':sampleNames[example]+' · 两视图示例';
      fill.checked=false;
      threshold.value=String(initialThreshold);
      pair.value=example||'top';
      setSource(image);
      onExampleChange?.(example);
    }catch(error){
      if(!signal.aborted&&id===request){
        onExampleChange?.(null);
        status.textContent=error.message||'图片读取失败，请重新选择。';
      }
    }
  }
  function replaceBox(box){
    if(![box.x,box.y,box.w,box.h].every(Number.isInteger)||box.x<0||box.y<0||box.w<6||box.h<6||
      box.x+box.w>source.width||box.y+box.h>source.height){
      showError('请在原图范围内框选完整视图。');
      paint();
      return;
    }
    invalidate();
    detectionNote='';
    boxes[active]=box;
    if(!boxes[1-active])active=1-active;
    paint();
    status.textContent=boxes[0]&&boxes[1]?'识别框已更新，请按选区重新生成。':'请继续框选'+VIEW_NAMES[known()[active]]+'。';
  }
  function pointer(event){
    const rect=canvas.getBoundingClientRect();
    return [Math.round(Math.max(0,Math.min(1,(event.clientX-rect.left)/rect.width))*canvas.width),
      Math.round(Math.max(0,Math.min(1,(event.clientY-rect.top)/rect.height))*canvas.height)];
  }
  function bounds(event){
    const [x,y]=pointer(event);
    return {x:Math.min(x,gesture.x),y:Math.min(y,gesture.y),w:Math.abs(x-gesture.x),h:Math.abs(y-gesture.y)};
  }
  listen(canvas,'pointerdown',event=>{
    if(!event.isPrimary||event.button!==0)return;
    const [x,y]=pointer(event);
    gesture={id:event.pointerId,x,y};
    canvas.setPointerCapture(event.pointerId);
  });
  listen(canvas,'pointermove',event=>{if(gesture?.id===event.pointerId)paint(bounds(event));});
  listen(canvas,'pointerup',event=>{
    if(gesture?.id!==event.pointerId)return;
    const box=bounds(event);
    gesture=null;
    replaceBox(box);
  });
  listen(canvas,'lostpointercapture',()=>{if(gesture){gesture=null;paint();}});
  click('[data-sheet-upload]',()=>fileInput.click());
  listen(fileInput,'change',()=>{
    const file=fileInput.files[0];
    fileInput.value='';
    if(file)open(file);
  });
  listen(host,'dragover',event=>{
    if(!event.dataTransfer.types.includes('Files'))return;
    event.preventDefault();
    host.classList.add('sheet-dragging');
  });
  listen(host,'dragleave',event=>{if(!host.contains(event.relatedTarget))host.classList.remove('sheet-dragging');});
  listen(host,'drop',event=>{
    event.preventDefault();
    host.classList.remove('sheet-dragging');
    if(event.dataTransfer.files.length!==1){status.textContent='请选择一张同时包含两幅视图的图片。';return;}
    open(event.dataTransfer.files[0]);
  });
  click('[data-sheet-demo]',()=>open());
  click('[data-sheet-close]',()=>{close();onExampleChange?.(null);});
  click('[data-sheet-adjust]',()=>showCrop(crop.hidden));
  click('[data-sheet-retry]',detect);
  click('[data-sheet-build]',()=>{
    build();
    if(!result.hidden)showCrop(false);
  });
  click('[data-sheet-rotate]',()=>{
    const rotated=paper(source.height,source.width);
    const ctx=rotated.getContext('2d');
    ctx.translate(rotated.width,0);
    ctx.rotate(Math.PI/2);
    ctx.drawImage(source,0,0);
    setSource(rotated);
  });
  click('[data-sheet-apply]',()=>replaceBox(Object.fromEntries(all('[data-sheet-field]').map(field=>[field.dataset.sheetField,field.valueAsNumber]))));
  for(const button of all('[data-sheet-box]'))listen(button,'click',()=>{active=Number(button.dataset.sheetBox);paint();});
  click('[data-sheet-swap]',()=>{
    boxes=[boxes[1],boxes[0]];
    detectionNote='';
    build();
  });
  listen(pair,'change',()=>{detectionNote='';build();});
  for(const field of [threshold,fill])listen(field,'change',()=>{
    if(boxes[0]&&boxes[1])build();
    else if(!boxes[0]&&!boxes[1])detect();
  });
  listen(get('[data-sheet-options]'),'click',event=>{
    const button=event.target.closest('[data-sheet-candidate]');
    if(button&&project)selectCandidate(Number(button.dataset.sheetCandidate));
  });
  listen(get('[data-sheet-hidden]'),'change',()=>{if(model)drawProjection();});
  click('[data-sheet-align]',()=>{if(project)viewer?.view(project.doc.target);});
  for(const button of all('[data-sheet-view]'))listen(button,'click',()=>viewer?.view(button.dataset.sheetView));
  for(const button of all('[data-sheet-use]'))listen(button,'click',()=>{
    if(!project||!model)return;
    try{
      const {doc,inferred}=project;
      const next=fillSheetProjection(doc,inferred.candidates[chosen],model);
      onUse(next,inferred,chosen,button.dataset.sheetUse,sheetResolution,layerPanel?.read());
      close();onExampleChange?.(null);
    }catch(error){showError(error.message);}
  });
  signal.addEventListener('abort',close,{once:true});
  if(showExample){
    sample.value=Object.hasOwn(sampleNames,showExample)?showExample:'top';
    open();
  }
}
