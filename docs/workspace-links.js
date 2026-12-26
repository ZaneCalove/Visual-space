const symbols={
  home:'M3 10.5 12 3l9 7.5V21h-6v-7H9v7H3z',
  start:'M3 5.5C6 4 9 4 12 6c3-2 6-2 9-.5V19c-3-1.5-6-1.5-9 .5-3-2-6-2-9-.5zM12 6v13',
  course:'M4 4h6v7H4zm10 0h6v4h-6zM4 15h6v5H4zm10-3h6v8h-6z',
  finals:'M3 8.5 12 4l9 4.5-9 4.4zM6 10.5v6q6 5 12 0v-6M21 9v7',
  learn:'M8.5 16q0-2-2.1-4a7 7 0 1 1 11.2 0Q15.5 14 15.5 16ZM9.5 20h5M12 16V9m-2 0 2 2 2-2',
  lab:'M12 2 21 7v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10',
  completion:'M3 3h8v8H3zm11 0h7v8h-7zM3 14h8v7H3zm12 3.5h6m-3-3v6',
  contour:'M4 14V7l8-4 8 4v4M4 18l8 4 8-4v-3m-8-4v11M1.5 16.5l21-7M4 7l8 4 8-4',
  intersection:'M15 12a6.25 6.25 0 1 1-12.5 0A6.25 6.25 0 0 1 15 12zm6.5 0A6.25 6.25 0 1 1 9 12a6.25 6.25 0 1 1 12.5 0z',
  builder:'M12 3 22 8l-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
  workshop:'M14 4 4 14l-1 6 6-1L20 8a2 2 0 0 0 0-3l-1-1a3.5 3.5 0 0 0-5 0ZM13 6l5 5M4 14l5 5M14 20h7',
  models:'M3 4h8v7H3zm12 0h6v7h-6zm-9 11h12v5H6z',
  projects:'M2.5 6q0-1.5 2-1.5H10l2 2.5h8q1.5 0 1.5 1.5V18q0 1.5-1.5 1.5H4Q2.5 19.5 2.5 18zM3 10h18',
  progress:'M4 20h16M5 16v-4m7 4V4m7 12V8',
  find:'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM16 16l5 5',
  pin:'M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16l-6-4z',
  expand:'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5',
  shrink:'M8 4v5H3m18 0h-5V4m0 16v-5h5M3 15h5v5',
  close:'m6 6 12 12M18 6 6 18',
  import:'M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4M12 15V3M7 8l5-5 5 5',
  history:'M4 5v5h5M4.3 10a8 8 0 1 1 1.3 7M12 8v4l3 2',
  menu:'M3 5h18M3 12h18M3 19h18',
};
export const glyph=name=>`<svg class="vw-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${symbols[name]??symbols.home}"/></svg>`;

export function addNavigationArt(root) {
  for(const link of root.querySelectorAll('.nav-item[data-page]')){
    link.insertAdjacentHTML('afterbegin',glyph(link.dataset.page.split('/').pop()));
  }
  const brand=root.querySelector('.brand-cube');
  if(brand)brand.innerHTML=`<svg aria-hidden="true" viewBox="0 0 40 40">
    <path fill="white" d="m20 4 15 8-15 8-15-8Z"/>
    <path fill="#9ec7ff" d="m5 15 13.5 7.2V36L5 28.4Z"/>
    <path fill="#dcefff" d="m35 15-13.5 7.2V36L35 28.4Z"/>
    <path fill="#3274e7" d="m20 9 6 3-6 3-6-3Z"/>
  </svg>`;
}

function link(icon,href,title,desc){
  return `<a class="vw-launch" href="#${href}"><span class="vw-launch-icon vw-i-${icon}">${glyph(icon)}</span>
    <span><strong>${title}</strong><small>${desc}</small></span></a>`;
}

export function learningDesk(recent) {
  return `<div class="vw-learning-desk">
    <section class="vw-fast" aria-label="常用操作">
      ${link('completion','completion','两视图补全','上传一张图，生成候选立体')}
      ${link('builder','builder','模型定制','增减方块，局部切割和填补')}
      ${link('finals','finals','期末备考','按课件章节复习典型例题')}
    </section>
    <div class="vw-collections">
      <section class="vw-collection vw-recent"><h2>${glyph('history')}继续上次操作</h2>
        <div class="vw-recent-items">${recent}</div>
        <div class="vw-inline"><a href="#projects">我的工程</a><a href="#progress">查看学习进度</a></div>
      </section>
      <section class="vw-collection vw-learn"><h2>${glyph('course')}课程与实验</h2>
        <div class="vw-directory">
          ${link('course','course','课程讲义','按知识点查方法')}
          ${link('lab','lab','投影实验室','转动模型找棱线')}
          ${link('contour','workshop/contour','截交线','用平面切立体')}
          ${link('intersection','intersection','相贯线','让两个形体相交')}
        </div>
        <div class="vw-inline"><a href="#unfold">投影面展开</a><a href="#measure">实长与倾角</a><a href="#completion/example">试用两视图示例</a><a href="#workshop">工程制图工具</a><button type="button" data-action="upload">${glyph('import')}上传模型</button></div>
      </section>
    </div>
  </div>`;
}
