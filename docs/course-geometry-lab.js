const ink = {
  line:'#205ba5', secondary:'#26715a', cut:'#a34b23', text:'#203c55',
  axis:'#677a90', edge:'#294c6a', plane:'#dcebf9', light:'#f6f9fd',
};
const round = number => String(Number(number.toFixed(2)));
const precise = number => String(Number(number.toFixed(3)));
const degrees = radians => radians*180/Math.PI;
const radians = angle => angle*Math.PI/180;
const clamp = (value, min, max, fallback) => Number.isFinite(value)
  ? Math.min(max,Math.max(min,Math.round(value))) : fallback;
const svgPoint = ([x,y]) => round(x)+','+round(y);
const polyline = (points, color, width=1.8, dashed=false) =>
  `<polyline points="${points.map(svgPoint).join(' ')}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${dashed?' stroke-dasharray="4 3"':''}/>`;
const polygon = (points, fill, color=ink.edge) =>
  `<polygon points="${points.map(svgPoint).join(' ')}" fill="${fill}" stroke="${color}" stroke-width="1.4" stroke-linejoin="round"/>`;
const label = (text,x,y,color=ink.text,anchor='start') =>
  `<text x="${round(x)}" y="${round(y)}" fill="${color}" text-anchor="${anchor}" font-size="11">${text}</text>`;
const dot = ([x,y],color=ink.line,r=3) =>
  `<circle cx="${round(x)}" cy="${round(y)}" r="${r}" fill="${color}" stroke="#fff" stroke-width="1"/>`;
const svg = (body, description, height=152) =>
  `<svg viewBox="0 0 226 ${height}" role="img" aria-label="${description}">${body}</svg>`;
const figure = (title, graphic) => `<figure class="cgl-diagram"><figcaption>${title}</figcaption>${graphic}</figure>`;
const results = rows => `<dl class="cgl-values">${rows.map(([name,value]) =>
  `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
const button = (key,value,caption,selected) =>
  `<button type="button" data-cgl-option="${key}" value="${value}" aria-pressed="${selected}">${caption}</button>`;
const slider = (key,caption,value,min,max,unit) =>
  `<label class="cgl-slider"><span>${caption} <output data-cgl-value="${key}">${value}${unit}</output></span>
    <input type="range" data-cgl-input="${key}" min="${min}" max="${max}" value="${value}"></label>`;
const choose = (title, buttons) => `<div class="cgl-options" role="group" aria-label="${title}">${buttons.join('')}</div>`;

const projectionModes = {
  'line-plane':'直线与平面',
  'right-angle':'直角投影',
  'change-plane':'换面求实长',
};
const defaults = {
  lineType:'oblique', lineOffset:0, lift:0, planeYaw:0,
  sectionKind:'stepped', near:12, far:28, turn:40,
};
const ranges = {
  lineOffset:[-12,12,' mm'], lift:[0,24,' mm'], planeYaw:[-60,60,'°'],
  near:[6,18,' mm'], far:[21,35,' mm'], turn:[22,58,' mm'],
};
const hasMode = mode => mode === 'stepped-section'||Object.hasOwn(projectionModes,mode);
let labSequence = 0;

function initialState(mode, saved) {
  const preferred = hasMode(mode) ? mode : saved?.mode;
  const state = {...defaults,mode:hasMode(preferred)?preferred:'line-plane'};
  if (!saved) return state;
  for (const [key,[min,max]] of Object.entries(ranges)) {
    state[key] = clamp(saved[key],min,max,state[key]);
  }
  if (saved.lineType === 'parallel') state.lineType = 'parallel';
  if (['stepped','near','far'].includes(saved.sectionKind)) state.sectionKind = saved.sectionKind;
  return state;
}

const planeHeight = (x,y) => 12+x/2+y/2;

export function linePlaneExperiment(type, offset) {
  const heightChange=type==='parallel'?0:6;
  const A = [8,8,planeHeight(8,8)+offset-heightChange];
  const B = [48,24,planeHeight(48,24)+offset+heightChange];
  const signed = [A,B].map(([x,y,z]) => z-planeHeight(x,y));
  const gap = signed[1]-signed[0];
  const parameter = gap ? -signed[0]/gap : null;
  const hit = parameter!==null ? A.map((start,i) => start+parameter*(B[i]-start)) : null;
  const onSegment = parameter!==null&&parameter>=0&&parameter<=1;
  const relation = gap ? onSegment ? '线段与平面相交' : '延长线与平面相交'
    : signed[0] ? '直线与平面平行' : '整条直线在平面内';
  return {A,B,signed,parameter,hit,onSegment,relation};
}

function linePlaneGraphic(state) {
  const {A,B,signed,parameter,hit,onSegment,relation} = linePlaneExperiment(state.lineType,state.lineOffset);
  const plane = [[0,4],[54,4],[54,30],[0,30]].map(([x,y])=>[x,y,planeHeight(x,y)]);
  const guides = [[A,[A[0],A[1],A[2]-signed[0]]],[B,[B[0],B[1],B[2]-signed[1]]]];
  const art = originalViews({plane, guides, points:{A,B,...(onSegment?{P:hit}:{})}, lines:[['A','B',ink.line]]});
  if (!hit) {
    return {art, text:results([['空间关系',relation],['两端相对同坐标平面点的竖向差',`A：${signed[0]} mm，B：${signed[1]} mm`]])};
  }
  return {art,text:results([
    ['空间关系',relation],
    ['端点竖向差',`A：${signed[0]} mm，B：${signed[1]} mm`],
    ['交点 P',`(${hit.map(round).join('，')}) mm${onSegment?'':'，位于 AB 延长线上'}`],
    ['从 A 沿 AB 的比例',`t＝${round(parameter)}`],
  ])};
}

function linePlaneControls(state) {
  return choose('线段与平面的示例',[
    button('linePreset','cross','穿过平面',state.lineType==='oblique'),
    button('linePreset','apart','平行离开',state.lineType==='parallel'&&state.lineOffset!==0),
    button('linePreset','inside','落在面内',state.lineType==='parallel'&&state.lineOffset===0),
  ])+slider('lineOffset','直线整体升降',state.lineOffset,-12,12,' mm');
}

function vectorAngle(a,b) {
  const length = Math.hypot(...a)*Math.hypot(...b);
  if (!length) return null;
  const cosine = a.reduce((sum,value,i) => sum+value*b[i],0)/length;
  return degrees(Math.acos(Math.max(-1,Math.min(1,cosine))));
}

export function rightAngleExperiment(lift) {
  const A = [28,8,12], AB = [24,0,lift], AC = [-.75*lift,18,18];
  const B = A.map((value,i)=>value+AB[i]), C = A.map((value,i)=>value+AC[i]);
  const harmonize = ([u,v]) => vectorAngle([AB[u],AB[v]],[AC[u],AC[v]]);
  return {A,B,C,space:vectorAngle(AB,AC),front:harmonize([0,2]),top:harmonize([0,1]),left:harmonize([1,2])};
}

function rightAngleGraphic(state) {
  const {A,B,C,space,front,top,left} = rightAngleExperiment(state.lift);
  const printed = angle => angle===null ? '一条边积聚为点' : `${round(angle)}°`;
  const art = originalViews({points:{A,B,C},lines:[['A','B',ink.line],['A','C',ink.secondary]]});
  return {art,text:results([
    ['空间 ∠BAC',printed(space)],
    ['主视 · AB 平行于 V',printed(front)],
    ['俯视 · H 上的投影',printed(top)],
    ['左视 · W 上的投影',printed(left)],
  ])};
}

export function changePlaneExperiment(yaw) {
  const theta=radians(yaw);
  const axis=[.8*Math.cos(theta)-.6*Math.sin(theta),.8*Math.sin(theta)+.6*Math.cos(theta)];
  const horizontal=24*axis[0]+18*axis[1];
  const depth=24*(-axis[1])+18*axis[0];
  return {axis,horizontal,depth,height:16,length:Math.hypot(horizontal,16),secondLength:Math.abs(depth)};
}

function changePlaneGraphic(state) {
  const A=[12,8,8], B=[36,26,24];
  const {axis,horizontal,depth,height,length,secondLength} = changePlaneExperiment(state.planeYaw);
  const ontoAxis = value => [14+axis[0]*value,12+axis[1]*value,0];
  const project = ([x,y]) => (x-14)*axis[0]+(y-12)*axis[1];
  const depthFromV1 = ([x,y]) => (x-14)*(-axis[1])+(y-12)*axis[0];
  const aa=project(A), bb=project(B);
  const trace = [ontoAxis(-16),ontoAxis(38)];
  const art = originalViews({points:{A,B},lines:[['A','B',ink.line]],topTrace:{trace,feet:[ontoAxis(aa),ontoAxis(bb)]}})
    +figure('第一次换面 · V₁',auxiliaryDrawing(aa,bb))
    +figure('第二次换面 · H₂',endOnDrawing(depthFromV1(A),depthFromV1(B)));
  return {art,text:results([
    ['AB 原俯视投影长','30 mm'],
    ['新视图沿 X₁ 的投影差',`${precise(horizontal)} mm`],
    ['两端高差 ΔZ',`${height} mm`],
    ['新视图中 AB 的长度',`${precise(length)} mm${Math.abs(depth)<1e-7?' · 显示实长':' · 投影缩短'}`],
    ['H₂ 上的投影长度',`${precise(secondLength)} mm${secondLength<1e-7?' · 两端积聚为一点':' · 上次换面遗留的深度差'}`],
  ])};
}

function auxiliaryDrawing(a,b) {
  const sx=value=>58+value*2.55;
  const map=([x,z])=>[sx(x),115-z*2.55];
  const A=map([a,8]), B=map([b,24]), af=map([a,0]), bf=map([b,0]);
  const dx=B[0]-A[0], dy=B[1]-A[1], length=Math.hypot(dx,dy);
  const along=[dx/length,dy/length], cross=[-along[1],along[0]];
  const onSecondAxis=A.map((value,index)=>value-20*along[index]);
  const trace=offset=>onSecondAxis.map((value,index)=>value+offset*cross[index]);
  const graphic = polyline([[20,115],[199,115]],ink.axis,1)
    +polyline([af,A],ink.axis,1,true)+polyline([bf,B],ink.axis,1,true)
    +polyline([trace(-23),trace(23)],ink.cut,1.4,true)+polyline([onSecondAxis,A],ink.cut,1,true)
    +label('X₂',trace(-23)[0]-8,trace(-23)[1]-5,ink.cut)
    +polyline([A,B],ink.line,2.2)+dot(A)+dot(B)
    +label('X₁',203,118,ink.axis)+label('a₁′',A[0]-16,A[1]-6)+label('b₁′',B[0]+5,B[1]-5);
  return svg(graphic,'辅助正面投影，以俯视新轴传取水平位置并保留原高度');
}

function endOnDrawing(aDepth,bDepth) {
  const A=[108,76-1.95*aDepth], B=[108,76-1.95*bDepth];
  const collapsed=Math.abs(aDepth-bDepth)<1e-7;
  return svg(polyline([[27,76],[201,76]],ink.axis,1)
    +label('X₂',197,68,ink.axis)
    +polyline([[108,76],A],ink.axis,1,true)+polyline([[108,76],B],ink.axis,1,true)
    +polyline([A,B],ink.line,2.2)+dot(A)
    +label(collapsed?'a₂＝b₂':'a₂',A[0]+6,A[1]+(collapsed?-7:11))
    +(collapsed?'':dot(B,ink.cut)+label('b₂',B[0]+7,B[1]-4,ink.cut)),
  '第二次换面保留第一次换面投影，轴垂直于 a₁′b₁′，两端的位置由第一新投影面两侧的深度差决定');
}

const standardViews = [
  {key:'front',title:'主视 V', axes:['X','Z'], origin:[153,128], project:([x,,z])=>[-x,-z], names:['A′','B′','C′','P′']},
  {key:'top',title:'俯视 H', axes:['X','Y'], origin:[153,54], project:([x,y])=>[-x,y], names:['A','B','C','P']},
  {key:'left',title:'左视 W', axes:['Y','Z'], origin:[60,128], project:([,y,z])=>[y,-z], names:['A″','B″','C″','P″']},
];

function originalViews({points,lines,plane,guides,topTrace}) {
  return standardViews.map(view => {
    const map = point => view.project(point).map((value,i)=>view.origin[i]+1.62*value);
    const horizontalEnd = view.key==='left'?183:32;
    const verticalEnd = view.key==='top'?128:17;
    const [x,y] = view.origin;
    let graphic = polyline([[x,y],[horizontalEnd,y]],ink.axis,1)+polyline([[x,y],[x,verticalEnd]],ink.axis,1)
      +label(view.axes[0],horizontalEnd+(view.key==='left'?5:-5),y-7,ink.axis)
      +label(view.axes[1],x+7,verticalEnd,ink.axis);
    if (plane) graphic += polygon(plane.map(map),ink.plane);
    for (const pair of guides??[]) graphic += polyline(pair.map(map),ink.cut,1,true);
    if (topTrace&&view.key==='top') {
      const trace=topTrace.trace.map(map);
      graphic += polyline(trace,ink.cut,1.6,true)+label('X₁',trace[1][0]-6,trace[1][1]+12,ink.cut);
      graphic += ['A','B'].map((name,i) => polyline([map(points[name]),map(topTrace.feet[i])],ink.axis,1,true)).join('');
    }
    for (const [start,end,color] of lines) graphic += polyline([points[start],points[end]].map(map),color,2.2);
    const coincident = new Map();
    for (const [name,point] of Object.entries(points)) {
      const p=map(point), key=svgPoint(p), text=view.names[['A','B','C','P'].indexOf(name)];
      const color= name==='P'?ink.cut:name==='C'?ink.secondary:ink.line;
      const entry=coincident.get(key);
      if (entry) entry.names.push(text);
      else coincident.set(key,{p,names:[text],color,name});
    }
    for (const {p,names,color,name} of coincident.values()) {
      const offset=name==='P'?9:-7;
      graphic += dot(p,color)+label(names.join('＝'),p[0]+5,p[1]+offset,color);
    }
    return figure(view.title,svg(graphic,view.title+'，按同一比例投影并标记同名点'));
  }).join('');
}

const plate = {width:80,depth:40,height:24,holes:[
  {name:'近孔',x:22,y:12,r:6}, {name:'远孔',x:58,y:28,r:7},
]};

export function steppedSectionExperiment({sectionKind='stepped',near=12,far=28,turn=40}={}) {
  const parts = sectionKind==='near' ? [{from:0,to:plate.width,depth:near}]
    : sectionKind==='far' ? [{from:0,to:plate.width,depth:far}]
    : [{from:0,to:turn,depth:near},{from:turn,to:plate.width,depth:far}];
  const openings = plate.holes.flatMap(hole => parts.flatMap(({from,to,depth}) => {
    const half = Math.sqrt(Math.max(0,hole.r**2-(depth-hole.y)**2));
    const start = Math.max(from,hole.x-half), end = Math.min(to,hole.x+half);
    return end>start ? [{name:hole.name,from:start,to:end}] : [];
  })).sort((a,b)=>a.from-b.from);
  const path = parts.flatMap(({from,to,depth}) => [[from,depth],[to,depth]]);
  const atHole=sectionKind==='stepped'&&parts.some(({depth})=>plate.holes.some(hole=>
    Math.hypot(turn-hole.x,depth-hole.y)<hole.r));
  return {parts,openings,path,atHole};
}

function sectionControls(state) {
  return choose('剖切方式',[
    button('sectionKind','near','单平面 · 近孔侧',state.sectionKind==='near'),
    button('sectionKind','far','单平面 · 远孔侧',state.sectionKind==='far'),
    button('sectionKind','stepped','阶梯剖 A–A',state.sectionKind==='stepped'),
  ])+([
    ['near','第一剖切面距近侧',6,18],
    ['far','第二剖切面距近侧',21,35],
    ['turn','转折距左端',22,58],
  ].filter(([key])=>state.sectionKind==='stepped'||key===state.sectionKind)
    .map(([key,caption,min,max])=>slider(key,caption,state[key],min,max,' mm')).join(''));
}

function circlePoints({x,y,r}, mapper) {
  return Array.from({length:48},(_,i)=>{
    const angle=i/48*Math.PI*2;
    return mapper([x+r*Math.cos(angle),y+r*Math.sin(angle),plate.height]);
  });
}

function sectionLocation(path) {
  const map=([x,y])=>[25+2.2*x,129-2.2*y];
  const box=polygon([[0,0],[80,0],[80,40],[0,40]].map(map),'#e8eff8');
  const holes=plate.holes.map(hole=>{
    const [x,y]=map([hole.x,hole.y]);
    return `<circle cx="${x}" cy="${y}" r="${hole.r*2.2}" fill="#fff" stroke="${ink.edge}" stroke-width="1.4"/>`
      +polyline([[x-4,y],[x+4,y]],ink.axis,1)+polyline([[x,y-4],[x,y+4]],ink.axis,1);
  }).join('');
  const ends=[path[0],path.at(-1)];
  const arrows=ends.map(([x,y])=>{
    const from=map([x===0?-4:84,y]);
    return polyline([[from[0],from[1]+15],from],ink.cut,1.7)
      +polygon([[from[0],from[1]-1],[from[0]-3,from[1]+5],[from[0]+3,from[1]+5]],ink.cut,ink.cut)
      +label('A',from[0],from[1]+28,ink.cut,'middle');
  }).join('');
  return svg(box+holes+polyline(path.map(map),ink.cut,2,true)+arrows
    +label('近侧 · 深度 0 mm',113,151,ink.axis,'middle')
    +label('远侧 · 深度 40 mm',113,35,ink.axis,'middle'),
    '俯视图，箭头从近侧指向远侧，橙线标示当前剖切路径',170);
}

function plateDrawing(path) {
  const map=([x,y,z])=>[22+1.86*x+ .8*y,140-.18*x-.89*y-1.75*z];
  const nearFace=[[0,0,0],[80,0,0],[80,0,24],[0,0,24]];
  const rightFace=[[80,0,0],[80,40,0],[80,40,24],[80,0,24]];
  const topFace=[[0,0,24],[80,0,24],[80,40,24],[0,40,24]];
  let graphic=polygon(nearFace.map(map),'#c9daeb')+polygon(rightFace.map(map),'#afc8df')+polygon(topFace.map(map),'#e7f0fa');
  for (const hole of plate.holes) graphic+=polygon(circlePoints(hole,map),'#365675');
  graphic+=polyline(path.map(([x,y])=>map([x,y,24])),ink.cut,2,true);
  return svg(graphic,'同一块带两个错位通孔的底板，橙色虚线在上表面显示剖切位置',171);
}

function sectionDrawing(openings,pattern) {
  const map=([x,z])=>[25+2.2*x,117-2.2*z];
  const materials=[];
  let end=0;
  for (const gap of openings) {
    if (gap.from>end) materials.push([end,gap.from]);
    end=Math.max(end,gap.to);
  }
  if (end<plate.width) materials.push([end,plate.width]);
  const graphic=`<defs><pattern id="${pattern}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V7" stroke="#67839d" stroke-width="1"/></pattern></defs>`
    +materials.map(([from,to])=>{
      const rim=[[from,0],[to,0],[to,24],[from,24]].map(map);
      return polygon(rim,'#edf4fa')+polygon(rim,`url(#${pattern})`);
    }).join('')
    +label('A–A',113,48,ink.text,'middle')+label('斜线为切到的材料，通孔处留空',113,144,ink.axis,'middle');
  return svg(graphic,'合并剖视图，使用剖面线表示材料，孔处显示开口',168);
}

function sectionGraphic(state,pattern) {
  const {openings,path,atHole}=steppedSectionExperiment(state);
  const widths=plate.holes.map(({name})=>{
    const span=openings.filter(gap=>gap.name===name).reduce((sum,gap)=>sum+gap.to-gap.from,0);
    return [name,span? `切到，开口宽 ${round(span)} mm` : '当前剖切面未切到'];
  });
  return {
    art:figure('立体底板 · 两孔错位',plateDrawing(path))+figure('俯视 · 剖切路径',sectionLocation(path))
      +figure(state.sectionKind==='stepped'?'合并后的剖视':'单平面剖视',sectionDrawing(openings,pattern)),
    text:results([...widths,['转折位置',state.sectionKind==='stepped'
      ? atHole ? '转折经过孔的剖切范围，观察部分开口' : '剖视中省略转折线' : '整图采用同一剖切面']]),
  };
}

const instructions = {
  'line-plane': [
    '平面 Π 满足 Z＝12＋X/2＋Y/2，默认 A(8,8,14)、B(48,24,54)，单位为 mm。拖动滑杆可把 AB 整体升高或降低。',
    '在同一 X、Y 处分别比较两端与 Π 的高度，求得竖向差 dₐ、dᵦ。两端异号时按 t＝dₐ/(dₐ−dᵦ) 从 A 向 B 分点。默认一端低 6 mm、一端高 6 mm，交点 P(28,16,34) 恰好是中点。切到「平行离开」再把升降设为 0 mm，可观察整线在面内的情形。',
  ],
  'right-angle': [
    '设 B 相对 A 的高度差为 h。AB 的方向量为 (24,0,h)，AC 为 (−3h/4,18,18)，两者的点积 −18h＋18h＝0，所以空间 ∠BAC 始终为 90°。',
    '高度差为 0 mm 时，AB 平行于 H，且 AC 在 H 上有长度，俯视保留直角。拖到 18 mm 时，俯视角变成约 126.87°。这时 AB 仍平行于 V，所以主视角保持 90°。',
  ],
  'change-plane': [
    'AB 的长、宽、高分别变化 24、18、16 mm。保留水平投影面 H，把新的正立投影面 V₁ 绕竖直方向转动。',
    '先在俯视图沿垂直于 X₁ 的方向送出两点，在 V₁ 量取原高度 8、24 mm。偏角为 0° 时，V₁ 平行于 AB，显示 34 mm 实长。第二次换面保留 V₁，作垂直于 a₁′b₁′ 的新轴 X₂，再转移两点到 V₁ 的带符号深度。第一次对准时两点深度相同，AB 在 H₂ 积聚为一点。把偏角移开对比。',
  ],
  'stepped-section': [
    '同一块 80 × 40 × 24 mm 底板有两个竖直通孔，近孔 Ø12、远孔 Ø14，孔心分别距近侧 12、28 mm。先对比两个单平面结果，再切回阶梯剖。',
    '阶梯剖的两段切面平行。俯视图交代在哪个位置换面，剖视图沿同一方向合并。将第一、第二剖切距离分别设为 12、28 mm，转折设为 40 mm，可同时显示两个完整孔宽。移动切面后，开口变为圆弦宽或消失。',
  ],
};

export function mountCourseGeometryLab(root, mode, {state:saved,restoreMode,onChange,onStateChange}={}) {
  const state=initialState(restoreMode&&saved?.mode?saved.mode:mode,saved);
  const section=state.mode==='stepped-section';
  const pattern='cgl-hatch-'+(++labSequence);
  const controller=new AbortController();
  const {signal}=controller;
  root.innerHTML=`<div class="cgl-lab"><div data-cgl-topics></div><p data-cgl-intro></p>
    <div data-cgl-controls></div><div class="cgl-diagrams" data-cgl-diagrams></div>
    <div data-cgl-results aria-live="polite" aria-atomic="true"></div><p class="cgl-guide" data-cgl-guide></p></div>`;
  const area=name=>root.querySelector('[data-cgl-'+name+']');
  function renderControls() {
    const [intro,guide]=instructions[state.mode];
    area('intro').textContent=intro;
    area('guide').textContent=guide;
    if (!section) area('topics').innerHTML=choose('投影实验主题',
      Object.entries(projectionModes).map(([key,title])=>button('mode',key,title,state.mode===key)));
    area('controls').innerHTML=section ? sectionControls(state)
      : state.mode==='line-plane' ? linePlaneControls(state)
      : state.mode==='right-angle' ? slider('lift','B 相对 A 的高度差',state.lift,0,24,' mm')
      : slider('planeYaw','X₁ 轴相对 AB 俯视连线的偏角',state.planeYaw,-60,60,'°')
        +`<button type="button" data-cgl-option="planeYaw" value="0">对准 AB 的俯视连线</button>`;
  }
  function redraw() {
    const render = section ? sectionGraphic : state.mode==='line-plane' ? linePlaneGraphic
      : state.mode==='right-angle' ? rightAngleGraphic : changePlaneGraphic;
    const {art,text}=render(state,pattern);
    area('diagrams').innerHTML=art;
    area('results').innerHTML=text;
  }
  function publish() {
    const current={...state};
    (onChange??onStateChange)?.(current);
  }
  root.addEventListener('input',event=>{
    const key=event.target.dataset.cglInput;
    if (!Object.hasOwn(ranges,key)) return;
    const [min,max,unit]=ranges[key];
    const value=clamp(Number(event.target.value),min,max,state[key]);
    if (state[key]===value) return;
    state[key]=value;
    root.querySelector(`[data-cgl-value="${key}"]`).textContent=value+unit;
    if (key==='lineOffset') {
      for (const shortcut of area('controls').querySelectorAll('[data-cgl-option="linePreset"]')) {
        shortcut.setAttribute('aria-pressed',String(shortcut.value===(state.lineType==='oblique'?'cross':value?'apart':'inside')));
      }
    }
    redraw();
    publish();
  },{signal});
  root.addEventListener('click',event=>{
    const pressed=event.target.closest('[data-cgl-option]');
    if (!pressed) return;
    const key=pressed.dataset.cglOption,value=pressed.value;
    if (key==='linePreset') {
      const type=value==='cross'?'oblique':'parallel', offset=value==='apart'?8:0;
      if (state.lineType===type&&state.lineOffset===offset) return;
      state.lineType=type;
      state.lineOffset=offset;
    } else {
      const next=key==='planeYaw'?Number(value):value;
      if (state[key]===next) return;
      state[key]=next;
    }
    renderControls();
    root.querySelector(`[data-cgl-option="${key}"][value="${value}"]`)?.focus({preventScroll:true});
    redraw();
    publish();
  },{signal});
  renderControls();
  redraw();
  return ()=>controller.abort();
}
