import {courseAddress} from './course-address.js';
import {normalizeGuideSleeve} from './course-links.js?v=20261130-learning-v25';
import {linkedCourseCase,linkedCourseLabKeys} from './course-context.js';

const comparison = () => import('./course-comparison-labs.js?v=20261130-learning-v21-r2');
const geometry = () => import('./course-geometry-lab.js?v=20261130-learning-v25');
const drawing = () => import('./course-drawing-lab.js?v=20261130-learning-v25');
const specialized = () => import('./course-specialized-labs.js?v=20261129-deep-labs-r2');
const linked = () => import('./course-linked-lab.js?v=20261202-v29');
const shaft = () => import('./course-shaft-lab.js?v=20261201-learning-v28');

const experiments = {
  'projection-angles': ['两种投影法并排看','切换同一个形体，对照第一角和第三角的布置。',comparison,'mountCourseComparisonLab'],
  axonometry: ['正等轴测与斜二轴测','改同一个台阶件的宽度，观察两个画法的轴向取值。',comparison,'mountCourseComparisonLab'],
  'candidate-compare': ['并排筛选三个候选','从两个轮廓出发，逐条加入俯视轮廓、贯通或深度条件。',comparison,'mountCourseComparisonLab'],
  'line-plane': ['一般位置线面求交','改变直线与平面的相对位置，追踪交点的各面投影。',geometry,'mountCourseGeometryLab'],
  'right-angle': ['直角投影定理','改变投影条件，观察同一个空间直角的投影。',geometry,'mountCourseGeometryLab'],
  'change-plane': ['连续换面','从原有投影过渡到新投影，找出实长和积聚。',geometry,'mountCourseGeometryLab'],
  'stepped-section': ['阶梯剖切路径','沿两孔移动剖切平面，对照单一剖切和合成剖视。',geometry,'mountCourseGeometryLab'],
  'drawing-views': ['导套制图 · 选视图','先从孔轴和安装肩面决定主视和辅助表达。',drawing,'mountCourseDrawingLab','views'],
  'drawing-section': ['导套制图 · 剖切','切过导向孔，在同一零件上看形状和可见边界。',drawing,'mountCourseDrawingLab','section'],
  'drawing-dimensions': ['导套制图 · 基准和尺寸','从安装肩面、孔轴和端面标出关键尺寸。',drawing,'mountCourseDrawingLab','dimensions'],
  'drawing-sheet': ['导套制图 · 完整图纸','将零件布置到带图框和标题栏的 A4 教学样张。',drawing,'mountCourseDrawingLab','sheet'],
  'drawing-assembly': ['导套制图 · 读装配','在同一副装配中辨认剖面线、零件号和接触面。',drawing,'mountCourseDrawingLab','assembly'],
  'drawing-tolerance': ['导套制图 · 几何公差','在图上找到基准 A，理解工件上的允许偏差。',drawing,'mountCourseDrawingLab','tolerance'],
  'hardware-drawings': ['齿轮、轴承与弹簧','切换构造与制图表达，核对节圆、内外圈和自由高度。',specialized,'mountCourseSpecializedLab'],
  'intersection-cases': ['相贯线的求点与遮挡','切换正交、等径和偏置等场景，移动辅助平面。',specialized,'mountCourseSpecializedLab'],
  'net-cases': ['圆台与球面分片','对照精确环形扇面与近似分片，观察不同形体的展开限制。',specialized,'mountCourseSpecializedLab'],
  'linked-point':['坐标点与 OX 投影','调整有符号坐标，核对同一点的三面投影。',linked,'mountLinkedCourseLab'],
  'linked-line':['同一线段的三面投影','切换 AB 和 AC，核对实长、缩短与积聚。',linked,'mountLinkedCourseLab'],
  'linked-plane':['同一矩形面的转动','绕 X 轴倾转矩形，观察实形和积聚。',linked,'mountLinkedCourseLab'],
  'linked-overlap':['用另一幅图辨认重影','调整第二个点的深度，核对前后次序。',linked,'mountLinkedCourseLab'],
  'shaft-features':['阶梯轴与轴套 · 工艺结构','修改倒角、圆角与退刀槽，核对视图、尺寸和安装。',shaft,'mountCourseShaftLab'],
};

const byChapter = {
  'drawing-basics':['drawing-sheet','drawing-dimensions'],
  'first-angle':['projection-angles','linked-point'],
  'point-line-plane':['linked-point','linked-line','linked-plane','linked-overlap','line-plane','right-angle','change-plane'],
  solids:['drawing-views','drawing-section'],
  axonometric:['axonometry'],
  'missing-view':['candidate-compare'],
  'auxiliary-sections':['change-plane','stepped-section'],
  intersections:['intersection-cases'],
  'section-views':['stepped-section','drawing-section'],
  'standard-parts':['hardware-drawings','drawing-assembly'],
  'part-drawings':['drawing-views','drawing-section','drawing-dimensions','drawing-sheet','drawing-tolerance','shaft-features'],
  assemblies:['drawing-assembly','drawing-sheet'],
  'surface-development':['net-cases'],
};

export const experimentNames=Object.fromEntries(Object.entries(experiments).map(([id,[name]])=>[id,name]));
export const courseExperiments=chapterId=>byChapter[chapterId]??[];
export const findCourseExperiment=id=>Object.hasOwn(experiments,id)?experiments[id]:null;
export const labHref=(chapterId,id,source)=>'#'+courseAddress(chapterId,id,source);

const labStates=new Map();
const labStateKey = id => id.startsWith('drawing-') ? 'guide-sleeve' : id;
const prefix='view-lab-embedded-experiment-v1:';
const stateKeys=new Set([...Object.keys(experiments).map(labStateKey),...linkedCourseLabKeys]);
const text=(...values)=>value=>values.includes(value);
const bounded=(min,max,integer=false)=>value=>Number.isFinite(value)&&value>=min&&value<=max&&(!integer||Number.isInteger(value));
const yesNo=value=>typeof value==='boolean';
const geometryState={
  mode:text('line-plane','right-angle','change-plane','stepped-section'),lineType:text('oblique','parallel'),
  lineOffset:bounded(-12,12,true),lift:bounded(0,24,true),planeYaw:bounded(-60,60,true),
  sectionKind:text('stepped','near','far'),near:bounded(6,18,true),far:bounded(21,35,true),turn:bounded(22,58,true),
};
const schemas={
  'projection-angles':{model:text('lblock','corner','slot')},
  axonometry:{depth:bounded(20,48,true)},
  'candidate-compare':{condition:text('outline','notch','through','plan'),view:text('front','left','top'),hidden:yesNo},
  'line-plane':geometryState,'right-angle':geometryState,'change-plane':geometryState,'stepped-section':geometryState,
  'hardware-drawings':{part:text('gears','bearing','spring'),bearingPart:text('outer','inner','balls'),
    teeth:bounded(18,32,true),height:bounded(30,60,true)},
  'intersection-cases':{picked:value=>typeof value==='string'&&/^[a-z0-9-]{1,48}$/.test(value),offset:bounded(-2.8,2.8)},
  'net-cases':{small:bounded(10,29),height:bounded(12,68),gores:bounded(4,16)},
  'linked-point':{x:bounded(0,60,true),y:bounded(-50,50,true),z:bounded(-50,50,true)},
  'linked-line':{line:text('AB','AC'),view:text('all','front','top','left')},
  'linked-plane':{angle:bounded(0,90,true)},
  'linked-overlap':{depth:bounded(0,42,true),view:text('all','front','top','left')},
  'shaft-features':{chamfer:bounded(0,4,true),fillet:bounded(0,3,true),groove:bounded(0,4,true),
    boreChamfer:bounded(0,4,true),mode:text('views','fit')},
};
const linkedDefaults={
  'linked-point':{x:32,y:18,z:24},'linked-line':{line:'AB',view:'all'},
  'linked-plane':{angle:0},'linked-overlap':{depth:28,view:'all'},
};

function normalizeState(key,input) {
  if (!input || typeof input!=='object') return null;
  if (key==='guide-sleeve') return normalizeGuideSleeve(input);
  const schema=schemas[key.split(':')[0]];
  if (!schema) return null;
  const state=Object.fromEntries(Object.entries(schema)
    .filter(([field,validate])=>validate(input[field])).map(([field])=>[field,input[field]]));
  return Object.keys(state).length?state:null;
}

function normalizeRecord(key,input) {
  if (!stateKeys.has(key)||!Number.isSafeInteger(input?.at)||input.at<0||
      !findCourseExperiment(input.experiment)||labStateKey(input.experiment)!==key.split(':')[0]) return null;
  const state=normalizeState(key,input.state);
  const caseStep=Number.isInteger(input.caseStep)&&input.caseStep>=0&&input.caseStep<24?input.caseStep:null;
  return state?{at:input.at,experiment:input.experiment,state,caseStep}:null;
}

function readRecord(key) {
  let stored=null;
  try { stored=normalizeRecord(key,JSON.parse(localStorage.getItem(prefix+key))); } catch {}
  const live=labStates.get(key);
  return live&&(!stored||live.at>=stored.at)?live:stored;
}

function writeRecord(key,record) {
  labStates.set(key,record);
  try { localStorage.setItem(prefix+key,JSON.stringify(record)); } catch {
    try { sessionStorage.setItem(`view-lab-state-${key}`,JSON.stringify(record.state)); } catch {}
  }
}

function readState(key,id,context) {
  const record=readRecord(key);
  if(context)return {state:{...context.seed,...(record?.caseStep===context.stage?record.state:{})},restoreMode:true};
  if(linkedDefaults[id])return {state:{...linkedDefaults[id],...record?.state}};
  if (record) return {state:record.state,restoreMode:record.experiment===id};
  try {
    const state=normalizeState(key,JSON.parse(sessionStorage.getItem(`view-lab-state-${key}`)));
    if (state) {
      writeRecord(key,{at:Date.now(),experiment:id,state});
      return {state,restoreMode:false};
    }
  } catch {}
  return {};
}

export function exportEmbeddedCourseLabs() {
  return {version:1,records:Object.fromEntries([...stateKeys].flatMap(key=>{
    const record=readRecord(key);
    return record?[[key,record]]:[];
  }))};
}

export function importEmbeddedCourseLabs(backup) {
  if (backup?.version!==1||!backup.records||typeof backup.records!=='object') return 0;
  let changed=0;
  for (const key of stateKeys) {
    const next=normalizeRecord(key,backup.records[key]);
    if (!next||next.at<=(readRecord(key)?.at??-1)) continue;
    writeRecord(key,next);
    changed++;
  }
  return changed;
}

export async function loadCourseLab(root,chapterId,id,{returnAddress,item,caseStep}={}) {
  const [, , load, mount, mode=id] = experiments[id];
  const link=linkedCourseCase(chapterId,item,caseStep);
  const context=link?.lab===id?link:null;
  const stateKey = context?[id,chapterId,item,context.stage].join(':'):labStateKey(id);
  const emit = event => root.dispatchEvent(new CustomEvent(event,{bubbles:true,detail:{chapterId,experimentId:id,returnAddress}}));
  try {
    const module=await load();
    if (!root.isConnected) return;
    function onChange(input) {
      const state=normalizeState(stateKey,input);
      if (!state) return;
      const at=Math.max(Date.now(),(readRecord(stateKey)?.at??0)+1);
      writeRecord(stateKey,{at,experiment:id,state,caseStep:context?.stage??null});
      emit('course-experiment-engaged');
    }
    module[mount](root,mode,{...readState(stateKey,id,context),chapterId,returnAddress,onChange,onStateChange:onChange});
    emit('course-experiment-visited');
  } catch (error) {
    if (!root.isConnected) return;
    console.error('Course experiment could not load',error);
    root.innerHTML='<p role="status">实验暂时未能打开。可以刷新页面重试，或返回本章使用常规工具。</p>';
  }
}
