import {foundationLessons} from './course-foundations.js?v=20261129-course-audit';
import {geometryLessons} from './course-geometry.js';
import {drawingLessons} from './course-drawings.js';
import {axonometricLesson, hardwareLesson} from './course-extensions.js';
import {courseSlotEdge,lessonInteractions,observationAddress,readObservation} from './course-links.js?v=20261201-learning-v28';
import {checkpointsMarkup,courseDepth,reasoningMarkup} from './course-study.js?v=20261201-learning-v28';
import {courseAuditSupplements,developmentLesson} from './course-audit-supplements.js?v=20261129-course-audit';
import {courseExperiments,findCourseExperiment,labHref,loadCourseLab} from './course-labs.js?v=20261202-v29';
import {courseAddress,courseSections,parseCourseAddress} from './course-address.js';
import {additionalObservations,attachCourseObservationCases,currentCourseCaseStep,lessonObservations,observationMarkup} from './course-observations.js?v=20261201-learning-v28';
import {courseItem,courseSearchExcerpt,createCourseSearchIndex,searchCourse} from './course-search.js?v=20261201-learning-v28';
import {linkedCourseCase} from './course-context.js';
import {recentLearningActivity,rememberLearningActivity} from './course-recent.js';

const [drawingBasics, firstAngle, pointLinePlane, solids] = foundationLessons;
const [missingView, auxiliarySections, intersections] = geometryLessons;
const [sectionViews, partDrawings, assemblies] = drawingLessons;
const groups = [
  {title: '制图与投影基础', lessons: [drawingBasics, firstAngle, pointLinePlane, solids, axonometricLesson]},
  {title: '补图、交线与表达', lessons: [missingView, auxiliarySections, intersections, sectionViews]},
  {title: '工程图样', lessons: [hardwareLesson, partDrawings, assemblies]},
  {title: '展开与制作', lessons: [developmentLesson]},
];
const lessons = groups.flatMap(group => group.lessons);
export const courseLessonIds = Object.freeze(lessons.map(lesson=>lesson.id));
const lessonIds = new Set(lessons.map(lesson => lesson.id));
export const isCourseLesson = id => lessonIds.has(id);
export const courseLessonTitle = id => lessons.find(lesson => lesson.id === id)?.title ?? '课程讲义';
export const getCourseLesson = id => lessons.find(lesson => lesson.id === id);

const lab = ['lab', '投影实验室'];
const basics = ['learn', '知识小课堂'];
const tools = {
  'drawing-basics': [['workshop/sheet', '标注与图纸']],
  'first-angle': [lab, basics],
  'point-line-plane': [basics, ['workshop/reconstruction', '对齐与反建']],
  'solids': [['builder', '模型定制'], lab],
  'axonometric': [lab, ['builder', '模型定制']],
  'missing-view': [['completion', '两视图补全'], ['workshop/reconstruction', '对齐与反建']],
  'auxiliary-sections': [['workshop/contour', '截交线工作台']],
  'intersections': [['intersection', '相贯线实验室']],
  'section-views': [['workshop/expression', '对照局部剖与断面'], ['workshop/views', '剖切与投影'], ['workshop/sheet', '标注与图纸']],
  'standard-parts': [['workshop/modeling', '精细建模']],
  'part-drawings': [['workshop/sheet', '标注与图纸']],
  'assemblies': [['workshop/modeling', '精细建模']],
  'surface-development': [['workshop/net', '展开与纸模']],
};

const escape = value => String(value).replace(/[&<>"']/g, character => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
}[character]));
const sections = courseSections.filter(([id])=>id!=='overview');
const readingKey='view-lab-course-reading-v1';
let readingAddress=null, searchQuery='';
let searchIndex=null;
export function courseLookupEntries(){
  return searchIndex??=createCourseSearchIndex(lessons,courseDepth,courseAuditSupplements,courseExperiments,findCourseExperiment,lessonObservations,additionalObservations);
}
export function findCourseEntries(query){
  return searchCourse(courseLookupEntries(),query);
}

export function lastCourseReadingAddress() {
  const recent=recentLearningActivity().find(entry=>entry.kind==='reading');
  if(recent)return recent.address;
  try {
    const old=localStorage.getItem(readingKey);
    if(old)readingAddress=old.startsWith('"')?JSON.parse(old):old;
  } catch {}
  const parsed=parseCourseAddress(readingAddress);
  return parsed&&isCourseLesson(parsed.chapterId)?parsed.address:null;
}

function rememberReading(chapterId,section,item) {
  readingAddress=courseAddress(chapterId,null,{section,item});
  rememberLearningActivity('reading',readingAddress);
  try { localStorage.setItem(readingKey,JSON.stringify(readingAddress)); } catch {}
}

const itemAttribute=id=>`data-course-item="${id}" tabindex="-1"`;

function chapterLink(lesson, current) {
  return `<a class="course-chapter-link" href="#course/${lesson.id}" data-course-chapter="${lesson.id}"${current ? ' aria-current="page"' : ''}>${escape(lesson.title)}</a>`;
}

function labLinks(chapterId, ids, activeLab,source) {
  return ids.map(id=>{
    const [name,summary] = findCourseExperiment(id);
    return `<a href="${labHref(chapterId,id,source)}"${id===activeLab?' aria-current="location"':''}>
      <strong>${escape(name)}</strong><span>${escape(summary)}</span></a>`;
  }).join('');
}

const labByMethod = {
  'point-line-plane':{3:'change-plane'},
  'section-views':{1:'stepped-section'},
};

function steps(values,prefix) {
  return `<ol class="course-steps">${values.map(({title,text},position) =>
    `<li ${itemAttribute(courseItem(prefix,position))}><h4>${escape(title)}</h4><p>${escape(text)}</p></li>`).join('')}</ol>`;
}

function observationLink(lessonId, {step, stage, label,feature} = {}) {
  return `<a class="course-observe-link" data-course-observe href="#${observationAddress(lessonId,{step,stage,feature})}">${escape(label ?? lessonInteractions[lessonId].action)}</a>`;
}

function pointDiagram() {
  return `<figure class="course-figure course-point-figure" ${itemAttribute('diagram')}>
    <div class="course-coordinate-fields">
      ${[['x','长度 X',32],['y','宽度 Y',18],['z','高度 Z',24]].map(([axis,label,value]) =>
        `<label><span>${label} <output data-course-coordinate-value="${axis}">${value}</output> mm</span>
          <input type="range" min="8" max="50" value="${value}" data-course-coordinate="${axis}" aria-label="${label}（毫米）"></label>`).join('')}
    </div>
    <canvas width="1000" height="680" role="img" aria-label="点 A 在第一角投影三个平面上的对应关系"></canvas>
    <figcaption data-course-coordinate-text role="status"></figcaption>
    <div class="course-coordinate-actions">
      ${observationLink('first-angle')}
      <button type="button" data-course-point-reset>恢复例题数值</button>
    </div>
  </figure>`;
}

function attachPointDiagram(page, coordinates) {
  const canvas = page.querySelector('.course-point-figure canvas');
  if (!canvas) return;
  const context = canvas.getContext('2d');
  if (!context) return;
  const fields = [...page.querySelectorAll('[data-course-coordinate]')];
  const observeLinks = page.querySelectorAll('[data-course-observe]');
  if (coordinates) for (const field of fields) field.value = coordinates[field.dataset.courseCoordinate];
  const status = page.querySelector('[data-course-coordinate-text]');
  const [originX, originY] = [250, 176];
  const scale = 2.65;
  context.scale(2, 2);
  const line = (points, ink, dash = [], width = 1) => {
    context.beginPath();
    context.setLineDash(dash);
    context.strokeStyle = ink;
    context.lineWidth = width;
    points.forEach(([x, y], index) => index ? context.lineTo(x, y) : context.moveTo(x, y));
    context.stroke();
  };
  const label = (text, x, y, ink = '#304865') => {
    context.fillStyle = ink;
    context.font = '600 17px system-ui, sans-serif';
    context.fillText(text, x, y);
  };
  function draw() {
    const [x, y, z] = fields.map(field => {
      page.querySelector(`[data-course-coordinate-value="${field.dataset.courseCoordinate}"]`).value = field.value;
      return Number(field.value);
    });
    context.clearRect(0, 0, 500, 340);
    const front = [originX - x*scale, originY - z*scale];
    const top = [front[0], originY + y*scale];
    const left = [originX + y*scale, front[1]];
    const turn = [left[0], top[1]];
    line([[21, originY], [471, originY]], '#6d809a');
    line([[originX, 25], [originX, 317]], '#6d809a');
    line([[originX, originY], [originX+141, originY+141]], '#8094b1', [5,4]);
    line([front, top], '#926022', [4,4], 1.6);
    line([front, left], '#3a735d', [4,4], 1.6);
    line([top, turn, left], '#2d57a5', [4,4], 1.6);
    label('X', 23, originY-9);
    label('O', originX+7, originY-9);
    label('Z', originX+8, 27);
    label('Y', 449, originY-9);
    label('Y', originX-22, 324);
    label('45°', originX+146, originY+146, '#667a94');
    for (const [name, [px, py], color] of [['a′',front,'#926022'], ['a',top,'#2d57a5'], ['a″',left,'#3a735d']]) {
      context.beginPath();
      context.arc(px, py, 4.8, 0, Math.PI*2);
      context.fillStyle = color;
      context.fill();
      label(name, px+7, py-9, color);
    }
    status.textContent = `主视 a′ 向左 ${x}、向上 ${z} mm。俯视 a 向左 ${x}、向下 ${y} mm。左视 a″ 向右 ${y}、向上 ${z} mm。`;
    observeLinks.forEach(link => {
      const target=readObservation(link.hash.slice(1));
      if(target?.id==='first-angle')link.href='#'+observationAddress(target.id,{...target,coordinates:{x,y,z}});
    });
  }
  fields.forEach(field => field.addEventListener('input', draw));
  page.querySelector('[data-course-point-reset]').addEventListener('click', () => {
    fields.forEach(field => { field.value = field.defaultValue; });
    draw();
  });
  draw();
}

function missingViewFigure() {
  return `<figure class="course-figure course-missing-figure" ${itemAttribute('diagram')}>
    <div class="course-coordinate-actions" role="group" aria-label="切换两种相容立体">
      <button type="button" data-compare-outline="A">方案 A · 整块</button>
      <button type="button" data-compare-outline="B">方案 B · 缺角</button>
    </div>
    <canvas width="1000" height="680" role="img" aria-label="对照两个方案的主视、俯视和左视外轮廓"></canvas>
    <figcaption role="status"></figcaption>
  </figure>`;
}

function attachMissingViewFigure(page) {
  const figure = page.querySelector('.course-missing-figure');
  if (!figure) return;
  const context = figure.querySelector('canvas').getContext('2d');
  if (!context) return;
  const buttons = [...figure.querySelectorAll('[data-compare-outline]')];
  const outline = (points, fill, stroke) => {
    context.beginPath();
    context.moveTo(...points[0]);
    for (const point of points.slice(1)) context.lineTo(...point);
    context.closePath();
    context.fillStyle = fill;
    context.fill();
    context.strokeStyle = stroke;
    context.lineWidth = 2;
    context.stroke();
  };
  const label = (text,x,y,ink='#2b466a') => {
    context.fillStyle=ink;
    context.font='600 18px system-ui, sans-serif';
    context.fillText(text,x,y);
  };
  context.scale(2,2);
  function show(candidate) {
    const removed = candidate === 'B';
    context.clearRect(0,0,500,340);
    const rectangle = (x,y,w,h) => [[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
    outline(rectangle(46,49,144,72),'#e7eef7','#647b99');
    outline(rectangle(266,49,144,72),'#e7eef7','#647b99');
    label('主视图 · 已知',46,40);
    label('左视图 · 已知',266,40);
    label('俯视图 · 待补',46,166);
    if (removed) {
      context.setLineDash([4,4]);
      outline(rectangle(46,246,72,72),'#fff2df','#9e6a32');
      context.setLineDash([]);
    }
    outline(removed ? [[46,174],[190,174],[190,318],[118,318],[118,246],[46,246]]
      : rectangle(46,174,144,144),'#dcf0ff','#2e61a8');
    if (removed) label('缺角',61,288,'#895023');
    label(removed ? '面积 1200 mm²' : '面积 1600 mm²',232,252);
    figure.querySelector('figcaption').textContent = removed
      ? '方案 B：俯视轮廓少了一个 20 × 20 mm 的角，主视和左视外轮廓都保持 40 × 20 mm。'
      : '方案 A：俯视是 40 × 40 mm 的正方形，主视和左视外轮廓都是 40 × 20 mm。';
    buttons.forEach(button => button.setAttribute('aria-pressed',String(button.dataset.compareOutline===candidate)));
  }
  buttons.forEach(button => button.addEventListener('click',()=>show(button.dataset.compareOutline)));
  show('A');
}

function lineLengthFigure() {
  return `<figure class="course-figure course-length-figure" ${itemAttribute('diagram')}>
    <h4>用直角三角形求实长</h4>
    <div class="course-coordinate-fields">
      ${[['X',3],['Y',12],['Z',4]].map(([axis,value]) =>
        `<label>Δ${axis}（mm）<input type="number" min="0" max="40" step="1" value="${value}"></label>`).join('')}
    </div>
    <canvas width="1000" height="440" role="img" aria-label="由主视图投影长与深度差构成的直角三角形"></canvas>
    <figcaption role="status"></figcaption>
  </figure>`;
}

function attachLineLengthFigure(page) {
  const figure = page.querySelector('.course-length-figure');
  if (!figure) return;
  const canvas = figure.querySelector('canvas');
  const context = canvas.getContext('2d');
  const fields = [...figure.querySelectorAll('input')];
  const fmt = value => Number(value.toFixed(2)).toString();
  context?.scale(2,2);
  function show() {
    const [x,y,z] = fields.map(field => Math.max(0,Math.min(40,Number(field.value)||0)));
    const front = Math.hypot(x,z), trueLength = Math.hypot(front,y);
    const angle = trueLength > 0 ? fmt(Math.atan2(y,front)*180/Math.PI)+'°' : '重合点无方向';
    figure.querySelector('figcaption').textContent =
      `主视投影长 √(${x}² + ${z}²) = ${fmt(front)} mm。空间实长 √(${fmt(front)}² + ${y}²) ≈ ${fmt(trueLength)} mm。线段与正立投影面 V 的夹角为 ${angle}。`;
    if (!context) return;
    context.clearRect(0,0,500,220);
    const scale = Math.min(14,370/Math.max(1,front),138/Math.max(1,y));
    const a = [54,172], b = [54+front*scale,172], c = [b[0],172-y*scale];
    function stroke(start,end,color) {
      context.strokeStyle=color; context.lineWidth=2.7; context.beginPath();
      context.moveTo(...start); context.lineTo(...end); context.stroke();
    }
    function label(text,x,y,color) {
      context.font='600 18px system-ui, sans-serif'; context.fillStyle=color;
      context.fillText(text,x,y);
    }
    stroke(a,b,'#386aa8'); stroke(b,c,'#956a30'); stroke(c,a,'#315d49');
    label('主视投影 '+fmt(front),54,200,'#386aa8');
    label('深度差 '+fmt(y),Math.min(374,b[0]+10),Math.max(37,(b[1]+c[1])/2),'#805a25');
    label('实长 '+fmt(trueLength),45,27,'#315d49');
  }
  fields.forEach(field=>field.addEventListener('input',show));
  show();
}

export function mountCourse(root, lessonId, {focus=false,coordinates=null,labId=null,section=null,item=null,caseStep=null,isRead}={}) {
  const active = lessons.find(lesson => lesson.id === lessonId) ?? lessons[0];
  const index = lessons.indexOf(active);
  const group = groups.find(category => category.lessons.includes(active));
  const previous = lessons[index - 1], next = lessons[index + 1];
  const desktop = matchMedia('(min-width: 1220px)').matches;
  const {title,summary,concepts,supplement,method,example,pitfalls} = active;
  const depth = courseDepth[active.id];
  const extraConcepts = courseAuditSupplements[active.id] ?? [];
  const expandedPoints=lessonObservations[active.id]??[];
  const additionalPoints=additionalObservations[active.id]??[];
  const lessonCases=new Map();
  function caseLink(anchor,step){
    const linked=linkedCourseCase(active.id,anchor,step);
    if(!linked)return null;
    const source={section:'concepts',item:anchor,caseStep:step};
    const href=linked.lab?labHref(active.id,linked.lab,source):
      '#'+observationAddress(active.id,{returnAddress:courseAddress(active.id,null,source)});
    return {href,label:linked.label};
  }
  function expandedMarkup(entry,anchor,initial=false){
    if(!entry)return '';
    const key=active.id+'-'+anchor;
    lessonCases.set(key,entry);
    const current=anchor===item&&caseStep!==null&&entry.example.stages[caseStep]?caseStep:
      currentCourseCaseStep(key,entry.example.stages.length);
    const linked=caseLink(anchor,current);
    const experiment=entry.example.lab??entry.lab;
    const available=experiments.includes(experiment)?findCourseExperiment(experiment):null;
    const labLink=linked?`<a data-course-case-action class="course-inline-lab" href="${linked.href}">${escape(linked.label)}</a>`:
      available?`<a class="course-inline-lab" href="${labHref(active.id,experiment,{section:'concepts',item:anchor,caseStep:current})}">动手观察「${escape(available[0])}」</a>`:'';
    const workbench=entry.example.workbench;
    const workbenchLink=!linked&&workbench&&lessonInteractions[active.id]?observationLink(active.id,workbench):'';
    return observationMarkup(entry,{key,open:section==='concepts'&&item?item===anchor:initial,labLink,workbenchLink,initialStep:current});
  }
  const experiments = courseExperiments(active.id);
  const lab = experiments.includes(labId) ? findCourseExperiment(labId) : null;
  const requestedSource=section?{section,item,caseStep}:null;
  const closeLabAddress=courseAddress(active.id,null,requestedSource??{section:'experiments'});
  const readingBefore=lastCourseReadingAddress();
  if(!lab)rememberReading(active.id,section,item);
  let hasRead = isRead?.(active.id) ?? false;
  root.innerHTML = `
    <div class="course-page">
      <header class="course-intro">
        <h1>工程制图课程讲义</h1>
        <p>从投影基础学到零件图、装配图和展开。每个知识点都有详细讲解和观察案例，可以边看图形变化边核对判断依据。</p>
        <div class="course-intro-actions"><a class="course-observe-link" href="#start">第一次学三视图，打开入门路线</a>
          ${readingBefore&&readingBefore!==courseAddress(active.id,lab?labId:null,{section,item})
            ? `<a href="#${escape(readingBefore)}">回到上次阅读位置</a>`:''}</div>
      </header>
      <div class="course-layout">
        <details class="course-directory"${desktop||searchQuery ? ' open' : ''}>
          <summary>章节与搜索 <span>${lessons.length} 章</span></summary>
          <div class="course-directory-body">
            <form role="search" aria-label="搜索工程制图讲义"><label class="course-search"><span>搜索知识点、例题和实验</span><input type="search" placeholder="如 OX 轴、宽相等、阶梯剖" autocomplete="off" maxlength="100"></label></form>
            <p class="course-search-status" role="status" hidden></p><ol class="course-search-results" aria-label="讲义搜索结果" hidden></ol>
            <nav aria-label="工程制图课程章节" data-course-directory-links>
              ${groups.map(category => `<div data-course-group><h3>${category.title}</h3>${category.lessons.map(lesson =>
                chapterLink(lesson, lesson === active)).join('')}</div>`).join('')}
            </nav>
          </div>
        </details>
        <article class="course-article" aria-labelledby="course-lesson-title">
          <header class="course-lesson-heading" data-course-section="overview">
            <p class="course-area">${group.title}</p>
            <h2 id="course-lesson-title" tabindex="-1">${escape(title)}</h2>
            <p>${escape(summary)}</p>
            <p class="course-goal"><strong>学完能做什么</strong> ${escape(depth.goal)}</p>
            ${depth.prerequisites.length ? `<details class="course-prerequisites">
              <summary>需要用到的前置知识</summary>
              <ul>${depth.prerequisites.map(({id,why})=>
                `<li><a href="#course/${id}">${escape(courseLessonTitle(id))}</a><span>${escape(why)}</span></li>`).join('')}</ul>
            </details>` : ''}
            <div class="course-observe-card">
              <span>${escape(lessonInteractions[active.id].sample)}</span>
              ${observationLink(active.id)}
            </div>
            <nav class="course-jump" aria-label="本章目录">${sections.map(([key,label]) =>
              `<a href="#${courseAddress(active.id,null,{section:key})}"${key===section&&!lab?' aria-current="location"':''}>${label}</a>`).join('')}</nav>
          </header>
          <section class="course-section course-lab-section" data-course-section="experiments">
            <div class="course-lab-heading"><h3 tabindex="-1">本章实验</h3>
              ${lab?`<a href="#${closeLabAddress}">收起实验，回到讲义</a>`:''}</div>
            ${active.id==='part-drawings'? `<div class="course-guide-case" ${itemAttribute('guide-sleeve')}>
              <h4>用同一个导套完成制图流程</h4>
              <p>从选主视到装配表达，每一步都保留当前凸缘厚度。任一步都能把这个导套送进制图工作台继续操作。</p>
              <a class="course-inline-lab" href="${labHref(active.id,'drawing-views',{section:'experiments',item:'guide-sleeve'})}">从选视图开始</a>
            </div>`:''}
            <nav class="course-lab-links" aria-label="选择本章实验">${labLinks(active.id,experiments,labId,requestedSource??{section:'experiments'})}</nav>
            ${lab?`<h4 class="course-lab-title" tabindex="-1">${escape(lab[0])}</h4>
              <div class="course-lab-stage" data-course-active-lab><p role="status">正在打开实验…</p></div>`:''}
          </section>
          <section class="course-section" data-course-section="concepts">
            <h3 tabindex="-1">知识点讲解</h3>
            <div class="course-concepts">
              ${concepts.map(({title,text},position)=>{
                const anchor=courseItem('concept',position);
                return `<article class="course-concept-point" ${itemAttribute(anchor)}><h4>${escape(title)}</h4><p class="course-point-definition">${escape(text)}</p>${expandedMarkup(expandedPoints[position],anchor,position===0)}</article>`;
              }).join('')}
            </div>
            ${additionalPoints.length?`<div class="course-concept-extension"><h4>补充讲解</h4><div class="course-concepts">${additionalPoints.map((entry,index)=>{
                const anchor=courseItem('extension',index);
                return `<article class="course-concept-point" ${itemAttribute(anchor)}><h5>${escape(entry.title)}</h5><p class="course-point-definition">${escape(entry.summary)}</p>${expandedMarkup(entry,anchor)}</article>`;
              }).join('')}</div></div>`:''}
            <aside class="course-note" ${itemAttribute('supplement')}>
              <h4>知识补充 · ${escape(supplement.title)}</h4>
              <p>${escape(supplement.text)}</p>
            </aside>
          </section>
          <section class="course-section" data-course-section="reasoning">
            <h3 tabindex="-1">作图推导与适用条件</h3>
            ${reasoningMarkup(depth)}
            ${extraConcepts.length ? `<div class="course-extra-techniques">
              <h4>还会遇到这些题型</h4>
              ${extraConcepts.map(({title,text},index) => {
                const id=labByMethod[active.id]?.[index];
                const item=courseItem('technique',index);
                return `<details ${itemAttribute(item)}><summary>${escape(title)}</summary><p>${escape(text)}</p>
                  ${id?`<a class="course-inline-lab" href="${labHref(active.id,id,{section:'reasoning',item})}">打开「${escape(findCourseExperiment(id)[0])}」实验</a>`:''}</details>`;
              }).join('')}
            </div>` : ''}
          </section>
          <section class="course-section" data-course-section="method">
            <h3 tabindex="-1">解题方法与步骤</h3>
            ${steps(method,'method')}
          </section>
          <section class="course-section" data-course-section="example">
            <h3 tabindex="-1">例题详解</h3>
            <div class="course-example">
              <h4 ${itemAttribute('example')}>${escape(example.title)}</h4>
              <p class="course-given"><strong>已知条件</strong> ${escape(example.given)}</p>
              ${active.id === 'first-angle' ? pointDiagram() : ''}
              ${active.id === 'missing-view' ? missingViewFigure() : ''}
              ${active.id === 'point-line-plane' ? lineLengthFigure() : ''}
              ${steps(example.steps,'example-step')}
              <dl class="course-answer" ${itemAttribute('result')}>
                <div><dt>结果</dt><dd>${escape(example.result)}</dd></div>
                <div><dt>校核</dt><dd>${escape(example.check)}</dd></div>
              </dl>
            </div>
          </section>
          <section class="course-section" data-course-section="pitfalls">
            <h3 tabindex="-1">常见错误</h3>
            <dl class="course-pitfalls">${pitfalls.map(({mistake,fix},position) =>
              `<div ${itemAttribute(courseItem('pitfall',position))}><dt>${escape(mistake)}</dt><dd>${escape(fix)}</dd></div>`).join('')}</dl>
          </section>
          <section class="course-section course-application" data-course-section="checkpoints">
            <h3 tabindex="-1">用工具逐步校核</h3>
            ${checkpointsMarkup(depth.checkpoints,index=>observationLink(active.id,{step:index,label:'在工具中做这一步'}))}
            ${active.id==='point-line-plane' ? `<div class="course-observe-card" ${itemAttribute('trace-edge')}>
              <span>左视看向开槽体时，近侧墙遮住靠它的槽底棱。打开工作台，看同一条虚线和遮挡面。</span>
              ${observationLink(active.id,{stage:'workshop',feature:courseSlotEdge,label:'追踪这条槽底棱'})}
            </div>` : ''}
            <div>${tools[active.id].map(([route,label]) => `<a href="#${route}">打开常规${label}</a>`).join('')}</div>
          </section>
          <div class="course-read-footer">
            <button type="button" data-course-read aria-pressed="${hasRead}">${hasRead?'已读本章':'标记本章已读'}</button>
            <a href="#progress">查看学习进度</a>
          </div>
          <nav class="course-pagination" aria-label="切换上一章或下一章">
            ${previous ? `<a href="#course/${previous.id}"><span>上一章</span>${escape(previous.title)}</a>` : '<span></span>'}
            ${next ? `<a href="#course/${next.id}"><span>下一章</span>${escape(next.title)}</a>` : ''}
          </nav>
        </article>
      </div>
      <p class="course-curriculum">章节范围参考高校工程制图本科教学大纲。讲义例题由本站编写。
        <a href="https://study.uestc.edu.cn/wlxt/ncourse/medg/web/zhitu/2403731243210462227025945233982282332434.html" target="_blank" rel="noopener noreferrer">电子科技大学《工程制图》教学大纲</a> ·
        <a href="https://study.uestc.edu.cn/wlxt/ncourse/medg/web/zhitu/2642626800210462227025945233982282332434.html" target="_blank" rel="noopener noreferrer">机械类《机械制图》教学大纲</a></p>
    </div>`;
  const page = root.querySelector('.course-page');
  const input = page.querySelector('input[type="search"]');
  const status = page.querySelector('.course-search-status');
  const results=page.querySelector('.course-search-results');
  const directory=page.querySelector('[data-course-directory-links]');
  function updateResults(){
    searchQuery=input.value;
    const query=searchQuery.trim(), searched=Boolean(query);
    const matches=searched?findCourseEntries(query):[];
    const limit=20;
    directory.hidden=searched;
    results.hidden=matches.length===0;
    status.hidden=!searched;
    status.textContent=matches.length>limit?`找到 ${matches.length} 处，显示最接近的 ${limit} 处。`
      :matches.length?`找到 ${matches.length} 处。选择结果可跳到对应段落或实验。`
      :'没有匹配的段落。试试「剖切」「宽相等」等短词。';
    results.innerHTML=matches.slice(0,limit).map(match=>`<li>
      <a href="#${escape(match.key)}">
        <span>${escape(match.chapter)} · ${escape(match.section)}</span>
        <strong>${escape(match.title)}</strong>
        <span>${escape(courseSearchExcerpt(match.body,query))}</span>
      </a></li>`).join('');
  }
  input.value=searchQuery;
  if(searchQuery)updateResults();
  input.addEventListener('input',updateResults);
  page.querySelector('form[role="search"]').addEventListener('submit',event=>{
    event.preventDefault();
    results.querySelector('a')?.click();
  });
  for(const link of page.querySelectorAll('[data-course-observe]')){
    const target=readObservation(link.hash.slice(1));
    if(!target)continue;
    const source=link.closest('[data-course-item]');
    const sourceSection=link.closest('[data-course-section]')?.dataset.courseSection;
    link.href='#'+observationAddress(target.id,{...target,returnAddress:courseAddress(active.id,null,
      {section:sourceSection,item:source?.dataset.courseItem})});
  }
  const markRead=page.querySelector('[data-course-read]');
  markRead.addEventListener('click',()=>{
    hasRead=!hasRead;
    markRead.setAttribute('aria-pressed',String(hasRead));
    markRead.textContent=hasRead?'已读本章':'标记本章已读';
    markRead.dispatchEvent(new CustomEvent('course-chapter-read',{bubbles:true,detail:{chapterId:active.id,read:hasRead}}));
  });
  function focusReading(target){
    if (!target?.isConnected) return;
    if(target.tagName==='DETAILS')target.open=true;
    const explanation=target.querySelector('.course-expanded-point');
    if(explanation)explanation.open=true;
    const focusTarget=target.tagName==='DETAILS'?target.querySelector('summary'):target;
    focusTarget.focus({preventScroll:true});
    focusTarget.scrollIntoView({block:'start',behavior:'instant'});
  }
  if (lab) {
    const stage=page.querySelector('[data-course-active-lab]');
    loadCourseLab(stage,active.id,labId,{returnAddress:courseAddress(active.id,labId,requestedSource??{}),item,caseStep});
    requestAnimationFrame(()=>focusReading(page.querySelector('.course-lab-title')));
  } else if(section && section!=='overview'){
    const area=page.querySelector(`[data-course-section="${section}"]`);
    const target=[...area.querySelectorAll('[data-course-item]')].find(node=>node.dataset.courseItem===item);
    requestAnimationFrame(()=>focusReading(target??area.querySelector('h3')));
  } else if(section==='overview'){
    requestAnimationFrame(()=>focusReading(page.querySelector('#course-lesson-title')));
  } else if(focus)page.querySelector('#course-lesson-title').focus({preventScroll:true});
  attachCourseObservationCases(page,lessonCases,(panel,key,step)=>{
    const anchor=key.slice(active.id.length+1);
    const action=panel.querySelector('[data-course-case-action]');
    const next=caseLink(anchor,step);
    if(action&&next)action.href=next.href;
    if(!action)for(const link of panel.querySelectorAll('.course-inline-lab')){
      const linked=parseCourseAddress(link.hash.slice(1));
      if(linked?.labId)link.href=labHref(active.id,linked.labId,{section:'concepts',item:anchor,caseStep:step});
    }
    rememberLearningActivity('case',courseAddress(active.id,null,{section:'concepts',item:anchor,caseStep:step}));
  });
  attachPointDiagram(page, coordinates);
  attachMissingViewFigure(page);
  attachLineLengthFigure(page);
  function captureReading(){
    if(!page.isConnected||lab||typeof window==='undefined')return;
    const boundary=Math.min(200,window.innerHeight*.32);
    const passed=node=>node.getBoundingClientRect().top<=boundary;
    const area=[...page.querySelectorAll('[data-course-section]')].findLast(passed);
    if(!area)return;
    const anchor=[...area.querySelectorAll('[data-course-item]')].findLast(passed);
    rememberReading(active.id,area.dataset.courseSection,anchor?.dataset.courseItem);
  }
  if(typeof window!=='undefined'){
    window.addEventListener('pagehide',captureReading);
    return ()=>{
      captureReading();
      window.removeEventListener('pagehide',captureReading);
    };
  }
}
