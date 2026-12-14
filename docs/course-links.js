import {parseCourseAddress} from './course-address.js';
import {normalizeShaftState} from './course-context.js';

export const lessonInteractions = {
  'drawing-basics': {
    page: 'workshop', tool: 'sheet', action: '带例题去看工程图',
    sample: '60 × 40 × 12 mm 底板，中心有 Ø10 通孔',
    steps: [
      '在整张工程图查看 1∶2 的图纸和实际尺寸标注。',
      '切换三视图的图纸比例，比较孔的纸面大小和标注数字。',
    ],
  },
  'first-angle': {
    page: 'lab', action: '带当前坐标去投影',
    sample: '将例题中 A 点的 X、Y、Z 带到三维模型和三视图中',
    steps: [
      '在主视图和俯视图找上下对应的两个点，再与右边的左视点对照。',
      '开关「辅助投影线」，观察宽度怎样从俯视图经转向线传到左视图。',
    ],
  },
  'point-line-plane': {
    page: 'learn', action: '到小课堂观察三角形 ABC',
    sample: '将例题中的三角形 ABC 投到主视、俯视和左视图',
    steps: [
      '在主视图找 a′ 与 c′ 的重合位置，再到俯视图辨认分开的 a、c。',
      '比较三幅图中的 AB，找出显示实长的视图。',
      '切换水平面和倾斜线，对照平行、垂直与倾斜的投影表现。',
    ],
  },
  solids: {
    page: 'builder', action: '带底板和凸台去定制',
    sample: '60 × 40 × 12 mm 底板与居中的 24 × 16 × 18 mm 凸台',
    steps: [
      '在模型定制里观察凸台与底板如何叠放。每模型单位对应 10 mm。',
      '在割补记录中移去第二次补体，观察哪些图线随凸台消失。',
      '用三视图查看修改后的模型，保持和当前讲义相连。',
    ],
  },
  axonometric: {
    page: 'lab', action: '带台阶件去对照视图',
    sample: '60 × 40 × 10 mm 底座和左段高台阶',
    steps: [
      '从立体观察开始，沿长、宽、高三个方向找出台阶。',
      '分别切换主视和俯视，核对 10、25 mm 两个高度及 25 mm 处的分界。',
    ],
  },
  'missing-view': {
    page: 'completion', action: '带两幅已知图去补全',
    sample: '主视和左视均为 40 × 20 mm 的外轮廓，俯视图留空',
    steps: [
      '点击「生成第三视图与立体」，比较俯视为方形和带缺角的候选。',
      '旋转两个候选，核对它们的主视、左视外轮廓。',
      '可以编辑候选，或将立体带到制图工具继续剖切和标注。',
    ],
  },
  'auxiliary-sections': {
    page: 'workshop', tool: 'views', mode: 'contour', action: '带圆柱去观察斜切',
    sample: '直径 40 mm、高 120 mm 的圆柱与中部斜截面',
    steps: [
      '在截交线示例中对照截面实形和三面投影，找出主视中的斜线。',
      '改变切面位置或倾角，观察完整椭圆何时碰到圆柱端面。',
    ],
  },
  intersections: {
    page: 'intersection', action: '带两圆柱去看相贯线',
    sample: 'Ø60 大圆柱与 Ø30 单侧正交支管',
    steps: [
      '在求解演示里观察 Y＝9 mm 处的截面。工具中对应 Y＝0.9 模型单位。',
      '比较正负两层的投影点，核对它们在主视图如何重合。',
      '旋转模型观察近侧和远侧，再对照各视图的虚实线。',
    ],
  },
  'section-views': {
    page: 'workshop', tool: 'views', mode: 'section', action: '带衬套去做轴向剖切',
    sample: 'Ø42 衬套，Ø12 通孔与 Ø22 深 8 mm 的沉孔',
    steps: [
      '观察穿过轴线的 A–A 剖视，找出孔壁和沉孔台肩。',
      '拖动剖切位置，观察剖过轴线与偏离轴线时的孔宽变化。',
    ],
  },
  'surface-development': {
    page: 'workshop', tool: 'net', action: '带圆柱去做表面展开',
    sample: '直径 40 mm、高 60 mm 的圆柱',
    steps: [
      '生成圆柱侧面展开，核对矩形的宽和高。',
      '对照立体的底圆和展开图的上下边，找出同一条周线。',
    ],
  },
  'standard-parts': {
    page: 'workshop', tool: 'modeling', mode: 'assembly', action: '观察盖板的连接关系',
    sample: '盖板、底座与螺钉的装配示意模型',
    steps: [
      '从装配关系找出螺钉穿过盖板和进入底座的位置。',
      '用分解预览分开部件。示意模型用光杆表达连接位置，螺纹规格按讲义标注读取。',
    ],
  },
  'part-drawings': {
    page: 'workshop', tool: 'sheet', action: '带安装板去核对尺寸',
    sample: '80 × 40 × 12 mm 安装板与两个 Ø8 孔',
    steps: [
      '在图纸上以同一基准读取两个孔位，核对 50 mm 的孔中心距。',
      '切换测量视图，检查孔径出现在俯视图、厚度出现在主视图或左视图。',
    ],
  },
  assemblies: {
    page: 'workshop', tool: 'modeling', mode: 'assembly', action: '带三件套去看装配',
    sample: '带导向衬套、底座与插销的装配例题',
    steps: [
      '用装配分解预览找出各零件的接触面和共同轴线。',
      '恢复装配位置，回看插销杆部与衬套孔的位置关系。',
    ],
  },
};

const toolsByChapter = {
  views: 'section-views', reconstruction: 'missing-view', modeling: 'assemblies',
  sheet: 'part-drawings', net: 'surface-development',
};
const modesByChapter = {
  views: {
    section: 'section-views', expression:'section-views', contour: 'auxiliary-sections', auxiliary: 'auxiliary-sections',
    trace: 'point-line-plane', compare: 'section-views',
  },
  modeling: {
    machine: 'part-drawings', sketch: 'solids', assembly: 'assemblies', compare: 'solids',
  },
};
const chaptersByPage = {
  lab: 'first-angle', builder: 'solids', completion: 'missing-view',
  intersection: 'intersections', learn: 'point-line-plane', workshop: 'section-views',
};
export function relatedCourseChapter(page, tool, mode) {
  if (page !== 'workshop' || !Object.hasOwn(toolsByChapter, tool)) return chaptersByPage[page];
  const modes = Object.hasOwn(modesByChapter, tool) ? modesByChapter[tool] : null;
  return modes && Object.hasOwn(modes, mode) ? modes[mode] : toolsByChapter[tool];
}

const pointAxes = ['x', 'y', 'z'];
const sleeveModes = ['views','section','dimensions','tolerance','sheet','assembly'];
const sleeveParts = ['all','base','sleeve','pin'];
const inRange = (value,min,max) => Number.isInteger(value) && value>=min && value<=max;
export const courseSlotEdge = 'slot-floor';

export function normalizeGuideSleeve(sleeve) {
  if (!sleeveModes.includes(sleeve?.mode) || !inRange(sleeve.flange,3,8) ||
      !inRange(sleeve.cut,0,13) || !inRange(sleeve.tilt,0,18) ||
      !sleeveParts.includes(sleeve.part) || typeof sleeve.profile!=='boolean') return null;
  const {mode,flange,cut,tilt,part,profile}=sleeve;
  return {mode,flange,cut,tilt,part,profile};
}

const validSleeveChapter = id => ['drawing-basics','solids','section-views','standard-parts','part-drawings','assemblies'].includes(id);
const featureFor = (id,stage,feature) => id==='point-line-plane'&&stage==='workshop'&&feature===courseSlotEdge?feature:null;

function decodeSleeve(text) {
  const [mode,flange,cut,tilt,part,profile,extra]=String(text).split(':');
  if (extra!==undefined || ![flange,cut,tilt].every(value=>/^\d{1,2}$/.test(value??'')) ||
      !['0','1'].includes(profile)) return null;
  return normalizeGuideSleeve({mode,flange:Number(flange),cut:Number(cut),tilt:Number(tilt),part,profile:profile==='1'});
}

function readReturnAddress(id,address) {
  const parsed = parseCourseAddress(address);
  return parsed?.chapterId===id ? parsed.address : null;
}

function validPoint(values) {
  return pointAxes.every(axis => Number.isInteger(values[axis]) && values[axis] >= 8 && values[axis] <= 50);
}

function validStep(step) {
  return Number.isSafeInteger(step) && step >= 0;
}

export function observationAddress(id, {stage, coordinates, step, returnAddress, feature, sleeve,shaft} = {}) {
  const address = `observe/${id}${stage ? '/' + stage : ''}`;
  const query = new URLSearchParams();
  if (id === 'first-angle' && coordinates && validPoint(coordinates)) {
    for (const axis of pointAxes) query.set(axis, coordinates[axis]);
  }
  if (validStep(step)) query.set('step', step);
  const source=readReturnAddress(id,returnAddress);
  if (source) query.set('from',source);
  const edge=featureFor(id,stage,feature);
  if (edge) query.set('feature',edge);
  const guide=stage==='workshop'&&validSleeveChapter(id)?normalizeGuideSleeve(sleeve):null;
  if (guide) query.set('sleeve',[guide.mode,guide.flange,guide.cut,guide.tilt,guide.part,guide.profile?1:0].join(':'));
  const mechanics=id==='part-drawings'&&stage==='workshop'?normalizeShaftState(shaft):null;
  if(mechanics)query.set('shaft',[mechanics.mode,mechanics.chamfer,mechanics.fillet,mechanics.groove,mechanics.boreChamfer].join(':'));
  const text = query.toString();
  return text ? `${address}?${text}` : address;
}

export function readObservation(address) {
  const [path, query, extraQuery] = address.split('?');
  const [route, id, stage, extra] = path.split('/');
  if (route !== 'observe' || !Object.hasOwn(lessonInteractions, id) || extra !== undefined || extraQuery !== undefined) return null;
  const interaction = lessonInteractions[id];
  if (stage !== undefined && stage !== 'workshop' && stage !== 'lab') return null;
  const queryValues = new URLSearchParams(query);
  const values = Object.fromEntries(pointAxes.map(axis => [axis, Number(queryValues.get(axis))]));
  const coordinates = id === 'first-angle' && validPoint(values) ? values : null;
  const rawStep = queryValues.get('step');
  const parsedStep = rawStep !== null && /^[0-9]+$/.test(rawStep) ? Number(rawStep) : NaN;
  const step = validStep(parsedStep) ? parsedStep : undefined;
  const returnAddress=readReturnAddress(id,queryValues.get('from'));
  const feature=featureFor(id,stage,queryValues.get('feature'));
  const sleeve=stage==='workshop'&&validSleeveChapter(id)?decodeSleeve(queryValues.get('sleeve')):null;
  const rawShaft=queryValues.get('shaft');
  const parts=rawShaft&&/^(views|fit):[0-4]:[0-3]:[0-4]:[0-4]$/.test(rawShaft)?rawShaft.split(':'):null;
  const shaft=parts&&id==='part-drawings'&&stage==='workshop'?normalizeShaftState({
    mode:parts[0],chamfer:Number(parts[1]),fillet:Number(parts[2]),groove:Number(parts[3]),boreChamfer:Number(parts[4]),
  }):null;
  return {id, stage, interaction, page: stage ?? interaction.page,
    address: observationAddress(id, {stage, coordinates, step, returnAddress, feature, sleeve,shaft}),
    coordinates,step,returnAddress,feature,sleeve,shaft};
}
