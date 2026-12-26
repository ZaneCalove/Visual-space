import {courseLookupEntries,findCourseEntries,courseLessonIds,courseLessonTitle} from './course.js?v=20261202-v29';
import {courseSearchExcerpt} from './course-search.js?v=20261201-learning-v28';
import {courseSections,parseCourseAddress} from './course-address.js';
import {finalsChapters,readFinalsAddress,findFinalsTopics} from './finals.js?v=20261208-v32';
import {TOPICS} from './questions.js';
import {beginnerSteps,readBeginnerLabAddress,readBeginnerPathAddress} from './beginner-path.js?v=20261130-site-flow-v25';
import {readDemoAddress} from './demo-links.js';
import {seatAddress,seatModel} from './seat-lab.js';

// Only public, reproducible routes enter the search and bookmark indexes.
// Model files, drawing contents, project identifiers and search strings stay out.
const startAliases=[
  '第一角投影 方向 左视图为什么在右边 投影展开 VHW',
  '高平齐 宽相等 长对正 三等关系 45度 对齐 辅助线',
  'OX轴 轴上下 前后左右 宽度 高度 坐标',
  '棱线判断 虚实线 不可见 遮挡 开槽体',
];
export const quickLessonAddress=index=>'learn/'+index;
export function quickLessonIndex(address){
  const match=/^learn\/(\d)$/.exec(address);
  return match&&Number(match[1])<TOPICS.length?Number(match[1]):null;
}
const entries=[
  ['home','首页台阶座实验','拖动台阶座，改变盲槽和通孔，看虚线在哪里出现。','同形异体 同轮廓 盲槽 台阶座 方槽 通孔'],
  ['start','三视图入门','从观察方向开始，用开槽体一步步学会三视图。','新手 初学者 零基础 投影入门'],
  ['unfold','三面投影展开','让 H 面绕 OX 向下转，W 面绕 OZ 向右转。拖动进度条，跟住同一个投影点。','展开动画 三面展开 投影面 投影体系 空间三面 水平面 侧面 正面 VHW 三面投影图'],
  ['measure','实长与倾角','在斜面体上选两点，分步画直角三角形，看同一条线在三幅图中有多长。','量长度 斜棱 量距 测距 坐标差 直角三角形法 投影长 AB 倾斜角 度量 积聚 侧平线'],
  ['lab','投影实验室','转动立体，播放三视图生成动画，追踪点、棱线和面。','三维模型 放大 3D 隐藏线 视角 导入模型 STL OBJ JSON'],
  ['completion/example','两视图补全 · 台阶座示例','直接打开示例图，对照三个候选立体和补出的俯视图。','两视图 一图多解 反推 候选立体 补第三视图'],
  ['completion/example/left','薄底支座 · 补左视图','已知主视图与俯视图，按同一列逐层还原，分辨薄底和高台。','补左视图 逐层观察 主俯视图 两视图例子 长对正'],
  ['completion/example/front','折角支座 · 补主视图','已知俯视图与左视图，用宽相等对齐同一深度。','补主视图 俯视图加左视图 折角座 反推'],
  ['completion','两视图补全','上传或绘制两幅视图，生成可能的立体和缺失视图。','两视图还原 题图 照片 识图 缺失 补图 主视图 俯视图 左视图 两张图'],
  ['builder','模型定制','从基础体开始，调整高度或用选区割补。','圆锥 圆柱 球 椭圆 方块 删除 新建 自定义 改模型'],
  ['workshop/contour','截交线实验室','移动截平面，观察实形、投影和截切产生的新边界。','截交线 斜切 圆柱 圆锥 截面 平面切割'],
  ['intersection','相贯线实验室','调整相交立体，按辅助平面找点，观察交线的虚实。','相贯线 正交 偏心 圆柱 圆锥 两曲面 交点'],
  ['workshop','工程制图工具','打开工程，继续制图、剖切、建模或出图。','工作台'],
  ['workshop/views','多方向投影','对照模型，从不同方向看点线面的投影。','六视图 三维 主视图 投影'],
  ['workshop/expression','剖视与断面','比较剖切后留下的轮廓和断面形状。','半剖 全剖 局部剖 断面图 剖面线'],
  ['workshop/reconstruction','对齐与反建','校准多幅视图，再对照形体重建。','三视图转立体 反建 量图 对齐'],
  ['workshop/modeling','精细建模','从毛坯开始，按特征加工孔槽和轮廓。','布尔 割补 加工记录 开孔'],
  ['workshop/net','展开与纸模','观察表面展开关系，准备制作纸模。','展开图 折叠 打印'],
  ['workshop/sheet','标注与图纸','安排视图、标注尺寸，检查图框和输出图纸。','CAD DXF 制图 导出 打印 比例 标题栏'],
  ['lab/bracket','支架综合案例','观察斜面、通孔和盲孔的轮廓，再带进制图工具。','支架 组合体 读图'],
  ['workshop/bracket','支架制图流程','改变孔径后，比较前后两张工程图。','支架 加工记录 对照快照'],
  ['course','课程讲义','从目录进入概念、方法、例题和联动实验。','知识点 课程表 大纲'],
  ['finals','期末备考','按课件章节复习，核对图解、步骤和常见错误。','期末复习 考试 考点'],
  ['finals/sources','课件页码索引','在原课件页码和站内专题之间查找。','ppt 目录 课件页数 104页 115页'],
  ['learn','知识小课堂','移动点和线，观察投影方向和虚实变化。','基础知识'],
  ['projects','我的工程','打开已保存的工程、观察和版本快照。','保存工程 恢复 工程库 历史'],
  ['models','模型库','选择内置模型、导入自己的模型或查看收藏。','上传模型 OBJ STL JSON'],
  ['progress','我的进步','查看收藏、观察笔记与学习进度，导出或恢复整站备份。','浏览记录 学习记录 换设备 换站 迁移 数据 备份 恢复 草稿'],
  ...beginnerSteps.map((item,i)=>['lab/intro/'+item.id,item.title,item.observation,startAliases[i]]),
  ...TOPICS.map((title,i)=>[quickLessonAddress(i),'小课堂 · '+title,'用图解观察'+title+'。',['三等关系','OX轴 方向','点线面 定位 坐标','积聚性 倾斜 平面','重影 虚实线'][i]]),
  ...courseLessonIds.map(id=>['observe/'+id,'跟着讲义动手 · '+courseLessonTitle(id),'带着课程的观察步骤进入对应工具。','实验 '+courseLessonTitle(id)]),
];
const compact=s=>String(s).normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu,'');
const tools=entries.map(([address,title,description,aliases])=>({address,title,description,kind:'tools',aliases:compact(aliases)}));
const byAddress=new Map(tools.map(t=>[t.address,t]));
const sectionNames=new Map(courseSections);
const lessonKeys=new Set(courseLessonIds);
let courseMap;
const lessonItem=(item,q='')=>({address:item.key,kind:'course',title:item.title,
  context:item.chapter+' · '+item.section,description:courseSearchExcerpt(item.body,q,80)});
const finalsItem=({chapter,unit,address})=>({address,kind:'finals',title:unit?.title??chapter.title,
  context:'期末备考 · 第 '+chapter.number+' 章'+(unit?.pages?' · 第 '+unit.pages+' 页':''),
  description:unit?.idea??'查看本章全部复习专题。'});

export function studyTarget(address) {
  if(typeof address!=='string'||address.length>240||!address)return null;
  if(byAddress.has(address))return byAddress.get(address);
  const demo=readDemoAddress(address);
  if(demo)return {address,kind:'tools',title:demo.title,description:demo.description};
  const seat=seatAddress(address);
  if(seat)return {address,kind:'tools',title:seatModel(seat.depth).name,description:seat.page==='home'?'首页台阶座实验':'投影实验室 · 台阶座对照'};
  if(address.startsWith('course/')){
    const parsed=parseCourseAddress(address);
    if(!parsed||!lessonKeys.has(parsed.chapterId)||address!==parsed.address)return null;
    courseMap??=new Map(courseLookupEntries().map(item=>[item.key,item]));
    const source=courseMap.get(address.split('&caseStep=')[0]);
    if(source)return {...lessonItem(source),address};
    if(parsed.labId||parsed.item)return null;
    const title=courseLessonTitle(parsed.chapterId);
    return {address,kind:'course',title,description:sectionNames.get(parsed.section)??'章节概览'};
  }
  if(address.startsWith('finals/')){
    const result=readFinalsAddress(address);
    if(result?.chapter)return finalsItem(result);
    if(result?.isSources)return {...byAddress.get('finals/sources'),address,title:'课件页码索引 · 第 '+(result.sourceIndex+1)+' 份'};
  }
  if(address.startsWith('start/')||address.startsWith('lab/intro/')){
    const start=readBeginnerPathAddress(address)??readBeginnerLabAddress(address);
    if(start?.address!==address)return null;
    const lesson=beginnerSteps.find(s=>s.id===start.id);
    if(lesson)return {address,title:lesson.title,kind:'tools',description:(address.startsWith('lab/')?'投影实验室':'三视图入门')+(start.y===undefined?'':' · Y = '+start.y+' 格')};
  }
  return null;
}
export function cleanBookmarks(value) {
  if(!Array.isArray(value))return [];
  const keys=new Set();
  for(const key of value.slice(0,2000))if(!keys.has(key)&&studyTarget(key))keys.add(key);
  return [...keys];
}
export const mergeBookmarks=(old,incoming)=>[...new Set([...cleanBookmarks(old),...cleanBookmarks(incoming)])];

// Resolve the requested view before interpreting a pair. In “已知主视图和
// 左视图，补俯视图”, matching 主…俯 first would suggest the wrong exercise.
function completionIntent(value){
  const routes={主:'completion/example/front',俯:'completion/example',左:'completion/example/left'};
  const direct=/(?:补(?:全|出|画|齐)?|求(?:出)?|推(?:出|导)?|画出|生成|还原|缺少?|→|->)\s*([主俯左])视/.exec(value);
  const pair=/([主俯左])(?:视图?)?(?:和|与|及|加|跟)?([主俯左])视/.exec(compact(value));
  let target=direct?.[1];
  if(!target&&pair&&pair[1]!==pair[2])target=Object.keys(routes).find(k=>k!==pair[1]&&k!==pair[2]);
  return target?[null,'两视图补全',routes[target],'complete-third-view']:null;
}
const meanings=[
  [/三面投影|投影面.*展开|三面.*展开|展开.*投影|投影.*展开|展开动画|展开h面|展开w面|绕o[xz]/,'三面投影','unfold','point-two-to-three'],
  [/ox|投影轴|轴上[下方面]|轴下方|上下对应/,'OX','lab/intro/ox','point-two-to-three','first-angle?section=concepts&item=concept-4'],
  [/长对[正齐]|高平齐|宽相等|三等关系|怎么对齐|45[度°]?转/,'三等关系','lab/intro/alignment','three-view-directions','first-angle?section=concepts&item=concept-3'],
  [/左视.*右|俯视.*下|第一角|第三角|投影方向/,'第一角投影','lab/intro/directions','three-view-directions'],
  [/虚线|虚实|棱线|可见性|遮挡|重合线/,'虚线','lab/intro/hidden','drawing-line-conventions','point-line-plane?section=checkpoints&item=trace-edge'],
  [/台阶座|通孔|盲孔|盲槽|方槽/,'开槽','home/seat/3','slots-and-multiple-cuts'],
  [/逐层|一图多解|单格对照|判断能否留空/,'两视图补全','completion/example','complete-third-view'],
  [/补.*视图|两视|二视图|补图|还原立体|补.*视|上传.*图/,'两视图补全','completion/example','complete-third-view'],
  [/辅助平面|辅助截面/,'辅助平面','intersection','common-section-method'],
  [/相贯|两.*柱.*交|柱.*柱.*交/,'相贯线','intersection','crossed-cylinders'],
  [/(?:圆锥|球).*[切截]|[切截].*(?:圆锥|球)/,'截交线','workshop/contour','cone-sphere-section','auxiliary-sections?section=concepts&item=concept-2'],
  [/(?:棱锥|棱柱).*[切截]|[切截].*(?:棱锥|棱柱)/,'截交线','workshop/contour','polyhedron-section'],
  [/直线.*平面|平面.*直线|线面相交/,'线面相交','course/point-line-plane?lab=line-plane&section=experiments','plane-elements-and-points'],
  [/实长|倾角|直角三角形|测距|两点距|量长度|投影长|斜棱/,'直线的位置','measure','line-position-projection'],
  [/定比性|直线的投影/,'直线的位置','course/point-line-plane?lab=linked-line&section=experiments','line-position-projection'],
  [/积聚性|面上取点|平面上.*点/,'平面的投影','course/point-line-plane?lab=linked-plane&section=experiments','plane-elements-and-points'],
  [/圆柱.*[切截]|[切截].*圆柱|截交|截平面/,'截交线','workshop/contour','cylinder-section'],
  [/剖视|断面|全剖|半剖|剖面/,'剖视图','workshop/expression'],
  [/点线面|点.*定位|点的投影|投影坐标/,'点的投影','lab/intro/alignment','point-two-to-three'],
  [/重影|前后位置|前后.*判断/,'重影','course/point-line-plane?lab=linked-overlap&section=experiments','relative-and-overlap'],
  [/相切|共面|接缝/,'组合体','lab/seat/0','surface-joins'],
  [/尺寸|标注/,'尺寸标注','workshop/sheet','dimension-notation'],
  [/备份|恢复.*记录|换(站|设备|手机|电脑)/,'备份','progress'],
];
export const exampleQueries=['OX 轴上下','长对正','怎么看虚线','补第三视图','圆柱斜切','相贯线','实长与倾角','图 4-10'];
export const groupNames={all:'全部',tools:'工具与实验',course:'课程讲义',finals:'期末备考',pins:'我的收藏'};
function unique(items){
  const set=new Map();
  for(const item of items)if(item&&!set.has(item.address))set.set(item.address,item);
  return [...set.values()];
}
function rankedTools(query){
  const words=query.split(/\s+/).map(compact).filter(Boolean);
  if(!words.length)return [];
  return tools.flatMap(t=>{
    let score=0;
    const title=compact(t.title),body=compact(t.description);
    for(const w of words){
      if(title===w)score+=18;
      else if(title.includes(w))score+=8;
      else if(t.aliases.includes(w))score+=5;
      else if(body.includes(w))score+=2;
      else return [];
    }
    return [{item:t,score}];
  }).sort((a,b)=>b.score-a.score).map(row=>row.item);
}
export function searchStudy(value,pinned=[]) {
  const query=String(value).normalize('NFKC').trim().slice(0,100);
  const normal=compact(query);
  const saved=cleanBookmarks(pinned).map(studyTarget);
  if(!query)return {
    tools:['lab/intro/ox','completion/example','lab/seat/3','workshop/contour','intersection','lab/bracket'].map(studyTarget),
    course:courseLessonIds.map(id=>studyTarget('course/'+id)),
    finals:finalsChapters.map(c=>studyTarget('finals/'+c.id)),pins:saved
  };
  if(!normal)return {tools:[],course:[],finals:[],pins:[]};
  const intent=completionIntent(query)??meanings.find(([pattern])=>pattern.test(normal));
  const hints=intent?[intent[1]]:[];
  const exactTools=rankedTools(query);
  const keyTopic=intent?.[3]?finalsChapters.flatMap(c=>c.units.some(u=>u.id===intent[3])?[studyTarget('finals/'+c.id+'/'+intent[3])]:[]):[];
  const direct=exactTools.filter(t=>compact(t.title)===normal);
  const toolsFound=unique([...direct,studyTarget(intent?.[2]),...exactTools,...hints.flatMap(rankedTools)]);
  const interactive=new Set(toolsFound.map(t=>t.address));
  const result={
    tools:toolsFound,
    course:unique([intent?.[4]&&studyTarget('course/'+intent[4]),...[query,...hints].flatMap(term=>findCourseEntries(term).map(item=>lessonItem(item,term)))]).filter(entry=>!interactive.has(entry.address)),
    finals:unique([...keyTopic,...[query,...hints].flatMap(term=>findFinalsTopics(term).map(finalsItem))])
  };
  const found=new Set(Object.values(result).flat().map(row=>row.address));
  result.pins=saved.filter(t=>found.has(t.address)||compact(t.title+' '+(t.context??'')+' '+t.description).includes(normal));
  return result;
}
