import {VIEW_AXES,VIEW_NAMES} from './completion-core.js?v=20261130-learning-v22';
import {analyzeLayers,displayCell,oppositeCandidate,traceCell,withOpposite} from './completion-layers.js';
import {mountSlice} from './completion-slice.js';

const axes={
  z:['同一高度','从下往上','高平齐','看主视和左视中同一高度的两条横带。左右范围和前后范围交叉的地方，才可能有材料。'],
  x:['同一左右位置','从右往左','长对正','把主视和俯视中同一列对齐。这一列的高度和前后范围合在一起，就能从左侧看这一层。'],
  y:['同一前后位置','从后往前','宽相等','在俯视图中向下移动一行，左视图中就向右移动一列。把同一深度的左右范围和高度合在一起。'],
};
const directions={front:'左边对应物体的左侧，上方是高处',top:'上方靠后，下方靠前',left:'左边靠后，右边靠前'};
const colors={material:'#2864ca',present:'#b6d3ff',allowed:'#ffe0ae',forced:'#136754',outside:'#fff',base:'#d8e6f9'};
const clamp=(x,n)=>Math.min(n-1,Math.max(0,x));

function gridPath(w,h){
  let d='';
  for(let i=1;i<w;i++)d+=`M${i} 0v${h}`;
  for(let j=1;j<h;j++)d+=`M0 ${j}h${w}`;
  return `<path d="${d}" stroke="#7197ce" opacity=".44" vector-effect="non-scaling-stroke" stroke-width=".68"/>`;
}
function cells(view,w,h,pigment){
  const groups=new Map();
  // Use one path per colour, even for high-resolution imported drawings.
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const fill=pigment(i,j,j*w+i);
    if(!fill)continue;
    const [x,y]=displayCell(view,i,j,w,h);
    groups.set(fill,(groups.get(fill)??'')+`M${x} ${y}h1v1h-1Z`);
  }
  return [...groups].map(([fill,path])=>`<path d="${path}" fill="${fill}"/>`).join('');
}
function marker(x,y){
  return `<g fill="none"><rect x="${x}" y="${y}" width="1" height="1" stroke="white" stroke-width="4" vector-effect="non-scaling-stroke"/>
    <rect x="${x}" y="${y}" width="1" height="1" stroke="#aa1555" stroke-width="2.4" vector-effect="non-scaling-stroke"/>
    <circle cx="${x+.5}" cy="${y+.5}" r=".2" fill="#aa1555" stroke="#fff" stroke-width="1" vector-effect="non-scaling-stroke"/></g>`;
}
function svg(view,w,h,content){
  const title=VIEW_NAMES[view];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"
    style="--layer-ratio:${w/h};--layer-w:${w}" role="img" aria-label="${title}网格，${directions[view]}">
    <rect width="${w}" height="${h}" fill="white"/>${content}</svg>`;
}
export function knownDiagram(study,view,cell,s){
  const {axis,masks,u,v}=study;
  const {w,h,bits}=masks[view];
  const [a,b]=VIEW_AXES[view],coord={[u]:cell.i,[v]:cell.j,[axis]:s};
  const [x,y]=displayCell(view,coord[a],coord[b],w,h);
  const column=a===axis;
  const layer=`<rect x="${column?x:0}" y="${column?0:y}" width="${column?1:w}" height="${column?h:1}" fill="#ffecd2" stroke="#b46219" stroke-width="1" vector-effect="non-scaling-stroke"/>`;
  const fill=cells(view,w,h,(i,j,k)=>!bits[k]?null:(column?i:j)===s?'#cd701e':colors.base);
  return svg(view,w,h,layer+fill+gridPath(w,h)+marker(x,y));
}
export function targetDiagram(study,cell,s,certainty){
  const {key,w,h,bands,possible,occupied,required}=study;
  const current=bands[s];
  const [x,y]=displayCell(key,cell.i,cell.j,w,h);
  const fill=cells(key,w,h,(_,__,k)=>{
    if(certainty)return required[k]?colors.forced:possible[k]?colors.allowed:null;
    return current.material[k]?colors.material:occupied[k]?colors.present:current.allowed[k]?colors.allowed:null;
  });
  return svg(key,w,h,fill+gridPath(w,h)+marker(x,y));
}
const titles={outside:'一定为空',required:'必须有材料',optional:'有多种可能'};
export function explainCell(study,cell,s){
  const {key,bands,uKey,vKey}=study;
  const name=VIEW_NAMES[key];
  let logic='';
  if(cell.kind==='outside')logic='所有层里，这个位置至少在一幅已知外形之外。如果放材料，投回去就会多出一格。';
  if(cell.kind==='required'){
    const one=cell.cause.cols.length===1;
    logic=`第 ${cell.cause.s+1} 层的${VIEW_NAMES[one?uKey:vKey]}只剩一个可用位置。去掉这条投射线上的所有材料，${VIEW_NAMES[one?vKey:uKey]}就会缺一格。`;
  }
  if(cell.kind==='optional'){
    logic=cell.occupied?'这条投射线上有材料，但两幅已知图都允许别的位置补上投影。试试清空这条线，看看已知轮廓能否保持不变。':
      '当前方案这里留空。两幅已知图在某一层都允许放材料，补上一格也能保持两幅轮廓不变。';
  }
  const layer=bands[s];
  const here=layer.material[cell.k]?'本层在红框处有材料。':layer.allowed[cell.k]?'本层允许放材料，当前方案在这里留空。':'这一层的两个红框未同时落在已知外形中。';
  return {title:titles[cell.kind],logic,here:here+'叠加全部层后，'+name+'这里'+(cell.occupied?'有投影。':'为空。')};
}
const keyDirections={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
function legend(certainty){
  const pairs=certainty?[[colors.forced,'必须有材料'],[colors.allowed,'可以有或无'],[colors.outside,'一定为空']]:
    [[colors.material,'本层有材料'],[colors.present,'仅其他层有'],[colors.allowed,'本层可放，当前空着'],[colors.outside,'本层不可放且无投影']];
  return pairs.map(([color,text])=>`<span><i style="background:${color}"></i>${text}</span>`).join('');
}
const figure=key=>`<figure><figcaption>${VIEW_NAMES[key]}</figcaption><div class="layer-canvas" data-layer-known="${key}"></div></figure>`;
function markup(study){
  const [dimension,direction,rule,tip]=axes[study.axis];
  const sources=study.known.map(key=>study.masks[key]);
  const mostColumns=Math.max(study.w,...sources.map(mask=>mask.w));
  const mostRows=Math.max(study.h,...sources.map(mask=>mask.h));
  return `<details class="layer-explorer">
    <summary>逐层看还原<span>在${VIEW_NAMES[study.key]}上点一格，判断它能否留空</span></summary>
    <div class="layer-content">
      <div class="layer-switch">
        <p class="layer-intro"><strong>${rule}</strong>${tip}</p>
        <div role="group" aria-label="观察同一层的方式">
          <button type="button" data-layer-context="views">已知两图</button>
          <button type="button" data-layer-context="solid">立体分层</button>
        </div>
      </div>
      <div class="layer-nav">
        <div><strong>${dimension}</strong><span>${direction}</span></div>
        <div class="layer-scan"><button type="button" data-layer-back aria-label="上一层">−</button>
          <input type="range" min="1" max="${study.bands.length}" step="1" aria-label="逐层观察位置">
          <button type="button" data-layer-next aria-label="下一层">＋</button></div>
        <output data-layer-number></output>
        <button type="button" data-layer-play>逐层播放</button>
      </div>
      <div class="layer-graphics" style="--layer-cols:${mostColumns};--layer-rows:${mostRows}">
        <div class="layer-source">${study.known.map(figure).join('')}</div>
        <figure class="layer-solid" hidden>
          <figcaption>
            <button type="button" data-slice-camera="iso">立体</button>
            <button type="button" data-slice-camera="axis">正对${VIEW_NAMES[study.key]}</button>
            <button type="button" data-slice-overlay>淡显整体</button>
          </figcaption>
          <div class="slice-stage">
            <canvas tabindex="0" role="img" title="拖动旋转，点蓝色切层选格，按 Home 复位"></canvas>
            <button type="button" data-slice-zoom aria-label="放大选中格">＋</button>
          </div>
        </figure>
        <figure class="layer-chosen">
          <figcaption>${VIEW_NAMES[study.key]} <span>点选网格</span></figcaption>
          <button type="button" class="layer-canvas" data-layer-target title="点选位置或按方向键移动红框"></button>
        </figure>
      </div>
      <div class="layer-ray" hidden>
        <p>拖动旋转，点蓝色切层或${VIEW_NAMES[study.key]}网格选格。红块表示本层有材料，空框表示本层留空。</p>
        <div><span>沿红线</span><div data-ray-track role="slider" tabindex="0" aria-label="沿投射线逐层查看，方向键换层" aria-valuemin="1" aria-valuemax="${study.bands.length}"></div>
        <span>${direction}</span></div>
        <p data-ray-text></p>
      </div>
      <div class="layer-views" role="group" aria-label="第三视图显示方式">
        <button type="button" data-layer-mode="stack">本层与全部层</button>
        <button type="button" data-layer-mode="certainty">哪些能确定</button>
      </div>
      <div class="layer-legend"></div>
      <div data-layer-jumps class="layer-jumps" hidden>
        <span>在图上找一格</span><button type="button" data-layer-find="required">必须有材料</button>
        <button type="button" data-layer-find="optional">可以有或无</button>
        <button type="button" data-layer-find="outside">一定为空</button>
      </div>
      <div class="layer-explanation">
        <div aria-live="polite" data-layer-verdict></div>
        <div class="layer-choices">
          <button type="button" data-layer-locate>定位相关层</button>
          <button type="button" data-layer-toggle>生成对照体</button>
        </div>
        <p role="status" data-layer-status></p>
      </div>
      <p class="layer-limit">只核对当前网格的两幅外轮廓。每格分别判断，不能把所有可变格同时去掉。内部棱线、孔槽、尺寸与连通性还要结合题图或剖视核对。</p>
    </div>
  </details>`;
}

export function mountLayerPanel(host,doc,inferred,chosen,{state,onAlternate,showModel}={}){
  const study=analyzeLayers(doc,inferred,chosen);
  if(!study){host.replaceChildren();return null;}
  const {w,h,key,bands,candidate}=study;
  host.innerHTML=markup(study);
  const one=sel=>host.querySelector(sel);
  const details=one('details'),slider=one('input'),surface=one('[data-layer-target]');
  const prev=one('[data-layer-back]'),next=one('[data-layer-next]'),play=one('[data-layer-play]');
  const locate=one('[data-layer-locate]'),toggle=one('[data-layer-toggle]');
  const status=one('[data-layer-status]'),verdict=one('[data-layer-verdict]');
  const source=one('.layer-source'),solid=one('.layer-solid'),ray=one('.layer-ray'),track=one('[data-ray-track]');
  const switches=host.querySelectorAll('[data-layer-context]');
  let s=clamp(state?.s??study.start,bands.length);
  let cell=traceCell(study,state?.k)??traceCell(study,study.first);
  let certainty=Boolean(state?.certainty),timer;
  let spatial=Boolean(state?.spatial),slice=null;
  const read=()=>({s,k:cell.k,certainty,open:details.open,spatial,pose:slice?.read()??state?.pose});
  for(const button of switches)button.addEventListener('click',()=>{
    spatial=button.dataset.layerContext==='solid';render();
  });
  function jump(index){
    stop();s=clamp(index,bands.length);render();
  }
  track.addEventListener('click',e=>{
    const box=track.getBoundingClientRect();
    if(box.width)jump(Math.floor((e.clientX-box.left)/box.width*bands.length));
  });
  track.addEventListener('keydown',e=>{
    const keys={Home:0,End:bands.length-1,ArrowLeft:s-1,ArrowDown:s-1,ArrowRight:s+1,ArrowUp:s+1};
    if(!Object.hasOwn(keys,e.key)||e.altKey||e.metaKey||e.ctrlKey)return;
    e.preventDefault();e.stopPropagation();jump(keys[e.key]);
  });
  function drawSlice(){
    slice??=mountSlice(solid,study,doc.size,{
      state:state?.pose,onMove:stop,
      onPick:k=>{stop();cell=traceCell(study,k);render();}
    });
    slice.show(cell,s);
    track.innerHTML=bands.map(({material,s:i})=>
      `<i aria-hidden="true" class="${material[cell.k]?'filled':''}${i===s?' selected':''}" title="第 ${i+1} 层${material[cell.k]?'有材料':'为空'}"></i>`).join('');
    const count=cell.solid.length;
    const occupancy=bands[s].material[cell.k]?'有材料':'为空';
    track.setAttribute('aria-valuenow',String(s+1));
    track.setAttribute('aria-valuetext',`第 ${s+1} 层${occupancy}，共 ${count} 层有材料`);
    const hint=count===0?'整条线都空着，所以第三视图这一格为空。':
      count===1?'只有一层有材料，这一格也会留下投影。':
      `有 ${count} 层在这里叠加。仅看第三视图，少一层仍有投影。`;
    one('[data-ray-text]').textContent='点色带换层，蓝色表示有材料。'+hint;
  }
  const groups={required:[],optional:[],outside:[]};
  study.possible.forEach((bit,k)=>groups[bit?(study.required[k]?'required':'optional'):'outside'].push(k));
  for(const button of host.querySelectorAll('[data-layer-find]')){
    const choices=groups[button.dataset.layerFind];
    if(!choices.length){
      button.disabled=true;
      button.title='当前轮廓和采样精度下没有这种格子';
      continue;
    }
    button.addEventListener('click',()=>{
      stop();
      cell=traceCell(study,choices.find(k=>k>cell.k)??choices[0]);
      s=cell.cause?.s??cell.solid[0]??cell.support[0]??s;
      render();
    });
  }
  function stop(){
    clearTimeout(timer);timer=null;
    play.textContent='逐层播放';play.setAttribute('aria-pressed','false');
    verdict.setAttribute('aria-live','polite');
  }
  function render(){
    const [x,y]=displayCell(key,cell.i,cell.j,w,h);
    slider.value=String(s+1);
    const counter=`第 ${s+1} / ${bands.length} 层`;
    slider.setAttribute('aria-valuetext',counter);
    one('[data-layer-number]').value=counter;
    prev.disabled=s===0;
    next.disabled=s===bands.length-1;
    play.disabled=bands.length<2;
    source.hidden=spatial;
    ray.hidden=solid.hidden=!spatial;
    for(const button of switches)button.setAttribute('aria-pressed',String(spatial===(button.dataset.layerContext==='solid')));
    if(spatial)drawSlice();
    else for(const name of study.known)one('[data-layer-known="'+name+'"]').innerHTML=knownDiagram(study,name,cell,s);
    surface.innerHTML=targetDiagram(study,cell,s,certainty);
    const {title,logic,here}=explainCell(study,cell,s);
    const address=`从左数第 ${x+1} 列，从上数第 ${y+1} 行`;
    surface.setAttribute('aria-label',`${VIEW_NAMES[key]}网格，${address}，${title}。用方向键移动红框，回车定位相关层。`);
    one('[data-layer-mode="stack"]').setAttribute('aria-pressed',String(!certainty));
    one('[data-layer-mode="certainty"]').setAttribute('aria-pressed',String(certainty));
    one('.layer-legend').innerHTML=legend(certainty);
    one('[data-layer-jumps]').hidden=!certainty;
    verdict.innerHTML=`<h4>${title} <small>${address}</small></h4><p>${here}</p><p>${logic}</p>`;
    locate.disabled=cell.kind==='outside';
    toggle.disabled=cell.kind!=='optional';
    toggle.textContent=cell.kind!=='optional'?'此格不能改变':cell.occupied?'试着留空，生成对照体':'试着补上，生成对照体';
    if(candidate.comparison){
      status.textContent=`对照体已通过两幅已知轮廓的逐格复核。${candidate.changedCells>1?'为补齐已知轮廓，第三视图还调整了其他 '+(candidate.changedCells-1)+' 格。':''}${candidate.components>1?'含 '+candidate.components+' 个分离部分。':''}`;
      if(showModel){
        const link=document.createElement('button');
        link.type='button';link.textContent='查看立体和第三视图';link.addEventListener('click',showModel);
        status.append(link);
      }
    }else status.textContent='';
  }
  function setPosition(x,y){
    stop();
    const [i,j]=displayCell(key,clamp(x,w),clamp(y,h),w,h);
    cell=traceCell(study,j*w+i);
    render();
  }
  function locateLayer(){
    if(!cell.support.length)return;
    stop();
    const relevant=cell.cause?[cell.cause.s]:cell.solid.length?cell.solid:cell.support;
    s=relevant.find(value=>value>s)??relevant[0];
    render();
  }
  slider.addEventListener('input',()=>jump(slider.valueAsNumber-1));
  prev.addEventListener('click',()=>jump(s-1));
  next.addEventListener('click',()=>jump(s+1));
  play.addEventListener('click',()=>{
    if(timer){stop();return;}
    if(s===bands.length-1)s=0;
    certainty=false;
    verdict.setAttribute('aria-live','off');
    play.textContent='暂停播放';play.setAttribute('aria-pressed','true');
    const advance=()=>{
      if(!details.open||!details.isConnected){stop();return;}
      render();
      if(s===bands.length-1){stop();return;}
      timer=setTimeout(()=>{s++;advance();},680);
    };
    advance();
  });
  for(const button of host.querySelectorAll('[data-layer-mode]'))button.addEventListener('click',()=>{
    stop();certainty=button.dataset.layerMode==='certainty';render();
  });
  surface.addEventListener('keydown',e=>{
    const delta=keyDirections[e.key];
    if(!delta||e.metaKey||e.altKey||e.ctrlKey)return;
    e.preventDefault();e.stopPropagation();
    const [x,y]=displayCell(key,cell.i,cell.j,w,h);
    setPosition(x+delta[0],y+delta[1]);
  });
  surface.addEventListener('click',e=>{
    if(!e.detail){locateLayer();return;}
    const box=surface.querySelector('svg').getBoundingClientRect();
    if(e.clientX<box.left||e.clientY<box.top||e.clientX>box.right||e.clientY>box.bottom)return;
    setPosition(Math.floor((e.clientX-box.left)/box.width*w),Math.floor((e.clientY-box.top)/box.height*h));
  });
  locate.addEventListener('click',locateLayer);
  toggle.addEventListener('click',()=>{
    stop();
    const alternate=oppositeCandidate(study,cell.k,s);
    if(!alternate){status.textContent='无法同时保持两幅已知轮廓。请检查图形。';return;}
    const replacement=withOpposite(inferred,alternate);
    onAlternate(replacement,replacement.candidates.length-1,{...read(),certainty:false,refocus:true});
  });
  details.addEventListener('toggle',()=>{
    if(details.open){if(!surface.childElementCount)render();}
    else stop();
  });
  details.open=Boolean(state?.open);
  if(details.open){
    render();
    if(state.refocus)toggle.focus({preventScroll:true});
  }
  return {read,dispose(){stop();slice?.dispose();}};
}
