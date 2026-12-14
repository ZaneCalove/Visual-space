import {foundationDepth} from './course-depth-foundations.js?v=20261129-course-audit';
import {geometryDepth} from './course-depth-geometry.js?v=20261129-course-audit';
import {drawingDepth} from './course-depth-drawings.js?v=20261129-course-audit';
import {developmentDepth} from './course-audit-supplements.js?v=20261129-course-audit';
import {courseItem} from './course-search.js';

export const courseDepth = {...foundationDepth, ...geometryDepth, ...drawingDepth, 'surface-development':developmentDepth};
export const escapeStudyText = value => String(value).replace(/[&<>"']/g, character => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
}[character]));
const escape = escapeStudyText;

export function reasoningMarkup(depth) {
  const {reasoning, table, note} = depth;
  return `
    <ol class="course-derivation">${reasoning.map(({title,text},index) =>
      `<li data-course-item="${courseItem('derive',index)}" tabindex="-1"><h4>${escape(title)}</h4><p>${escape(text)}</p></li>`).join('')}</ol>
    <div class="course-table-scroll" data-course-item="comparison" tabindex="0" role="region" aria-label="${escape(table.title)}">
      <table class="course-reasoning-table">
        <caption>${escape(table.title)}</caption>
        <thead><tr>${table.headers.map(header => `<th scope="col">${escape(header)}</th>`).join('')}</tr></thead>
        <tbody>${table.rows.map(([heading,...cells]) => `<tr><th scope="row">${escape(heading)}</th>${cells.map(
          cell => `<td>${escape(cell)}</td>`).join('')}</tr>`).join('')}</tbody>
      </table>
    </div>
    ${note ? `<aside class="course-note" data-course-item="conditions" tabindex="-1"><h4>留意适用条件</h4><p>${escape(note)}</p></aside>` : ''}`;
}

export function checkpointsMarkup(checkpoints, openStep) {
  return `<ol class="course-checkpoints">${checkpoints.map(({title,look,why,expect},index) =>
    `<li><details data-course-item="${courseItem('step',index)}"><summary>${escape(title)}</summary><p>${escape(look)}</p>
      <dl><div><dt>为什么这样做</dt><dd>${escape(why)}</dd></div>
      <div><dt>怎样校核</dt><dd>${escape(expect)}</dd></div></dl>${openStep?.(index) ?? ''}
    </details></li>`).join('')}</ol>`;
}

const workspaceSteps = {
  'point-line-plane': [
    {title:'从图线找到空间棱', look:'在棱线追踪中点三视图中的一条线，或用「从列表选投影线」选中它。', why:'画面上的线可能来自可见棱、被遮挡的棱或几条棱的重合投影。', expect:'选中后，立体及另外两幅图会亮出与它有关的位置。'},
    {title:'比较重合的棱', look:'选择一条重合投影，用「对应的空间棱」切换，也可切换重合时的选线优先级。', why:'同一个纸面位置可能有多个空间对象，投影的两个坐标相同仍可能有不同深度。', expect:'纸面上的选线位置不变，三维中高亮的棱可能改变。'},
    {title:'核对可见性', look:'先看橙色实线和紫色虚线分别对应的空间段，再找蓝色遮挡面。', why:'可见性取决于沿该观察方向先遇到哪一片面。', expect:'同一条棱在不同视图或不同位置可能有不同的虚实关系。'},
  ],
  'missing-view': [
    {title:'把候选放回原题', look:'打开「两视图原稿」，查看随模型带过来的主视和左视轮廓。再到「剖切与投影」看当前实体。', why:'原稿记录的是题目给出的约束，工作模型记录的是你选中的一种解释。', expect:'主、左轮廓仍完整。俯视能显示是否少了一角。'},
    {title:'按横截面复核缺角', look:'选择由上方观察的全剖，并把切面放在高度中间。', why:'例题的缺角沿高度贯通。水平截面的边界应和俯视外轮廓相符。', expect:'方案 B 的截面仍为带一个角口的 L 形。'},
    {title:'汇总三视图', look:'打开「标注与图纸」。同时核对主、俯、左视的外形和投影对应。', why:'使用同一个立体生成三幅图，可以回查补画的线是否和实体相符。', expect:'主、左保持 40 × 20 mm 的外形包络。俯视范围为 40 × 40 mm，方案 B 的一个角缺料。'},
  ],
};

function sleeveCheckpoints({mode,flange,cut,part,profile}) {
  const steps={
    views:['比较主视、俯视和左视','转动立体，依次看凸缘、安装肩面和通孔。','俯视显示同心内外圆，轴向高度可从主视读出。'],
    section:['核对切面实际经过的材料',cut||profile?'对照截面实形和三视图上的截交线。':'对照 A–A 轴向剖视与俯视图上的切面位置。',
      cut<5 ? `这条切线在孔中有开口宽约 ${Number((2*Math.sqrt(25-cut**2)).toFixed(2))} mm。` :
        '切面无正宽的孔口。沿轴恢复剖切时，Ø10 通孔会重新显出。'],
    dimensions:['从肩面定位尺寸','在尺寸图上找凸缘厚度、小外圆长度和孔径。',`凸缘厚 ${flange} mm，小外圆长度 16 mm，内孔为 Ø10。`],
    tolerance:['对照通孔轴线和安装肩面','读图纸的技术要求，找孔和肩面的基准 A。','Ø10 通孔轴线相对基准 A 的圆柱形垂直度公差带为 Ø0.10 mm。'],
    sheet:['检查图幅、比例与出图','在整张工程图核对视图和剖视的位置，可保留样图到我的工程。',`装入的零件总高为 ${16+flange} mm，图纸比例只改变纸上大小。`],
    assembly:['追踪装配位置','在装配列表中选择零件，随后使用分解功能核对它们的位置。',`${part==='all'?'底板托住导套，插销穿入通孔。':'继续从讲义里选中的零件观察。'}按示例装配位置，销杆伸出底板 ${9-flange} mm。`],
  };
  const [title,look,expect]=steps[mode];
  return [{title,look,expect,why:'同一套几何参数从讲义带入工作台，可逐项对照实体、视图及标注。'}];
}

export function mountStudyPanel(root, {lesson, interaction, stage, step = 0, stepChanged, stepOpened, coordinates, applyCoordinates, tools = [], returnAddress, caseContext,linkedCase,shaft}) {
  const depth = courseDepth[lesson.id];
  const modelCheck = [
    {title:'分别看三个方向',look:'切换主、俯、左视，找相同转角在三幅图中的对应位置。',why:'三幅图来源于当前这个立体。每幅图只记录两个坐标。',expect:'主俯同长，主左同高，俯左同宽。'},
    {title:'对照上一工具的修改',look:'再切换轴测观察，找出加工或割补影响的表面。',why:'删去或增加一个面，会改变它所在位置的轮廓或遮挡关系。',expect:'跟踪同一条边，能说明它在各视图中是实线、虚线还是积聚。'},
  ];
  const linkedSteps=linkedCase?.workbench==='cut'?[{title:'核对同一个截平面',look:'找到切面内三点，核对它们和讲义坐标对应。改变法向偏移或重新输入三个点。',why:'三个不共线的点能唯一确定一个截平面。',expect:'工具在讲义所选切位开始，截线实时随新切位更新。'}]:
    linkedCase?.workbench==='intersection'?[{title:'继续用讲义里的两圆柱取点',look:'核对辅助平面的 Y 位置。转动立体或改变 Y，跟踪同一曲线上的空间点。',why:'每个相贯点都在两曲面上。用同一层可以分别确定这两张表面给出的坐标。',expect:'两圆柱仍保持讲义里的直径与位置。'}]:null;
  const shaftSteps=shaft?[{title:'对照当前阶梯轴与轴套',look:'观察轴端、轴肩和槽口。可打开剖切、图纸或分解视图检查细节。',why:'入口几何限定了轴套能否到达肩面，配合轴段仍由公称直径决定。',expect:'带入的尺寸与讲义实验面板相同。'}]:null;
  const checkpoints = linkedSteps??shaftSteps??(caseContext ? sleeveCheckpoints(caseContext) : stage === 'workshop'
    ? workspaceSteps[lesson.id] ?? (interaction.page === 'workshop' ? depth.checkpoints : modelCheck)
    : stage === 'lab' && interaction.page !== 'lab' ? modelCheck : depth.checkpoints);
  const picked = Math.max(0,Math.min(checkpoints.length - 1,step));
  root.innerHTML = `
    <div class="course-bridge-heading">
      <div><p>例题工作区</p><h2>${shaft?'阶梯轴与轴套':caseContext?'凸缘导套制图':escape(lesson.title)}</h2></div>
      <a data-observe-return href="#${escape(returnAddress??'course/'+lesson.id)}">${caseContext?'返回导套实验':'返回讲义观察位置'}</a>
    </div>
    <details class="course-study-panel" open>
      <summary>观察步骤与讲义对照</summary>
      <div class="course-study-inner">
        <p class="course-study-sample">${shaft?`轴端 C${shaft.chamfer}、轴肩 R${shaft.fillet}、槽宽 ${shaft.groove} mm`:caseContext?`凸缘 Ø28 × ${caseContext.flange} mm · 小外圆 Ø20 × 16 mm · Ø10 通孔`:linkedCase?.workbench==='intersection'?`Ø60 大柱与 Ø30 单侧支管 · Y＝${Number((linkedCase.seed.offset*10).toFixed(3))} mm`:linkedCase?.workbench==='cut'?'延续讲义选中的形体与平面':escape(interaction.sample)}</p>
        <div class="course-study-step" data-study-step role="region" aria-label="当前观察步骤"></div>
        ${coordinates && applyCoordinates ? `<form class="course-study-coordinates">
          <fieldset><legend>现场坐标</legend>
          <div>${['x','y','z'].map(axis => `<label>${axis.toUpperCase()}（mm）
            <input name="${axis}" type="number" min="8" max="50" step="1" required value="${coordinates[axis]}"></label>`).join('')}</div>
          <button type="submit">应用坐标</button></fieldset>
        </form>` : ''}
        <section class="course-live-values" aria-label="工具当前输出" data-study-live hidden>
          <h3>工具当前输出</h3><dl aria-live="polite" aria-atomic="true"></dl>
        </section>
        ${tools.length ? `<div class="course-workbench-tools">${tools.map(([id,label]) =>
          `<button type="button" data-study-tool="${id}">${escape(label)}</button>`).join('')}</div>` : ''}
        ${caseContext||linkedCase||shaft?'':`<details class="course-example-context"><summary>回看例题条件和结果</summary>
          <p>${escape(lesson.example.given)}</p><p>${escape(lesson.example.result)}</p>
          <p><strong>校核</strong> ${escape(lesson.example.check)}</p>
        </details>`}
      </div>
    </details>`;
  const steps = root.querySelector('[data-study-step]');
  const live = root.querySelector('[data-study-live]');
  let index = picked;
  let lastReport;
  function showStep() {
    const {title,look,why,expect} = checkpoints[index];
    steps.innerHTML = `<div class="course-step-count">观察步骤 ${index+1} / ${checkpoints.length}</div>
      <h3>${escape(title)}</h3><p>${escape(look)}</p>
      <p class="course-step-check"><strong>应看到</strong> ${escape(expect)}</p>
      <details><summary>为什么这样做</summary><p>${escape(why)}</p></details>
      <div class="course-step-actions">
        <button type="button" data-step-change="-1" ${index===0?'disabled':''}>上一步</button>
        <button type="button" data-step-change="1" ${index===checkpoints.length-1?'disabled':''}>下一步</button>
      </div>`;
    stepOpened?.(index);
  }
  steps.addEventListener('click', event => {
    const button = event.target.closest('[data-step-change]');
    if (!button || button.disabled) return;
    const direction = button.dataset.stepChange;
    index += Number(direction);
    stepChanged?.(index);
    showStep();
    const nextButton = steps.querySelector(`[data-step-change="${direction}"]:not(:disabled)`);
    (nextButton ?? steps.querySelector('[data-step-change]:not(:disabled)'))?.focus({preventScroll:true});
  });
  root.querySelector('.course-study-coordinates')?.addEventListener('submit', event => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    applyCoordinates(Object.fromEntries(['x','y','z'].map(axis => [axis,Number(fields.get(axis))])));
  });
  showStep();
  return rows => {
    const trimmed = rows?.filter(row => row.length===2 && row[1]!==undefined) ?? [];
    const output = JSON.stringify(trimmed);
    if (output === lastReport) return;
    lastReport = output;
    live.hidden = trimmed.length === 0;
    live.querySelector('dl').innerHTML = trimmed.map(([label,value]) =>
      `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join('');
  };
}
