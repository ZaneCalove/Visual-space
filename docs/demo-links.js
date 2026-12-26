import {controlExamples,measurementPlanes,measurementAxes} from './line-measure.js';
import {foldPose} from './plane-fold.js';

// These links only describe the two public teaching solids. No import paths,
// file names, private projects or lab objects are parameters of these routes.
const ids=['slope','diagonal','vertical','horizontal'];
const limits=[8,12,7.5];
const knownView=id=>measurementPlanes.find(plane=>plane.id===id);
const writePoint=p=>measurementAxes.map(k=>p[k]).join(',');
const writePair=pair=>pair.map(writePoint).join('_');
const examples=controlExamples.map(({a,b})=>writePair([a,b]));
function readPoint(encoded){
  const fields=encoded.split(',');
  if(fields.length!==3)return null;
  const values=fields.map(Number);
  if(!values.every((n,i)=>Number.isFinite(n)&&n>=0&&n<=limits[i]&&String(n)===fields[i]))return null;
  return Object.fromEntries(measurementAxes.map((key,i)=>[key,values[i]]));
}
export function measureAddress(pair,plane,step,selected=1,auxiliary=false){
  const coords=writePair(pair),preset=examples.indexOf(coords);
  if(preset===0&&plane==='top'&&step===3&&selected===1&&!auxiliary)return 'measure';
  return `measure/${ids[preset]??coords}/${plane}/${step}${selected===0?'/a':''}${auxiliary?'/aux':''}`;
}
export function unfoldAddress({progress,y,azimuth,elevation,tracking,hidden,showBody}){
  const flags=Number(tracking)+2*Number(hidden)+4*Number(showBody);
  const pose=[Math.round(azimuth),Math.round(elevation),flags].join(',');
  const position=Math.round(progress);
  if(pose==='34,27,7'&&position===0&&y===2)return 'unfold';
  return `unfold/${position}/${y}${pose==='34,27,7'?'':'/'+pose}`;
}
export function readDemoAddress(address){
  if(typeof address!=='string'||address.length>200)return null;
  if(address.startsWith('measure/')){
    const fields=address.split('/');
    const auxiliary=fields.at(-1)==='aux';
    if(auxiliary)fields.pop();
    if(fields.length<4||fields.length>5)return null;
    const [,input,plane,n,next]=fields;
    const preset=ids.indexOf(input);
    const pair=(examples[preset]??input).split('_').map(readPoint);
    const step=Number(n),selected=next==='a'?0:1;
    if(!knownView(plane)||pair.length!==2||!pair.every(Boolean)||![1,2,3].includes(step))return null;
    if(auxiliary&&writePoint(pair[0])===writePoint(pair[1]))return null;
    if(measureAddress(pair,plane,step,selected,auxiliary)!==address)return null;
    return {address,kind:'measure',pair,plane,step,selected,auxiliary,
      title:`实长与倾角 · ${controlExamples[preset]?.name??'自选两点'}`,
      description:`${knownView(plane).name} · 第 ${step} 步${['量投影','补差值','求实长'][step-1]}。A（${writePoint(pair[0])}），B（${writePoint(pair[1])}）。`};
  }
  if(address.startsWith('unfold/')){
    const [,n,coord,pose='34,27,7']=address.split('/');
    const progress=Number(n),y=Number(coord),[azimuth,elevation,flags]=pose.split(',').map(Number);
    if(![progress,y*4,azimuth,elevation,flags].every(Number.isInteger)||
      progress<0||progress>220||y<1||y>3||azimuth<8||azimuth>75||elevation<8||elevation>68||flags<0||flags>7)return null;
    const state={progress,y,azimuth,elevation,tracking:Boolean(flags&1),hidden:Boolean(flags&2),showBody:Boolean(flags&4)};
    if(unfoldAddress(state)!==address)return null;
    const {h,w,phase}=foldPose(progress);
    return {address,kind:'unfold',...state,
      title:`三面投影展开 · ${['空间三面','放下 H 面','打开 W 面','正对图纸'][phase]}`,
      description:`H 面转过 ${h}°，W 面转过 ${w}°。槽底点 Y = ${y} 格。`};
  }
  return null;
}

export const shareButton='<button type="button" data-demo-share aria-expanded="false" aria-controls="demo-link-panel">分享这一步</button>';
export const sharePanel=`<section id="demo-link-panel" class="demo-share" aria-label="公开示例的步骤链接" hidden>
  <p>同学打开链接，就能从这一步继续。链接只包含站内示例的设置。</p>
  <input type="text" readonly aria-label="当前示例链接"><button type="button" data-demo-copy>复制链接</button>
  <span role="status"></span>
</section>`;
export function mountDemoLink(host,signal,pause){
  const button=host.querySelector('[data-demo-share]');
  if(!button)return ()=>{};
  const panel=host.querySelector('#demo-link-panel');
  const input=panel.querySelector('input'),status=panel.querySelector('[role="status"]');
  const update=()=>{
    if(panel.hidden)return;
    if(input.value!==location.href){input.value=location.href;status.textContent='';}
  };
  button.addEventListener('click',()=>{
    panel.hidden=!panel.hidden;
    button.setAttribute('aria-expanded',String(!panel.hidden));
    if(!panel.hidden){pause();update();}
  },{signal});
  input.addEventListener('focus',()=>input.select(),{signal});
  panel.querySelector('[data-demo-copy]').addEventListener('click',async()=>{
    pause();update();
    const link=input.value;
    try{
      await navigator.clipboard.writeText(link);
      if(input.value===link)status.textContent='已复制当前步骤的链接。';
    }catch{
      input.focus();input.select();
      status.textContent='链接已选中，可手动复制。';
    }
  },{signal});
  return update;
}
