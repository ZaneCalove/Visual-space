import {projectionSVG} from './engine.js?v=20261130-learning-v21-r2';
import {meshDiagnosticFindings,meshDiagnosticSummary} from './mesh-diagnostics.js';

const rendered=new WeakMap();

export function showMeshDiagnostics(container,model){
  if(!container||rendered.get(container)===model)return;
  rendered.set(container,model);
  const report=model?.meshDiagnostics;
  const findings=meshDiagnosticFindings(report);
  container.hidden=!findings.length;
  if(!findings.length){container.replaceChildren();return;}
  const source=report.stage==='source';
  container.innerHTML=`<details class="mesh-review" data-mesh-review>
    <summary>${source?'原网格需复核':'网格需复核'} · ${meshDiagnosticSummary(report)}</summary>
    <p>${source?'标记对应原网格的检出位置。核对割补后几何以及剖面、填充和尺寸。':'橙色标记显示网格问题。剖切填充和割补结果需要复核，投影可以继续查看。'}</p>
    <label>问题类型<select data-mesh-review-kind>${findings.map(({kind,label,count})=>`<option value="${kind}">${label} · ${count} 处</option>`).join('')}</select></label>
    <div data-mesh-review-overlay></div><p data-mesh-review-description role="status"></p>
  </details>`;
  const details=container.querySelector('details');
  const select=container.querySelector('select');
  const overlay=container.querySelector('[data-mesh-review-overlay]');
  function draw(){
    const locations=report.locations[select.value];
    try{overlay.innerHTML=projectionSVG(model,{guides:false,hidden:true,diagnosticLocations:locations});}
    catch{overlay.replaceChildren();}
    const total=report.counts[select.value];
    container.querySelector('[data-mesh-review-description]').textContent=locations.length
      ? `已定位 ${locations.length} / ${total} 处。` : '当前记录没有可定位的坐标。';
  }
  details.addEventListener('toggle',()=>{if(details.open&&!overlay.firstChild)draw();});
  select.addEventListener('change',draw);
}

export function focusMeshDiagnostics(container){
  const details=container?.querySelector('details');
  if(!details)return;
  details.open=true;
  details.scrollIntoView({block:'center'});
  details.querySelector('summary')?.focus({preventScroll:true});
}
