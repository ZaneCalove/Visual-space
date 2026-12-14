import {VIEW_NAMES,validateCompletion} from './completion-core.js?v=20261130-learning-v22';
import {renderCompletionBoard} from './completion-board.js?v=20261130-learning-v22';
import {diagnoseKnownViews,projectionAxis} from './completion-diagnostics.js?v=20261130-learning-v22';

const STORAGE='view-lab-completion-review';
const addressPattern=/^completion\/(review|return)\/([a-f\d-]{36})$/;
let latest;

export function readCompletionReviewAddress(address) {
  const match=addressPattern.exec(address);
  return match?{mode:match[1],id:match[2]}:null;
}

export function saveCompletionReview(snapshot,origin) {
  const id=crypto.randomUUID();
  const {undo,redo,...draft}=snapshot;
  latest={...draft,id,origin,resumed:false,undo,redo};
  try {
    sessionStorage.removeItem(STORAGE);
    sessionStorage.setItem(STORAGE,JSON.stringify({...draft,id,origin,resumed:false}));
  } catch {}
  return 'completion/review/'+id;
}

export function completionReview(id) {
  if(latest?.id===id)return latest;
  try {
    const item=JSON.parse(sessionStorage.getItem(STORAGE));
    if(item?.id!==id||!item.editor||!Number.isInteger(item.index)||
      ![12,20,32].includes(item.editor.resolution)||typeof item.origin!=='string')return null;
    return latest={...item,doc:validateCompletion(item.doc)};
  } catch {return null;}
}

export function finishCompletionReview(item) {
  item.resumed=true;
  delete item.undo;
  delete item.redo;
  try {sessionStorage.removeItem(STORAGE);} catch {}
}

const axisGuides={
  x:'主、俯视图左右量的是同一个 X。第一角投影中，两幅图用竖直投影线对在一起。',
  y:'俯视图从 OX 向下量 Y。沿 45° 转向线把距离传到左视图，向右量同一个 Y。',
  z:'主、左视图从共同的高度基准向上量 Z。第一角投影中，两幅图用水平投影线对在一起。',
};

export function mountCompletionReview(root,item) {
  if(!item) {
    root.innerHTML='<section class="content-card"><h1>未找到冲突记录</h1><p>在本标签页检查已知两图后，可从冲突标记进入对齐实验。</p><a href="#completion">回到两视图补全</a></section>';
    return;
  }
  const {doc,editor,index,id}=item;
  const diagnosis=diagnoseKnownViews(doc,editor.resolution);
  const {axis,bands,endpoints,views,stride}=diagnosis;
  const band=bands[index];
  const issue=band??endpoints[index];
  if(!issue||views.some(view=>!view.range)) {
    root.innerHTML='<section class="content-card"><h1>冲突位置不可用</h1><p>请回到补图工作台重新检查。</p><a href="#completion">回到两视图补全</a></section>';
    return;
  }
  const [base,moving]=views;
  const {rule,name}=projectionAxis[axis];
  const scale=item.origin.startsWith('observe/')?10:1;
  const unit=scale===10?'mm':'单位';
  const fmt=value=>Number((value*scale).toFixed(3));
  const range=([start,end])=>`${fmt(start)} 至 ${fmt(end)} ${unit}`;
  const detail=band
    ?`约 ${range([issue.from,issue.to])}。这一段在${VIEW_NAMES[band.present]}有轮廓，在${VIEW_NAMES[band.missing]}没有对应轮廓。`
    :`${issue.side==='start'?'起点':'终点'}沿 ${axis.toUpperCase()} 轴相差 ${fmt(issue.to-issue.from)} ${unit}。`;
  root.innerHTML=`<div class="page-heading"><div><h1>投影对齐实验</h1><p>${rule} · 这两幅图共用${name}。</p></div>
    <div class="heading-action"><a class="beginner-open" href="#completion/return/${id}">回原稿继续编辑</a></div></div>
    <section class="completion-review" aria-labelledby="completion-review-title">
      <div><h2 id="completion-review-title">原稿中的冲突标记</h2><p>${detail}</p><p>${axisGuides[axis]}</p>
        <div class="completion-review-board">${renderCompletionBoard(doc,{active:base.key,grid:false,guides:true,fill:true,diagnosis,diagnosisIndex:index}).replace('可编辑三视图画板','原稿三视图预览').replace('role="group"','role="img"')}</div>
      </div>
      <div class="completion-review-ruler">
        <h2>试着对齐共同坐标</h2>
        <p>固定${VIEW_NAMES[base.key]}，把${VIEW_NAMES[moving.key]}的读数沿 ${axis.toUpperCase()} 方向增减。滑块只影响下方读数，返回后可以自行修改原稿。</p>
        <label>试移${VIEW_NAMES[moving.key]} <output data-review-offset>0</output> ${unit}
          <input type="range" min="${-fmt(doc.size[axis])}" max="${fmt(doc.size[axis])}" step="${scale/1000}" value="0"></label>
        <div class="complete-actions-row"><button type="button" data-review-align>试对齐起点</button><button type="button" data-review-reset>归零</button></div>
        <dl data-review-readings></dl>
        <div data-review-ruler></div>
        <p data-review-result aria-live="polite"></p>
        <p class="completion-review-note">浅色带是原稿冲突区。占用条按每格 ${fmt(stride)} ${unit} 采样，端点读数以轮廓或当前采样边界为准。</p>
      </div>
    </section>`;
  const $=selector=>root.querySelector(selector);
  const slider=$('input[type="range"]');
  function draw(){
    const shift=slider.valueAsNumber/scale;
    const moved=moving.range.map(value=>value+shift);
    const begin=base.range[0]-moved[0];
    const end=base.range[1]-moved[1];
    const tol=.00051;
    $('[data-review-offset]').value=String(fmt(shift));
    $('[data-review-readings]').innerHTML=`<dt>${VIEW_NAMES[base.key]}${base.raster?'（约）':''}</dt><dd>${range(base.range)}</dd>
      <dt>${VIEW_NAMES[moving.key]}试移后${moving.raster?'（约）':''}</dt><dd>${range(moved)}</dd>`;
    const min=Math.min(0,...base.range,...moved,issue.from,shift);
    const max=Math.max(doc.size[axis],...base.range,...moved,issue.to,doc.size[axis]+shift);
    const position=value=>12+(value-min)*376/(max-min);
    const grip=(profile,y,offset)=>Array.from(profile.occupied,(bit,cell)=>bit?
      `<rect x="${position(cell*stride+offset)}" y="${y}" width="${position(stride)-position(0)}" height="10"/>`:'').join('');
    $('[data-review-ruler]').innerHTML=`<svg viewBox="0 0 400 64" aria-hidden="true">
      <rect x="${position(issue.from)}" y="8" width="${position(issue.to)-position(issue.from)}" height="48" fill="#fae3c8"/>
      <path d="M 12,23 H 388 M 12,43 H 388" stroke="#c6ced7"/>
      <g fill="#295b91">${grip(base,18,0)}</g><g fill="#28694e">${grip(moving,38,shift)}</g>
    </svg>`;
    const starts=Math.abs(begin)<=tol, ends=Math.abs(end)<=tol;
    const delta=Math.abs((base.range[1]-base.range[0])-(moving.range[1]-moving.range[0]));
    $('[data-review-result]').textContent=starts&&ends
      ?'两个外框端点已对齐。再比较两排占用条，检查中间的缺口是否也在同一位置。'
      :starts
        ?`起点已对齐，终点仍相差 ${fmt(Math.abs(end))} ${unit}。回原稿检查绘图比例或这一段轮廓。`
        :delta<=tol
          ?'两个外框跨度相同。可以试对齐起点，再检查原稿是否使用了共同的基准。'
          :`两个外框的跨度相差 ${fmt(delta)} ${unit}。试对齐起点，观察另一端还差多少。`;
  }
  slider.addEventListener('input',draw);
  $('[data-review-align]').addEventListener('click',()=>{slider.value=String(fmt(base.range[0]-moving.range[0]));draw();});
  $('[data-review-reset]').addEventListener('click',()=>{slider.value='0';draw();});
  draw();
}
