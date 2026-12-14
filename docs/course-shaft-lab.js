import {observationAddress} from './course-links.js?v=20261201-learning-v28';
import {defaultShaftState,radialSketch,shaftDimensions,shaftProfiles} from './course-shaft-core.js';
import {sampleSketch} from './workshop-modeling-core.js?v=20261202-v29';

const blue='#2853a0', green='#247263', amber='#a75128', ink='#253a56', axis='#64758a';
const frame=(name,contents)=>`<figure><figcaption>${name}</figcaption><svg viewBox="0 0 440 270" role="img" aria-label="${name}">${contents}</svg></figure>`;
const txt=(x,y,value,fill=ink)=>`<text x="${x}" y="${y}" fill="${fill}" font-size="14">${value}</text>`;
const poly=(points,stroke,fill)=>`<polygon points="${points.map(pair=>pair.join(',')).join(' ')}" stroke="${stroke}" stroke-width="2" fill="${fill}"/>`;
const stroke=(x1,y1,x2,y2,color=axis,dash='5 4')=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="1.25" stroke-dasharray="${dash}"/>`;
const ring=(x,y,r,color=blue,fill='none',dash='')=>`<circle cx="${x}" cy="${y}" r="${r}" stroke="${color}" stroke-width="1.7" fill="${fill}" stroke-dasharray="${dash}"/>`;

function axialSVG(profile,fit){
  const z0=75,z=p=>z0+p*5.2, y=p=>132-p*3.5;
  const shaftOutline=sampleSketch(radialSketch(profile.shaft));
  const profileNodes=shaftOutline.map(([r,h])=>[z(h),y(r)]);
  const mirror=shaftOutline.map(([r,h])=>[z(h),y(-r)]).reverse();
  const shaft=poly([...profileNodes,...mirror],blue,'#e2edff');
  const shoulder=shaftDimensions.shoulder;
  const bushingStart=profile.bushing.map(([r,h])=>[z(h+shoulder),y(r)]);
  const bushingEnd=profile.bushing.map(([r,h])=>[z(h+shoulder),y(-r)]);
  const sleeve=fit?poly(bushingStart,green,'#cae6dc')+poly(bushingEnd,green,'#cae6dc'):'';
  const marker=z(22);
  const fitNote=fit?txt(72,242,profile.canSeat?'肩面处，轴套入口可以避开圆角':'肩面处，轴套入口与轴肩圆角干涉',profile.canSeat?green:amber):'';
  return shaft+sleeve+stroke(51,132,369,132)+stroke(marker,48,marker,209,amber)
    +txt(72,33,fit?'A–A 轴向安装示意':'主视图 · 轴向轮廓')
    +txt(marker+5,58,'肩面 22 mm',amber)
    +stroke(z(0),201,z(50),201,blue,'0')+txt(155,225,'总长 50 mm',blue)+fitNote;
}

function endSVG(profile){
  const tip=profile.tipDiameter/2;
  const scale=4.2, cy=131;
  return ring(150,cy,15*scale,blue,'#eff5ff')+ring(150,cy,10*scale,blue)
    +(tip<10?ring(150,cy,tip*scale,amber):'')+stroke(69,cy,231,cy)
    +stroke(150,51,150,211)+txt(230,90,'凸缘 Ø30')
    +txt(230,121,'配合轴段 Ø20')+txt(230,152,`端面 Ø${profile.tipDiameter}`,amber)
    +txt(230,182,'沿轴线观察');
}

export function mountCourseShaftLab(root,mode,{state,onChange,chapterId,returnAddress}={}){
  const current={...defaultShaftState,...state};
  const fields=[
    ['chamfer','轴端 45° 倒角 C',4],['fillet','轴肩过渡圆角 R',3],
    ['groove','退刀槽宽度',4],['boreChamfer','轴套入口 45° 倒角 C',4],
  ];
  root.innerHTML=`<div class="cdl"><h3>在同一根阶梯轴上观察三处工艺结构</h3>
    <p class="cdl-intro">轴长 50 mm，轴肩离端面 22 mm，配合轴段 Ø20。改变工艺结构后，比较图线和尺寸，再看轴套能否贴住肩面。</p>
    <nav class="cdl-stages" aria-label="阶梯轴观察方式">
      <button type="button" data-shaft-mode="views">查外形和尺寸</button>
      <button type="button" data-shaft-mode="fit">查轴套安装</button>
    </nav>
    <div class="cdl-controls">${fields.map(([id,label,max])=>`<label class="cdl-slider"><span>${label}<output></output></span>
      <input type="range" name="${id}" min="0" max="${max}" step="1" value="${current[id]}"></label>`).join('')}
      <button type="button" data-shaft-reset>恢复例题</button>
    </div>
    <div class="course-lab-grid" data-shaft-figures></div>
    <div data-shaft-readout></div>
    <a class="course-observe-link" data-shaft-workbench>带当前几何去制图与装配</a>
  </div>`;
  const panel=root.querySelector('.cdl');
  const by=name=>root.querySelector('[data-shaft-'+name+']');
  function draw(){
    const fit=current.mode==='fit';
    const profile=shaftProfiles(current);
    for(const input of panel.querySelectorAll('input')){
      input.value=current[input.name];
      input.parentElement.querySelector('output').value=current[input.name]+' mm';
    }
    for(const button of panel.querySelectorAll('[data-shaft-mode]'))button.setAttribute('aria-pressed',String(button.dataset.shaftMode===current.mode));
    by('figures').innerHTML=frame(fit?'轴和轴套的 A–A 剖面':'轴向主视图',axialSVG(profile,fit))+frame('轴端俯视图',endSVG(profile));
    by('readout').innerHTML=`<p class="course-lab-caption" role="status">
      端面 Ø${profile.tipDiameter} mm · 轴肩圆角 R${current.fillet} mm · ${current.groove?`退刀槽宽 ${current.groove} mm、深 1.2 mm`:'无退刀槽'}。
      配合段与轴套的公称直径差为 0.2 mm。${fit?`${profile.canSeat?'入口有足够避让，可按此教学几何贴合。':'入口与圆角有干涉，轴套不能贴合肩面。'}肩面处径向余量 ${profile.residual} mm。`:''}</p>
      <ol>
        <li>倒角把轴端尖边改成斜面，帮助轴套导入。轴端圆变小，配合轴段仍为 Ø20。</li>
        <li>轴肩圆角让直径变化处平缓过渡。在轴向图中找短弧，并核对轴套入口是否留有避让。</li>
        <li>退刀槽供刀具结束加工或让位。本例固定槽深，改变宽度后在主视图中核对两条槽边。</li>
      </ol>`;
    by('workbench').href='#'+observationAddress(chapterId,{stage:'workshop',shaft:current,returnAddress});
  }
  function changed(){draw();onChange?.({...current});}
  panel.addEventListener('input',event=>{
    const {name,valueAsNumber}=event.target;
    if(fields.some(([id])=>id===name)&&Number.isInteger(valueAsNumber)){
      current[name]=valueAsNumber;
      changed();
    }
  });
  panel.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button)return;
    if(button.dataset.shaftMode)current.mode=button.dataset.shaftMode;
    else if(button.hasAttribute('data-shaft-reset'))Object.assign(current,defaultShaftState);
    else return;
    changed();
  });
  draw();
}
