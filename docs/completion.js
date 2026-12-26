import {ModelViewer} from './engine.js?v=20261130-learning-v21-r2';
import {INITIAL_MODELS,newProject,buildProject,validateProject} from './builder-core.js';
import {newCompletion,validateCompletion,sanitizeEntity,knownViews,viewSize,VIEW_NAMES,VIEW_AXES,KEYS,copy,entityPoints,entityDistance,moveEntity,extentCheck,referenceActive,gradeReference,inferCandidates,checkThreeSilhouettes,maskToEntities,extractImageMask,entitySignature,layoutGrid} from './completion-core.js?v=20261130-learning-v22';
import {renderCompletionBoard,boardScreenScale,toBoard,fromBoard,hitView} from './completion-board.js?v=20261130-learning-v22';
import {modelQuestion,candidateModel,editableCandidate,modelViewEntities,compareEditedSolid,frameMask} from './completion-model.js?v=20261130-learning-v22';
import {mountBuilder} from './builder.js?v=20261202-v29';
import {featureGeometry,nearestFeature} from './completion-snap.js?v=20261130-learning-v22';
import {mountDrawingFocus} from './completion-focus.js?v=20261130-learning-v22';
import {courseCompletion, courseCompletionAlternatives} from './course-scene-demo.js?v=20261130-learning-v22';
import {diagnoseKnownViews,projectionAxis} from './completion-diagnostics.js?v=20261130-learning-v22';
import {renderCandidateComparison} from './completion-candidate-analysis.js?v=20261130-learning-v22';
import {createWorkspaceDraftWriter,workspaceDraftKeys} from './workspace-drafts.js';
import {mountLayerPanel} from './completion-layer-panel.js';
import {mountCompletionSheet} from './completion-sheet.js?v=20261213-v33';
const DRAFT=workspaceDraftKeys.completion,LIBRARY='view-lab-completion-library-v1';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const TOOL_NAMES={select:'选择 / 移动',line:'直线',rect:'矩形',polyline:'折线 / 轮廓',circle:'圆',ellipse:'椭圆',arc:'圆弧',freehand:'手绘',text:'文字',pan:'平移画板'};
function download(name,body,type='application/json'){const url=URL.createObjectURL(new Blob([body],{type})),a=document.createElement('a');a.href=url;a.download=name.replace(/[\\/:*?"<>|]/g,'_');a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);}
function imageOf(data){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error('无法读取这张题图。'));im.src=data;});}
function canvasImage(img,max=1400){const c=document.createElement('canvas'),scale=Math.min(1,max/Math.max(img.width,img.height));c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.88);}
function courseReportRows(doc,candidate,busy){
 const rows=[
  ['已知视图',knownViews(doc).map(key=>VIEW_NAMES[key]).join('、')],
  ['待补视图',VIEW_NAMES[doc.target]],
 ];
 if(busy||!candidate)return [...rows,['候选预览',busy?'正在推导':'待生成']];
 const unitMM=10;
 const [width,height]=viewSize(doc,doc.target);
 const mask=candidate.mask;
 const cells=mask.bits.reduce((total,filled)=>total+filled,0);
 const area=cells*(width/mask.w)*(height/mask.h)*unitMM**2;
 const cellVolume=['x','y','z'].reduce((volume,axis)=>volume*doc.size[axis]/candidate.grid[axis],unitMM**3);
 const format=value=>Number(value.toFixed(2));
 return [...rows,
  ['候选预览',candidate.name],
  [VIEW_NAMES[doc.target]+'轮廓面积',`约 ${format(area)} mm²`],
  ['候选网格体积',`约 ${format(candidate.count*cellVolume)} mm³`],
  ['已知轮廓回投',`${candidate.coverage}%`],
 ];
}
export function mountCompletion(root,{
 toast,onUseModel,initial=null,onStateChange=null,courseDemo=null,onCourseReport=null,onCourseSnapshot=null,onReview=null,resume=null,draftPanel=null,showExample=false,onExampleChange,
}){
 const demo=courseCompletion(courseDemo);
 const $=s=>root.querySelector(s),$$=s=>[...root.querySelectorAll(s)];let doc=newCompletion(),library=[],history=[],future=[],selected=null,pending=[],hover=null,gesture=null,candidates=null,candidateIndex=0,viewer=null,candidateGeometry=null,worker=null,requestId=0,revision=0,busy=false,disposed=false,paintFrame=null,saveTimer=null,answerVisible=false,missing=null,solidCleanup=null,solidModel=null;
 if(initial)doc=validateCompletion(initial);
 else if(demo)doc=demo;
 else try{const d=JSON.parse(localStorage.getItem(DRAFT));if(d)doc=validateCompletion(d);}catch{}
 if(!demo)try{library=JSON.parse(localStorage.getItem(LIBRARY))||[];library=library.slice(0,20).filter(p=>{try{validateCompletion(p.doc);return true;}catch{return false;}});}catch{library=[];}
 const cfg={active:demo?doc.target:knownViews(doc)[0],tool:'line',style:'solid',role:'outline',snap:.5,guides:true,grid:true,fill:true,magnet:true,features:true,locked:!!demo,clockwise:false,chain:false,zoom:100,label:'A',resolution:20};
 if(KEYS.includes(draftPanel))cfg.active=draftPanel;
 const saveWorkspaceDraft=!demo&&!onStateChange ? createWorkspaceDraftWriter('completion',doc) : null;
 let hoverFeature=null, boardFocus=null, diagnosis=null, diagnosisIndex=0;
 let comparison=[0,1],layerPanel=null;
 function releaseLayers(){layerPanel?.dispose();layerPanel=null;}
 const restoreEditor=resume?.editor;
 if(restoreEditor){
  for(const key of ['active','tool','style','role','snap','guides','grid','fill','magnet','features','locked','clockwise','chain','zoom','label','resolution']){
   if(typeof cfg[key]===typeof restoreEditor[key])cfg[key]=restoreEditor[key];
  }
  if(!KEYS.includes(cfg.active))cfg.active=knownViews(doc)[0];
  if(!Object.hasOwn(TOOL_NAMES,cfg.tool))cfg.tool='line';
  selected=doc.views[cfg.active].entities.some(entity=>entity.id===resume.selected)?resume.selected:null;
  history=Array.isArray(resume.undo)?[...resume.undo]:[];
  future=Array.isArray(resume.redo)?[...resume.redo]:[];
 }
 const featureCache=new Map();
 const abort=new AbortController(),listen=(type,fn)=>root.addEventListener(type,fn,{signal:abort.signal});
 root.innerHTML=`<div class="page-heading"><div><div class="eyebrow">自由给图 · 推导候选 · 补全三视图</div><h1>两视图补全工作台</h1><p>你提供两幅已知视图，补全第三幅，并生成可观察、可割补的候选立体。</p></div><div class="heading-action"><button data-complete="new">＋ 新建题目</button><button data-complete="save">保存题目</button><button data-complete="export">↓ 导出工程</button></div></div><div class="complete-setup"><label class="complete-title-field">题目名称<input id="complete-title" maxlength="80" value="${esc(doc.title)}"></label><label>已知与待补全视图<select id="complete-target"><option value="top">主视 + 左视 → 补俯视</option><option value="left">主视 + 俯视 → 补左视</option><option value="front">俯视 + 左视 → 补主视</option></select></label><div class="complete-size-fields">${[['x','长 X'],['y','宽 Y'],['z','高 Z']].map(([k,n])=>`<label>${n}<input id="complete-size-${k}" data-complete-size="${k}" type="number" min="0.5" max="30" step=".5" value="${doc.size[k]}"></label>`).join('')}</div></div><div class="complete-stepbar"><button data-complete="edit-known" id="complete-input-step">① 提供两幅已知视图</button><span>→</span><button data-complete="solve" id="complete-solve-step">② 锁定题面，补全第三幅</button><span>→</span><button data-complete="check">③ 检查 / 保存方案</button><small id="complete-status" role="status" aria-live="polite">草稿保存在此浏览器</small></div><div class="complete-layout"><aside class="complete-tools"><div class="complete-tool-section"><button class="complete-mobile-jump" data-complete="go-board">↑ 返回画板</button><h3>当前编辑</h3><select id="complete-active" aria-label="当前编辑的视图"></select><div class="complete-tool-grid">${Object.entries(TOOL_NAMES).map(([id,n])=>`<button data-complete-tool="${id}" aria-pressed="${cfg.tool===id}">${n}</button>`).join('')}</div><div class="complete-two-fields"><label>线型<select id="complete-style"><option value="solid">可见实线</option><option value="hidden">不可见虚线</option><option value="center">中心线</option><option value="construction">辅助线</option></select></label><label>区域含义<select id="complete-role"><option value="outline">外轮廓</option><option value="detail">内部细节</option><option value="hole">孔 / 挖空</option></select></label></div><div class="complete-two-fields"><label>网格吸附<select id="complete-snap"><option value="0">不吸附</option><option value="0.25">0.25 单位</option><option value="0.5" selected>0.5 单位</option><option value="1">1 单位</option></select></label><label>文字标注<input id="complete-label" maxlength="100" value="A"></label></div><div class="complete-checkboxes"><label><input type="checkbox" id="complete-magnet" checked>投影坐标吸附</label><label><input type="checkbox" id="complete-chain">连续连线</label><label><input type="checkbox" id="complete-clockwise">圆弧顺时针</label></div><p class="complete-help" id="complete-tool-help"></p><div class="complete-actions-row"><button data-complete="finish-line">结束折线</button><button data-complete="close-polygon">闭合轮廓</button><button data-complete="cancel">取消当前笔</button></div></div><details class="complete-tool-section" open><summary>选择与精确坐标</summary><select id="complete-elements" aria-label="选择绘图元素"></select><textarea id="complete-points" rows="3" placeholder="起点、终点：0,0; 4,3"></textarea><small>直线 / 矩形：两点；圆：圆心、半径点；椭圆：外框两点；圆弧：圆心、起点、终点。</small><div class="complete-actions-row"><button data-complete="apply-points">应用坐标</button><button data-complete="copy-element">复制</button><button data-complete="delete-element">删除</button></div><div class="complete-actions-row"><button data-complete="make-contour">将选中线闭合为轮廓</button><button data-complete="clear-view">清空本幅绘图</button></div></details><details class="complete-tool-section" open><summary>由你上传题图</summary><p class="complete-help">可上传一幅图，也可按已知视图顺序同时选择两张。扫描图中的尺寸文字不参与自动识图，请先裁切并校准比例。</p><div class="complete-actions-row"><button data-complete="image-one">上传到当前视图</button><button data-complete="image-two">同时上传两图</button></div><div id="complete-image-controls"></div></details><details class="complete-tool-section"><summary>从模型生成题面</summary><select id="complete-model" aria-label="选择出题模型">${INITIAL_MODELS.map(m=>`<option value="${m.id}">${m.name}</option>`).join('')}</select><div class="complete-actions-row"><button data-complete="load-model">载入两幅模型视图</button><button data-complete="from-builder">用我的定制模型</button></div><p class="complete-help">会保留参考模型的第三幅投影，可在解题后进行线型和漏线对照。</p></details><details class="complete-tool-section"><summary>题库、方案与导入</summary><select id="complete-library" aria-label="保存的题目"></select><div class="complete-actions-row"><button data-complete="load">打开题目</button><button data-complete="import">导入工程 JSON</button></div><select id="complete-solutions" aria-label="保存的补全方案"></select><div class="complete-actions-row"><button data-complete="save-solution">保存当前方案</button><button data-complete="load-solution">载入方案</button></div></details></aside><section class="complete-main"><div class="complete-board-bar"><div class="complete-actions-row"><button class="complete-mobile-jump" data-complete="go-tools">绘图工具 ↓</button><button data-complete="undo">↶ 撤销</button><button data-complete="redo">↷ 重做</button><button data-complete="toggle-lock" id="complete-lock-button">锁定已知视图</button></div><div class="complete-display-options"><label><input id="complete-grid" type="checkbox" checked>网格</label><label><input id="complete-guides" type="checkbox" checked>投影辅助线</label><label><input id="complete-fill" type="checkbox" checked>轮廓填色</label><select id="complete-zoom" aria-label="画板缩放"><option value="75">75%</option><option value="100" selected>全图</option><option value="150">150%</option><option value="200">200%</option></select></div></div><div id="complete-board-scroll" class="complete-board-scroll"><div id="complete-board-stage" class="complete-board-stage"></div></div><div class="complete-coordinate-bar"><span id="complete-coordinate">点击已知视图开始绘图</span><span>支持拖动或两次点击 · Enter 结束折线 · Esc 取消</span></div><div class="complete-infer-bar"><div><b>由两幅轮廓推导第三幅</b><p>推导的是与已知轮廓相容的候选，内部棱线、孔槽与虚实关系仍需补充判断。</p></div><label>推导精度<select id="complete-resolution"><option value="12">快速 12 格</option><option value="20" selected>标准 20 格</option><option value="32">精细 32 格</option></select></label><button class="primary" data-complete="infer">生成第三视图与立体</button></div><div id="complete-candidates"></div><div class="complete-solid-resume"><button data-complete="resume-solid" id="complete-resume-solid" disabled>继续编辑已保存立体 ↓</button><small id="complete-solid-summary">生成候选后，可旋转观察并进入立体割补编辑。</small></div><div class="complete-answer-actions"><button class="primary" data-complete="check">检查当前补全</button><button data-complete="answer" id="complete-answer-button">显示参考模型答案</button><button data-complete="use-answer">填入参考模型第三视图</button><button data-complete="save-solution">保存补全方案</button><button data-complete="svg">↓ 导出三视图 SVG</button></div><div id="complete-feedback" aria-live="polite"></div><details class="complete-explanation"><summary>为什么会有多个补全结果？</summary><p>两幅视图通常只约束部分坐标和轮廓。多个不同实体可能拥有相同的两幅投影，因此这里允许保留多个方案。自由题的检查会区分“尺寸对应”“轮廓相容”和“参考模型对照”，不会把轮廓相容直接当作内部结构全部正确。</p><p>上传题图可作描摹底图，也可提取闭合外轮廓；若线条有缺口、包含尺寸文字或比例不准，可先裁切、调整比例，或用绘图工具重画轮廓。题图和工程数据只保存在此浏览器。</p></details><div id="complete-records" class="complete-records"></div></section></div><section id="complete-solid-section" class="complete-solid-section" hidden><header class="complete-solid-heading"><div><div class="eyebrow">两视图 → 立体 → 割补 → 新三视图</div><h2>可编辑立体实验台</h2><p id="complete-solid-origin"></p></div><div class="complete-actions-row"><button data-complete="back-board">↑ 返回两视图</button><button data-complete="reset-solid">恢复候选原型</button>${onUseModel?'<button data-complete="send-edited-solid">用加工后的模型继续制图</button>':''}<button data-complete="close-solid">收起编辑区</button></div></header><div id="complete-solid-comparison" role="status" aria-live="polite"></div><div id="complete-solid-host"></div></section><input id="complete-image-input" type="file" accept="image/png,image/jpeg,image/webp" hidden><input id="complete-project-input" type="file" accept=".json" hidden>`;
 $('#complete-target').value=doc.target;
 if(!demo&&!onStateChange){
  const sheet=document.createElement('section');
  sheet.className='completion-sheet';
  sheet.setAttribute('aria-label','从一张题图生成立体');
  $('.complete-setup').before(sheet);
  mountCompletionSheet(sheet,{
   showExample,onExampleChange,
   signal:abort.signal,
   onUse(next,inferred,index,action,resolution,layerState){
    replaceDoc(next);
    cfg.resolution=resolution;
    $('#complete-resolution').value=String(resolution);
    candidates=inferred;
    candidateIndex=index;
    comparison=[index,index===0?1:0];
    cfg.locked=true;
    setActive(doc.target);
    renderCandidates(layerState);
    if(action==='solid')editCandidate();
    else $('.complete-main').scrollIntoView({block:'start'});
    toast('已带入两幅识别图和候选立体的'+VIEW_NAMES[doc.target]+'。');
   },
  });
 }
 $('.complete-infer-bar').insertAdjacentHTML('beforebegin',`<section class="complete-diagnosis" aria-label="已知两图诊断">
   <div class="complete-diagnosis-heading"><h3>已知两图诊断</h3><button type="button" data-complete="diagnose" aria-controls="complete-diagnosis-result">检查两图对应</button></div>
   <p class="complete-diagnosis-status" data-complete-diagnosis-status role="status" aria-live="polite"></p>
   <div id="complete-diagnosis-result" hidden></div>
 </section>`);
 if(restoreEditor){
  for(const key of ['style','role','snap','zoom','label','resolution'])$('#complete-'+key).value=cfg[key];
  for(const key of ['guides','grid','fill','magnet','clockwise','chain'])$('#complete-'+key).checked=cfg[key];
 }
 const status=text=>{$('#complete-status').textContent=text;};
 const demoStatus='讲义示例 · 1 单位 = 10 mm · 实验草稿保存在此浏览器';
 if(demo){
  status(demoStatus);
  for(const selector of ['[data-complete="save"]','[data-complete="load"]','[data-complete="from-builder"]'])$(selector).remove();
  $('#complete-library').hidden=true;
 }
 else if(onStateChange)status('两视图原稿随制图工程保存');
 const uid=()=>crypto.randomUUID();
 function reportCourse(){
  if(!demo||!onCourseReport)return;
  onCourseReport(courseReportRows(doc,candidates?.candidates[candidateIndex],busy));
 }
 function flushWorkspaceDraft(){saveWorkspaceDraft?.(doc,cfg.active);}
 if(saveWorkspaceDraft)window.addEventListener('pagehide',()=>{try{flushWorkspaceDraft();}catch{}},{signal:abort.signal});
 function persist(){
  if(demo){
   const snapshot=copy(doc);
   onStateChange?.(snapshot);
   onCourseSnapshot?.(snapshot);
   status(demoStatus);
   return;
  }
  if(onStateChange){onStateChange(copy(doc));status('草稿已加入制图工程');return;}
  clearTimeout(saveTimer);
  saveTimer=setTimeout(()=>{try{flushWorkspaceDraft();status('草稿已保存在此浏览器');}catch{status('本地空间不足，请导出工程备份');}},300);
 }
 function checkpoint(before=doc){history.push(copy(before));if(history.length>50)history.shift();future=[];}
 function changed(){revision++;requestId++;busy=false;answerVisible=false;missing=null;candidates=null;invalidateDiagnosis();$('#complete-feedback').innerHTML='';$('#complete-answer-button').textContent='显示参考模型答案';disposeViewer();releaseLayers();$('#complete-candidates').innerHTML='';persist();updateControls();scheduleBoard();reportCourse();}
 function mutate(fn){checkpoint();try{fn();changed();}catch(e){doc=history.pop();toast(e.message);}}
 function replaceDoc(next){closeSolid();checkpoint();doc=validateCompletion(next);cfg.active=knownViews(doc)[0];cfg.locked=false;selected=null;pending=[];$('#complete-title').value=doc.title;$('#complete-target').value=doc.target;for(const k of ['x','y','z'])$('#complete-size-'+k).value=doc.size[k];changed();refreshInspector();refreshLists();renderImageControls();}
 function disposeViewer(){viewer?.dispose();viewer=null;candidateGeometry?.dispose();candidateGeometry=null;}
 function sourceHash(){const text=JSON.stringify({target:doc.target,size:doc.size,known:knownViews(doc).map(k=>{const v=doc.views[k],im=v.image;return [k,{entities:entitySignature(v.entities),image:im?{data:im.data,u:im.u,v:im.v,w:im.w,h:im.h,useMask:im.useMask,mask:im.mask}:null,modelContour:v.modelContour||null}];})});let hash=2166136261;for(let i=0;i<text.length;i++){hash^=text.charCodeAt(i);hash=Math.imul(hash,16777619);}return (hash>>>0).toString(16);}
 function showCandidate3d(){const c=candidates?.candidates[candidateIndex];if(!c?.count)return;const box=$('#complete-candidate-3d');if(!box)return;box.hidden=false;disposeViewer();try{const model=candidateModel(c,doc);candidateGeometry=model.geometry;viewer=new ModelViewer(box,model);}catch{box.innerHTML='<p class="complete-help">三维预览暂不可用，仍可进入割补编辑并查看三视图。</p>';}}
 function closeSolid(){solidCleanup?.();solidCleanup=null;solidModel=null;const host=$('#complete-solid-host');if(host)host.innerHTML='';const section=$('#complete-solid-section');if(section)section.hidden=true;}
 function renderSolidSummary(){const button=$('#complete-resume-solid'),summary=$('#complete-solid-summary');if(!button)return;button.disabled=!doc.solid;summary.textContent=doc.solid?`${doc.solid.candidateName} · ${doc.solid.state.operations.length} 次割补 · ${doc.solid.sourceHash===sourceHash()?'来自当前已知图':'题面已变化，可保留旧立体或重新生成'}`:'生成候选后，可旋转观察并进入立体割补编辑。';if(solidCleanup)renderSolidComparison();}
 function renderSolidComparison(){if(!doc.solid)return;$('#complete-solid-origin').textContent=`${doc.solid.candidateName} · 保留原题长、宽、高与坐标位置 · 候选为离散轮廓推导结果`;
  const out=$('#complete-solid-comparison');if(doc.solid.sourceHash!==sourceHash()){out.innerHTML='<div class="callout orange">已知视图或工作尺寸已改变。这里保留的是之前的立体，请重新生成候选以对应新题面。</div>';return;}
  if(!solidModel){out.innerHTML='<div class="callout">正在更新立体与三视图…</div>';return;}
  if(solidModel.empty){out.innerHTML='<div class="callout orange">当前实体已被全部挖除。可以补体、撤销，或恢复候选原型。</div>';return;}
  try{const result=compareEditedSolid(solidModel,doc,cfg.resolution);out.innerHTML=`<div class="callout ${result.ready&&!result.matches?'orange':''}"><b>${result.ready?(result.matches?'✓ 修改后仍符合两幅已知外轮廓':result.outside?'立体已超出原题的工作范围':'修改已改变原题的已知外轮廓'):'提供封闭轮廓后可核对原题'}</b><p>${result.ready?result.checks.map(c=>`${VIEW_NAMES[c.key]}：覆盖 ${c.coverage}% · 缺少 ${c.missed} 格 · 增加 ${c.added} 格`).join('；'):'当前已知视图尚无可读取的封闭外形。'}</p><small>按当前推导精度核对外轮廓；内部棱线、孔槽与虚实线型需结合下方三视图观察。回填仅更新待补全的${VIEW_NAMES[doc.target]}。</small></div>`;}catch(e){out.textContent='立体已更新，原题外轮廓核对暂未完成：'+e.message;}
 }
 function openSolid(){if(solidCleanup){$('#complete-solid-section').scrollIntoView({behavior:'smooth',block:'start'});return;}if(!doc.solid)return toast('请先生成候选，并点击“编辑此立体 / 割补”。');closeSolid();const section=$('#complete-solid-section');section.hidden=false;solidModel=null;
  try{const state=validateProject(doc.solid.state);solidCleanup=mountBuilder($('#complete-solid-host'),{initial:state,embedded:true,draftKey:null,toast,onStateChange:next=>{if(disposed||!doc.solid)return;doc.solid.state=next;persist();renderSolidSummary();},onBuild:model=>{solidModel=model;renderSolidComparison();},onUse:model=>{try{if(!doc.solid||doc.solid.sourceHash!==sourceHash())return toast('题面已变化，请重新生成立体后回填。');const entities=modelViewEntities(model,doc.target),limits=viewSize(doc,doc.target);if(entities.some(e=>e.points.some(p=>p.some((n,i)=>n<-1e-5||n>limits[i]+1e-5))))return toast('立体投影超出原题范围，请恢复候选或使用相同工作范围的模型。');const grid=layoutGrid(doc,cfg.resolution),[u,v]=VIEW_AXES[doc.target],mask=frameMask(model,doc.target,doc.size,grid[u],grid[v]);mutate(()=>{doc.views[doc.target]={entities,image:null,modelContour:{signature:entitySignature(entities),mask:{w:mask.w,h:mask.h,bits:Array.from(mask.bits)}}};});cfg.locked=true;setActive(doc.target);$('.complete-main').scrollIntoView({behavior:'smooth',block:'start'});toast('已回填当前立体的第三视图，原两幅已知图保留。');}finally{model.geometry.dispose();}}});renderSolidComparison();section.scrollIntoView({behavior:'smooth',block:'start'});}catch(e){closeSolid();toast(e.message);}
 }
 function sendSolid(edited){if(!onUseModel)return;try{const candidate=candidates?.candidates[candidateIndex];const solid=edited?doc.solid:candidate?.compatible?editableCandidate(candidate,doc,sourceHash()):null;const state=solid?.state;if(!state)throw new Error('请先生成一个相容的候选立体。');const result=buildProject(state);if(result.empty){result.geometry.dispose();throw new Error('当前立体为空，请补体或恢复候选原型。');}onUseModel({...result,id:'workshop-completion',name:state.name,level:'两视图推导',builderState:result.state,workshopFrameOrigin:result.origin},{...copy(doc),solid:copy(solid)});}catch(error){toast(error.message);}}
 function editCandidate(){const c=candidates?.candidates[candidateIndex];if(!c?.compatible)return toast('请先生成与已知图相容的候选。');try{const next=editableCandidate(c,doc,sourceHash());closeSolid();checkpoint();doc.solid=next;persist();updateControls();openSolid();}catch(e){toast(e.message);}}
 function scheduleBoard(){if(paintFrame)return;paintFrame=requestAnimationFrame(()=>{paintFrame=null;renderBoard();});}
 function preview(){if(!pending.length)return null;let points=[...pending];if(hover&&cfg.tool!=='freehand'&&cfg.tool!=='text'&&(points.length===1||cfg.tool==='polyline'||cfg.tool==='arc'))points.push(hover);let type=cfg.tool;if(type==='polyline')type='polyline';if(type==='arc'&&points.length<3)type='polyline';if(['circle','ellipse','rect','line'].includes(type)&&points.length<2)return null;return {type,points,style:cfg.style,role:cfg.role,clockwise:cfg.clockwise};}
 function renderBoard(){if(disposed)return;const c=candidates?.candidates[candidateIndex],stage=$('#complete-board-stage'),singleView=boardFocus?.isOpen()?cfg.active:null;if(!singleView)stage.style.width=cfg.zoom+'%';stage.innerHTML=renderCompletionBoard(doc,{...cfg,singleView,feature:hoverFeature,selected,hover,preview:preview(),candidateMask:c?.mask,answer:answerVisible&&doc.reference?doc.reference.views[doc.target]:null,missing,diagnosis,diagnosisIndex});boardFocus?.fit();boardFocus?.sync();}
 function selectedEntity(){return doc.views[cfg.active].entities.find(e=>e.id===selected);}
 function editable(key=cfg.active){if(cfg.locked&&key!==doc.target){toast('已知视图已锁定。点击“编辑已知视图”后可修改题面。');return false;}return true;}
 function boundsValid(e,key){const [w,h]=viewSize(doc,key);return entityPoints(e).every(p=>p[0]>=-1e-5&&p[1]>=-1e-5&&p[0]<=w+1e-5&&p[1]<=h+1e-5);}
 function putEntity(entity){if(!editable())return;try{const e=sanitizeEntity({...entity,id:entity.id||uid(),style:entity.style||cfg.style,role:entity.role||cfg.role,clockwise:entity.clockwise??cfg.clockwise,text:entity.text??cfg.label});if(!boundsValid(e,cfg.active))return toast('图形超出本幅工作范围，请调整端点或增大长、宽、高。');mutate(()=>doc.views[cfg.active].entities.push(e));selected=e.id;pending=[];refreshInspector();}catch(e){toast(e.message);}}
 function finishPolygon(closed=false){if(cfg.tool!=='polyline'||pending.length<(closed?3:2))return toast(closed?'请先依次选取至少 3 个顶点。':'请先选取至少 2 个点。');putEntity({type:closed?'polygon':'polyline',points:pending});}
 function setActive(key){cfg.active=key;selected=null;pending=[];hover=null;hoverFeature=null;$('#complete-active').value=key;refreshInspector();renderImageControls();updateControls();scheduleBoard();}
 function updateControls(){renderSolidSummary();const known=knownViews(doc);$('#complete-active').innerHTML=KEYS.map(k=>`<option value="${k}" ${cfg.active===k?'selected':''}>${VIEW_NAMES[k]} · ${k===doc.target?'待补全':'已知'}</option>`).join('');$$('[data-complete-tool]').forEach(b=>{b.classList.toggle('active',b.dataset.completeTool===cfg.tool);b.setAttribute('aria-pressed',b.dataset.completeTool===cfg.tool);});$('[data-complete="undo"]').disabled=!history.length;$('[data-complete="redo"]').disabled=!future.length;$('#complete-lock-button').textContent=cfg.locked?'解锁已知视图':'锁定已知视图';$('#complete-input-step').classList.toggle('active',!cfg.locked);$('#complete-solve-step').classList.toggle('active',cfg.locked);$('#complete-solve-step').textContent='② 锁定题面，补'+VIEW_NAMES[doc.target];const ref=referenceActive(doc);$('#complete-answer-button').disabled=!ref;$('[data-complete="use-answer"]').disabled=!ref;$('[data-complete="infer"]').disabled=busy;$('[data-complete="infer"]').textContent=busy?'正在推导…':'生成第三视图与立体';
 const help={line:'拖动起终点，或依次点两点。按住 Shift 可画水平或竖直线。',rect:'拖动外框的两个对角点，或依次点击两点。',circle:'先点圆心，再点半径位置；也可从圆心拖动。',ellipse:'用外接矩形的两个对角点确定椭圆。',arc:'依次选择圆心、起点、终点。可切换顺时针。',polyline:'依次点选顶点；Enter 结束折线，或点“闭合轮廓”形成区域。',freehand:'按住绘制。选中后可将手绘线闭合为轮廓。',select:'点选元素，拖动整体或端点；也可在坐标框精确修改。',text:'在画板点一下，放置上方设置的文字。',pan:'拖动画板平移视口，绘图元素保持原位。'};$('#complete-tool-help').textContent=help[cfg.tool]||'';$('#complete-records').innerHTML=doc.records.length?`<b>最近检查记录</b>${doc.records.slice(-5).reverse().map(r=>`<p>${esc(new Date(r.at).toLocaleString('zh-CN'))} · ${esc(r.message)}</p>`).join('')}`:'';
 }
 function refreshInspector(){const es=doc.views[cfg.active].entities;$('#complete-elements').innerHTML='<option value="">未选择元素</option>'+es.map((e,i)=>`<option value="${esc(e.id)}" ${e.id===selected?'selected':''}>${i+1} · ${TOOL_NAMES[e.type]|| (e.type==='polygon'?'封闭轮廓':e.type)} · ${e.style==='hidden'?'虚线':e.role==='hole'?'孔洞':'实线'}</option>`).join('');const e=selectedEntity();$('#complete-points').value=e?e.points.map(p=>p.map(v=>+v.toFixed(4)).join(',')).join('; '):'';for(const cmd of ['delete-element','copy-element','make-contour'])$(`[data-complete="${cmd}"]`).disabled=!e;if(e){cfg.style=e.style;cfg.role=e.role;$('#complete-style').value=e.style;$('#complete-role').value=e.role;}}
 function refreshLists(){$('#complete-library').innerHTML='<option value="">选择已保存题目</option>'+library.map((v,i)=>`<option value="${i}">${esc(v.doc.title)}</option>`).join('');$('#complete-solutions').innerHTML='<option value="">选择已保存方案</option>'+doc.solutions.map((s,i)=>`<option value="${i}">${esc(s.name)} · ${VIEW_NAMES[s.target]}</option>`).join('');}
 function renderImageControls(){const im=doc.views[cfg.active].image;if(!im){$('#complete-image-controls').innerHTML='<small>当前视图尚未放置题图。</small>';return;}$('#complete-image-controls').innerHTML=`<div class="complete-two-fields"><label>左下 / 起点 U<input data-image-prop="u" type="number" step=".25" value="${im.u}"></label><label>起点 V<input data-image-prop="v" type="number" step=".25" value="${im.v}"></label><label>图宽（单位）<input data-image-prop="w" type="number" min=".1" max="60" step=".25" value="${im.w}"></label><label>图高（单位）<input data-image-prop="h" type="number" min=".1" max="60" step=".25" value="${im.h}"></label></div><label class="complete-range-label">题图透明度<input data-image-prop="opacity" type="range" min=".1" max="1" step=".05" value="${im.opacity}"></label><div class="complete-actions-row"><button data-complete="rotate-image">旋转题图 90°</button><button data-complete="remove-image">移除题图</button></div><details><summary>裁切题图（百分比）</summary><div class="complete-two-fields">${[['left','左',0],['top','上',0],['right','右',100],['bottom','下',100]].map(([id,n,value])=>`<label>${n}<input id="complete-crop-${id}" type="number" min="0" max="100" value="${value}"></label>`).join('')}</div><button data-complete="crop-image">应用裁切</button></details><label class="complete-range-label">线条阈值<input id="complete-threshold" type="range" min="40" max="230" value="170"></label><select id="complete-image-mode" aria-label="题图轮廓类型"><option value="line">闭合线稿</option><option value="solid">黑色实心轮廓</option></select><button class="complete-full-button" data-complete="extract-image">提取并预览外轮廓</button><label class="complete-check-label"><input type="checkbox" id="complete-use-mask" ${im.useMask?'checked':''}>将绿色轮廓用于自动推导</label><small>提取只识别外形。孔洞可用“孔 / 挖空”区域另行标出；提取不准时可关掉此项并手动画轮廓。</small>`;}
 function snapPoint(p,key,event){const [w,h]=viewSize(doc,key);let out=p.map((v,i)=>Math.max(0,Math.min([w,h][i],v)));hoverFeature=null;if(cfg.features&&!event?.shiftKey&&!['pan','freehand'].includes(cfg.tool)&&(cfg.tool!=='select'||gesture?.kind==='handle')){
   const entities=doc.views[key].entities;
   let index=featureCache.get(key);
   if(!index||index.entities!==entities||index.revision!==revision){index={entities,revision,geometry:featureGeometry(entities)};featureCache.set(key,index);}
   hoverFeature=nearestFeature(index.geometry,out,(event?.pointerType==='touch'?16:11)/boardScreenScale(doc,$('#completion-svg')),gesture?.kind==='handle'?selected:null);
   if(hoverFeature)return hoverFeature.point.map((v,i)=>+Math.max(0,Math.min([w,h][i],v)).toFixed(5));
 }if(cfg.snap)out=out.map(v=>Math.round(v/cfg.snap)*cfg.snap);if(cfg.magnet){const axes=VIEW_AXES[key];for(let i=0;i<2;i++){const values=[];for(const k of knownViews(doc)){const j=VIEW_AXES[k].indexOf(axes[i]);if(j<0)continue;for(const e of doc.views[k].entities){const pts=['circle','ellipse'].includes(e.type)?entityPoints(e).filter((_,n)=>n%24===0):e.points;values.push(...pts.map(p=>p[j]));}}const close=values.sort((a,b)=>Math.abs(a-out[i])-Math.abs(b-out[i]))[0];if(close!==undefined&&Math.abs(close-out[i])<Math.max(w,h)/90)out[i]=close;}}
 if(event?.shiftKey&&pending.length){const start=pending[0];if(Math.abs(out[0]-start[0])>Math.abs(out[1]-start[1]))out[1]=start[1];else out[0]=start[0];}return out.map((v,i)=>+Math.max(0,Math.min([w,h][i],v)).toFixed(5));}
 function boardEvent(event){const svg=$('#completion-svg'),matrix=svg?.getScreenCTM();if(!matrix)return null;const pt=svg.createSVGPoint();pt.x=event.clientX;pt.y=event.clientY;return pt.matrixTransform(matrix.inverse());}
 function displayedView(point){const key=hitView(doc,[point.x,point.y]);return boardFocus?.isOpen()&&key!==cfg.active?null:key;}
 const scroll=$('#complete-board-scroll');
 const focusButton=document.createElement('button');
 focusButton.type='button';
 focusButton.textContent='单幅全屏编辑';
 $('.complete-board-bar .complete-actions-row').prepend(focusButton);
 $('.complete-display-options').insertAdjacentHTML('afterbegin','<label><input id="complete-features" type="checkbox" checked>特征点吸附</label>');
 $('#complete-features').checked=cfg.features;
 boardFocus=mountDrawingFocus(root,scroll,$('#complete-board-stage'),{
   tools:TOOL_NAMES,getView:()=>cfg.active,getTool:()=>cfg.tool,
   selectView:key=>{setActive(key);renderBoard();},
   selectTool:tool=>{cfg.tool=tool;pending=[];hover=null;hoverFeature=null;updateControls();renderBoard();},
   canUndo:()=>history.length>0,canRedo:()=>future.length>0,undo:()=>actions.undo(),redo:()=>actions.redo(),
   canFinish:()=>cfg.tool==='polyline'&&pending.length>=2,finish:()=>finishPolygon(false),
   canClosePolygon:()=>cfg.tool==='polyline'&&pending.length>=3,closePolygon:()=>finishPolygon(true),
   refresh:()=>{hoverFeature=null;renderBoard();},
 });
 focusButton.addEventListener('click',()=>boardFocus.open(),{signal:abort.signal});
 const quickViews=document.createElement('nav');
 quickViews.className='completion-quick-views';
 quickViews.setAttribute('aria-label','放大补图画板');
 for(const [key,title] of [['front','主视图'],['top','俯视图'],['left','左视图']]){
  const button=document.createElement('button');button.type='button';button.textContent=title;
  button.addEventListener('click',()=>{setActive(key);boardFocus.open();},{signal:abort.signal});
  quickViews.append(button);
 }
 scroll.before(quickViews);
 scroll.addEventListener('pointerdown',event=>{if(event.button!==0)return;const point=boardEvent(event);if(!point)return;if(cfg.tool==='pan'){gesture={kind:'pan',x:event.clientX,y:event.clientY,left:scroll.scrollLeft,top:scroll.scrollTop};scroll.setPointerCapture(event.pointerId);return;}const header=event.target.closest('[data-pick-view]');if(header){setActive(header.dataset.pickView);return;}const key=displayedView(point);if(!key)return;if(cfg.active!==key)setActive(key);if(!editable(key))return;const raw=fromBoard(doc,key,[point.x,point.y]),p=snapPoint(raw,key,event);hover=p;scroll.setPointerCapture(event.pointerId);event.preventDefault();
  if(cfg.tool==='select'){const handle=event.target.closest('[data-handle-id]');let e;if(handle)e=doc.views[key].entities.find(e=>e.id===handle.dataset.handleId);else{const scale=boardScreenScale(doc,$('#completion-svg'));e=doc.views[key].entities.map(e=>({e,d:entityDistance(raw,e)})).sort((a,b)=>a.d-b.d).find(v=>v.d<12/scale)?.e;}selected=e?.id||null;gesture=e?{kind:handle?'handle':'move',before:copy(doc),entity:copy(e),point:p,index:handle?Number(handle.dataset.handlePoint):null}:null;refreshInspector();scheduleBoard();return;}
 if(cfg.tool==='freehand'){pending=[p];gesture={kind:'freehand',point:p};}else if(['line','rect','circle','ellipse'].includes(cfg.tool)){const first=!pending.length;if(first)pending=[p];gesture={kind:'two',point:p,first};}else gesture={kind:'click',point:p};scheduleBoard();},{signal:abort.signal});
 scroll.addEventListener('pointermove',event=>{if(gesture?.kind==='pan'){scroll.scrollLeft=gesture.left-(event.clientX-gesture.x);scroll.scrollTop=gesture.top-(event.clientY-gesture.y);return;}const point=boardEvent(event);if(!point)return;const key=gesture?cfg.active:displayedView(point);if(key!==cfg.active){if(hoverFeature){hoverFeature=null;scheduleBoard();}return;}const p=snapPoint(fromBoard(doc,key,[point.x,point.y]),key,event);hover=p;$('#complete-coordinate').textContent=VIEW_NAMES[key]+` · ${VIEW_AXES[key][0].toUpperCase()}=${p[0]}，${VIEW_AXES[key][1].toUpperCase()}=${p[1]}${hoverFeature?' · '+hoverFeature.label:''}`;
 if(gesture?.kind==='move'){const moved=moveEntity(gesture.entity,p[0]-gesture.point[0],p[1]-gesture.point[1]);if(boundsValid(moved,key)){const idx=doc.views[key].entities.findIndex(e=>e.id===selected);doc.views[key].entities[idx]=moved;}}else if(gesture?.kind==='handle'){const moved=copy(gesture.entity);moved.points[gesture.index]=p;if(boundsValid(moved,key)){const idx=doc.views[key].entities.findIndex(e=>e.id===selected);doc.views[key].entities[idx]=moved;}}else if(gesture?.kind==='freehand'&&pending.length<1000&&Math.hypot(p[0]-pending.at(-1)[0],p[1]-pending.at(-1)[1])>.035)pending.push(p);scheduleBoard();},{signal:abort.signal});
 scroll.addEventListener('pointerup',event=>{if(!gesture)return;const g=gesture;gesture=null;if(scroll.hasPointerCapture(event.pointerId))scroll.releasePointerCapture(event.pointerId);if(g.kind==='pan')return;const p=hover||g.point;if(g.kind==='move'||g.kind==='handle'){if(JSON.stringify(g.before)!==JSON.stringify(doc)){checkpoint(g.before);changed();refreshInspector();}return;}if(g.kind==='freehand'){if(pending.length>1)putEntity({type:'freehand',points:pending});else pending=[];}else if(g.kind==='two'){const distance=Math.hypot(p[0]-pending[0][0],p[1]-pending[0][1]);if(!g.first||distance>.04){if(distance>.001){const end=[...p];putEntity({type:cfg.tool,points:[pending[0],p]});if(cfg.tool==='line'&&cfg.chain)pending=[end];}else pending=[];}}
 else if(cfg.tool==='text')putEntity({type:'text',points:[p],text:cfg.label});else if(cfg.tool==='polyline'){if(!pending.length||Math.hypot(p[0]-pending.at(-1)[0],p[1]-pending.at(-1)[1])>.001)pending.push(p);}else if(cfg.tool==='arc'){pending.push(p);if(pending.length===3)putEntity({type:'arc',points:pending});}scheduleBoard();},{signal:abort.signal});
 scroll.addEventListener('pointercancel',()=>{if(gesture?.before)doc=gesture.before;gesture=null;pending=[];scheduleBoard();},{signal:abort.signal});
 scroll.addEventListener('pointerleave',()=>{if(!gesture&&hoverFeature){hoverFeature=null;scheduleBoard();}},{signal:abort.signal});
 $('#complete-features').addEventListener('change',event=>{cfg.features=event.target.checked;hoverFeature=null;scheduleBoard();},{signal:abort.signal});
 scroll.addEventListener('dblclick',event=>{if(cfg.tool==='polyline'){event.preventDefault();finishPolygon(false);}},{signal:abort.signal});
 function record(message){doc.records.push({at:new Date().toISOString(),message});doc.records=doc.records.slice(-50);persist();updateControls();}
 function feedback(html){$('#complete-feedback').innerHTML=html;}
 function invalidateDiagnosis(){
  if(!diagnosis)return;
  diagnosis=null;
  $('#complete-diagnosis-result').hidden=true;
  $('[data-complete-diagnosis-status]').textContent='图纸已变更。可重新检查以更新图上标记。';
 }
 function diagnose(){
  diagnosis=diagnoseKnownViews(doc,cfg.resolution);
  diagnosisIndex=0;
   const {axis,views,bands,endpoints,ready,method,samplingMismatch,stride}=diagnosis;
  const {name,rule}=projectionAxis[axis];
  const descriptions={
   image:'这张题图尚未用于推导。先核对比例，再提取外轮廓或按题图描摹。',
   unclosed:'尚无可用的闭合外轮廓。确认线型为实线、区域为外轮廓，并检查图上圈出的未相接端点。',
   'no-samples':'当前范围和精度下没有采到轮廓。核对轮廓位置、孔洞范围，或提高推导精度。',
  };
   const coord=value=>Number((value*(demo?10:1)).toFixed(5));
  const unit=demo?'mm':'单位';
  const interval=(a,b)=>`${coord(a)} 到 ${coord(b)} ${unit}`;
  const result=$('#complete-diagnosis-result');
  const clipped=views.some(({exceedsFrame})=>exceedsFrame);
   const issues=bands.length||endpoints.length||clipped||samplingMismatch;
   const confirmation=samplingMismatch
    ? '矢量区段一致，但当前网格采到了不同的区段。请提高精度后再采用候选。'
    : method==='vector'?'按轮廓坐标核对后，两图占据相同的轴向区段。'
    : `当前采样下轴向区段一致。小于一格（${coord(stride)} ${unit}）的空隙暂无法确认。`;
  $('[data-complete-diagnosis-status]').textContent=ready
    ? `${rule} · 两图共用${name}。${bands.length?`找到 ${bands.length} 个轮廓${method==='sampled'?'待核对':'冲突'}区段。`:clipped?'有轮廓在画板范围之外。':endpoints.length?'外框边界需核对。':confirmation}`
   : `先补齐或确认${views.filter(view=>view.problem).map(view=>VIEW_NAMES[view.key]).join('与')}的外轮廓。`;
  result.hidden=false;
  const summaries=views.map(({key,range,raster,problem,endpoints:ends,exceedsFrame})=>`<li>
    <strong>${VIEW_NAMES[key]}</strong>
    <span>${problem?(problem==='unclosed'&&!ends.length?'请用矩形、圆或闭合轮廓工具给出外轮廓。':descriptions[problem]):range?`${raster?'当前采样范围约':'轮廓范围'} ${interval(...range)}`:''}${exceedsFrame?'。画板外的部分不参与采样。':''}</span>
    ${(issues||problem)?`<button type="button" data-complete-diagnosis-edit="${key}">编辑${VIEW_NAMES[key]}</button>`:''}
  </li>`).join('');
  const choices=bands.length?bands.map(({from,to,present,missing},index)=>
     [`${method==='sampled'?'约 ':''}${interval(from,to)} · ${VIEW_NAMES[present]}有轮廓 · ${VIEW_NAMES[missing]}无对应`,index]):
    endpoints.map(({ends,side},index)=>[`${side==='start'?'起点':'终点'} · ${VIEW_NAMES[views[0].key]} ${coord(ends[0])} · ${VIEW_NAMES[views[1].key]} ${coord(ends[1])} ${unit}`,index]);
  const legend=bands.length?'橙色实线框标出有轮廓的一幅图，蓝色虚线框对应另一幅图的同段空白。对照尺寸基准和轮廓高度、宽度或长度。'
   : endpoints.length?'橙色实线为本图边界，蓝色虚线为另一幅图的对应位置。误差可能小于一个采样格，可用精确坐标核对。'
   : '';
  result.innerHTML=`<ul class="complete-diagnosis-views">${summaries}</ul>
    ${choices.length?`<div class="complete-diagnosis-choices" role="group" aria-label="选择一个冲突位置">${choices.map(([label,index])=>`<button type="button" data-complete-diagnosis-index="${index}" aria-pressed="${index===0}">${label}</button>`).join('')}</div><p class="complete-diagnosis-legend">${legend}</p>`:''}
    <div class="complete-diagnosis-links">${!ready||issues?'<button type="button" data-complete="show-diagnosis-board">在画板看标记</button>':''}
     ${cfg.resolution<32&&(samplingMismatch||(method==='sampled'&&ready)||views.some(view=>view.problem==='no-samples'))?'<button type="button" data-complete="precise-diagnosis">用精细网格复查</button>':''}
    ${onReview&&choices.length?'<button type="button" data-complete="review-conflict">带这处冲突去对齐实验</button>':''}
    <a href="#course/first-angle">回看三等关系与投影基准</a></div>`;
  scheduleBoard();
 }
 function editDiagnosisView(key){
  const profile=diagnosis?.views.find(view=>view.key===key);
  if(!profile)return;
  cfg.locked=false;
  setActive(key);
  const image=doc.views[key].image;
  const control=image&&(image.useMask||profile.problem==='image')?$('[data-image-prop="u"]'):$('#complete-elements');
  if(control){
   const disclosure=control.closest('details');
   if(disclosure)disclosure.open=true;
   control.focus({preventScroll:true});
   control.scrollIntoView({block:'center',behavior:'smooth'});
  }
 }
 function chooseDiagnosis(index){
  if(!diagnosis||!Number.isInteger(index)||index<0||index>=(diagnosis.bands.length||diagnosis.endpoints.length))return;
  diagnosisIndex=index;
  for(const button of $$('[data-complete-diagnosis-index]'))button.setAttribute('aria-pressed',String(Number(button.dataset.completeDiagnosisIndex)===index));
  scheduleBoard();
 }
 function check(){pending=[];diagnose();const rows=extentCheck(doc),ref=gradeReference(doc);if(ref){missing=ref.missing;feedback(`<div class="feedback ${ref.passed?'':'bad'}"><h3>${ref.passed?'✓ 与参考模型投影一致':'参考模型对照结果'}</h3><p>正确线型覆盖率 ${ref.coverage}% · 含多余部分的线段 ${ref.extra} · 线型错误 ${ref.wrongStyle}。</p><p>未覆盖的参考线段已用浅红色提示。本结果仅比较这道题所附的参考模型。</p></div>`);record('参考模型对照：覆盖率 '+ref.coverage+'%');}
 else{
  const result=checkThreeSilhouettes(doc,cfg.resolution);
  const dimensions=rows.length?rows.map(r=>`<li>${r.ok?'✓':'待核对'} ${r.label}：${VIEW_NAMES[r.a]}与${VIEW_NAMES[r.b]}的对应外框${r.ok?'一致':'相差 '+r.delta.toFixed(3)+' 单位'}</li>`).join(''):'<li>请先提供可读取的绘图轮廓。</li>';
  const conflicts=result.conflicts?.flatMap(({axis,bands})=>bands.map(({from,to,present,missing})=>`<li>${projectionAxis[axis].rule} · ${Number(from.toFixed(5))} 至 ${Number(to.toFixed(5))} 单位 · ${VIEW_NAMES[present]}有轮廓，${VIEW_NAMES[missing]}无对应</li>`)).join('');
  const detail=conflicts?`轮廓坐标发现网格可能漏采的冲突，请按以下区段核对。`
   :result.compatible?'当前网格可构造与采样轮廓对应的实体。细小空隙、内部棱线和虚实线型还需单独检查。'
   :'请检查三幅视图的对齐关系和外形，必要时提高网格精度复查。';
  const heading=result.ready?(result.compatible?'✓ 三幅轮廓通过当前网格检查':conflicts?'三幅轮廓存在坐标冲突':'三幅轮廓的网格回投需核对'):'尺寸对应检查';
  feedback(`<div class="feedback ${result.ready&&!result.compatible?'bad':''}"><h3>${heading}</h3><ul>${dimensions}</ul><p>${result.ready?`${conflicts?'':`网格回投覆盖率 ${result.coverage}%。`}${detail}`:VIEW_NAMES[result.missing]+'尚无可检查的封闭外轮廓。可用矩形、圆、闭合轮廓工具，或先提取题图外轮廓。'}</p>${conflicts?`<ul>${conflicts}</ul>`:''}${doc.reference&&!referenceActive(doc)?'<p>已知题面已修改，因此暂停原参考模型答案对照。</p>':''}</div>`);
  record(heading);
 }scheduleBoard();}
 function renderComparison(focusSide){
  const box=$('#complete-candidate-comparison');
  if(!box||!candidates)return;
  box.innerHTML=renderCandidateComparison(doc,candidates,...comparison,{metric:!!demo});
  if(focusSide)box.querySelector('[data-candidate-compare-side="'+focusSide+'"]')?.focus({preventScroll:true});
 }
 function renderCandidates(layerState){reportCourse();disposeViewer();releaseLayers();const out=$('#complete-candidates');if(!candidates){out.innerHTML='';return;}const list=candidates.candidates;out.innerHTML=`<div class="complete-candidate-heading"><h3>${candidates.ambiguous?'发现多个候选外轮廓':'候选外轮廓'}</h3><p>${list.every(c=>c.compatible)?'各候选均按当前采样精度回投核对了两幅已知轮廓。外轮廓不能确定的内部结构，可继续自由补线。':'已知轮廓在共同坐标上不完全相容，请先核对两图比例或轮廓。'}</p></div><div class="complete-candidate-grid">${list.map((c,i)=>{const [w,h]=viewSize(doc,doc.target),path=maskToEntities(c.mask,[w,h]).map(e=>`<path d="${e.points.map((p,i)=>(i?'L':'M')+p.join(',')).join(' ')}Z" fill="${e.role==='hole'?'#fff':'#c7d8b4'}" stroke="#799468" stroke-width="${Math.max(w,h)/100}"/>`).join(''),transform=doc.target==='front'?`translate(${w},${h}) scale(-1,-1)`:doc.target==='top'?`translate(${w},0) scale(-1,1)`:`translate(0,${h}) scale(1,-1)`;return `<button class="complete-candidate-card ${i===candidateIndex?'active':''}" data-complete-candidate="${i}"><svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><g transform="${transform}">${path}</g></svg><b>${c.name}</b><small>回投覆盖 ${c.coverage}% · ${c.components} 个连通部分</small></button>`;}).join('')}</div><div class="complete-actions-row complete-candidate-actions"><button class="primary" data-complete="adopt-candidate" ${list[candidateIndex]?.compatible?'':'disabled'}>采用此外轮廓，继续补线</button><button class="primary" data-complete="edit-solid" ${list[candidateIndex]?.compatible?'':'disabled'}>编辑此立体 / 割补 ↓</button>${onUseModel&&list[candidateIndex]?.compatible?'<button data-complete="send-candidate">用这个模型继续制图</button>':''}<button data-complete="candidate-3d">重置立体预览</button><button data-complete="hide-candidate">隐藏候选叠加</button></div><div id="complete-candidate-3d" class="complete-candidate-3d" hidden></div><div class="complete-preview-controls"><span>立体观察</span>${[['front','主视'],['top','俯视'],['left','左视'],['iso','立体'],['rotate','自动旋转'],['wire','线框']].map(([k,n])=>`<button data-preview-view="${k}">${n}</button>`).join('')}<small>拖动旋转 · 滚轮缩放；点击“编辑此立体”进行挖除和补体。</small></div><div data-board-layers></div><div id="complete-candidate-comparison"></div>`;
  showCandidate3d();
  layerPanel=mountLayerPanel($('[data-board-layers]'),doc,candidates,candidateIndex,{
    state:layerState,
    onAlternate(replacement,index,next){
      const previous=candidateIndex;
      candidates=replacement;
      candidateIndex=index;
      comparison=[index,index===previous?0:previous];
      renderCandidates(next);
    },
    showModel(){ $('#complete-candidate-3d').scrollIntoView({block:'start'}); }
  });
  renderComparison();
  scheduleBoard();
 }
 function infer(){
  busy=true;
  const id=++requestId,rev=revision;
  updateControls();
  reportCourse();
  const finish=data=>{
   if(disposed||id!==requestId||data.id!==id)return;
   busy=false;updateControls();
   if(rev!==revision)return;
   if(data.error){reportCourse();diagnose();return toast(data.error);}
   candidates=demo?courseCompletionAlternatives(doc,data.result):data.result;
   candidateIndex=0;
   comparison=[0,1];
   renderCandidates();
    if(candidates.candidates.some(candidate=>!candidate.compatible))diagnose();
    const problem=candidates.axisEvidence?.bands.length?'两幅已知轮廓存在坐标冲突。请查看标出的区段，修改轮廓后重新推导。':'当前网格无法同时回投两幅已知轮廓。请核对比例、位置和轮廓，或提高推导精度。';
    feedback(`<div class="callout">${candidates.candidates.every(c=>c.compatible)?(candidates.ambiguous?'这组已知轮廓存在不同的补全可能。':'已生成一个轮廓候选。')+'绿色区域是网格候选预览。采用后仍可修改和补画内部棱线或虚线。':problem+' 当前预览仅供排查。'}</div>`);
  };
  if(worker){
   worker.onmessage=e=>finish(e.data);
   worker.postMessage({id,doc:copy(doc),resolution:cfg.resolution});
  }else setTimeout(()=>{try{finish({id,result:inferCandidates(doc,cfg.resolution)});}catch(e){finish({id,error:e.message});}},0);
 }
 async function loadModel(fromBuilder=false){try{status('正在生成两幅模型视图…');let state;if(fromBuilder){const raw=JSON.parse(localStorage.getItem('view-lab-builder-draft-v1'));if(!raw)throw new Error('还没有定制模型草稿，请先到模型定制工坊创建。');state=validateProject(raw);}else state=newProject($('#complete-model').value);const built=buildProject(state);if(built.empty)throw new Error('定制模型为空，请先添加实体。');const q=modelQuestion({name:fromBuilder?state.name:INITIAL_MODELS.find(m=>m.id===state.initialPreset)?.name||'模型',...built},doc.target);built.geometry.dispose();replaceDoc(q);toast('已载入两幅已知视图，第三幅留空供你补全。');}catch(e){toast(e.message);status('模型载入未完成');}}
 async function uploadImages(files){try{if(files.length>2)throw new Error('一次最多选择两张题图。');const targets=files.length===2?knownViews(doc):[cfg.active];if(targets.some(k=>cfg.locked&&k!==doc.target))throw new Error('请先解锁已知视图，再更换题图。');const images=[];for(let i=0;i<files.length;i++){const f=files[i];if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>8*1024*1024)throw new Error('请选择不超过 8 MB 的 PNG、JPG 或 WebP。');const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(f);}),img=await imageOf(data),[w,h]=viewSize(doc,targets[i]);images.push({data:canvasImage(img),u:0,v:0,w,h,opacity:.45,useMask:false,mask:null});}mutate(()=>images.forEach((im,i)=>doc.views[targets[i]].image=im));setActive(targets[0]);toast('已放置题图。可先裁切、校准长宽高，再描摹或提取外轮廓。');}catch(e){toast(e.message||'题图读取失败。');}}
 async function transformImage(kind){if(!editable())return;const im=doc.views[cfg.active].image;if(!im)return;try{const img=await imageOf(im.data),c=document.createElement('canvas'),ctx=c.getContext('2d');if(kind==='rotate'){c.width=img.height;c.height=img.width;ctx.translate(c.width,0);ctx.rotate(Math.PI/2);ctx.drawImage(img,0,0);}else{const [left,top,right,bottom]=['left','top','right','bottom'].map(k=>Number($('#complete-crop-'+k).value)/100);if(!(left>=0&&top>=0&&right<=1&&bottom<=1&&right>left&&bottom>top))throw new Error('裁切范围应在 0–100% 内，右大于左、下大于上。');c.width=Math.max(1,Math.round((right-left)*img.width));c.height=Math.max(1,Math.round((bottom-top)*img.height));ctx.drawImage(img,left*img.width,top*img.height,(right-left)*img.width,(bottom-top)*img.height,0,0,c.width,c.height);}mutate(()=>{im.data=canvasImage(c);im.mask=null;im.useMask=false;});renderImageControls();toast('题图已更新，可重新提取轮廓。');}catch(e){toast(e.message);}}
 async function extractMask(){if(!editable())return;const im=doc.views[cfg.active].image;if(!im)return;try{const img=await imageOf(im.data),c=document.createElement('canvas');c.width=128;c.height=128;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,128,128);ctx.drawImage(img,0,0,128,128);const result=extractImageMask(ctx.getImageData(0,0,128,128).data,128,128,Number($('#complete-threshold').value),$('#complete-image-mode').value==='solid');if(!result.bits.some(Boolean))throw new Error('未找到闭合外形。可调整阈值、选择实心轮廓模式，或用绘图工具描摹。');mutate(()=>{im.mask={w:result.w,h:result.h,bits:result.bits};im.useMask=true;});renderImageControls();toast('绿色区域为提取的外轮廓，请核对后用于推导。');}catch(e){toast(e.message);}}
 const actions={
  'go-tools':()=>$('.complete-tools').scrollIntoView({behavior:'smooth',block:'start'}),'go-board':()=>$('.complete-main').scrollIntoView({behavior:'smooth',block:'start'}),
  new:()=>{replaceDoc(newCompletion());toast('已新建自由题，可用撤销恢复上一题。');},
  undo:()=>{if(!history.length)return;closeSolid();future.push(copy(doc));doc=history.pop();selected=null;pending=[];cfg.active=knownViews(doc).includes(cfg.active)?cfg.active:doc.target;syncDocFields();changed();refreshInspector();refreshLists();renderImageControls();},
  redo:()=>{if(!future.length)return;closeSolid();history.push(copy(doc));doc=future.pop();selected=null;pending=[];syncDocFields();changed();refreshInspector();refreshLists();renderImageControls();},
  'edit-known':()=>{cfg.locked=false;setActive(knownViews(doc)[0]);},solve:()=>{cfg.locked=true;setActive(doc.target);},'toggle-lock':()=>{cfg.locked=!cfg.locked;if(cfg.locked)setActive(doc.target);else updateControls();scheduleBoard();},
  'finish-line':()=>finishPolygon(false),'close-polygon':()=>finishPolygon(true),cancel:()=>{pending=[];gesture=null;hover=null;scheduleBoard();},
  'apply-points':()=>{if(!editable())return;try{const points=$('#complete-points').value.split(/[;；\n]+/).filter(s=>s.trim()).map(s=>s.trim().split(/[,，\s]+/).map(Number));const e=selectedEntity();if(e){const next=sanitizeEntity({...e,points});if(!boundsValid(next,cfg.active))throw new Error('坐标超出本幅工作范围。');mutate(()=>Object.assign(e,next));refreshInspector();}else putEntity({type:cfg.tool==='polyline'?'polygon':['select','pan'].includes(cfg.tool)?'line':cfg.tool,points});}catch(e){toast(e.message);}},
  'delete-element':()=>{if(!editable()||!selected)return;mutate(()=>doc.views[cfg.active].entities=doc.views[cfg.active].entities.filter(e=>e.id!==selected));selected=null;refreshInspector();},
  'copy-element':()=>{const e=selectedEntity();if(!e)return;let next=moveEntity(e,.25,.25);if(!boundsValid(next,cfg.active))next=moveEntity(e,-.25,-.25);putEntity({...next,id:uid()});},
  'make-contour':()=>{const e=selectedEntity();if(!e||!editable())return;if(e.points.length<3||!['polyline','freehand','polygon'].includes(e.type))return toast('请选择至少包含 3 个顶点的折线或手绘线。');mutate(()=>{e.type='polygon';e.role=cfg.role==='hole'?'hole':'outline';e.style='solid';});refreshInspector();},
  'clear-view':()=>{if(!editable())return;mutate(()=>doc.views[cfg.active].entities=[]);selected=null;pending=[];refreshInspector();},
  'image-one':()=>{if(!editable())return;$('#complete-image-input').multiple=false;$('#complete-image-input').click();},'image-two':()=>{if(cfg.locked)return toast('请先解锁题面再上传两幅已知视图。');$('#complete-image-input').multiple=true;$('#complete-image-input').click();},
  'remove-image':()=>{if(!editable())return;mutate(()=>doc.views[cfg.active].image=null);renderImageControls();},'rotate-image':()=>transformImage('rotate'),'crop-image':()=>transformImage('crop'),'extract-image':extractMask,
  infer,check,diagnose,'show-diagnosis-board':()=>$('.complete-main').scrollIntoView({block:'start',behavior:'smooth'}),
  'review-conflict':()=>{
   if(!diagnosis||!(diagnosis.bands[diagnosisIndex]??diagnosis.endpoints[diagnosisIndex]))return;
   onReview?.({doc:copy(doc),index:diagnosisIndex,editor:{...cfg},selected,
    coords:$('#complete-points').value,undo:[...history],redo:[...future]});
  },
  'precise-diagnosis':()=>{cfg.resolution=32;$('#complete-resolution').value='32';diagnose();$('[data-complete="diagnose"]').focus();},
  'load-model':()=>loadModel(false),'from-builder':()=>loadModel(true),
  answer:()=>{if(!referenceActive(doc))return toast('自由题没有唯一参考答案；可生成候选轮廓。');answerVisible=!answerVisible;$('#complete-answer-button').textContent=answerVisible?'隐藏参考模型答案':'显示参考模型答案';scheduleBoard();},
  'use-answer':()=>{if(!referenceActive(doc))return;mutate(()=>doc.views[doc.target].entities=copy(doc.reference.views[doc.target]));setActive(doc.target);toast('已填入参考模型投影，可继续编辑。');},
  'adopt-candidate':()=>{const c=candidates?.candidates[candidateIndex];if(!c?.compatible)return;const es=maskToEntities(c.mask,viewSize(doc,doc.target),'adopt-'+Date.now());mutate(()=>doc.views[doc.target].entities=es);cfg.locked=true;setActive(doc.target);toast('已采用候选外轮廓，请继续判断并补画内部棱线与虚线。');},
  'hide-candidate':()=>{candidates=null;renderCandidates();},
  'candidate-3d':showCandidate3d,'send-candidate':()=>sendSolid(false),'send-edited-solid':()=>sendSolid(true),'edit-solid':editCandidate,'resume-solid':()=>openSolid(),'close-solid':closeSolid,'back-board':()=>$('.complete-main').scrollIntoView({behavior:'smooth',block:'start'}),'reset-solid':()=>{if(!doc.solid)return;closeSolid();checkpoint();doc.solid.state=copy(doc.solid.original);persist();openSolid();toast('已恢复推导时的候选原型。');},
  save:()=>{try{if(library.length>=20)throw new Error('最多保存 20 道题，可先导出工程备份。');const item={id:uid(),doc:copy(doc)};localStorage.setItem(LIBRARY,JSON.stringify([item,...library]));library.unshift(item);refreshLists();toast('题目、题图和补全内容已保存。');}catch(e){toast(e.message||'本地空间不足，请导出工程。');}},
  load:()=>{const value=$('#complete-library').value;if(value!==''&&library[Number(value)])replaceDoc(copy(library[Number(value)].doc));},
  'save-solution':()=>{const es=doc.views[doc.target].entities;if(!es.length)return toast('请先补画第三幅视图。');if(doc.solutions.length>=30)return toast('本题最多保存 30 个方案。');mutate(()=>doc.solutions.push({name:'方案 '+(doc.solutions.length+1),target:doc.target,entities:copy(es),modelContour:doc.views[doc.target].modelContour?copy(doc.views[doc.target].modelContour):null}));refreshLists();toast('已保存这一版补全方案。');},
  'load-solution':()=>{const value=$('#complete-solutions').value,s=doc.solutions[Number(value)];if(value===''||!s)return;mutate(()=>{doc.target=s.target;doc.views[s.target].entities=copy(s.entities);if(s.modelContour)doc.views[s.target].modelContour=copy(s.modelContour);else delete doc.views[s.target].modelContour;});syncDocFields();setActive(s.target);},
  export:()=>download(doc.title+'.json',JSON.stringify(doc,null,2)),import:()=>$('#complete-project-input').click(),svg:()=>download(doc.title+'.svg',renderCompletionBoard(doc,{...cfg,selected:null,hover:null,preview:null,answer:null,candidateMask:null}),'image/svg+xml')
 };
 function syncDocFields(){$('#complete-title').value=doc.title;$('#complete-target').value=doc.target;for(const k of ['x','y','z'])$('#complete-size-'+k).value=doc.size[k];}
 listen('click',event=>{const b=event.target.closest('button');if(!b||b.disabled)return;if(b.dataset.previewView){const k=b.dataset.previewView;if(k==='rotate'&&viewer)viewer.auto=!viewer.auto;else if(k==='wire'&&viewer)viewer.wire(!viewer.mesh.material.wireframe);else if(viewer){viewer.auto=false;viewer.view(k);}}else if(b.dataset.completeTool){cfg.tool=b.dataset.completeTool;pending=[];hover=null;updateControls();scheduleBoard();}else if(b.dataset.completeCandidate!==undefined){candidateIndex=Number(b.dataset.completeCandidate);renderCandidates(layerPanel?.read());}
  else if(b.dataset.completeDiagnosisEdit)editDiagnosisView(b.dataset.completeDiagnosisEdit);
  else if(b.dataset.completeDiagnosisIndex!==undefined)chooseDiagnosis(Number(b.dataset.completeDiagnosisIndex));
  else if(b.dataset.complete)actions[b.dataset.complete]?.();});
 listen('change',event=>{const t=event.target;
  const side=t.dataset.candidateCompareSide;
  if(side==='a'||side==='b'){
   comparison[side==='a'?0:1]=Number(t.value);renderComparison(side);return;
  }
  if(t.id==='complete-target'){mutate(()=>doc.target=t.value);cfg.active=knownViews(doc)[0];cfg.locked=false;selected=null;pending=[];updateControls();refreshInspector();renderImageControls();}else if(t.dataset.completeSize){const n=Number(t.value);if(!Number.isFinite(n)||n<.5||n>30){t.value=doc.size[t.dataset.completeSize];return toast('工作尺寸请输入 0.5–30。');}mutate(()=>{doc.size[t.dataset.completeSize]=n;doc.reference=null;});}else if(t.id==='complete-active')setActive(t.value);else if(t.id==='complete-style'||t.id==='complete-role'){cfg[t.id==='complete-style'?'style':'role']=t.value;const e=selectedEntity();if(e&&editable())mutate(()=>e[t.id==='complete-style'?'style':'role']=t.value);scheduleBoard();}else if(t.id==='complete-snap')cfg.snap=Number(t.value);else if(t.id==='complete-elements'){selected=t.value||null;refreshInspector();scheduleBoard();}else if(t.id==='complete-zoom'){cfg.zoom=Number(t.value);scheduleBoard();}else if(t.id==='complete-resolution'){cfg.resolution=Number(t.value);if(diagnosis)diagnose();}else if(['complete-grid','complete-guides','complete-fill','complete-magnet','complete-chain','complete-clockwise'].includes(t.id)){cfg[t.id.slice(9)]=t.checked;scheduleBoard();}else if(t.dataset.imageProp){if(!editable())return renderImageControls();const im=doc.views[cfg.active].image,n=Number(t.value),prop=t.dataset.imageProp;if(!Number.isFinite(n)||(['w','h'].includes(prop)&&(n<.01||n>60))||(['u','v'].includes(prop)&&Math.abs(n)>30))return toast('图像宽高为 0.01–60，位置为 −30–30。');if(prop==='opacity'&&gesture?.kind==='opacity'){checkpoint(gesture.before);gesture=null;im.opacity=n;changed();}else mutate(()=>im[prop]=n);scheduleBoard();}else if(t.id==='complete-use-mask'){if(!editable())return;mutate(()=>doc.views[cfg.active].image.useMask=t.checked);}else if(t.id==='complete-image-input'){if(t.files.length)uploadImages([...t.files]);t.value='';}else if(t.id==='complete-project-input'&&t.files[0]){const f=t.files[0];(async()=>{try{if(f.size>12*1024*1024)throw new Error('工程文件应小于 12 MB。');replaceDoc(validateCompletion(JSON.parse(await f.text())));toast('两视图工程已导入，题图与方案可以继续编辑。');}catch(e){toast(e.message);}t.value='';})();}});
 listen('input',event=>{const t=event.target;if(t.id==='complete-title'){doc.title=t.value||'我的两视图题目';persist();}else if(t.id==='complete-label')cfg.label=t.value;else if(t.dataset.imageProp==='opacity'){const im=doc.views[cfg.active].image;if(im&&!(cfg.locked&&cfg.active!==doc.target)){if(!gesture)gesture={kind:'opacity',before:copy(doc)};im.opacity=Number(t.value);scheduleBoard();}}});
 const keyboard=event=>{if(disposed||event.target.closest('input,textarea,select,[contenteditable],#complete-solid-section,.drawing-focus-top,.completion-sheet,.layer-explorer'))return;const k=event.key.toLowerCase();if((event.ctrlKey||event.metaKey)&&k==='z'){event.preventDefault();actions[event.shiftKey?'redo':'undo']();}else if((event.ctrlKey||event.metaKey)&&k==='y'){event.preventDefault();actions.redo();}else if(event.key==='Escape'&&!boardFocus.isOpen())actions.cancel();else if(event.key==='Enter'&&cfg.tool==='polyline')finishPolygon(false);else if(event.key==='Delete'||event.key==='Backspace'){if(selected){event.preventDefault();actions['delete-element']();}}else if(!event.ctrlKey&&!event.metaKey){const tool={v:'select',l:'line',r:'rect',c:'circle',e:'ellipse',p:'polyline',h:'pan'}[k];if(tool){cfg.tool=tool;pending=[];updateControls();scheduleBoard();}}};document.addEventListener('keydown',keyboard,{signal:abort.signal});
 try{worker=new Worker(new URL('./completion-worker.js?v=20261130-learning-v22',import.meta.url),{type:'module'});worker.onerror=()=>{worker?.terminate();worker=null;busy=false;updateControls();reportCourse();toast('可继续绘图；请再次点击推导以使用本地计算。');};}catch{}
 updateControls();refreshInspector();refreshLists();renderImageControls();
 if(resume){
  if(typeof resume.coords==='string')$('#complete-points').value=resume.coords.slice(0,15000);
  diagnose();
  chooseDiagnosis(resume.index);
  requestAnimationFrame(()=>{
   if(disposed)return;
   const selectedBand=$('[data-complete-diagnosis-index][aria-pressed="true"]');
   selectedBand?.focus({preventScroll:true});
   $('.complete-diagnosis').scrollIntoView({block:'center'});
  });
 }
 renderBoard();reportCourse();
 return ()=>{
  disposed=true;abort.abort();releaseLayers();boardFocus.dispose();
  clearTimeout(saveTimer);cancelAnimationFrame(paintFrame);
  if(demo)onCourseSnapshot?.(copy(doc));
  else try{flushWorkspaceDraft();}catch{}
  worker?.terminate();closeSolid();disposeViewer();
 };
}
