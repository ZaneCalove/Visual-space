import {createImportedMesh,measureMeshImport,modelAxes,modelUnits,mapMeshIssueLocations,disposeMeshImport} from './model-import.js?v=20261202-v29';

const escape=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const format=value=>Number(value.toPrecision(7)).toString();
const directionOptions=list=>list.map(value=>`<option value="${value}">${value}</option>`).join('');

const issueTypes={
  boundary:['网格自由边','逐一查看没有邻接面的边。在原建模软件中检查网格是否应当补面或缝合。'],
  nonmanifold:['三面或更多面共边','检查这条边附近是否有重合的面或内部多余的面。'],
  inconsistent:['三角面方向不一致','在原建模软件中统一共边两侧面的朝向，再重新导出。'],
  degenerate:['退化三角面','图上圆标记指出退化三角面的中心附近。清理近零面积面后重新导出。'],
};

export function mountModelImportSetup(root,source,{preview,diagnosticPreview,onAccept}) {
  const {triangleCount,boundary,nonmanifold,inconsistent,degenerate}=source.mesh;
  const concerns=[
    boundary&&`检测到 ${boundary} 条网格自由边，部分边界可能未闭合。`,
    nonmanifold&&`有 ${nonmanifold} 条边连接了两个以上的面。`,
    inconsistent&&`有 ${inconsistent} 条共用边两侧的面方向不一致。`,
    degenerate&&`有 ${degenerate} 个退化三角面。`,
  ].filter(Boolean);
  const original=source.comparison;
  const issueChoices=Object.entries(issueTypes).filter(([kind])=>source.mesh[kind]>0);
  root.innerHTML=`<h2 class="modal-title">核对模型的方向和尺寸</h2>
    <p class="modal-copy">${escape(source.name)} · ${triangleCount} 个三角面</p>
    <form class="model-import-form">
      <div class="model-import-inputs">
        <label>原文件的长度单位<select name="unit">${[['mm','毫米 (mm)'],['cm','厘米 (cm)'],['m','米 (m)'],['in','英寸 (in)']].map(([id,name])=>`<option value="${id}">${name}</option>`).join('')}</select></label>
        <label>原文件的向上方向<select name="up">${directionOptions(modelAxes)}</select></label>
        <label>从哪个方向看主视<select name="front"></select></label>
      </div>
      <p class="model-import-hint">OBJ 和 STL 的坐标单位由你指定。若已知零件的实际长度，请在下方对照。</p>
      <div class="model-import-preview">
        <div data-model-import-preview aria-label="方向确认预览"></div>
        <dl aria-label="模型尺寸预览" data-model-import-size></dl>
      </div>
      ${original?`<section class="mesh-comparison"><h3>简化前后</h3><p>${original.mesh.triangleCount} 个三角面减为 ${triangleCount} 个。只重组三角面共面的区域，原有开口、外包尺寸及区域边界通过核对。</p><div data-mesh-comparison></div></section>`:''}
      <p class="model-import-diagnostic" data-warning="${Boolean(concerns.length)}">${concerns.length?`${concerns.join('')} 可以进行投影观察。剖切前宜在原软件修复网格。`:'按当前检测精度，三角网格的边都成对闭合。'}</p>
      ${issueChoices.length&&diagnosticPreview?`<details class="model-import-issues" open><summary>在图上定位网格问题</summary>
        <label>定位类型<select name="issue">${issueChoices.map(([id,[name]])=>`<option value="${id}">${name} · ${source.mesh[id]} 处</option>`).join('')}</select></label>
        <label>定位范围<select name="location"><option value="all">查看本类位置</option></select></label>
        <div data-model-import-issues></div><p data-model-import-issue-text role="status"></p></details>`:''}
      <p data-model-import-error role="alert" hidden></p>
      <div class="toolbar model-import-buttons"><button type="submit" class="primary" value="lab">导入到实验室</button><button type="submit" value="workshop">导入并制图</button><button type="button" data-action="upload">重新选文件</button></div>
    </form>`;
  const form=root.querySelector('form');
  const {unit,up,front,issue,location}=Object.fromEntries([...form.querySelectorAll('select')].map(control=>[control.name,control]));
  const error=root.querySelector('[data-model-import-error]');
  const previewHost=root.querySelector('[data-model-import-preview]');
  const sizes=root.querySelector('[data-model-import-size]');
  const buttons=[...form.querySelectorAll('[type=submit]')];
  const config=()=>({unit:unit.value,up:up.value,front:front.value});
  const issuePreview=root.querySelector('[data-model-import-issues]');
  function syncLocations(){
    if(!location)return;
    const count=source.mesh.locations[issue.value].length;
    location.innerHTML='<option value="all">查看本类位置</option>'+Array.from({length:count},(_,i)=>`<option value="${i}">第 ${i+1} 处</option>`).join('');
  }
  function syncFront() {
    const previous=front.value || '+Y';
    const offered=modelAxes.filter(value=>value[1]!==up.value[1]);
    front.innerHTML=directionOptions(offered);
    front.value=offered.includes(previous)?previous:offered[0];
  }
  function showComparison(changeOrientation){
    const host=root.querySelector('[data-mesh-comparison]');
    if(!host||!changeOrientation&&host.firstChild)return;
    if(original.mesh.triangleCount>4000){host.textContent='原网格较密。这里对比面数和边界检测结果，并显示简化后的方向预览。';return;}
    const before=createImportedMesh({name:source.name,geometry:original.original},config());
    const after=createImportedMesh(source,config());
    try{host.innerHTML=`<figure>${preview(before)}<figcaption>原始轮廓</figcaption></figure><figure>${preview(after)}<figcaption>简化后轮廓</figcaption></figure>`;}
    finally{before.geometry.dispose();after.geometry.dispose();}
  }
  function render(changeOrientation,changeIssue=false) {
    const d=measureMeshImport(source.geometry,config()), multiplier=modelUnits[unit.value];
    sizes.innerHTML=[['长 X',d.l],['宽 Y',d.w],['高 Z',d.h]].map(([name,value])=>`<div><dt>${name}</dt><dd>${format(value*multiplier)} mm</dd></div>`).join('');
    try {
      if(source.previewOnly&&changeOrientation&&triangleCount<=4000){
        const before=createImportedMesh({name:source.name,geometry:source.geometry},config());
        try{previewHost.innerHTML=preview(before);}finally{before.geometry.dispose();}
      }
      const model=createImportedMesh(source,config());
      try {
        if(changeOrientation||!previewHost.firstChild)previewHost.innerHTML=preview(model);
        if(issuePreview&&(changeOrientation||changeIssue||!issuePreview.firstChild)){
          const locations=mapMeshIssueLocations(source,issue.value,config());
          const selected=location.value==='all'?locations:[locations[Number(location.value)]];
          issuePreview.innerHTML=diagnosticPreview(model,selected.filter(Boolean));
          const total=source.mesh[issue.value];
          const countNote=locations.length<total?`当前可定位前 ${locations.length} 处。`:'';
          root.querySelector('[data-model-import-issue-text]').textContent=
            `${total} 处${issueTypes[issue.value][0]}。橙色线或圆表示投影位置。${countNote}${issueTypes[issue.value][1]}`;
        }
      }
      finally { model.geometry.dispose(); }
      showComparison(changeOrientation);
      error.hidden=true;
      buttons.forEach(button=>button.disabled=false);
    } catch (failure) {
      error.textContent=failure.message;
      error.hidden=false;
      buttons.forEach(button=>button.disabled=true);
    }
  }
  form.addEventListener('change',event=>{
    if(event.target===up)syncFront();
    if(event.target===issue)syncLocations();
    render(event.target===up||event.target===front,event.target===issue||event.target===location);
  });
  form.addEventListener('submit',event=>{
    event.preventDefault();
    try {onAccept(createImportedMesh(source,config()),event.submitter?.value??'lab');}
    catch(failure){error.textContent=failure.message;error.hidden=false;}
  });
  up.value='+Z';
  syncFront();
  syncLocations();
  render(true);
  return ()=>disposeMeshImport(source);
}
