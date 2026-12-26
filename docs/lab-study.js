import {glyph} from './workspace-links.js';

export const labPanes=[['scene','三维模型'],['compare','对照'],['views','三视图'],['inspect','查线读数']];
export const validLabPane=pane=>labPanes.some(([id])=>id===pane);
export const labRelations=[
  ['length','长对正','主视图 ↔ 俯视图','↕','X','a′ 和 a 共用同一个 X，沿竖直线对正。X 增大时，两点一起向左。'],
  ['height','高平齐','主视图 ↔ 左视图','↔','Z','a′ 和 a″ 共用同一个 Z，沿水平线平齐。Z 增大时，两点一起向上。'],
  ['width','宽相等','俯视图 ↔ 左视图','⌁','Y','a 和 a″ 共用同一个 Y。沿 45° 线转向，Y 增大时，a 向下，a″ 向右。'],
  ['ox','OX 读数','上量高 · 下量宽','↨','YZ',''],
];
const component={x:'l',y:'w',z:'h'};
const fmt=n=>String(Number(n.toFixed(3)));
export function labPointTable(p,d,mmPerUnit) {
  const calibrated=Number.isFinite(mmPerUnit)&&mmPerUnit>0;
  return Object.entries(component).map(([key,dim])=>{
    const max=d[dim];
    const amount=calibrated?p[key]*mmPerUnit:p[key];
    return {key,value:fmt(amount)+(calibrated?' mm':''),position:max>0?Math.round(1000*p[key]/max):0};
  });
}
export function moveLabPoint(p,d,key,step){
  if(!Object.hasOwn(component,key)||!Number.isFinite(step))return p;
  return {...p,[key]:Math.min(1000,Math.max(0,step))*d[component[key]]/1000};
}
export function oxExplanation(values){
  const y=values.find(row=>row.key==='y'),z=values.find(row=>row.key==='z');
  const up=z.position?'从 OX 向上量到 a′':'a′ 落在 OX 上';
  const down=y.position?'从 OX 向下量到 a':'a 落在 OX 上';
  return `${up}，高度 Z = ${z.value}。${down}，前后距离 Y = ${y.value}。这里已去掉三幅图之间的排版留白。`;
}
export function labPointControls(){
  return `<section class="lab-correspondence" aria-label="三等关系与 OX 轴对照">
    <div class="rule-strip" role="group" aria-label="在当前三视图突出显示一条投影关系">
      ${labRelations.map(([id,title,pair,arrow])=>`<button type="button" class="rule-item" data-lab-rule="${id}" aria-pressed="false"><span class="rule-symbol" aria-hidden="true">${arrow}</span><span><b>${title}</b><small>${pair}</small></span></button>`).join('')}
    </div>
    <div class="lab-trace-caption"><p data-rule-explanation></p><a href="#learn/0">查看图解讲义</a></div>
    <div class="lab-point-sliders" hidden>
      ${[['x','X 长'],['y','Y 宽'],['z','Z 高']].map(([key,name])=>`<label><span>${name}</span>
      <input type="range" min="0" max="1000" step="1" data-lab-coordinate="${key}" aria-label="移动自由点 A 的 ${name}"><output></output></label>`).join('')}
      <p>自由点可在外包络内移动，可能落在实体之外。移动它只改变投影标记。</p>
    </div>
  </section>`;
}
export function updateLabPointControls(root,{point,dimensions,mmPerUnit,locked,shown,rule}){
  if(!root)return;
  const active=labRelations.find(([id])=>rule===id);
  for(const button of root.querySelectorAll('[data-lab-rule]')){
    button.setAttribute('aria-pressed',String(button.dataset.labRule===rule));
  }
  const sliders=root.querySelector('.lab-point-sliders');
  sliders.hidden=!shown||locked;
  const values=shown?labPointTable(point,dimensions,mmPerUnit):[];
  const reading=active&&shown?values.find(v=>v.key===active[4].toLowerCase()):null;
  const lesson=root.querySelector('.lab-trace-caption a');
  lesson.href=rule==='ox'?'#learn/1':'#learn/0';
  lesson.textContent=rule==='ox'?'查看 OX 轴与方位':'查看三等关系图解';
  root.querySelector('[data-rule-explanation]').textContent=shown&&rule==='ox'?oxExplanation(values):reading?
    active[5]+' 当前 '+active[4]+' = '+reading.value+'。':
    shown?'点上方任意一项，在当前图上跟踪 A 的一对投影。':'点上方任意一项，直接在模型和三视图中标出 A 点。';
  if(sliders.hidden)return;
  for(const {key,value,position} of values){
    const input=sliders.querySelector('[data-lab-coordinate="'+key+'"]');
    input.value=String(position);
    input.setAttribute('aria-valuetext',value);
    input.closest('label').querySelector('output').value=value;
    input.closest('label').classList.toggle('active',rule==='ox'?key!=='x':key===reading?.key);
  }
}
export function labButtons(){
  return `<button data-page="models">模型库</button>
    <button data-action="upload">上传模型</button>
    <button data-action="workshop-model">用当前模型制图</button>
    <button data-action="contour-model">用当前模型看截交线</button>
    <button data-action="write-observation">记观察笔记</button>
    <button class="primary" data-action="save-lab">保存观察</button>
    <button type="button" class="lab-more" data-lab-more aria-expanded="false">更多操作</button>`;
}
export function installLabFocus({getPane,setPane,resize}){
  const button=document.querySelector('[data-focus-lab]');
  let on=false,previousPane=null;
  const update=()=>{
    const label=on?'退出专注':'专注看图';
    button.innerHTML=glyph(on?'shrink':'expand')+'<span>'+label+'</span>';
    button.setAttribute('aria-pressed',String(on));
    button.title=on?'退出专注（Esc）':'放大模型和三视图，收起周边工具';
  };
  const change=value=>{
    if(value===on||button.hidden)return;
    on=value;
    document.querySelector('#app').toggleAttribute('data-lab-focus',on);
    update();
    if(on&&window.matchMedia('(max-width:760px)').matches){
      previousPane=getPane();setPane('compare');
    }else if(!on&&previousPane){
      if(getPane()==='compare')setPane(previousPane);
      previousPane=null;
    }
    resize();
    window.scrollTo({top:0,behavior:'instant'});
  };
  button.addEventListener('click',()=>change(!on));
  document.addEventListener('keydown',event=>{
    if(on&&event.key==='Escape'&&!event.defaultPrevented&&!event.isComposing&&!document.querySelector('dialog[open]')){
      event.preventDefault();change(false);button.focus({preventScroll:true});
    }
  });
  return {
    enable(){button.hidden=false;update();},
    clear(){if(on)change(false);button.hidden=true;previousPane=null;},
    active(){return on;},
  };
}
