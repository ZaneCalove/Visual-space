import {effectiveSheetMarks} from './workshop-sheet-core.js?v=20261202-v28';
import {meshDiagnosticSummary} from './mesh-diagnostics.js';

const viewNames={front:'主视图',top:'俯视图',left:'左视图'};
const sizeKinds=new Set(['distance','line','angle','radius','diameter','radiusPoints','diameterPoints','hole']);
const unitText=value=>Number(value.toFixed(4)).toString();

export function validSheetCutSource(entry) {
  const {source,label}=entry ?? {};
  const xy=point=>Array.isArray(point)&&point.length===2&&point.every(Number.isFinite);
  const pattern=entry?.kind==='profile'?/^([I-L])–\1$/:/^([A-H])–\1$/;
  return Boolean(source&&Object.hasOwn(viewNames,source.view)&&pattern.test(label ?? '')&&
    Array.isArray(source.points)&&[2,4].includes(source.points.length)&&source.points.every(xy)&&
    xy(source.direction)&&Math.abs(Math.hypot(...source.direction)-1)<=1e-6);
}

export const sheetManualKeys=['representation','unit','dimensions','linework'];

export function sheetExportReadiness(rows,confirmed,omissions=[]) {
  const issues=rows.filter(row=>row.tone==='issue');
  const manual=rows.filter(row=>row.tone==='manual'&&!confirmed.has(row.key));
  return {ready:issues.length===0&&manual.length===0,issues,manual,omissions};
}

export function sheetReviewKey(svg) {
  let hash=2166136261;
  for(let i=0;i<svg.length;i++) hash=Math.imul(hash^svg.charCodeAt(i),16777619);
  return `${svg.length}-${(hash>>>0).toString(36)}`;
}

export function sheetCheckGroups({worksheet, marks, data, title, unit, calibratedUnit, storedCuts,
  sectionsOn, excludedCuts, desiredCuts, storedProfiles=[], profilesOn=false, excludedProfiles=0,
  cutLoading, guides, holes, assemblyOn, assemblyCount, layoutFindings,pageLedger,pageCount,meshDiagnostics}) {
  const expression=[], dimensions=[], linework=[];
  const groups=[{label:'表达',rows:expression},{label:'尺寸',rows:dimensions},{label:'图线',rows:linework}];
  const add=(group,tone,label,detail,action=null)=>group.push({tone,label,detail,action});
  const manual=(group,key,label,detail,action)=>group.push({tone:'manual',key,label,detail,action});
  const auto=(group,label,detail,action)=>add(group,'notice',label,detail,action);
  const issue=(group,label,detail,action)=>add(group,'issue',label,detail,action);
  const good=(group,label,detail,action)=>add(group,'checked',label,detail,action);
  const view=view=>({kind:'view',view});
  const field=key=>({kind:'field',key});
  const cut={kind:'cut'};
  const contour={kind:'cut',mode:'contour'};

  const missingViews=Object.keys(viewNames).filter(view=>!data.views[view]?.length);
  if(missingViews.length) {
    issue(expression,'投影图没有图线',`${missingViews.map(key=>viewNames[key]).join('、')}未生成图线。打开对应视图核对当前模型及观察方向。`,view(missingViews[0]));
  } else {
    good(expression,'三幅投影都已入图','主视、俯视和左视均有图线。',view('front'));
  }
  const meshIssues=meshDiagnosticSummary(meshDiagnostics);
  if(meshIssues)issue(expression,meshDiagnostics.stage==='source'?'原网格需复核':'导入网格需复核',
    `${meshIssues}。请查看标记位置，并核对剖视、填充和相关尺寸。`,{kind:'mesh'});
  if(!title.trim()) auto(expression,'使用模型名称作为图名','可以填写与本次作业对应的图纸标题。',field('title'));
  if(cutLoading) {
    auto(expression,'正在计算剖视','剖视与来源标记生成后会自动更新检查。',field('section'));
  } else if(!sectionsOn) {
    auto(expression,'已关闭剖视输出','如需表达孔底或保留部分的内部结构，可选择加入剖视。',field('section'));
  } else {
    const recover=storedCuts.filter(entry=>entry.review||!entry.svg).length;
    if(recover) issue(expression,`${recover} 张剖视需要重新设置`,'这些剖视暂不出图。可调整剖切位置，再回图纸检查。',cut);
    if(excludedCuts) auto(expression,`${excludedCuts} 张剖视已取消勾选`,'取消勾选的剖视会保留在工程中，可以在打印设置重新加入。',field('section-list'));
    const printed=worksheet.printedSections.length;
    if(printed) good(expression,`已排入 ${printed} 张剖视`,'在打印预览中核对剖视和三视图的配合。',{kind:'paper'});
    if(desiredCuts>printed) issue(expression,`${desiredCuts-printed} 张剖视超出当前排版容量`,'可在纸面设置中取消其他剖视或移出断面，再重新检查。',field('section-list'));
    else if(!printed&&!recover&&!excludedCuts) issue(expression,'尚无可出图的剖视','目前没有成功排入剖视。设置切面，使切面穿过实体。',cut);
  }
  const printedProfiles=worksheet.printedProfiles??[];
  if(storedProfiles.length&&profilesOn) {
    const stale=storedProfiles.filter(entry=>entry.review||!entry.svg).length;
    if(stale) issue(expression,`${stale} 张移出断面待复核`,'在截交线工作台重新定位切面，再保存到图纸。',contour);
    if(excludedProfiles) auto(expression,`${excludedProfiles} 张移出断面已取消勾选`,'断面保留在工程，可重新勾选加入图纸。',field('profile-list'));
    if(printedProfiles.length) good(expression,`已排入 ${printedProfiles.length} 张移出断面`,'示出截平面内的实形，图上标有各自比例和外包尺寸。',{kind:'paper'});
  } else if(storedProfiles.length) {
    auto(expression,'已关闭移出断面输出','原断面仍可在工程中重新打开。',field('profiles'));
  }
  if(assemblyCount>0) {
    if(!assemblyOn) auto(expression,'已关闭装配明细','当前装配图不输出零件标号和明细表。',field('assembly'));
    else if(worksheet.printedAssemblyCount<assemblyCount) {
      issue(expression,'当前幅面只列出了部分零件',`已列 ${worksheet.printedAssemblyCount} 项，共 ${assemblyCount} 项。请复核其余零件的序号和数量是否已另行表达。`,{kind:'paper'});
    } else {
      good(expression,`装配明细已完整排入 ${assemblyCount} 项`,'沿各页的零件编号和明细表核对名称、数量。',field('assembly-plan'));
    }
  }
  manual(expression,'representation','内外结构是否交代完整','沿三幅图检查台阶、孔和槽。单靠外形难以辨认孔底时，再检查剖视或详图。',view('front'));

  if(!worksheet.fits) {
    issue(dimensions,'所选比例在当前图幅放不下',`图纸采用实际比例 ${worksheet.sheetScale}。若题目指定比例，可以调整图幅或视图内容。`,field('scale'));
  } else {
    good(dimensions,`纸面比例 ${worksheet.sheetScale}`,'图纸已标出实际比例。打印时选择实际大小，对照 50 mm 校准尺。',{kind:'paper'});
  }
  if(worksheet.clampedDetails) {
    auto(dimensions,`${worksheet.clampedDetails} 张详图的放大倍数受图幅限制`,'详图上已标出实际比例。核对它能否清楚表达目标部位。',{kind:'paper'});
  }
  if(Number.isFinite(calibratedUnit)&&Math.abs(unit-calibratedUnit)>Math.max(1e-8,calibratedUnit*1e-8)) {
    auto(dimensions,'工程单位与原模型标定不同',`当前 1 模型单位是 ${unitText(unit)} mm，原模型标定为 ${unitText(calibratedUnit)} mm。请核对改动是否符合实物尺寸。`,field('units'));
  }
  manual(dimensions,'unit',`确认 1 模型单位 = ${unitText(unit)} mm`,'用一道已知尺寸或实物长度对照。模型单位换算会影响整张图上的数值。',field('units'));
  const effective=effectiveSheetMarks(marks);
  const printedMarks=new Set(effective);
  const numericCount=effective.filter(mark=>sizeKinds.has(mark.kind)).length;
  if(!numericCount) issue(dimensions,'图纸上还没有尺寸标注','请在表达形状最清楚的视图上标出所需长度、孔径或角度。',{kind:'measure'});
  else good(dimensions,`已排入 ${numericCount} 条尺寸或角度`,'系统只统计已进入图纸的标注。', {kind:'measure'});
  marks.forEach((mark,index)=>{
    if(printedMarks.has(mark))return;
    issue(dimensions,`${viewNames[mark.view]??'视图'}第 ${index+1} 条标注待复核`,
      mark.review||`请先为这个公差添加有效基准 ${mark.reference}。`,{kind:'mark',index});
  });
  const knownHoles=holes.filter(hole=>!hole.uncertainDepth);
  if(knownHoles.length) {
    const counted=new Set(effective.filter(mark=>mark.kind==='hole').map(mark=>mark.featureId));
    const count=knownHoles.filter(hole=>counted.has(hole.id)).length;
    if(count===knownHoles.length) good(dimensions,`${count} 个已知加工孔有关联说明`,'仍需人工核对孔位及基准。',{kind:'measure'});
    else auto(dimensions,`${count} / ${knownHoles.length} 个已知加工孔有关联说明`,'图上可能已用手动尺寸表达。核对孔径、孔位，以及盲孔深度或沉孔尺寸。',{kind:'measure',mode:'hole'});
  }
  manual(dimensions,'dimensions','确认定形、定位和总体尺寸','孔径说明有多大，孔位尺寸说明在哪里。整体长、宽、高读起来应有清楚的基准，避免重复标注。',{kind:'measure'});

  if(guides) auto(linework,'教学投影辅助线会一起导出','当前打开了 OX 和对应辅助线。按图样用途决定是否保留。',field('guides'));
  else good(linework,'未输出教学辅助线','整张图保留模型图线和已添加的制图标记。',field('guides'));
  if(worksheet.missingBoreAxes)issue(linework,`${worksheet.missingBoreAxes} 条加工孔轴线待复核`,
    '记录中缺少有效的轴向、孔深或孔位。可回精细建模核对加工记录。',{kind:'paper'});
  for(const entry of worksheet.printedSections) {
    if(!validSheetCutSource(entry)) issue(linework,`${entry.name||'剖视图'}缺少可用的来源标记`,'可以重新保存剖切位置，使来源视图带上剖切路径和观察方向。',cut);
  }
  const linked=worksheet.printedSections.filter(validSheetCutSource);
  if(linked.length) good(linework,`${linked.length} 张剖视带来源标记`,'查看原视图里的路径、观察箭头和对应编号。',{kind:'source',label:linked[0].label});
  for(const entry of printedProfiles) {
    if(validSheetCutSource(entry)) good(linework,`${entry.label} 断面带来源标记`,'查看标准视图上的截切位置和观察方向。',{kind:'source',label:entry.label});
    else auto(linework,`${entry.label} 断面采用辅助方向`,'在截交线中打开该断面，可查看截平面和对应投影。',field('profile-list'));
  }
  manual(linework,'linework','确认虚实、中心线和剖面线','顺着观察方向核对被遮挡的轮廓。确认圆孔中心线、剖面线与相邻部件的表达清楚。',view('top'));

  if(pageLedger){
    const pages=[];
    groups.push({label:'出图内容',key:'pages',rows:pages});
    const printed=pageLedger.filter(item=>item.state==='printed');
    if(printed.length)good(pages,`${printed.length} 张附图已排入 ${pageCount} 页`,'可在页码清单中逐张核对排入位置、实际比例和预览。',field('page-plan'));
    for(const item of pageLedger){
      if(['review','unavailable','overflow'].includes(item.state))issue(pages,`${item.name}暂未排入`,item.reason??'返回工作台确认后重新保存。',field('page-plan'));
      if(item.deferred)auto(pages,`${item.name}已顺延到第 ${item.page} 页`,'原指定页空间有限，请在输出页核对。',field('page-plan'));
    }
  }
  if(layoutFindings) {
    const rows=[];
    const layoutAction={kind:'paper'};
    groups.push({label:'纸面布局',key:'layout',rows});
    if(!layoutFindings.length) {
      good(rows,'当前图纸布局通过检查','三视图与标注位于图框内，未发现标注文字重叠或压住模型图线。',layoutAction);
    }
    for(const {type,item,box,part,other,area,where,slot,page} of layoutFindings) {
      const mark=Number.isInteger(item.index);
      const name=(pageCount>1?`第 ${page} 页 · `:'')+(mark?`第 ${item.index+1} 条标注`:item.name);
      const action={kind:'layout',box,index:item.index,part,slot};
      const adjustment=mark?'定位后拖动文字或尺寸线，也可以用方向键微调。':'定位后核对纸面，尝试加大图幅或缩小比例。';
      if(type==='frame') issue(rows,`${name}超出图框`,adjustment,action);
      if(type==='area') issue(rows,`${name}进入${area}`,adjustment,action);
      if(type==='labels') issue(rows,`第 ${item.index+1}、${other.index+1} 条标注文字重叠`,adjustment,action);
      if(type==='fixed-label') issue(rows,`${name}盖住${where}`,adjustment,action);
      if(type==='line') issue(rows,`${name}文字压住图线`,`${where}经过文字区域。${adjustment}`,action);
    }
  }
  return groups;
}
