import {finalsFoundations} from './finals-foundations.js?v=20261207-v31';
import {finalsSolids} from './finals-solids.js?v=20261208-v32';
import {finalsCombinations} from './finals-combinations.js';
import {mountFinalsVisuals} from './finals-visuals.js?v=20261208-v32';
import {finalsGuides,finalsSourceIncludesPage,finalsWalkthroughs} from './finals-guides.js?v=20261208-v32';

export const finalsChapters=[...finalsFoundations,...finalsSolids,...finalsCombinations];
export const finalsReviewKey='view-lab-finals-review-v1';
const escape=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const paths=finalsChapters.flatMap(chapter=>chapter.units.map(unit=>({chapter,unit,address:`finals/${chapter.id}/${unit.id}`})));
const pathIndex=new Map(paths.map(path=>[path.address,path]));
const topicIndex=new Map(paths.map(item=>[item.unit.id,item]));
const chapters=new Map(finalsChapters.map(chapter=>[chapter.id,chapter]));

export function readFinalsAddress(address){
  if(address==='finals')return {address,chapter:null,unit:null};
  const source=/^finals\/sources(?:\/([1-4]))?$/.exec(address);
  if(source)return {address,chapter:null,unit:null,isSources:true,sourceIndex:Number(source[1]??1)-1};
  if(pathIndex.has(address))return pathIndex.get(address);
  const match=/^finals\/(ch[1-4])$/.exec(address);
  return match&&chapters.has(match[1])?{address,chapter:chapters.get(match[1]),unit:null}:null;
}

function cleanReview(raw){
  if(raw?.version!==1)return {version:1,checked:[],last:null,at:0};
  return {
    version:1,
    checked:Array.isArray(raw.checked)?[...new Set(raw.checked.filter(address=>pathIndex.has(address)))]:[],
    last:pathIndex.has(raw.last)?raw.last:null,
    at:Number.isSafeInteger(raw.at)&&raw.at>0?raw.at:0,
  };
}

function readReview(store=globalThis.localStorage){
  try{return cleanReview(JSON.parse(store.getItem(finalsReviewKey)));}
  catch{return cleanReview(null);}
}

export function mergeFinalsReview(incoming,{replace=false,store=globalThis.localStorage}={}){
  const restored=cleanReview(incoming);
  if(replace)return restored;
  const current=readReview(store);
  const newest=restored.last&&(!current.last||restored.at>current.at)?restored:current;
  return {...newest,checked:[...new Set([...current.checked,...restored.checked])]};
}

export function finalsRecentActivity(store=globalThis.localStorage){
  const review=readReview(store);
  const recent=pathIndex.get(review.last);
  return recent?{address:recent.address,title:recent.unit.title,label:`期末备考 · 第 ${recent.chapter.number} 章`,at:review.at}:null;
}

const normalized=value=>String(value).normalize('NFKC').toLocaleLowerCase('zh-CN').replace(/[\s\p{P}]+/gu,'');
const searchable=paths.map(item=>{
  const {chapter,unit}=item;
  const example=finalsWalkthroughs[unit.id];
  const sourceGroups=finalsGuides.flatMap(guide=>guide.groups.filter(group=>group.lessons.includes(unit.id)));
  return {...item,title:normalized(`${unit.title} ${unit.example.title}`),body:normalized([
    chapter.title,unit.idea,unit.note,...(unit.tags??[]),...unit.steps,unit.example.prompt,...unit.example.steps,unit.example.answer,
    ...unit.mistakes.flatMap(({wrong,fix})=>[wrong,fix]),...unit.checks,
  ].filter(Boolean).join(' ')),supplement:normalized([
    example?.title,example?.intro,example?.check,...(example?.steps??[]).flatMap(step=>[step.cue,step.action,step.why]),
    ...sourceGroups.flatMap(group=>[group.label,group.notes]),
  ].filter(Boolean).join(' '))};
});

export function findFinalsTopics(query){
  const words=String(query).slice(0,100).replace(/([图例])\s+(?=\d)/g,'$1').split(/\s+/).map(normalized)
    .map(word=>word.replace(/^请问/,'').replace(/^(?:如何|怎么|怎样|为什么)(?:查找|找|画|求|判断|区分|理解)?/,'')
      .replace(/(怎么画|怎么求|如何判断|怎么判断|怎么区分|是什么意思|怎么做)$/,'')).filter(Boolean);
  if(!words.length)return [];
  return searchable.map(item=>({item,score:words.reduce((total,word)=>total+(item.title.includes(word)?8:item.body.includes(word)?2:item.supplement.includes(word)?1:0),0)}))
    .filter(result=>result.score>0).sort((a,b)=>b.score-a.score).map(({item})=>item);
}

function pageLabel({chapter,unit}){
  if(chapter.id==='ch3'){
    const pages=unit.pages?`115 页版第 ${unit.pages} 页`:'115 页版无对应页';
    return unit.alternatePages?`${pages} · 104 页版第 ${unit.alternatePages} 页`:`${pages} · 104 页版无对应页`;
  }
  return `课件第 ${unit.pages} 页`;
}

const numbered=entries=>`<ol>${entries.map(entry=>`<li>${escape(entry)}</li>`).join('')}</ol>`;
const linkTo=(href,label,attrs='')=>`<a href="#${escape(href)}" ${attrs}>${escape(label)}</a>`;
const chapterAddress=chapter=>`finals/${chapter.id}`;
const unitAddress=(chapter,unit)=>`${chapterAddress(chapter)}/${unit.id}`;
const labUrl=href=>typeof href==='string'&&/^#?(course\/|observe\/|workshop(?:\/|$)|lab(?:\/|$)|start(?:\/|$)|learn(?:\/|$)|intersection(?:\/|$)|builder(?:\/|$)|completion(?:\/|$))[a-z0-9?=&_%+./-]*$/i.test(href)?href.replace(/^#/,''):null;

function labLinks(unit){
  const available=(unit.links??[]).filter(link=>labUrl(link.href));
  return available.length?`<div class="finals-lab-links" aria-label="相关实验">${available.map(link=>linkTo(labUrl(link.href),link.label)).join('')}</div>`:'';
}

function chapterNav(active,isSources){
  return `<nav class="finals-chapters" aria-label="期末备考章节">
    ${linkTo('finals','复习总览',active||isSources?'':'aria-current="page"')}
    ${finalsChapters.map(chapter=>linkTo(chapterAddress(chapter),`第 ${chapter.number} 章`,chapter===active?'aria-current="page"':'')).join('')}
    ${linkTo('finals/sources','课件页码索引',isSources?'aria-current="page"':'')}
  </nav>`;
}

function overview(review){
  return `<section class="finals-card finals-plan" aria-labelledby="finals-plan-title">
    <div><h2 id="finals-plan-title">按课件顺序复习</h2><p>先把线型和投影方向弄清，再练从基本体找点、从组合体找形。看到缺视图时，先传递同名点和轮廓，再判断虚实。</p></div>
    <ol class="finals-map">${finalsChapters.map(chapter=>`<li>
      <span class="finals-chapter-number">第 ${chapter.number} 章</span><h3>${linkTo(chapterAddress(chapter),chapter.title)}</h3><p>${escape(chapter.summary)}</p>
      <span class="finals-meta">已复核 ${chapter.units.filter(unit=>review.checked.includes(unitAddress(chapter,unit))).length} / ${chapter.units.length} 专题</span>
    </li>`).join('')}</ol>
  </section>
  <section class="finals-card finals-methods" aria-labelledby="finals-method-title">
    <h2 id="finals-method-title">看见题目，先从哪一步开始</h2>
    <dl>
      <div><dt>只给点、线或面</dt><dd>先写每幅图保留的两个坐标。认出哪个点是同一个空间点，再量对 OX 的距离。</dd></div>
      <div><dt>有切面穿过一个立体</dt><dd>先找切面与表面的共有点。优先找端点、转折点和轮廓上的点，再补一般点。</dd></div>
      <div><dt>两个表面相交</dt><dd>先找可直接利用的积聚投影。需要辅助平面时，选择能把两个表面切出易画形状的位置。</dd></div>
      <div><dt>组合体缺一幅视图</dt><dd>从特征最清楚的视图拆形。逐体传点，再检查相邻表面的连接和前后遮挡。</dd></div>
    </dl>
  </section>
  <section class="finals-card finals-sources"><h2>按课件页码找专题</h2>
    <p>手上有老师的课件时，可按页码或图号找到对应专题。第三章的两份文件分别列出，方便对照同一例题。</p>
    ${linkTo('finals/sources','查看四份课件索引','class="finals-start"')}
  </section>`;
}

function sourceGroups(guide,query){
  const searches=query.trim().match(/^(?:第\s*)?(\d+)(?:\s*页)?$/);
  const needle=normalized(query);
  return guide.groups.filter(group=>!needle||(searches?finalsSourceIncludesPage(group.pages,Number(searches[1])):
    normalized(`${group.label} ${group.notes}`).includes(needle)));
}

function sourcesPage(sourceIndex){
  return `<section class="finals-card finals-source-map" aria-labelledby="finals-source-title">
    <h2 id="finals-source-title" tabindex="-1">四份课件的逐页对照</h2>
    <p>页码依 PowerPoint 的幻灯片顺序。选择手里的文件，可查某一页讲到哪种作图方法，再打开相关专题。</p>
    <div class="finals-source-controls">
      <label for="finals-source-deck">课件文件<select id="finals-source-deck">${finalsGuides.map(({source},index)=>`<option value="${index}"${index===sourceIndex?' selected':''}>${escape(source.file)} · ${source.slideCount} 页</option>`).join('')}</select></label>
      <label for="finals-source-query">页码或图号<input id="finals-source-query" type="search" maxlength="100" placeholder="如 62、图 27、投影轴"></label>
    </div>
    <p data-finals-source-status role="status"></p>
    <div data-finals-source-results></div>
  </section>`;
}

function mountSources(root,options){
  const file=root.querySelector('#finals-source-deck');
  const query=root.querySelector('#finals-source-query');
  const rows=root.querySelector('[data-finals-source-results]');
  const status=root.querySelector('[data-finals-source-status]');
  function render(){
    const guide=finalsGuides[Number(file.value)];
    const entries=sourceGroups(guide,query.value);
    status.textContent=entries.length?`${guide.source.file} · ${entries.length} 段对应内容`:'这个文件里没有匹配的页码或关键词。可切换课件，或输入更短的术语。';
    rows.innerHTML=entries.length?`<ul class="finals-source-groups">${entries.map(group=>`<li>
      <span class="finals-source-page">第 ${escape(group.pages)} 页</span>
      <div><h3>${escape(group.label)}</h3><p>${escape(group.notes)}</p>
        <div class="finals-source-links">${group.lessons.map(id=>topicIndex.get(id)).filter(Boolean).map(({address,unit})=>linkTo(address,unit.title)).join('')}</div></div>
    </li>`).join('')}</ul>`:'';
  }
  query.addEventListener('input',render,options);
  file.addEventListener('change',render,options);
  render();
}

function walkthrough(unit){
  const model=finalsWalkthroughs[unit.id];
  if(!model)return '';
  const href=labUrl(model.href);
  return `<section class="finals-walkthrough">
    <h3>${escape(model.title)}</h3>
    <p>${escape(model.intro)}</p>
    <ol>${model.steps.map(step=>`<li>
      <h4>${escape(step.cue)}</h4><p>${escape(step.action)}</p><p class="finals-walkthrough-reason">${escape(step.why)}</p>
    </li>`).join('')}</ol>
    <p class="finals-picture-takeaway">${escape(model.check)}</p>
    ${href?linkTo(href,'打开对应的动手实验','class="finals-start"'):''}
  </section>`;
}

function unitList(chapter,active,review){
  return `<nav class="finals-card finals-topics" aria-label="第 ${chapter.number} 章专题">
    <h2>本章专题</h2>
    <ul>${chapter.units.map(unit=>{
      const address=unitAddress(chapter,unit), done=review.checked.includes(address);
      return `<li>${linkTo(address,unit.title,(unit===active?'aria-current="page" ':'')+`data-finals-topic="${escape(address)}"`)}${done?'<span>已复核</span>':''}</li>`;
    }).join('')}</ul>
  </nav>`;
}

function chapterPage(chapter,unit,review){
  const first=chapter.units[0];
  const key=unit&&unitAddress(chapter,unit);
  const index=unit&&chapter.units.indexOf(unit);
  const previous=index>0?chapter.units[index-1]:null;
  const next=unit?chapter.units[index+1]:null;
  const sourceLinks=chapter.id==='ch3'?linkTo('finals/sources/2','长版页码索引')+' · '+linkTo('finals/sources/3','短版页码索引'):
    linkTo(chapter.id==='ch4'?'finals/sources/4':'finals/sources/1','查看本文件页码索引');
  return `<div class="finals-workspace">
    ${unitList(chapter,unit,review)}
    ${unit?`<article class="finals-card finals-lesson" data-finals-lesson>
      <h2 tabindex="-1">${escape(unit.title)}</h2>
      ${unit.id==='cylinder-section'?'<section class="finals-cylinder" data-finals-cylinder aria-label="圆柱截面联动实验"><p role="status">正在加载圆柱截切演示…</p></section>':''}
      <section class="finals-visual" data-finals-visual aria-label="专题图解"><p role="status">正在加载本专题的图解…</p></section>
      ${walkthrough(unit)}
      <section><h3>拿到图纸怎样下笔</h3>${numbered(unit.steps)}
        <details class="finals-definition"><summary>展开概念和制图要点</summary><p>${escape(unit.idea)}</p></details>
      </section>
      <section class="finals-example"><h3>例题拆解</h3><h4>${escape(unit.example.title)}</h4>
        <details><summary>展开题意、推导与结论</summary><p>${escape(unit.example.prompt)}</p>${numbered(unit.example.steps)}
          <p class="finals-answer"><strong>结论</strong> ${escape(unit.example.answer)}</p>
          ${unit.example.coordinateCheck?`<details class="finals-definition"><summary>按坐标作答时怎么写</summary><p>${escape(unit.example.coordinateCheck)}</p></details>`:''}
        </details>
      </section>
      <section><h3>容易画错的地方</h3><dl class="finals-mistakes">${unit.mistakes.map(({wrong,fix})=>`<div><dt>${escape(wrong)}</dt><dd>${escape(fix)}</dd></div>`).join('')}</dl></section>
      <section class="finals-check"><h3>画完怎样复核</h3><ul>${unit.checks.map(check=>`<li>${escape(check)}</li>`).join('')}</ul>
        <label><input type="checkbox" data-finals-check ${review.checked.includes(key)?'checked':''}> 标记本专题已复核</label>
        <p data-finals-feedback role="status"></p>
      </section>
      ${labLinks(unit)}
      <details class="finals-definition"><summary>对照原课件页码</summary><p>${escape(pageLabel({chapter,unit}))}</p>${unit.note?`<p class="finals-note">${escape(unit.note)}</p>`:''}<p>${sourceLinks}</p></details>
      <nav class="finals-neighbors" aria-label="专题导航">
        ${previous?linkTo(unitAddress(chapter,previous),`上一专题 · ${previous.title}`):linkTo(chapterAddress(chapter),'回到本章目录')}
        ${next?linkTo(unitAddress(chapter,next),`下一专题 · ${next.title}`):linkTo('finals','回到复习总览')}
      </nav>
    </article>`:`<article class="finals-card finals-lesson">
      <h2>第 ${chapter.number} 章 ${escape(chapter.title)}</h2><p class="finals-key-idea">${escape(chapter.summary)}</p>
      <ol class="finals-contents">${chapter.units.map(item=>`<li><h3>${linkTo(unitAddress(chapter,item),item.title)}</h3><p>${escape(item.idea)}</p><span class="finals-meta">${escape(pageLabel({chapter,unit:item}))}</span></li>`).join('')}</ol>
      ${first?linkTo(unitAddress(chapter,first),'从本章第一专题开始','class="finals-start"'):''}
    </article>`}
  </div>`;
}

export function mountFinals(root,address='finals'){
  const {chapter,unit,isSources,sourceIndex}=readFinalsAddress(address)??readFinalsAddress('finals');
  const review=readReview();
  const abort=new AbortController(), options={signal:abort.signal};
  const current=unit?address:null;
  const previous=pathIndex.get(review.last);
  const write=()=>{try{localStorage.setItem(finalsReviewKey,JSON.stringify(review));return true;}catch{return false;}};
  if(current){review.last=current;review.at=Date.now();write();}
  const progress=()=>`${review.checked.length} / ${paths.length} 个专题已复核`;

  root.innerHTML=`<div class="finals">
    <header class="finals-hero">
      <div><h1>工程制图期末备考</h1><p>跟着图解观察立体和投影，再对照课件学作图步骤、线型判断和检查方法。</p></div>
      <div class="finals-hero-status"><span data-finals-progress>${progress()}</span><progress aria-label="期末复习自查进度" max="${paths.length}" value="${review.checked.length}"></progress>
      ${previous&&previous.address!==current?linkTo(previous.address,'继续上次专题'):linkTo('finals','查看复习总览')}</div>
    </header>
    ${chapterNav(chapter,isSources)}
    <section class="finals-search" aria-label="搜索期末备考专题">
      <label for="finals-query">搜索专题、图号或作图方法</label>
      <input type="search" id="finals-query" maxlength="100" placeholder="可搜 OX、方槽、图 4-10、定形尺寸">
      <p class="finals-search-status" role="status"></p><ul data-finals-results hidden></ul>
    </section>
    ${isSources?sourcesPage(sourceIndex):chapter?chapterPage(chapter,unit,review):overview(review)}
  </div>`;

  const input=root.querySelector('#finals-query');
  const results=root.querySelector('[data-finals-results]');
  const status=root.querySelector('.finals-search-status');
  input.addEventListener('input',()=>{
    const query=input.value.trim();
    const matched=query?findFinalsTopics(query):[];
    status.textContent=query?(matched.length?`找到 ${matched.length} 个专题，显示前 ${Math.min(8,matched.length)} 项。`:'没有找到对应专题。可以试试课件图号或简短术语。'):'';
    results.hidden=!matched.length;
    results.innerHTML=matched.slice(0,8).map(item=>`<li>${linkTo(item.address,item.unit.title)} <span class="finals-meta">第 ${item.chapter.number} 章 · ${escape(pageLabel(item))}</span></li>`).join('');
  },options);
  const check=root.querySelector('[data-finals-check]');
  check?.addEventListener('change',()=>{
    review.checked=review.checked.filter(key=>key!==current);
    if(check.checked)review.checked.push(current);
    const saved=write();
    root.querySelector('[data-finals-progress]').textContent=progress();
    root.querySelector('progress').value=review.checked.length;
    root.querySelector('[data-finals-feedback]').textContent=saved?(check.checked?'已复核，已保存在此浏览器。':'已取消复核标记。'):'复核状态暂时只能在当前页面查看。';
  },options);
  if(isSources)mountSources(root,options);
  const cylinder=root.querySelector('[data-finals-cylinder]');
  if(cylinder)void import('./finals-cylinder.js?v=20261208-v32').then(module=>module.mountFinalsCylinder(cylinder,options)).catch(()=>{
    if(!abort.signal.aborted)cylinder.textContent='圆柱截切演示加载失败。可继续查看本页图解。';
  });
  if(unit)void mountFinalsVisuals(root.querySelector('[data-finals-visual]'),chapter.id,unit.id,options);
  if(unit||isSources)requestAnimationFrame(()=>{
    if(abort.signal.aborted)return;
    const article=root.querySelector(unit?'[data-finals-lesson]':'.finals-source-map');
    article?.querySelector('h2')?.focus({preventScroll:true});
    article?.scrollIntoView({block:'start'});
  });
  return ()=>abort.abort();
}
