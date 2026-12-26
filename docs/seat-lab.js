// The height matrix, engineering drawing and the model sent to the lab
// share a single convention: +X left, +Y toward the viewer, +Z upward.
import {getProjectionData,projectionSVG} from './engine.js?v=20261130-learning-v21-r2';
import {drawingLinework} from './projection-geometry.js';

const defaultDepth=2;
const bounded=(n,a,b)=>Math.max(a,Math.min(n,b));
const depthValue=d=>Number.isInteger(d)&&d>=0&&d<=5?d:defaultDepth;
const typeOf=d=>d===0?'实心':d===5?'通孔':'盲槽';

export function seatAddress(address){
  const match=/^(home|lab)\/seat\/([0-5])$/.exec(address);
  return match?{id:'seat',address,depth:Number(match[2]),page:match[1]}:null;
}
export function seatModel(depth=defaultDepth) {
  const d=depthValue(depth);
  const heights=Array.from({length:6},(_,y)=>Array.from({length:8},(_,x)=>{
    if(x<4 || y>=4)return 2;
    if(x>=5 && x<7 && y>=1 && y<3)return 5-d;
    return 5;
  }));
  return {id:'seat-'+d,name:d===0?'实心台阶座':d===5?'方通孔台阶座':`台阶座 · 盲槽深 ${d} 格`,level:'对照',heights};
}
export function seatExplanation(depth){
  const d=depthValue(depth);
  if(d===0)return '高台和底座的左壁共面。左视图里那段虚线来自背后的台阶棱，左壁上没有接缝。';
  if(d===5)return '槽已贯穿底座。俯视图的方框不变，主视与左视中的槽底虚线却消失了。';
  if(d===3)return '槽底恰好与低台面等高。主视图中虚实线重合，保留实线。左视图里，槽底与背后的台阶棱共用一段虚线。';
  if(d===4)return '槽底低于台面，还剩一格厚的底板。对照主视、左视，槽底虚线移到了台阶线下方。';
  return '从上面能看见方形槽口。从正面和左侧看，槽壁被挡住，要用虚线表示。';
}

// Orthographic camera in the front-left octant. Every point is projected
// from model space. Only the inside walls seen through the opening are drawn.
export function seatSolid(depth,azimuth=40,elevation=32,mark=false) {
  const d=depthValue(depth);
  const top=elevation===90&&azimuth===0;
  const a=top?0:bounded(azimuth,12,78)*Math.PI/180, b=top?Math.PI/2:bounded(elevation,16,78)*Math.PI/180;
  const c=Math.cos(a), s=Math.sin(a), v=Math.sin(b), w=Math.cos(b);
  function raw([x,y,z]) {return [s*y-c*x,v*(s*x+c*y)-w*z];}
  const corners=[[0,0,0],[8,0,0],[8,6,0],[0,6,0],[4,0,5],[8,0,5],[0,0,2]];
  const positions=corners.map(raw);
  const extents=[0,1].map(i=>[Math.min(...positions.map(p=>p[i])),Math.max(...positions.map(p=>p[i]))]);
  const scale=Math.min(304/(extents[0][1]-extents[0][0]),259/(extents[1][1]-extents[1][0]));
  function point(p){
    return raw(p).map((n,i)=>((i?143:172)+scale*(n-(extents[i][0]+extents[i][1])/2)).toFixed(2)).join(',');
  }
  const points=ps=>ps.map(point).join(' ');
  const face=(ps,fill,edge='#2758aa',line=1)=>`<polygon points="${points(ps)}" fill="${fill}" stroke="${edge}" stroke-width="${line}"/>`;
  const square=z=>[[5,1,z],[7,1,z],[7,3,z],[5,3,z]];
  const g=(id,stops)=>`<linearGradient id="seat-${id}" x1="0" y1="0" x2=".6" y2="1">${stops.map((color,i)=>`<stop offset="${i/(stops.length-1)}" stop-color="${color}"/>`).join('')}</linearGradient>`;
  const hole=d?`<g clip-path="url(#seat-window)">
    ${face(square(5),'#ffe4c6','none')}
    ${face([[5,1,5],[7,1,5],[7,1,5-d],[5,1,5-d]],'url(#seat-hole-a)','#b16323')}
    ${face([[5,1,5],[5,3,5],[5,3,5-d],[5,1,5-d]],'url(#seat-hole-b)','#ae591b')}
    ${d<5?face(square(5-d),'#ffdfac','#ab5813'):''}
    </g>${face(square(5),'none','#9d531d',1.6)}`:'';
  return `<svg viewBox="0 0 344 304" aria-hidden="true" fill="none" stroke-linejoin="round">
    <defs>
      ${g('top',['#ffffff','#ddeeff','#c1dcff'])}
      ${g('step',['#9ac6ff','#cae5ff','#e3f2ff'])}
      ${g('left',['#447dde','#2561c4','#1648a7'])}
      ${g('front',['#92c1ff','#649ef3','#4483ea'])}
      ${g('hole-a',['#a45122','#fa9d54'])}
      ${g('hole-b',['#c06a27','#ffbf72'])}
      <clipPath id="seat-window"><polygon points="${points(square(5))}"/></clipPath>
      ${d===5?`<mask id="seat-through" maskUnits="userSpaceOnUse" x="0" y="0" width="344" height="304">
        <rect width="344" height="304" fill="white"/>
        <polygon points="${points(square(0))}" fill="black" clip-path="url(#seat-window)"/>
      </mask>`:''}
      <filter id="seat-shadow" x="-50%" y="-60%" width="200%" height="240%"><feGaussianBlur stdDeviation="10"/></filter>
    </defs>
    ${d===5?'<g mask="url(#seat-through)">':''}
    <g filter="url(#seat-shadow)" opacity=".26" transform="translate(3 10)">${face(corners.slice(0,4),'#1458ac','none')}</g>
    ${face([[0,6,0],[8,6,0],[8,6,2],[0,6,2]],'url(#seat-front)')}
    ${face([[0,0,2],[4,0,2],[4,4,2],[8,4,2],[8,6,2],[0,6,2]],'url(#seat-step)')}
    ${face([[8,0,0],[8,0,5],[8,4,5],[8,4,2],[8,6,2],[8,6,0]],'url(#seat-left)')}
    ${face([[8,4,2],[4,4,2],[4,4,5],[8,4,5]],'url(#seat-front)')}
    ${face([[4,0,5],[8,0,5],[8,4,5],[4,4,5]],'url(#seat-top)')}
    <polyline points="${points([[8,0,5],[8,4,5],[4,4,5]])}" stroke="white" stroke-width="1.8" opacity=".82"/>
    <polyline points="${points([[8,4,2],[8,6,2],[0,6,2]])}" stroke="white" stroke-width="1.7" opacity=".76"/>
    ${hole}
    ${d===5?'</g>'+face(square(5),'none','#9d531d',1.6):''}
    ${mark?`<g transform="translate(${point([4,4,2])})"><circle r="9" fill="#bc205e" stroke="white" stroke-width="3"/>
    <text x="14" y="10" fill="#ac1555" font-size="30" font-weight="700" stroke="white" stroke-width="5" paint-order="stroke">A</text></g>`:''}
    </svg>`;
}

const drawings=new Map();
export function seatProjections(depth) {
  const d=depthValue(depth);
  if(drawings.has(d))return drawings.get(d);
  const data=getProjectionData(seatModel(d));
  const result=Object.fromEntries(['front','left','top'].map(view=>{
    const offset=[view==='left'?0:8,view==='top'?0:5];
    const point=p=>p.map((val,axis)=>Math.round((val+offset[axis])*100)/100);
    return [view,drawingLinework(data.views[view]).map(({a,b,visible})=>({a:point(a),b:point(b),visible}))];
  }));
  drawings.set(d,result);
  return result;
}

const rules=[
  ['长对正','先找台阶内角 A。主视图中的 a′ 和俯视图中的 a 共用同一个 X 坐标。沿竖直线向下作投影，两点就对正了。','M84 81V212',[0,1]],
  ['高平齐','主视图中的 a′ 和左视图中的 a″ 离底面一样高。过 a′ 向右画水平线，就能定出 a″ 的高度。','M84 81H251',[0,2]],
  ['宽相等','从俯视图的 a 向右，遇到 45° 线再垂直向上。转过去的是同一段前后距离 Y。与高度线交在 a″，就找到了左视图中的 A。','M84 212H251V81',[1,2]],
  ['OX 轴','读轴时先去掉图间留白。从 OX 向上量到 a′，橙色段是高度 Z，长 2 格。向下量到 a，蓝色段是前后距离 Y，长 4 格。两段距离不必相等。',null,[]],
  ['虚实线','',null,[]],
];
function projectionGuide(index){
  const rule=rules[index];
  if(!rule?.[2])return '';
  const [,description,line,ids]=rule;
  const marks=[[84,81,'a′'],[84,212,'a'],[251,81,'a″']];
  return `<g class="seat-guide" aria-label="${description}">
    <path d="${line}" stroke="white" stroke-width="3.6"/>
    <path class="seat-trace" d="${line}" stroke="#bc205e" stroke-width="2" stroke-dasharray="5 2"/>
    ${index===2?'<path d="M84 81H251" stroke="#bc205e" stroke-width="1.3" stroke-dasharray="3 2"/><circle cx="251" cy="212" r="3.8" fill="#bc205e"/>':''}
    ${ids.map(i=>{
      const [x,y,name]=marks[i];
      return `<circle cx="${x}" cy="${y}" r="4.3" stroke="white" stroke-width="1.3" fill="#bc205e"/>
        <text x="${x+7}" y="${y-6}" font-size="15" font-weight="700" stroke="white" stroke-width="3" paint-order="stroke" fill="#ac1555">${name}</text>`;
    }).join('')}
    </g>`;
}
function sheet(depth,showHidden,rule=-1){
  if(rule===3)return projectionSVG(seatModel(depth),{point:{x:4,y:4,z:2},relation:'ox',study:true,hidden:showHidden});
  const views=seatProjections(depth);
  const path=(key,visible)=>views[key].filter(l=>l.visible===visible).map(l=>`M${l.a.join(' ')}L${l.b.join(' ')}`).join('');
  const draw=(key,x,y)=>`<g transform="translate(${x} ${y}) scale(17)">
      ${key==='top'&&depth?'<rect x="1" y="1" width="2" height="2" fill="#ffdab0"/>':''}
      ${showHidden?`<path d="${path(key,false)}" stroke="#b64f09" stroke-width=".117" stroke-dasharray=".32 .18"/>`:''}
      <path d="${path(key,true)}" stroke="#143669" stroke-width=".15" stroke-linecap="square"/>
    </g>`;
  return `<svg role="img" aria-label="${seatModel(depth).name}的主视图、左视图和俯视图${showHidden?'，显示不可见棱线':'，已关闭虚线'}" viewBox="0 0 298 280" fill="none">
    <g stroke="#93b5dd" stroke-dasharray="4 4" stroke-width="1">
      <path d="M16 115V144 M152 115V144 M84 81V144 M152 30H183 M152 81H183 M152 115H183 M183 115V144H152 M251 115V212H152 M285 115V246H152"/>
      <path d="M167 128L291 252" stroke="#6d94be" stroke-dasharray="6 3 1 3"/>
    </g>
    <g fill="#f9fcff"><path d="M16 30H84V81H152V115H16Z M183 30H251V81H285V115H183Z"/><rect x="16" y="144" width="136" height="102"/></g>
    <g fill="#d4e8ff"><path d="M16 30H84V81H16Z M183 30H251V81H183Z"/><rect x="16" y="144" width="68" height="68"/></g>
    ${draw('front',16,30)}${draw('left',183,30)}${draw('top',16,144)}
    <g font-size="16" font-weight="550" text-anchor="middle" fill="#314d76">
      <text x="84" y="19">主视图</text><text x="234" y="19">左视图</text><text x="84" y="269">俯视图</text>
      <text x="214" y="205" font-size="15">45°</text>
    </g>
    ${projectionGuide(rule)}
    </svg>`;
}

export function seatControls(depth,{lab=false}={}){
  return `<div class="seat-controls" data-seat-controls>
    <div class="seat-modes" role="group" aria-label="台阶座结构">${[[0,'实心'],[2,'盲槽'],[5,'通孔']].map(([number,name])=>`<button type="button" data-seat-depth="${number}" aria-pressed="${name===typeOf(depth)}">${name}</button>`).join('')}</div>
    <label class="seat-track"><span>槽深</span><input data-seat-range type="range" min="0" max="5" step="1" value="${depth}" aria-label="台阶座槽深" aria-valuetext="${depth} 格，${typeOf(depth)}"><output data-seat-number>${depth} 格</output></label>
    ${lab?'':`<label class="seat-toggle"><input type="checkbox" checked data-seat-hidden>显示虚线</label>`}
  </div>`;
}

export function seatIntro(depth){
  return `<section class="seat-intro" aria-label="台阶座互动对照">
    <div class="seat-copy">
      <div class="seat-kicker"><i aria-hidden="true"></i>台阶座实验</div>
      <h1>从立体看三视图</h1>
      <p>试着把方槽挖深，看看哪几条线跟着变。</p>
    </div>
    <div class="seat-art">
      <div class="seat-object">
        <div data-seat-object tabindex="0" role="group" aria-label="台阶座立体。拖动或用方向键调整视角，Home 键复位。">${seatSolid(depth)}</div>
        <button type="button" data-seat-reset title="恢复初始视角" aria-label="恢复台阶座视角"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5v6h6M3.9 10a8.2 8.2 0 1 1 1 6"/></svg></button>
        <button type="button" data-seat-top aria-label="从正上方看台阶座" aria-pressed="false">俯看</button>
        <span class="seat-hint">拖动立体调整视角</span>
      </div>
      <button class="seat-zoom" type="button" data-seat-zoom aria-label="放大三视图，查看三等关系和虚实线" aria-haspopup="dialog">
        <span data-seat-sheet>${sheet(depth,true)}</span>
        <span class="seat-hint">放大看图解 ↗</span>
      </button>
    </div>
    <div class="seat-adjust">${seatControls(depth)}
      <p data-seat-detail aria-live="polite">${seatExplanation(depth)}</p>
    </div>
    <div class="seat-actions"><a href="#lab/seat/${depth}" data-seat-lab>在实验室观察</a><a href="#start">从三视图入门开始</a></div>
    <dialog class="seat-loupe" aria-label="台阶座的三视图图解">
      <div class="seat-loupe-title"><h2>对照三视图</h2><button type="button" data-loupe-close aria-label="关闭三视图图解" autofocus>关闭</button></div>
      <div class="seat-rules" role="group" aria-label="选择投影关系">
        ${rules.map(([title],n)=>`<button type="button" data-seat-rule="${n}">${title}</button>`).join('')}
      </div>
      <div class="seat-loupe-body"><div data-loupe-sheet></div>
        <div class="seat-caption"><div data-loupe-object></div><div><p aria-live="polite" data-loupe-text></p>
          <a href="#lab/intro/ox" data-loupe-ox hidden>换开槽体，动手改变 Y ↗</a></div></div>
      </div>
      <label class="seat-track">槽深<input type="range" min="0" max="5" step="1" value="${depth}" data-loupe-range aria-label="图解中的槽深"><output data-loupe-depth></output></label>
    </dialog>
  </section>`;
}

export function bindSeat(root,depth,updateDepth) {
  let current=depthValue(depth);
  const range=root.querySelector('[data-seat-range]');
  const object=root.querySelector('[data-seat-object]');
  const hidden=root.querySelector('[data-seat-hidden]');
  const detail=root.querySelector('[data-seat-detail]');
  let angle=40, elevation=32, start=null;
  const top=root.querySelector('[data-seat-top]');
  const drawSolid=()=>{
    object.innerHTML=seatSolid(current,angle,elevation);
    top.setAttribute('aria-pressed',String(elevation===90));
    top.setAttribute('aria-label',elevation===90?'返回台阶座立体视角':'从正上方看台阶座');
    top.textContent=elevation===90?'立体':'俯看';
  };
  const drawSheet=()=>{root.querySelector('[data-seat-sheet]').innerHTML=sheet(current,hidden.checked);};
  function set(value){
    const d=depthValue(value);
    if(d===current)return;
    current=d;
    range.value=String(d);
    range.setAttribute('aria-valuetext',d+' 格，'+typeOf(d));
    root.querySelector('[data-seat-number]').textContent=d+' 格';
    root.querySelectorAll('[data-seat-depth]').forEach(btn=>btn.setAttribute('aria-pressed',String(typeOf(Number(btn.dataset.seatDepth))===typeOf(d))));
    detail.textContent=seatExplanation(d);
    if(object){
      drawSolid();drawSheet();explain();
      root.querySelector('[data-seat-lab]').href='#lab/seat/'+d;
    }
    updateDepth(d);
  }
  range.addEventListener('input',()=>set(range.valueAsNumber));
  root.querySelectorAll('[data-seat-depth]').forEach(btn=>btn.addEventListener('click',()=>set(Number(btn.dataset.seatDepth))));
  if(!object)return;
  const explain=()=>{
    detail.textContent=hidden.checked?seatExplanation(current):'只看可见线时，三个模型的主视、左视轮廓都相同。打开虚线，看看哪些内部条件被隐藏了。';
  };
  hidden.addEventListener('change',()=>{drawSheet();explain();});
  const dialog=root.querySelector('.seat-loupe');
  const slider=dialog.querySelector('[data-loupe-range]');
  let rule=0;
  function refreshDiagram(){
    const [label,description]=rules[rule];
    const model=seatModel(current);
    dialog.querySelectorAll('[data-seat-rule]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.seatRule===rule)));
    dialog.querySelector('[data-loupe-sheet]').innerHTML=sheet(current,true,rule);
    dialog.querySelector('[data-loupe-object]').innerHTML=seatSolid(current,40,32,label!=='虚实线').replaceAll('seat-','loupe-');
    dialog.querySelector('[data-loupe-text]').textContent=description||seatExplanation(current);
    dialog.querySelector('[data-loupe-ox]').hidden=rule!==3;
    dialog.querySelector('[data-loupe-depth]').textContent=current+' 格 · '+typeOf(current);
    slider.value=String(current);
    slider.setAttribute('aria-valuetext',model.name);
  }
  root.querySelector('[data-seat-zoom]').addEventListener('click',()=>{
    refreshDiagram();
    dialog.showModal();
  });
  slider.addEventListener('input',()=>{set(slider.valueAsNumber);refreshDiagram();});
  dialog.addEventListener('click',e=>{
    const btn=e.target.closest('button');
    if(btn?.hasAttribute('data-seat-rule')){rule=Number(btn.dataset.seatRule);refreshDiagram();}
    if(btn?.hasAttribute('data-loupe-close'))dialog.close();
    if(e.target===dialog){
      const box=dialog.getBoundingClientRect();
      if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)dialog.close();
    }
  });
  let beforeTop=null;
  const reset=()=>{angle=40;elevation=32;beforeTop=null;drawSolid();};
  top.addEventListener('click',()=>{
    if(elevation===90){({angle,elevation}=beforeTop);beforeTop=null;}
    else{beforeTop={angle,elevation};angle=0;elevation=90;}
    drawSolid();
  });
  root.querySelector('[data-seat-reset]').addEventListener('click',reset);
  function move(x,y){angle=bounded(x,12,78);elevation=bounded(y,16,78);drawSolid();}
  object.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    start={x:e.clientX,y:e.clientY,angle,elevation,id:e.pointerId};
    object.setPointerCapture(e.pointerId);
  });
  object.addEventListener('pointermove',e=>{
    if(start?.id===e.pointerId)move(start.angle+(e.clientX-start.x)*.5,start.elevation+(e.clientY-start.y)*.5);
  });
  object.addEventListener('lostpointercapture',()=>{start=null;});
  object.addEventListener('keydown',e=>{
    const delta={ArrowLeft:[-6,0],ArrowRight:[6,0],ArrowUp:[0,6],ArrowDown:[0,-6]}[e.key];
    if(e.key==='Home'){e.preventDefault();reset();}
    else if(delta){e.preventDefault();move(angle+delta[0],elevation+delta[1]);}
  });
}
