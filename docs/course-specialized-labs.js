import {computeIntersection,newScene,PRESETS,sectionPoints,surfacePoint} from './intersection-core.js';

const ink='#29415f', blue='#2b63a6', orange='#a65b25', green='#31735e';
const fmt=n=>Number(n.toFixed(2));
const range=(min,max,value,label,step=1)=>`<label class="course-lab-range">${label}<output></output><input type="range" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
const svg=(w,h,title,body)=>`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${title}">${body}</svg>`;
const circle=(x,y,r,{fill='none',stroke=ink,width=1.6,dash=''}={})=>`<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r)}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-dasharray="${dash}"/>`;
const text=(x,y,message,color=ink)=>`<text x="${x}" y="${y}" fill="${color}" font-size="12">${message}</text>`;
const poly=(points,{fill='none',stroke=ink,width=1.5,dash='',close=false}={})=>
  `<${close?'polygon':'polyline'} points="${points.map(point=>point.map(fmt).join(',')).join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-dasharray="${dash}" stroke-linejoin="round"/>`;
const polar=(center,r,a)=>[center[0]+r*Math.cos(a),center[1]+r*Math.sin(a)];
const choices=(pairs,picked)=>pairs.map(([id,name])=>`<button type="button" data-special-choice="${id}" aria-pressed="${id===picked}">${name}</button>`).join('');
const sectionCard=(name,diagram,description='')=>`<figure><figcaption>${name}</figcaption>${diagram}${description?`<p>${description}</p>`:''}</figure>`;
const bounded=(n,min,max,fallback)=>typeof n==='number'&&Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback;
const selected=(pairs,value,fallback)=>pairs.some(([id])=>id===value)?value:fallback;

function gear(z) {
  const module=2, mate=18, scale=1.65;
  const center=[80,92], radius=module*z/2, addendum=radius+module, dedendum=radius-1.25*module;
  const dash='8 3 2 3';
  const teeth=Array.from({length:z},(_,i)=>[[-.45,dedendum],[-.3,addendum],[.16,addendum],[.38,dedendum]].map(([t,r])=>polar(center,r*scale,2*Math.PI*(i+t)/z))).flat();
  const construction=svg(320,175,'齿形示意和齿顶圆、分度圆、齿根圆',
    poly(teeth,{close:true,fill:'#e3eefb',stroke:ink})+
    circle(...center,radius*scale,{stroke:blue,dash})+circle(...center,dedendum*scale,{stroke:green,width:1})+circle(...center,8,{width:1})+
    text(159,61,`齿顶圆 ⌀${2*addendum} mm`) + text(159,87,`分度圆 ⌀${2*radius} mm`,blue)+text(159,113,`齿根圆 ⌀${2*dedendum} mm`,green));
  const other=[center[0]+(radius+mate)*scale,center[1]];
  const pair=svg(320,175,'齿轮副分度圆相切与中心距',
    poly([[16,92],[263,92]],{stroke:'#8ba0b6',dash})+
    circle(...center,addendum*scale,{stroke:ink,width:2})+circle(...other,(mate+module)*scale,{stroke:ink,width:2})+
    circle(...center,radius*scale,{stroke:blue,dash})+circle(...other,mate*scale,{stroke:blue,dash})+
    circle(center[0]+radius*scale,92,3.3,{stroke:orange,fill:'#f9be87'})+text(22,166,`中心距 a = (${z} + ${mate}) × 2 ÷ 2 = ${radius+mate} mm`));
  return sectionCard('构造示意',construction,'齿形用于辨认结构。')+sectionCard('节圆外切简图',pair,'两齿轮的分度圆在图中的接触点相切。');
}

function bearing(part) {
  const ring=(x,y,w,h,fill)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${ink}"/>`;
  const colors={outer:'#b8d5f0',inner:'#c5e7db',balls:'#ffe0bb'};
  const shade=id=>part===id?colors[id]:'#eff3f8';
  const blocks=y=>ring(87,y,131,15,shade('outer'))+ring(87,y+39,131,15,shade('inner'))+
    circle(153,y+27,12,{fill:shade('balls')});
  const section=svg(320,181,'滚动轴承轴向剖开后的内圈、外圈与钢球示意',
    blocks(26)+
    ring(87,130,131,15,shade('inner'))+ring(87,169,131,12,shade('outer'))+circle(153,157,12,{fill:shade('balls')})+
    poly([[40,105],[265,105]],{stroke:blue,dash:'10 3 2 3'})+text(20,99,'轴线'));
  const face=svg(320,181,'从轴端看同心圈与滚动体分布示意',
    circle(152,90,72,{fill:shade('outer')})+circle(152,90,58,{fill:'#fff'})+
    circle(152,90,41,{fill:shade('inner')})+circle(152,90,30,{fill:'#fff'})+
    Array.from({length:9},(_,i)=>circle(...polar([152,90],49.5,i*2*Math.PI/9),8,{fill:shade('balls')})).join(''));
  return sectionCard('沿轴线剖开',section)+sectionCard('沿轴线方向看',face);
}

function spring(height) {
  const coilDiameter=24, wire=3, turns=6, scale=2.35, center=141, bottom=157;
  const springCurve=Array.from({length:160},(_,i)=>{
    const t=i/159,angle=t*turns*2*Math.PI;
    return [center+coilDiameter/2*scale*Math.cos(angle),bottom-t*height*scale];
  });
  const schematic=Array.from({length:turns},(_,i)=>{
    const y=bottom-i/turns*height*scale;
    return poly([[center-28,y],[center+28,y-height*scale/turns]],{stroke:blue,width:2});
  }).join('');
  const side=svg(320,182,'压缩弹簧沿轴观察，导程随示意高度改变',
    poly([[center,10],[center,175]],{stroke:'#8ba0b6',dash:'8 3 2 3'})+
    poly(springCurve,{stroke:ink,width:2.3})+text(183,75,`当前高度 ${height} mm`)+text(183,97,`线径 ⌀${wire} mm`));
  const simplified=svg(320,182,'弹簧教材简图，用直线示意各圈倾斜',
    schematic+poly([[center-28,10],[center-28,169]],{stroke:'#8ba0b6',dash:'4 3'})+
    poly([[center+28,10],[center+28,169]],{stroke:'#8ba0b6',dash:'4 3'})+text(188,75,`中径 ⌀${coilDiameter} mm`));
  return sectionCard('六圈螺旋的投影示意',side)+sectionCard('观察圈距的简图',simplified);
}

const parts=[['gears','直齿圆柱齿轮'],['bearing','滚动轴承'],['spring','圆柱压缩弹簧']];
const bearingParts=[['outer','外圈'],['inner','内圈'],['balls','滚动体']];
const hardwareNotes={
  gears:['先由模数 m 和齿数 z 得分度圆 d＝mz。以无变位标准直齿圆柱齿轮课堂示例为条件，齿顶高取 m、齿根高取 1.25m，两轮同模数并按标准中心距布置。读端视时先分清粗实线表示的齿顶圆和细点画线表示的分度圆。啮合画法还需按观察方向和剖切条件查标准。','GB/T 4459.2—2003','https://std.samr.gov.cn/gb/search/gbDetailedCNF?id=71F772D7A07ED3A7E05397BE0A0AB82A'],
  bearing:['内圈围住轴，外圈装在座孔内，滚动体在两圈之间。用轴向剖视找安装肩面、内孔和外径，再结合轴承型号查尺寸。图中可单独高亮结构。工程图应按所用轴承类型选择通用或细致简化表示法。','GB/T 4459.7—2017','https://std.samr.gov.cn/gb/search/gbDetailed?id=71F772D81B06D3A7E05397BE0A0AB82A'],
  spring:['自由高度指未受载的长度。设本例自由高 60 mm、线径 3 mm、中径 24 mm，则外径为 27 mm。移动高度可观察圈距如何变化。两端并紧、磨平、旋向、有效圈数和工作载荷应按实物和图样要求另行判定。','GB/T 4459.4—2003','https://std.samr.gov.cn/gb/search/gbDetailedCNF?id=71F772D76906D3A7E05397BE0A0AB82A'],
};

function mountHardware(root,{onChange,state}={}) {
  let part=selected(parts,state?.part,'gears'), bearingPart=selected(bearingParts,state?.bearingPart,'outer');
  let teeth=Math.round(bounded(state?.teeth,18,32,24)), height=Math.round(bounded(state?.height,30,60,60));
  root.innerHTML=`<div class="course-lab-controls" data-special-part role="group" aria-label="常用件类型">${choices(parts,part)}</div>
    <div data-special-options></div><div class="course-lab-grid" data-special-figures></div><p class="course-lab-caption"></p>`;
  const options=root.querySelector('[data-special-options]');
  const note=root.querySelector('.course-lab-caption');
  const figures=root.querySelector('[data-special-figures]');
  function record(){onChange?.({part,bearingPart,teeth,height});}
  function renderFigures() {
    figures.innerHTML=part==='gears'?gear(teeth):part==='bearing'?bearing(bearingPart):spring(height);
    const output=options.querySelector('output');
    if(output)output.value=part==='gears'?`${teeth} 齿`:`${height} mm`;
    options.querySelectorAll('[data-special-choice]').forEach(button=>button.setAttribute('aria-pressed',button.dataset.specialChoice===bearingPart));
  }
  function renderPart() {
    root.querySelectorAll('[data-special-part] button').forEach(button=>button.setAttribute('aria-pressed',button.dataset.specialChoice===part));
    options.innerHTML=part==='gears'?range(18,32,teeth,'主动轮齿数 z'):part==='spring'?range(30,60,height,'当前弹簧高度'):
      `<div class="course-lab-controls" role="group" aria-label="标出轴承结构">${choices(bearingParts,bearingPart)}</div>`;
    const [explanation,standard,url]=hardwareNotes[part];
    note.innerHTML=`${explanation} <a href="${url}" target="_blank" rel="noopener noreferrer">查看 ${standard}</a>`;
    renderFigures();
  }
  root.addEventListener('click',event=>{
    const choice=event.target.closest('[data-special-choice]')?.dataset.specialChoice;
    if (parts.some(([id])=>id===choice)&&choice!==part) {part=choice;renderPart();record();}
    if (bearingParts.some(([id])=>id===choice)&&choice!==bearingPart) {bearingPart=choice;renderFigures();record();}
  });
  options.addEventListener('input',event=>{
    if(part==='gears')teeth=event.target.valueAsNumber;
    else if(part==='spring')height=event.target.valueAsNumber;
    renderFigures();record();
  });
  renderPart();
}

function hull(points) {
  const turn=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]);
  const half=points=>{
    const chain=[];
    for (const point of points) {
      while(chain.length>=2&&turn(chain.at(-2),chain.at(-1),point)<=0)chain.pop();
      chain.push(point);
    }
    return chain.slice(0,-1);
  };
  const sorted=points.toSorted(([x,y],[u,v])=>x-u||y-v);
  return [...half(sorted),...half(sorted.toReversed())];
}

function curveProjection(curve,view,project,visible) {
  const segments=[];
  let run=[];
  const finish=()=>{
    if(run.length)segments.push(poly(run,{stroke:visible?orange:'#b88962',width:visible?1.8:1.15,dash:visible?'':'4 3'}));
    run=[];
  };
  for(let i=0;i<curve.points.length-1;i++) {
    if(curve.visibility[view][i]!==visible) {finish();continue;}
    if(!run.length)run.push(project(curve.points[i]));
    run.push(project(curve.points[i+1]));
  }
  finish();
  return segments.join('');
}

function sceneFigure(scene,info,view,offset,points) {
  const top=view==='top', project=([x,y,z])=>[158-30*x,116+30*(top?y:-z)];
  const outlines=scene.objects.map((object,i)=>{
    const levels=object.type==='sphere'?[0,.125,.25,.375,.5,.625,.75,.875,1]:[0,1];
    const samples=levels.flatMap(v=>Array.from({length:40},(_,u)=>project(surfacePoint(object,'side',u/40,v))));
    return poly(hull(samples),{close:true,stroke:i?green:blue,width:1,fill:i?'#eaf6ef54':'#e8f0fc66'});
  }).join('');
  const curves=[false,true].map(visible=>info.curves.map(curve=>curveProjection(curve,view,project,visible)).join('')).join('');
  const cut=top?poly([[18,116+30*offset],[297,116+30*offset]],{stroke:green,dash:'5 3',width:1.5}):'';
  const markers=points.map(p=>circle(...project(p),3.7,{stroke:'#fff',width:1,fill:orange})).join('');
  return svg(320,234,`${top?'俯':'主'}视图中的两曲面、交线和所求截点`,outlines+cut+curves+markers);
}

export function courseSectionPoints(scene,info,offset) {
  const [a,b]=scene.objects;
  if (a.tilt!==0||b.tilt!==90||b.azimuth!==0||a.type!=='cylinder'||b.type!=='cylinder'||
      a.center.some(Boolean)||b.center.some(Boolean)) return sectionPoints(scene,info.curves,1,offset);
  const x2=a.r**2-offset**2,z2=b.r**2-offset**2;
  if(x2<-1e-9||z2<-1e-9)return [];
  const roots=value=>value<=1e-9?[0]:[-Math.sqrt(value),Math.sqrt(value)];
  return roots(x2).flatMap(x=>roots(z2).flatMap(z=>Math.abs(x)<=b.h/2&&Math.abs(z)<=a.h/2?[[x,offset,z]]:[]));
}

function mountIntersectionCases(root,{onChange,state}={}) {
  const cases=PRESETS.map(({id,name})=>[id,name]);
  let picked=selected(cases,state?.picked,'cross'), offset=bounded(state?.offset,-2.8,2.8,0);
  const cached=new Map();
  root.innerHTML=`<div class="course-lab-picker"><label>曲面组合<select>${cases.map(([id,name])=>`<option value="${id}"${id===picked?' selected':''}>${name}</option>`).join('')}</select></label></div>
    ${range(-2.8,2.8,offset,'辅助平面 Y',.05)}<div class="course-lab-controls"><button type="button" data-tangent>移到异径圆柱相切截面</button></div>
    <div class="course-lab-grid" data-special-figures></div><p class="course-lab-caption" role="status"></p>
    <p class="course-lab-caption">先在俯视图选辅助平面，再把两曲面在该平面上的公共点投回主视。深橙实线表示从当前方向可见的交线，浅橙点线表示被遮挡的段。非正交示例中的曲线与求点由数值采样计算，临界点附近可能需要在相贯线实验室用更细的精度查看。</p>`;
  const slider=root.querySelector('input');
  const select=root.querySelector('select');
  function render() {
    if(!cached.has(picked)) {
      const scene=newScene(picked);
      cached.set(picked,{scene,info:computeIntersection(scene,80)});
    }
    const {scene,info}=cached.get(picked);
    const points=courseSectionPoints(scene,info,offset);
    root.querySelector('output').value=`${fmt(offset*10)} mm`;
    root.querySelector('[data-special-figures]').innerHTML=sectionCard('俯视 · 选辅助平面',sceneFigure(scene,info,'top',offset,points))+
      sectionCard('主视 · 找交点和遮挡',sceneFigure(scene,info,'front',offset,points));
    const coordinates=points.slice(0,5).map(point=>`(${point.map(n=>fmt(n*10)).join(', ')})`).join('、');
    root.querySelector('[role=status]').textContent=points.length?
      `该平面取得 ${points.length} 个空间交点。${coordinates}${points.length>5?' 等':''}，坐标单位为 mm。不同点在某一投影中可能重合。`:
      '该位置没有取到公共点。把平面移回曲面重叠范围，再核对俯视上的位置。';
  }
  function change() {render();onChange?.({picked,offset});}
  slider.addEventListener('input',()=>{offset=slider.valueAsNumber;change();});
  select.addEventListener('change',()=>{picked=select.value;change();});
  root.querySelector('[data-tangent]').addEventListener('click',()=>{
    if(picked==='cross'&&Math.abs(offset-1.2)<1e-9)return;
    select.value=picked='cross';slider.value=offset=1.2;change();
  });
  render();
}

export function frustumNet(large,small,height) {
  const slant=Math.hypot(large-small,height), outer=slant*large/(large-small), inner=slant*small/(large-small);
  return {outer,inner,angle:360*large/outer,slant};
}

function mountNetCases(root,{onChange,state}={}) {
  let small=bounded(state?.small,10,29,20), height=bounded(state?.height,12,68,40), gores=bounded(state?.gores,4,16,8);
  root.innerHTML=`<div class="course-lab-grid">
    <figure><figcaption>圆台 · 环形扇面</figcaption><div data-net-drawing="frustum"></div>
      <div data-net-control="small">${range(10,29,small,'上底半径')}</div><div data-net-control="height">${range(12,68,height,'轴高')}</div><p data-net-summary="frustum"></p></figure>
    <figure><figcaption>球面 · 多片近似</figcaption><div data-net-drawing="sphere"></div>
      <div data-net-control="gores">${range(4,16,gores,'分片数')}</div><p data-net-summary="sphere"></p></figure></div>
    <p class="course-lab-caption">圆台的大、小弧分别等于两个底圆周长，接缝是两条斜高边。球面有双向曲率，平面片拼合时会产生变形。本例按纬线弧长给每片分配宽度，适合观察分片原理。</p>`;
  function render() {
    const large=35, r=30, {outer,inner,angle,slant}=frustumNet(large,small,height);
    const sweep=angle*Math.PI/180;
    const radii=[outer,inner].map(radius=>radius*88/outer), center=[160,107];
    const arc=radius=>Array.from({length:57},(_,i)=>polar(center,radius,-Math.PI/2-sweep/2+sweep*i/56));
    const sector=poly([...arc(radii[0]),...arc(radii[1]).reverse()],{close:true,fill:'#dbeafb',stroke:blue});
    const bounds=poly([polar(center,radii[0],-Math.PI/2-sweep/2),center,polar(center,radii[0],-Math.PI/2+sweep/2)],{stroke:orange,width:.9,dash:'4 3'});
    root.querySelector('[data-net-drawing=frustum]').innerHTML=svg(320,211,'圆台侧面摊平的环形扇面，虚线指向共同圆心',
      sector+bounds+circle(...center,2,{stroke:orange,fill:orange})+text(10,199,`下底半径 ${large} mm · 扇面角 ${fmt(angle)}°`));
    const band=Array.from({length:29},(_,i)=>-Math.PI/2+Math.PI*i/28);
    const mid=[160,98], scale=1.62, halfWidth=r*Math.PI/gores;
    const edge=side=>band.map(lat=>[mid[0]+side*halfWidth*scale*Math.cos(lat),mid[1]+lat*r*scale]);
    const panels=[-2.15,0,2.15].map(m=>poly([...edge(-1),...edge(1).reverse()].map(([x,y])=>[x+halfWidth*scale*m,y]),{close:true,fill:'#e4f3ec',stroke:green})).join('');
    root.querySelector('[data-net-drawing=sphere]').innerHTML=svg(320,211,'球面分片近似，以同一比例画出三片',panels+text(12,199,`绘出 ${gores} 片中的 3 片`));
    root.querySelector('[data-net-summary=frustum]').textContent=`外半径 ${fmt(outer)} mm，内半径 ${fmt(inner)} mm，径向宽等于斜高 ${fmt(slant)} mm。`;
    root.querySelector('[data-net-summary=sphere]').textContent=`球半径 30 mm。赤道处每片宽约 ${fmt(2*halfWidth)} mm，向两极收窄。`;
    for(const [id,value] of Object.entries({small,height,gores}))root.querySelector(`[data-net-control=${id}] output`).value=id==='gores'?`${value} 片`:`${value} mm`;
  }
  root.addEventListener('input',event=>{
    const id=event.target.closest('[data-net-control]')?.dataset.netControl, value=event.target.valueAsNumber;
    if(id==='small')small=value;
    if(id==='height')height=value;
    if(id==='gores')gores=value;
    render();onChange?.({small,height,gores});
  });
  render();
}

export function mountCourseSpecializedLab(root,mode,options={}) {
  if(mode==='hardware-drawings')mountHardware(root,options);
  if(mode==='intersection-cases')mountIntersectionCases(root,options);
  if(mode==='net-cases')mountNetCases(root,options);
}
