import {getProjectionData} from './engine.js?v=20261130-learning-v21-r2';
import {mainDirection, modelOrigin, orientWorkshopModel, unitScale} from './workshop-geometry.js?v=20261202-v29';
import {unpackWorkshopModel} from './workshop-projects.js?v=20261202-v29';
import {markText, normalizeDrawingMetadata} from './workshop-sheet-core.js?v=20261202-v28';

export const comparisonViews = {front:'主视图',top:'俯视图',left:'左视图'};
const originFor = {
  front: ([x,,z]) => [-x,-z],
  top: ([x,y]) => [-x,y],
  left: ([,y,z]) => [y,-z],
};
const values = ['l','w','h'];
const format = number => Number(number.toFixed(3)).toString();
const holeMeasures={diameter:'孔径',depth:'孔深',counterDiameter:'沉孔孔径',counterDepth:'沉孔深度'};
const holeNames={through:'通孔',blind:'盲孔',counterbore:'阶梯沉孔',countersink:'锥形沉孔'};
const annotationNames={distance:'距离',line:'棱线投影长',angle:'夹角',radius:'半径',diameter:'直径',hole:'加工孔说明',datum:'基准',tolerance:'几何公差'};
const cutModes={full:'全剖',half:'半剖',step:'阶梯剖',local:'局部剖',removed:'移出断面',coincident:'重合断面'};
const escape=text=>String(text).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const compact=parts=>parts.filter(Boolean).join(' · ');
const rounded=value=>Array.isArray(value)?value.map(rounded):typeof value==='number'?Number(format(value)):value;
const vectorText=(vector,scale=1)=>Array.isArray(vector)?vector.map(value=>format(value*scale)).join('，'):'';
const comparable=value=>Array.isArray(value)?value.map(comparable):value&&typeof value==='object'
  ?Object.fromEntries(Object.keys(value).sort().map(key=>[key,comparable(value[key])])):rounded(value);
const same=(a,b)=>JSON.stringify(comparable(a))===JSON.stringify(comparable(b));

function compareEntries(first,second,key,describe) {
  const remaining=second.map((item,index)=>({item,index,key:key(item,index)}));
  const changes=[];
  for(const [index,item] of first.entries()) {
    const a=describe(item,index,'a');
    const match=remaining.findIndex(entry=>entry.key===key(item,index));
    if(match<0){changes.push({label:a.label,kind:'removed',before:a.text});continue;}
    const {item:other,index:otherIndex}=remaining.splice(match,1)[0];
    const b=describe(other,otherIndex,'b');
    if(!same(a.compare,b.compare))changes.push({label:b.label,kind:'changed',before:a.text,after:b.text});
  }
  for(const {item,index} of remaining){
    const b=describe(item,index,'b');
    changes.push({label:b.label,kind:'added',after:b.text});
  }
  return changes;
}

function compareBores(first,second) {
  return compareEntries(first.model?.workshopHoles??[],second.model?.workshopHoles??[],hole=>hole.id,(hole,index,version)=>{
    const record=version==='a'?first:second;
    const unit=unitScale(record.unit);
    const origin=record.model?.workshopFrameOrigin??record.model?.origin??[0,0,0];
    const entry=hole.entry?.map((value,axis)=>(value+origin[axis])*unit);
    const size=Object.fromEntries(Object.keys(holeMeasures).filter(name=>Number.isFinite(hole[name])).map(name=>[name,hole[name]*unit]));
    return {label:`加工孔 ${index+1}`,compare:{type:hole.type,entry,direction:hole.direction,size,review:Boolean(hole.uncertainDepth)},
      text:compact([holeNames[hole.type],entry&&`孔口 XYZ (${vectorText(entry)}) mm`,hole.direction&&`轴向 (${vectorText(hole.direction)})`,
        ...Object.entries(size).map(([name,value])=>`${holeMeasures[name]} ${format(value)} mm`),hole.uncertainDepth&&'孔深待核对'])};
  });
}

function drawingCuts(record) {
  return [...(record.sections?.length?record.sections:record.section?[record.section]:[]),...(record.contourProfiles??[])];
}

function compareCuts(first,second) {
  return compareEntries(drawingCuts(first),drawingCuts(second),(cut,index)=>`${cut.kind??'section'}:${cut.id??cut.label??index}`,(cut,index,version)=>{
    const record=version==='a'?first:second;
    const {spec={}}=cut;
    const profile=cut.kind==='profile';
    const mode=spec.controls?.['expression-kind']??spec.mode;
    const unit=unitScale(record.unit);
    const depth=Number.isFinite(spec.depth)?profile?spec.depth*unit:spec.depth*100:null;
    const plane=spec.frame?.n?vectorText(spec.frame.n):spec.direction;
    const position=Number.isFinite(spec.second)?`第二段 ${format(spec.second*100)}%`:'';
    const split=Number.isFinite(spec.split)?`转折 ${format(spec.split*100)}%`:'';
    const placement=record.states?.sheet?.pageRequests?.[`${profile?'profile':'section'}:${cut.id??cut.label}`];
    const included=profile?record.states?.sheet?.showProfiles!==false:record.states?.sheet?.showSection!==false;
    const excluded=!included||record.states?.sheet?.excludedSections?.includes(cut.id??cut.label);
    return {label:cut.name||cut.label||`剖切 ${index+1}`,
      compare:{name:cut.name,spec,depth,placement,excluded,review:cut.review??cut.requiresReview},
      text:compact([cutModes[mode]??(profile?'移出断面':'剖视'),plane&&`方向 ${plane}`,
        depth!==null?`位置 ${format(depth)}${profile?' mm':'%'}`:'',mode==='step'&&position,mode==='step'&&split,
        placement&&`指定第 ${placement} 页`,excluded?'排除出图':'已纳入出图',cut.review||cut.requiresReview&&'待复核'])};
  });
}

function compareTitleBlock(first,second) {
  const title=record=>{
    const values=record.states?.sheet??{};
    return {title:values.title??record.model?.name??'',...normalizeDrawingMetadata(values.metadata),
      paperKind:values.paperKind??'A4',requestedScale:values.requestedScale??'fit'};
  };
  const a=title(first),b=title(second);
  const labels={title:'图纸标题',drawingNumber:'图号',material:'材料',requirements:'技术要求',paperKind:'纸张',requestedScale:'图纸比例设置'};
  const scale={fit:'适合页面','2':'2∶1','1':'1∶1','.5':'1∶2','.2':'1∶5','.1':'1∶10'};
  return Object.entries(labels).filter(([key])=>a[key]!==b[key]).map(([key,label])=>({
    label,kind:'changed',before:key==='requestedScale'?scale[a[key]]??a[key]:a[key],after:key==='requestedScale'?scale[b[key]]??b[key]:b[key],
  }));
}

function compareAnnotations(first,second) {
  const key=mark=>{
    const prefix=`${mark.view}:${mark.kind}`;
    if(mark.featureId||mark.datum)return prefix+':'+(mark.featureId??mark.datum);
    return prefix+':'+JSON.stringify(rounded(mark.points??[]));
  };
  const firstMarks=first.states?.sheet?.marks??[], secondMarks=second.states?.sheet?.marks??[];
  const firstIds=new Set(firstMarks.map(mark=>mark.id).filter(Boolean));
  const sharedIds=new Set(secondMarks.map(mark=>mark.id).filter(id=>firstIds.has(id)));
  const identifier=mark=>sharedIds.has(mark.id)?mark.id:key(mark);
  return compareEntries(firstMarks,secondMarks,identifier,(mark,index,version)=>{
    const unit=unitScale((version==='a'?first:second).unit);
    return {label:`${comparisonViews[mark.view]??'图样'} · ${annotationNames[mark.kind]??'标注'} ${index+1}`,
      compare:{...mark,id:undefined,display:markText(mark,unit)},
      text:compact([markText(mark,unit),mark.points?.length&&`关联点 ${mark.points.map(point=>'('+vectorText(point,unit)+')').join('、')} mm`,
        mark.labelDelta&&`文字偏移 (${vectorText(mark.labelDelta,unit)}) mm`,
        Number.isFinite(mark.lineDelta)&&`尺寸线偏移 ${format(mark.lineDelta*unit)} mm`,
        Number.isFinite(mark.rotation)&&`朝向 ${format(mark.rotation*180/Math.PI)}°`,mark.side&&`尺寸线侧 ${mark.side>0?'正':'负'}`,mark.review&&'待复核'])};
  });
}

function compareHoleSizes(before,after) {
  const first=before.model?.workshopHoles??[];
  const second=new Map((after.model?.workshopHoles??[]).map(hole=>[hole.id,hole]));
  return first.flatMap((hole,index)=>{
    const next=second.get(hole.id);
    if(!next)return [];
    return Object.entries(holeMeasures).flatMap(([key,label])=>{
      if(!Number.isFinite(hole[key])||!Number.isFinite(next[key]))return [];
      const a=hole[key]*unitScale(before.unit), b=next[key]*unitScale(after.unit);
      const delta=Number(format(b-a));
      return delta?[{label:`加工孔 ${index+1} ${holeNames[next.type]??''} · ${label}`,a,b,delta}]:[];
    });
  });
}

function physicalProjection(record, direction, view) {
  const model = unpackWorkshopModel(record.model);
  if (!model) throw new Error('这个版本没有可以对比的立体模型。');
  const oriented = orientWorkshopModel(model,direction);
  try {
    const {d,views} = getProjectionData(oriented);
    const unit = unitScale(record.unit);
    const origin = originFor[view](modelOrigin(oriented));
    const toPhysical = point => point.map((value,index)=>(value+origin[index])*unit);
    return {
      size:values.map(key=>d[key]*unit),
      edges:views[view].map(({a,b,visible})=>({a:toPhysical(a),b:toPhysical(b),visible})),
    };
  } finally {
    if (oriented !== model) oriented.geometry?.dispose();
    if (!record.model.builtin) model.geometry?.dispose();
  }
}

export function compareProjectModels(before,after,requestedView) {
  const view = Object.hasOwn(comparisonViews,requestedView) ? requestedView : 'front';
  const direction = mainDirection(before.direction);
  return {
    view,direction,
    before:physicalProjection(before,direction,view),
    after:physicalProjection(after,direction,view),
    holeChanges:compareHoleSizes(before,after),
    drawingChanges:[
      ['加工孔',compareBores(before,after)],['剖切与断面',compareCuts(before,after)],
      ['标题栏与版面',compareTitleBlock(before,after)],['图纸标注',compareAnnotations(before,after)],
    ],
  };
}

function changesMarkup(groups) {
  const rendered=groups.filter(([,changes])=>changes.length);
  if(!rendered.length)return '<p>加工孔、剖切、标题栏与标注没有记录到差异。</p>';
  const status={changed:'修改',added:'增加',removed:'删除'};
  return rendered.map(([label,changes])=>`<table><caption>${label}改动 · ${changes.length} 项</caption>
    <thead><tr><th scope="col">项目</th><th scope="col">A 基准</th><th scope="col">B 对照</th></tr></thead>
    <tbody>${changes.map(change=>`<tr><th scope="row">${status[change.kind]} · ${escape(change.label)}</th>
      <td>${escape(change.before||'—')}</td><td>${escape(change.after||'—')}</td></tr>`).join('')}</tbody></table>`).join('');
}

export function comparisonMarkup(result) {
  const {view,before,after,holeChanges=[],drawingChanges=[]} = result;
  const colors = ['#225a9b','#b34e1d'];
  const dimensions = ['长','宽','高'];
  const bounds = [0,0,0,0];
  for (const {edges} of [before,after]) {
    for (const edge of edges) {
      for (const [x,y] of [edge.a,edge.b]) {
        bounds[0] = Math.min(bounds[0],x);
        bounds[1] = Math.min(bounds[1],y);
        bounds[2] = Math.max(bounds[2],x);
        bounds[3] = Math.max(bounds[3],y);
      }
    }
  }
  const width = 540, height = 240;
  const scale = Math.min((width-64)/Math.max(bounds[2]-bounds[0],1),(height-54)/Math.max(bounds[3]-bounds[1],1));
  const x = value => format(width/2+(value-(bounds[2]+bounds[0])/2)*scale);
  const y = value => format(height/2+(value-(bounds[3]+bounds[1])/2)*scale);
  const lineLayers = [before,after].map(({edges},index) =>
    `<g stroke="${colors[index]}" stroke-width="1.6" stroke-linecap="round" opacity="${index ? .75 : .92}">
      ${edges.map(({a,b,visible})=>`<line x1="${x(a[0])}" y1="${y(a[1])}" x2="${x(b[0])}" y2="${y(b[1])}"${visible?'':' stroke-dasharray="4 3"'} />`).join('')}
    </g>`).join('');
  return `<figure class="project-compare-figure">
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${comparisonViews[view]}同尺度叠图">
      <path d="M 14 ${y(0)} H ${width-14} M ${x(0)} 14 V ${height-14}" fill="none" stroke="#b8c5d2" stroke-dasharray="3 4" />
      ${lineLayers}
    </svg>
    <figcaption><span style="color:${colors[0]}">A 基准</span> <span style="color:${colors[1]}">B 对照</span> · 按 A 的主视方向，依据两版工程单位和模型原点对齐。</figcaption>
    <table><caption>空间外形尺寸（mm）</caption><thead><tr><th scope="col">方向</th><th scope="col">A</th><th scope="col">B</th><th scope="col">差值 B−A</th></tr></thead>
      <tbody>${values.map((_,index)=>{
        const delta = format(after.size[index]-before.size[index]);
        return `<tr><th scope="row">${dimensions[index]}</th><td>${format(before.size[index])}</td><td>${format(after.size[index])}</td><td>${Number(delta)>0?'+':''}${delta}</td></tr>`;
      }).join('')}</tbody>
    </table>
    ${holeChanges.length?`<table><caption>同一加工孔的尺寸变化（mm）</caption>
      <thead><tr><th scope="col">尺寸</th><th scope="col">A</th><th scope="col">B</th><th scope="col">差值 B−A</th></tr></thead>
      <tbody>${holeChanges.map(({label,a,b,delta})=>`<tr><th scope="row">${label}</th><td>${format(a)}</td><td>${format(b)}</td><td>${delta>0?'+':''}${delta}</td></tr>`).join('')}</tbody>
    </table>`:''}
    ${changesMarkup(drawingChanges)}
  </figure>`;
}
