import {getProjectionData, MODELS, thumbnailSVG} from './engine.js?v=20261130-learning-v21-r2';

const ink = '#304563';
const blue = '#285da6';
const amber = '#965c24';
const mm = n => Number(n.toFixed(2));
const line = ([x,y],[u,v],color=ink,width=1.5,dash='') =>
  `<line x1="${mm(x)}" y1="${mm(y)}" x2="${mm(u)}" y2="${mm(v)}" stroke="${color}" stroke-width="${width}" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`;
const label = (x,y,text,color=ink,size=13) => `<text x="${x}" y="${y}" fill="${color}" font-size="${size}">${text}</text>`;
const path = (points,color) => `<polygon points="${points.map(point=>point.map(mm).join(',')).join(' ')}" fill="${color}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`;
const svg = (w,h,description,content) => `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${description}">${content}</svg>`;
const buttons = (choices, value) => choices.map(([key,name])=>
  `<button type="button" data-choice="${key}" aria-pressed="${key===value}">${name}</button>`).join('');

function projectedLines(model,view,x,y,scale,hidden=true) {
  const {d,views} = getProjectionData(model);
  const width = view==='left' ? d.w : d.l;
  const height = view==='top' ? d.w : d.h;
  const point = ([u,v]) => [x+(u+(view==='left'?0:width))*scale,y+(v+(view==='top'?0:height))*scale];
  const edges = [false,true].filter(visible=>visible||hidden).flatMap(visible=>views[view]
    .filter(edge=>edge.visible===visible)
    .map(({a,b})=>line(point(a),point(b),visible?ink:amber,visible?1.7:1.25,visible?'':'4 3')));
  return edges.join('');
}

function projectionLayout(model,third) {
  const {d} = getProjectionData(model);
  const x=126, y=99, s=18;
  const topY=third ? 24 : 185;
  const leftX=third ? 20 : 237;
  const align = line([x,45],[x,231],'#879eb7',.8,'3 4') +
    line([28,y+d.h*s],[304,y+d.h*s],'#879eb7',.8,'3 4');
  return svg(322,260,`${third?'第三角':'第一角'}投影中同一形体的主视、俯视和左视`,
    align + projectedLines(model,'front',x,y,s) + projectedLines(model,'top',x,topY,s) +
    projectedLines(model,'left',leftX,y,s) + label(x,y-8,'主视图') +
    label(x,third?16:178,'俯视图',blue) + label(leftX,y-8,'左视图',amber));
}

function mountProjectionAngles(root, {onChange,state}={}) {
  const models = [['lblock','L 形组合体'],['corner','缺角体'],['slot','开槽体']];
  let picked = models.some(([id])=>id===state?.model) ? state.model : 'lblock';
  root.innerHTML = `<div class="course-lab-controls" role="group" aria-label="切换对照形体">${buttons(models,picked)}</div>
    <div class="course-lab-grid" data-comparison></div>
    <p class="course-lab-caption">这里固定比较同一方向的左视图。第一角把俯视放在主视下方、左视放在右侧。第三角把俯视放在上方、左视放在左侧。先认图纸标明的投影法，再用长、宽、高找对应点。</p>`;
  const output=root.querySelector('[data-comparison]');
  function render() {
    const model=MODELS.find(({id})=>id===picked);
    output.innerHTML = [false,true].map(third=>`<figure><figcaption>${third?'第三角投影':'第一角投影'}</figcaption>${projectionLayout(model,third)}</figure>`).join('');
    root.querySelectorAll('[data-choice]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.choice===picked));
  }
  root.addEventListener('click',event=>{
    const choice=event.target.closest('[data-choice]')?.dataset.choice;
    if (!choice || choice===picked) return;
    picked=choice;
    render();
    onChange?.({model:picked});
  });
  render();
}

function axisDrawing(depth, oblique) {
  const x=oblique?[1,0]:[Math.sqrt(3)/2,.5];
  const y=oblique?[-Math.sqrt(.5)/2,Math.sqrt(.5)/2]:[-Math.sqrt(3)/2,.5];
  const unit=2.18, origin=[105,126];
  const p=(a,b,c)=>[origin[0]+unit*(a*x[0]+b*y[0]),origin[1]+unit*(a*x[1]+b*y[1]-c)];
  const face=(v,fill)=>path(v.map(([a,b,c])=>p(a,b,c)),fill);
  const base=[[0,depth,0],[60,depth,0],[60,depth,10],[25,depth,10],[25,depth,25],[0,depth,25]];
  const faces=[
    face([[0,0,25],[25,0,25],[25,depth,25],[0,depth,25]],'#d6e9fa'),
    face([[25,0,10],[60,0,10],[60,depth,10],[25,depth,10]],'#d6e9fa'),
    face([[25,0,25],[25,depth,25],[25,depth,10],[25,0,10]],'#adc8e5'),
    face([[60,0,0],[60,depth,0],[60,depth,10],[60,0,10]],'#abc6e3'),
    face(base,'#c4e0f7'),
  ].join('');
  const axes=[[22,0,0,'X'],[0,22,0,'Y'],[0,0,22,'Z']].map(([a,b,c,name])=>{
    const o=p(-18,0,-27), v=p(a-18,b,c-27);
    return line(o,v,blue,1.2)+label(v[0]+(b?-13:3),v[1]+(c?-4:8),name,blue);
  }).join('');
  return svg(270,225,`${oblique?'斜二轴测':'正等轴测'}台阶件，宽度 ${depth} 毫米`,faces+axes);
}

function mountAxonometry(root,{onChange,state}={}) {
  const depth=Number.isInteger(state?.depth)&&state.depth>=20&&state.depth<=48?state.depth:40;
  root.innerHTML=`<label class="course-lab-range">零件宽度 Y <output></output><input type="range" min="20" max="48" value="${depth}"></label>
    <div class="course-lab-grid" data-comparison></div>
    <p class="course-lab-caption">采用正等轴测的简化画法时，三个方向的轴向尺寸取同一比例。本斜二轴测示例把正面的 X、Z 取原尺寸，宽度 Y 沿 45° 画为一半。斜面、圆和倾斜线仍要先定空间点。两幅立体图都可用三视图核对实际尺寸。</p>`;
  const input=root.querySelector('input');
  function render() {
    const width=input.valueAsNumber;
    root.querySelector('output').value=`${width} mm`;
    root.querySelector('[data-comparison]').innerHTML=[false,true].map(oblique=>`<figure><figcaption>${oblique?'斜二轴测':'正等轴测（简化画法）'}</figcaption>
      ${axisDrawing(width,oblique)}<p>按轴量取 Y 方向 ${oblique?width/2:width} mm</p></figure>`).join('');
  }
  input.addEventListener('input',()=>{render();onChange?.({depth:input.valueAsNumber});});
  render();
}

const candidates = [0,20,10].map((cut,i)=>({
  name:['A · 完整件','B · 贯穿缺角','C · 台阶缺角'][i], cut,
  heights: Array.from({length:4},(_,y)=>Array.from({length:4},(_,x)=>x<2&&y<2?2-cut/10:2)),
}));

function mountCandidateComparison(root,{onChange,state}={}) {
  const conditions=[['outline','只给主、左外轮廓'],['notch','另知角区有 10 mm 深的台阶'],['through','另知角区贯通全高'],['plan','另知俯视外轮廓为正方形']];
  const views=[['front','主视图'],['left','左视图'],['top','俯视图']];
  let condition=conditions.some(([k])=>k===state?.condition)?state.condition:'outline';
  let view=views.some(([k])=>k===state?.view)?state.view:'top';
  root.innerHTML=`<div class="course-lab-picker"><label>已知条件<select data-constraint>${conditions.map(([k,n])=>`<option value="${k}"${condition===k?' selected':''}>${n}</option>`).join('')}</select></label>
    <div class="course-lab-controls" role="group" aria-label="三图对照方向">${buttons(views,view)}</div></div>
    <label class="course-lab-check"><input type="checkbox" data-hidden checked>显示不可见棱线</label>
    <div class="course-lab-grid course-lab-three" data-comparison></div><p class="course-lab-caption" role="status"></p>`;
  const select=root.querySelector('select');
  const hidden=root.querySelector('[data-hidden]');
  hidden.checked=state?.hidden!==false;
  function compatible(c) {
    return condition==='outline'||(condition==='notch'&&c.cut===10)||
      (condition==='through'&&c.cut===20)||(condition==='plan'&&c.cut!==20);
  }
  function render() {
    const viewLabel=views.find(([id])=>id===view)[1];
    const matches=candidates.filter(compatible).length;
    root.querySelector('[data-comparison]').innerHTML=candidates.map(c=>{
      const offset=view==='top'?13:30;
      const drawing=svg(116,115,`${c.name}的${viewLabel}`,projectedLines(c,view,14,offset,22,hidden.checked));
      return `<figure${compatible(c)?'':' data-excluded'}><figcaption>${c.name}</figcaption>
        ${thumbnailSVG(c)}${drawing}<p>${compatible(c)?'✓ 符合当前条件':'不符合当前条件'}</p></figure>`;
    }).join('');
    root.querySelectorAll('[data-choice]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.choice===view));
    root.querySelector('[role=status]').textContent=`当前有 ${matches} 个候选相容。A 的角区完整，B 的 20 × 20 mm 角区全高无料，C 的角区还留有 10 mm 厚的材料。对照图中的橙色虚线与深色实线，可定位被遮住的台阶棱。`;
  }
  function update() {
    render();
    onChange?.({condition,view,hidden:hidden.checked});
  }
  root.addEventListener('click',event=>{
    const next=event.target.closest('[data-choice]')?.dataset.choice;
    if (!next||next===view) return;
    view=next;
    update();
  });
  select.addEventListener('change',()=>{condition=select.value;update();});
  hidden.addEventListener('change',update);
  render();
}

export function mountCourseComparisonLab(root,mode,options={}) {
  if (mode==='projection-angles') mountProjectionAngles(root,options);
  if (mode==='axonometry') mountAxonometry(root,options);
  if (mode==='candidate-compare') mountCandidateComparison(root,options);
}
