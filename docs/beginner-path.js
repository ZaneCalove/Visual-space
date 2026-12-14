import {MODELS,projectionSVG,thumbnailSVG} from './engine.js?v=20261130-learning-v21-r2';

export const beginnerSteps=[
  {id:'directions',title:'先认三个观察方向',description:'主视从前看，俯视从上看，左视从左看。把视图摊到同一张纸上时，第一角投影把俯视放在主视下方，把左视放在主视右方。',
    observation:'在实验室切换主、俯、左视角，找出槽口和两边的高墙。旋转立体后再看，三幅图依然按原来的方向生成。',action:'用开槽体看三个方向'},
  {id:'alignment',title:'同一点怎样在三幅图里对齐',description:'用开槽体槽底棱上的 A 点对照三图。主、俯两点要长对正，主、左两点要高平齐，俯、左两点的宽相等。',
    observation:'先沿竖线对长，再沿横线对高。图上的 45° 转向线把俯视中的宽度转送到左视。',action:'带着 A 点去看三图'},
  {id:'ox',title:'OX 上下分别量什么',description:'把 A 沿槽底棱前后移动，只改 Y。X 和 Z 保持不变。主视沿 Y 观察，所以看不出这次前后移动。',
    observation:'在 OX 的上方读高度 Z，在下方读宽度 Y。Y 增大时，俯视点向下移，左视点向右移。',action:'带着当前 Y 值去观察'},
  {id:'hidden',title:'从一段虚线找到遮挡面',description:'左视从高墙外侧看。槽底有些棱在墙的背后，沿观察方向会先遇到墙面，这一部分要用虚线表示。',
    observation:'实验室已选中槽底的一段棱。先看左视中的虚线和观察射线，再切到俯视，检查槽底棱与槽口上缘是否投在同一位置。',action:'去看被挡的槽底棱'},
];

const slot=MODELS.find(model=>model.id==='slot');
export const beginnerModel={...slot,projectionFrame:{l:3.6,w:3.6,h:3.6}};
export const beginnerStep=id=>beginnerSteps.find(step=>step.id===id);
const validWidth=y=>Number.isFinite(y)&&y>=1&&y<=3&&Math.abs(y*4-Math.round(y*4))<1e-7;
export const beginnerPoint=value=>({x:2,y:validWidth(value)?value:2,z:1});
export function beginnerLabAddress(id,y) {
  const base=`lab/intro/${id}`;
  return id==='ox'&&validWidth(y)?`${base}?y=${y}`:base;
}
export function readBeginnerLabAddress(address) {
  const [path,query,extra]=address.split('?');
  if(extra!==undefined)return null;
  const parts=path.split('/');
  if(parts.length!==3||parts[0]!=='lab'||parts[1]!=='intro'||!beginnerStep(parts[2]))return null;
  const id=parts[2];
  const raw=new URLSearchParams(query).get('y');
  const y=raw!==null&&validWidth(Number(raw))?Number(raw):undefined;
  return {id,y,address:beginnerLabAddress(id,y)};
}

export function beginnerPathAddress(id,y) {
  const base=`start/${id}`;
  return id==='ox'&&validWidth(y)?`${base}?y=${y}`:base;
}

export function readBeginnerPathAddress(address) {
  if(address==='start')return {id:'directions',address};
  if(!address.startsWith('start/'))return null;
  const step=readBeginnerLabAddress('lab/intro/'+address.slice('start/'.length));
  return step?{...step,address:beginnerPathAddress(step.id,step.y)}:null;
}

export function selectCourseSlotEdge(lines) {
  const {x,y,z}=beginnerPoint(1.5);
  return lines.findIndex(({visible,span})=>!visible&&span?.every(point=>
    Math.abs(point.x-x)<1e-7&&Math.abs(point.z-z)<1e-7)&&
    Math.min(span[0].y,span[1].y)<y&&Math.max(span[0].y,span[1].y)>y);
}

export function beginnerHiddenEdge(createInspection) {
  const data=createInspection(beginnerModel);
  const candidates=data.projected.left.lines.filter(line=>!line.visible&&data.byEdge.has(line.edgeId));
  const match=candidates[selectCourseSlotEdge(candidates)];
  return match?{kind:'edge',index:data.byEdge.get(match.edgeId),view:'left',t:.5}:null;
}

function pathAddress(id) {return '#'+beginnerPathAddress(id);}

export function mountBeginnerPath(root,id,{initialWidth,onWidthChange}={}) {
  const step=beginnerStep(id)??beginnerSteps[0];
  const index=beginnerSteps.indexOf(step);
  const labeled=['alignment','ox'].includes(step.id);
  root.innerHTML=`<div class="beginner-path">
    <header class="beginner-hero"><div><h1>三视图入门路线</h1><p>用同一个开槽体，从辨认方向学到判断虚实。四步随时可跳看。</p></div>
      <div class="beginner-sample">${thumbnailSVG(beginnerModel)}<span>开槽体</span></div></header>
    <div class="beginner-layout"><nav class="beginner-nav" aria-label="入门路线步骤">
      ${beginnerSteps.map((item,i)=>`<a href="${pathAddress(item.id)}"${item.id===step.id?' aria-current="step"':''}><span>${i+1}</span>${item.title}</a>`).join('')}
    </nav>
    <section class="beginner-stage" aria-labelledby="beginner-title">
      <h2 id="beginner-title" tabindex="-1">${step.title}</h2><p>${step.description}</p>
      ${step.id==='ox'?`<label class="beginner-width"><span>前后距离 Y <output>2</output> 格</span>
        <input type="range" min="1" max="3" step=".25" value="${beginnerPoint(initialWidth).y}" aria-label="槽底点前后距离 Y"></label>`:''}
      <div class="beginner-drawing" data-beginner-drawing></div>
      <p class="beginner-observation">${step.observation}</p>
      ${labeled?'<p data-beginner-values role="status"></p>':''}
      <div class="beginner-actions"><a class="beginner-open" data-beginner-open href="#${beginnerLabAddress(step.id,step.id==='ox'?2:undefined)}">${step.action}</a>
        ${beginnerSteps[index+1]?`<a href="${pathAddress(beginnerSteps[index+1].id)}">下一步 · ${beginnerSteps[index+1].title}</a>`:'<a href="#lab/bracket">换支架继续观察</a><a href="#course/first-angle">接着读第一角投影讲义</a>'}
      </div>
    </section></div>
  </div>`;
  const drawing=root.querySelector('[data-beginner-drawing]');
  const input=root.querySelector('input[type=range]');
  function draw() {
    const point=labeled?beginnerPoint(input?.valueAsNumber):null;
    drawing.innerHTML=projectionSVG(beginnerModel,{guides:true,hidden:true,point});
    if(point)root.querySelector('[data-beginner-values]').textContent=
      `主视 a′ 左 ${point.x}、上 ${point.z}。俯视 a 左 ${point.x}、下 ${point.y}。左视 a″ 右 ${point.y}、上 ${point.z}。单位为模型格。`;
    if(input){
      root.querySelector('output').value=String(point.y);
      root.querySelector('[data-beginner-open]').href='#'+beginnerLabAddress(step.id,point.y);
    }
  }
  input?.addEventListener('input',()=>{draw();onWidthChange?.(input.valueAsNumber);});
  draw();
}
