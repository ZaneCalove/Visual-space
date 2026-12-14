import {courseAddress,courseSections} from './course-address.js';

const sectionNames=Object.fromEntries(courseSections);
const canonical=value=>String(value).normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu,'');
const label=(topic,position)=>topic+'-'+(position+1);
export const courseItem=label;

const alternateTerms={
  'first-angle':[
    ['concepts','concept-3','长对正 高平齐 宽相等 三等关系 三视图对齐 长对齐 高度对齐 等宽'],
    ['concepts','concept-2','第一角摆放 俯视在下面 俯视图在下面 左视在右边 第三角区别'],
    ['reasoning','derive-2','OX轴 轴上方 轴下方 OX上下 展开方向 y轴在下'],
    ['reasoning','derive-3','45度折线 对宽 传宽 45°转向线'],
    ['example','diagram','点A 动态投影 三视图坐标 同一点上下面'],
  ],
  'point-line-plane':[
    ['checkpoints','trace-edge','边线追踪 棱线判断 看虚线 线型 遮挡面 槽底棱'],
  ],
  'part-drawings':[
    ['experiments','guide-sleeve','凸缘导套 轴向剖切 A4图纸 渐进案例 导向套'],
  ],
  'section-views':[
    ['reasoning','technique-2','台阶剖 阶梯剖切 剖切路径'],
  ],
};

export function createCourseSearchIndex(lessons, depthByChapter, techniquesByChapter, getExperiments, getExperiment, observations={}, additional={}) {
  return lessons.flatMap(lesson=>{
    const {id,summary,concepts,supplement,method,example,pitfalls}=lesson;
    const depth=depthByChapter[id];
    const entries=[];
    function add(section,item,title,body,labId) {
      const aliases=(alternateTerms[id]??[]).find(([area,anchor])=>area===section&&anchor===item)?.[2]??'';
      entries.push({
        key:courseAddress(id,labId,{section,item}), chapter:lesson.title, section:sectionNames[section], title,body,
        titleIndex:canonical(title), index:canonical(title+' '+body), aliasIndex:canonical(aliases),
      });
    }
    function list(section,prefix,items,read=({title,text})=>[title,text]) {
      items.forEach((entry,index)=>add(section,label(prefix,index),...read(entry)));
    }
    add('overview',null,lesson.title,summary+' '+depth.goal);
    const expandedText=entry=>entry?[entry.why,entry.method,entry.check,entry.example.title,entry.example.setup,
      ...entry.example.stages.map(stage=>stage.label+' '+stage.observation)].join(' '):'';
    concepts.forEach(({title,text},index)=>add('concepts',label('concept',index),title,text+' '+expandedText(observations[id]?.[index])));
    (additional[id]??[]).forEach((entry,index)=>add('concepts',label('extension',index),entry.title,entry.summary+' '+expandedText(entry)));
    add('concepts','supplement',supplement.title,supplement.text);
    list('reasoning','derive',depth.reasoning);
    add('reasoning','comparison',depth.table.title,depth.table.headers.join('、')+' · '+depth.table.rows.map(row=>row.join('、')).join('。'));
    if (depth.note) add('reasoning','conditions','适用条件',depth.note);
    list('reasoning','technique',techniquesByChapter[id]??[]);
    list('method','method',method);
    add('example','example',example.title,example.given);
    list('example','example-step',example.steps);
    add('example','result','例题结果与校核',example.result+' '+example.check);
    const diagram=diagrams[id];
    if(diagram) add('example','diagram',...diagram);
    list('pitfalls','pitfall',pitfalls,({mistake,fix})=>[mistake,fix]);
    list('checkpoints','step',depth.checkpoints,({title,look,why,expect})=>[title,[look,why,expect].join(' ')]);
    if(id==='point-line-plane') add('checkpoints','trace-edge','追踪看不见的槽底棱','用同一开槽体找左视虚线，追踪空间棱、重合投影与遮挡面。');
    if(id==='part-drawings') add('experiments','guide-sleeve','凸缘导套制图流程','在同一零件上依次完成选视图、剖切、尺寸、形位公差、工程图和读装配。');
    for(const lab of getExperiments(id)) add('experiments',null,...getExperiment(lab).slice(0,2),lab);
    return entries;
  });
}

const diagrams={
  'first-angle':['移动点 A 看它的三面投影','改动 X、Y、Z，直接对照点 A 关于 OX 轴的上下位置和 45° 转向线。'],
  'point-line-plane':['用直角三角形求实长','由主视投影长与深度差计算空间线段实长和与正立投影面的夹角。'],
  'missing-view':['切换两种相容立体','主、左外轮廓一样，俯视图可以为完整正方形或带缺角。'],
};

const commonQuestions=[
  [/(宽相等|俯.*左.*同宽|长对[齐正]|高平齐|高度对齐|三等|三视图.*对[齐正])/, 'first-angle?section=concepts&item=concept-3'],
  [/(四个分角|坐标.*负|负[yz]|[yz].*负|ox.*[正负]|轴.*前后方)/, 'first-angle?section=concepts&item=extension-1'],
  [/(ox|投影轴|轴上方|轴下方|轴上下)/, 'first-angle?section=concepts&item=concept-4'],
  [/((俯视|俯图).*(下面|下方)|左视.*右(侧|边|方)|第一角.*第三角)/, 'first-angle?section=concepts&item=concept-2'],
  [/((主视|俯视|左视).*(补|求|画).*(主视|左视|俯视|第三)|两视图补全|补俯视|补主视|补左视)/, 'missing-view?section=concepts&item=concept-1'],
  [/(线面相交|直线.*平面.*相交|线.*平面.*交点|直线.*平面.*交点)/, 'point-line-plane?lab=line-plane&section=experiments'],
  [/(棱线.*虚线|虚线.*棱|判断.*虚[实]|槽底棱|挡住.*棱线)/, 'point-line-plane?section=checkpoints&item=trace-edge'],
  [/(相贯.*(找点|取点|怎么画|辅助平面|求点)|圆柱相贯|两圆柱.*交线)/, 'intersections?section=concepts&item=concept-3'],
  [/(截交.*(圆柱|椭圆)|圆柱.*(截交|截面|斜切))/, 'auxiliary-sections?section=concepts&item=concept-2'],
  [/(倒角|退刀槽|轴肩圆角|零件.*工艺结构)/, 'part-drawings?lab=shaft-features&section=experiments'],
];

function compactQuery(value){
  return value.replace(/^(请问|我想知道|想知道|我想查|怎么理解|如何理解|怎么判断|请解释|怎样画|如何画)+/,'')
    .replace(/(是怎么回事|为什么会这样|有什么区别|是什么意思|怎么判断|怎么理解|怎么对应|怎么处理|如何理解|怎样理解|怎么画|如何画|怎么找|如何做|是什么|为什么|怎么做|呢|呀|啊)+$/,'');
}

export function searchCourse(index,query) {
  const text=String(query).slice(0,100).trim();
  const match=canonical(text);
  const preferred=commonQuestions.filter(([pattern])=>pattern.test(match)).map(([,key])=>'course/'+key);
  const words=text.split(/\s+/).map(canonical).map(compactQuery).filter(Boolean);
  if (!words.length) return [];
  const ranked=index.flatMap(entry=>{
    let score=0;
    const priority=preferred.indexOf(entry.key);
    if(priority>=0)score+=40-priority;
    for(const word of words){
      if(entry.titleIndex.includes(word)) score+=entry.titleIndex===word?12:8;
      else if(entry.aliasIndex.includes(word)) score+=5;
      else if(entry.index.includes(word)) score+=2;
      else if(priority<0)return [];
    }
    return [{...entry,score}];
  });
  return ranked.sort((first,second)=>second.score-first.score);
}

export function courseSearchExcerpt(body,query,limit=86) {
  const content=String(body);
  if(content.length<=limit) return content;
  const lower=content.toLowerCase();
  const first=String(query).trim().toLowerCase().split(/\s+/).map(word=>lower.indexOf(word)).find(index=>index>=0);
  const start=Math.max(0,Math.min(content.length-limit,(first??0)-22));
  return (start?'…':'')+content.slice(start,start+limit)+(start+limit<content.length?'…':'');
}
