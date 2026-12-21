import {searchStudy,studyTarget,groupNames,exampleQueries} from './study-index.js';
import {glyph} from './workspace-links.js';

const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ids=['tools','course','finals'];
const star=(item,saved)=>`<button class="study-pin" type="button" data-pin-link="${esc(item.address)}"
  aria-label="${saved?'取消收藏':'收藏'} · ${esc(item.title)}" title="${saved?'取消收藏':'收藏'}" aria-pressed="${saved}">${glyph('pin')}</button>`;

export function studyRows(items,pins,{compact=false}={}) {
  return items.map(item=>`<li class="study-match">
    <a href="#${esc(item.address)}" data-study-match>
      <span class="study-caption">${esc(item.context||groupNames[item.kind])}</span>
      <strong>${esc(item.title)}</strong>
      ${compact||!item.description?'':`<span class="study-excerpt">${esc(item.description)}</span>`}
    </a>
    ${star(item,pins.includes(item.address))}
  </li>`).join('');
}
export function bookmarkSection(pins){
  const targets=pins.map(studyTarget).filter(Boolean);
  return `<section class="content-card study-saved" data-study-saved><div class="section-heading"><h2>学习收藏</h2>
    <button type="button" data-find-collection>${targets.length?'查看全部收藏（'+targets.length+'）':'查找知识点'}</button></div>
    ${targets.length?`<ul class="study-matches">${studyRows(targets.slice(0,5),pins,{compact:true})}</ul>`:
      '<p>遇到要再看的段落、实验或备考专题，点页面顶部的书签图标，之后可以在这里继续。</p>'}
    </section>`;
}

export function mountFinder({current,pins,toggle,navigate,toast}) {
  const top=document.querySelector('[data-study-bar]');
  if(!top)return {refresh(){},dismiss(){}};
  top.innerHTML=`<button type="button" data-find aria-haspopup="dialog" aria-label="全站搜索" title="全站搜索（Ctrl 或 ⌘ 加 K）">
     ${glyph('find')}<span>搜索知识点、题图和工具</span><kbd>Ctrl K</kbd>
    </button>
    <button type="button" class="study-pin" data-pin-current aria-label="收藏当前页" title="收藏当前页">${glyph('pin')}</button>`;
  if(/Mac|iPhone|iPad/.test(navigator.platform??''))top.querySelector('kbd').textContent='⌘ K';
  // On compact layouts the navigation rail becomes the sticky header.
  // Move the same controls so a deep-linked paragraph can be saved in place.
  const compact=window.matchMedia?.('(max-width:1199px)');
  const menu=document.querySelector('.site-nav-toggle');
  if(compact&&menu){
    const anchor=top.nextElementSibling;
    const place=()=>compact.matches?menu.before(top):anchor.before(top);
    compact.addEventListener('change',place);
    place();
  }
  const dialog=document.createElement('dialog');
  dialog.className='vw-finder';
  dialog.setAttribute('aria-label','全站搜索与学习收藏');
  dialog.innerHTML=`<form class="study-field" role="search">
      ${glyph('find')}<input type="search" maxlength="100" enterkeyhint="search" aria-label="搜索全站" placeholder="输入知识点、例题图号或工具名" autocomplete="off" autocapitalize="off" spellcheck="false" aria-controls="study-matches" autofocus>
      <button type="button" data-find-close aria-label="关闭全站搜索">${glyph('close')}</button>
    </form>
    <div class="study-filter" role="group" aria-label="限定搜索范围">${Object.entries(groupNames).map(([id,name])=>
      `<button type="button" data-find-scope="${id}">${name}</button>`).join('')}</div>
    <div class="study-find-body">
      <div class="study-prompts">${exampleQueries.map(s=>`<button type="button" data-suggest="${s}">${s}</button>`).join('')}</div>
      <p class="study-find-status" role="status"></p>
      <div id="study-matches"></div>
    </div>
    <div class="study-keys"><span><kbd>↑</kbd> <kbd>↓</kbd> 选择</span><span><kbd>Enter</kbd> 打开</span><span><kbd>Esc</kbd> 返回</span><span>仅在本机查找</span></div>`;
  document.body.append(dialog);
  const one=selector=>dialog.querySelector(selector);
  const field=one('input'), results=one('#study-matches'), scroll=one('.study-find-body');
  const find=top.querySelector('[data-find]'), pin=top.querySelector('[data-pin-current]');
  let scope='all',count=12,composing=false,restore=null;
  function refresh(){
    const target=studyTarget(current());
    const saved=target&&pins().includes(target.address);
    pin.hidden=!target;
    pin.setAttribute('aria-pressed',String(Boolean(saved)));
    pin.title=saved?'取消收藏当前页':'收藏当前页';
    pin.setAttribute('aria-label',pin.title);
  }
  function group(key,items){
    if(!items.length)return '';
    const max=scope==='all'?2:count;
    const more=scope==='all'&&items.length>max;
    return `<section class="study-group"><div><h3>${groupNames[key]} <span>${items.length}</span></h3>
      ${more?`<button type="button" data-find-more="${key}">查看全部${groupNames[key]}</button>`:''}</div>
      <ul class="study-matches">${studyRows(items.slice(0,max),pins(),{compact:!field.value.trim()})}</ul>
      ${scope!=='all'&&items.length>max?`<button type="button" class="study-next" data-find-next>继续显示（剩余 ${items.length-max}）</button>`:''}</section>`;
  }
  function render({preserveScroll=false}={}){
    const text=field.value.trim();
    const items=searchStudy(text,pins());
    const groups=scope==='all'?ids:[scope];
    const total=groups.reduce((n,key)=>n+items[key].length,0);
    for(const button of dialog.querySelectorAll('[data-find-scope]'))button.setAttribute('aria-pressed',String(button.dataset.findScope===scope));
    one('.study-prompts').hidden=scope==='pins'||!!text&&total>0;
    one('.study-find-status').textContent=total?text?`找到 ${total} 项，回车打开第一项`:scope==='pins'?`收藏了 ${total} 项，点击书签可取消收藏`:scope==='all'?'常用入口':'选择一个入口开始学习':
      scope==='pins'?text?'收藏中没有匹配项。切到「全部」查找。':'还没有收藏。点搜索结果旁的书签，就能把讲义、专题和实验放在一起。':
      '没有找到匹配项。试试简短名称、课件图号，或换一个搜索范围。';
    const offset=scroll.scrollTop;
    results.innerHTML=groups.map(id=>group(id,items[id])).join('');
    scroll.scrollTop=preserveScroll?offset:0;
  }
  function resetAndRender(){
    count=12;
    render();
  }
  function open(where='all'){
    if(document.querySelector('dialog[open]')&&!dialog.open)return;
    if(!dialog.open){
      restore=document.activeElement;
      scope=where;field.value='';composing=false;resetAndRender();
      dialog.showModal();
    }
    field.focus({preventScroll:true});
  }
  function dismiss(){if(dialog.open)dialog.close();}
  function showTarget(item) {
    if(!item)return;
    dismiss();
    if(current()!==item.address)navigate(item.address);
    else toast('你已经在这个位置');
  }
  function pinChanged(address) {
    const target=studyTarget(address);
    if(!target)return;
    const ok=toggle(target.address);
    const saved=pins().includes(target.address);
    refresh();
    const shelf=document.querySelector('[data-study-saved]');
    if(shelf)shelf.outerHTML=bookmarkSection(pins());
    if(dialog.open) {
      const focused=dialog.ownerDocument.activeElement?.dataset?.pinLink;
      const before=[...results.querySelectorAll('[data-pin-link]')].findIndex(b=>b.dataset.pinLink===focused);
      render({preserveScroll:true});
      const buttons=[...results.querySelectorAll('[data-pin-link]')];
      (buttons.find(b=>b.dataset.pinLink===focused)??buttons[Math.min(before,buttons.length-1)]??field).focus({preventScroll:true});
      one('.study-find-status').textContent=ok?(saved?'已加入学习收藏':'已从学习收藏移除'):'暂时无法保存。请检查浏览器存储空间。';
    }else if(ok)toast(saved?'已加入「我的进步」中的学习收藏':'已取消收藏');
  }
  find.addEventListener('click',()=>open());
  pin.addEventListener('click',()=>pinChanged(current()));
  dialog.addEventListener('close',()=>{
    if(restore?.isConnected)restore.focus({preventScroll:true});
    restore=null;
  });
  field.addEventListener('compositionstart',()=>{composing=true;});
  field.addEventListener('compositionend',()=>{composing=false;resetAndRender();});
  field.addEventListener('input',e=>{if(!composing&&!e.isComposing)resetAndRender();});
  one('form').addEventListener('submit',e=>{
    e.preventDefault();
    if(!composing)results.querySelector('a')?.click();
  });
  dialog.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.isComposing||composing)return;
    if(e.key==='Escape'){e.preventDefault();dismiss();return;}
    if(!['ArrowDown','ArrowUp'].includes(e.key))return;
    const matches=[...results.querySelectorAll('[data-study-match]')];
    if(!matches.length)return;
    const idx=matches.indexOf(e.target);
    const next=e.key==='ArrowUp'?(idx===-1?matches.at(-1):idx===0?field:matches[idx-1]):matches[(idx+1)%matches.length];
    e.preventDefault();next.focus();
    next.scrollIntoView({block:'nearest'});
  });
  dialog.addEventListener('click',e=>{
    const link=e.target.closest('a');
    const button=e.target.closest('button');
    if(e.target===dialog){
      const r=dialog.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismiss();
    }else if(link){
      if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
      e.preventDefault();showTarget(studyTarget(link.getAttribute('href').slice(1)));
    }else if(button){
      const data=button.dataset;
      if('findClose' in data)dismiss();
      if(data.findScope||data.findMore){
        scope=data.findScope??data.findMore;
        resetAndRender();field.focus({preventScroll:true});
      }
      if(data.suggest){field.value=data.suggest;scope='all';resetAndRender();field.focus({preventScroll:true});}
      if('findNext' in data){
        const next=count;count+=12;render({preserveScroll:true});
        results.querySelectorAll('[data-study-match]')[next]?.focus();
      }
      if(data.pinLink)pinChanged(data.pinLink);
    }
  });
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.isComposing||dialog.open||e.altKey)return;
    const shortcut=(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k';
    const slash=e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.target.closest('input,textarea,select,[contenteditable],canvas,[role="textbox"]');
    if((shortcut||slash)&&!document.querySelector('dialog[open]')){
      e.preventDefault();
      e.stopPropagation();
      open();
    }
  },true);
  document.addEventListener('click',e=>{
    const button=e.target.closest('[data-study-saved] button');
    if(!button)return;
    if(button.dataset.pinLink)pinChanged(button.dataset.pinLink);
    else open(pins().length?'pins':'all');
  });
  return {refresh,dismiss,open};
}
