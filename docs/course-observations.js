import {foundationObservations} from './course-observations-foundations.js?v=20261201-learning-v28';
import {geometryObservations} from './course-observations-geometry.js';
import {drawingObservations} from './course-observations-drawings.js';
import {additionalObservations} from './course-observations-additional.js?v=20261201-learning-v28';

const observations={...foundationObservations,...geometryObservations,...drawingObservations};
export const lessonObservations = Object.freeze(observations);
export {additionalObservations};
const progressKey='view-lab-course-observation-steps-v1';
const remembered=new Map();
const escape=value=>String(value).replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));

function readSteps(){
  try {
    const data=JSON.parse(localStorage.getItem(progressKey));
    return data&&typeof data==='object'&&!Array.isArray(data)?data:{};
  } catch { return {}; }
}
function stepFor(key,total){
  const stage=readSteps()[key]??remembered.get(key);
  return Number.isInteger(stage)&&stage>=0&&stage<total?stage:0;
}
function saveStep(key,stage){
  remembered.set(key,stage);
  try { localStorage.setItem(progressKey,JSON.stringify({...readSteps(),[key]:stage})); } catch {}
}

function stageMarkup(key,example,index){
  const stage=example.stages[index];
  const namespace=key+'-'+index+'-';
  const body=stage.svg?.replace(/\bid=(["'])([\w.:-]+)\1/g,(_,quote,id)=>`id="${namespace}${id}"`)
    .replace(/url\(#([\w.:-]+)\)/g,(_,id)=>`url(#${namespace}${id})`)
    .replace(/\bhref=(["'])#([\w.:-]+)\1/g,(_,quote,id)=>`href="#${namespace}${id}"`);
  return `${body?`<svg class="course-case-figure" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 280" role="img" aria-label="${escape(stage.label)}"><title>${escape(example.title)} · ${escape(stage.label)}</title>${body}</svg>`:''}
    <p class="course-case-caption" aria-live="polite" aria-atomic="true">${escape(stage.observation)}</p>`;
}

export function currentCourseCaseStep(key,total){return stepFor(key,total);}

export function observationMarkup(entry,{key,open=false,labLink='',workbenchLink='',initialStep}={}){
  if(!entry) return '';
  const {example}=entry;
  const step=Number.isInteger(initialStep)&&example.stages[initialStep]?initialStep:stepFor(key,example.stages.length);
  return `<details class="course-expanded-point"${open?' open':''}>
    <summary>详细讲解与观察案例</summary>
    <div class="course-expanded-content">
      <dl class="course-reading-notes">
        <div><dt>为什么</dt><dd>${escape(entry.why)}</dd></div>
        <div><dt>怎样判断与作图</dt><dd>${escape(entry.method)}</dd></div>
        <div><dt>容易混淆的地方</dt><dd>${escape(entry.check)}</dd></div>
      </dl>
      <section class="course-observation-case" data-course-case="${escape(key)}" aria-labelledby="${escape(key)}-case-title">
        <header><h5 id="${escape(key)}-case-title">${escape(example.title)}</h5><p>${escape(example.setup)}</p></header>
        <div class="course-case-stage-buttons" role="group" aria-label="${escape(example.title)}观察步骤">${example.stages.map((stage,index)=>`<button type="button" data-course-case-step="${index}" aria-pressed="${index===step}" aria-controls="${escape(key)}-case-reading">${escape(stage.label)}</button>`).join('')}</div>
        <div class="course-case-reading" id="${escape(key)}-case-reading" data-course-case-reading>${stageMarkup(key,example,step)}</div>
        ${labLink||workbenchLink?`<div class="course-case-links">${labLink}${workbenchLink}</div>`:''}
      </section>
    </div>
  </details>`;
}

export function attachCourseObservationCases(page,entries,onStep){
  for(const panel of page.querySelectorAll('[data-course-case]')){
    const key=panel.dataset.courseCase;
    const example=entries.get(key)?.example;
    if(!example)continue;
    const controls=[...panel.querySelectorAll('[data-course-case-step]')];
    const host=panel.querySelector('[data-course-case-reading]');
    function choose(index){
      if(!example.stages[index])return;
      saveStep(key,index);
      controls.forEach((control,position)=>control.setAttribute('aria-pressed',String(position===index)));
      const caption=host.querySelector('.course-case-caption');
      const contents=document.createElement('template');
      contents.innerHTML=stageMarkup(key,example,index).trim();
      host.querySelector('.course-case-figure')?.remove();
      const svg=contents.content.querySelector('.course-case-figure');
      if(svg)host.prepend(svg);
      caption.textContent=example.stages[index].observation;
      onStep?.(panel,key,index);
    }
    panel.addEventListener('click',event=>{
      const button=event.target.closest('[data-course-case-step]');
      if(button)choose(Number(button.dataset.courseCaseStep));
    });
    panel.addEventListener('keydown',event=>{
      const index=controls.indexOf(event.target);
      if(index<0||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
      event.preventDefault();
      const next=event.key==='Home'?0:event.key==='End'?controls.length-1:(index+(event.key==='ArrowRight'?1:-1)+controls.length)%controls.length;
      controls[next].focus();
      choose(next);
    });
  }
}
