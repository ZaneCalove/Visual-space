const loadChapter={
  ch1:()=>import('./finals-visual-foundations.js?v=20261208-v32').then(module=>module.finalsFoundationVisuals),
  ch2:()=>import('./finals-visual-foundations.js?v=20261208-v32').then(module=>module.finalsFoundationVisuals),
  ch3:()=>import('./finals-visual-solids.js?v=20261208-v32').then(module=>module.finalsSolidVisuals),
  ch4:()=>import('./finals-visual-combinations.js?v=20261208-v32').then(module=>module.finalsCombinationVisuals),
};

const escape=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export async function mountFinalsVisuals(host,chapter,unit,{signal}={}){
  let model;
  try{model=(await loadChapter[chapter]?.())?.[unit];}
  catch{if(!signal?.aborted)host.textContent='图解暂时无法加载。刷新此页可重试，下方仍可读作图方法。';return;}
  if(signal?.aborted)return;
  if(!model?.frames?.length){host.hidden=true;return;}
  const {frames,tips,intro,takeaway}=model;
  host.innerHTML=`<h3>先看图，再理解作图方法</h3><p class="finals-picture-intro">${escape(intro)}</p>
    <div class="finals-picture-tabs" role="group" aria-label="切换图解步骤">
      ${frames.map((frame,index)=>`<button type="button" data-finals-frame="${index}" aria-pressed="${index===0}">${escape(frame.title)}</button>`).join('')}
      ${frames.length>1?'<button type="button" data-finals-all aria-pressed="false">对比全部图</button>':''}
    </div>
    <div class="finals-picture-board" data-finals-picture-board></div>
    <p class="finals-picture-announcement" role="status"></p>
    <div class="finals-picture-reading"><h4>图里要看懂什么</h4><dl>${tips.map(({title,text})=>`<div><dt>${escape(title)}</dt><dd>${escape(text)}</dd></div>`).join('')}</dl></div>
    <p class="finals-picture-takeaway">${escape(takeaway)}</p>`;
  const board=host.querySelector('[data-finals-picture-board]');
  const announcement=host.querySelector('[role="status"]');
  const buttons=[...host.querySelectorAll('[data-finals-frame]')];
  const all=host.querySelector('[data-finals-all]');
  const figure=frame=>`<figure>${frame.svg}<figcaption><strong>${escape(frame.title)}</strong><p>${escape(frame.caption)}</p></figcaption></figure>`;

  function draw(index,announce=true){
    const full=index===null;
    board.classList.toggle('show-all',full);
    board.innerHTML=full?frames.map(figure).join(''):figure(frames[index]);
    buttons.forEach((button,position)=>button.setAttribute('aria-pressed',String(position===index)));
    all?.setAttribute('aria-pressed',String(full));
    if(announce)announcement.textContent=full?'已展开全部图解。':`当前图解为${frames[index].title}。`;
  }

  let active=0;
  buttons.forEach((button,index)=>button.addEventListener('click',()=>{active=index;draw(index);},{signal}));
  all?.addEventListener('click',()=>draw(board.classList.contains('show-all')?active:null),{signal});
  draw(active,false);
}
