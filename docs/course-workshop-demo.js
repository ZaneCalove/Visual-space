import * as THREE from './vendor/three.module.js';
import {MODELS} from './engine.js?v=20261130-learning-v21-r2';
import {cutFeature, sketchShape} from './workshop-modeling-core.js?v=20261202-v29';
import {packWorkshopModel} from './workshop-projects.js?v=20261202-v29';
import {courseSlotEdge,normalizeGuideSleeve} from './course-links.js?v=20261130-learning-v25';
import {planeFromPoints,serializeCutPlane} from './section-curve-plane.js?v=20261130-workbench-v24';
import {radialSketch,shaftDimensions,shaftProfiles} from './course-shaft-core.js';

const unit = 10; // Model units represent ten millimeters in these lecture examples.
const normal = [0, 0, 1];

function box(name, [length, width, height]) {
  const geometry = new THREE.BoxGeometry(length, width, height).translate(length / 2, width / 2, height / 2);
  return {id: `course-${name}`, name, geometry};
}

function cylinder(name, diameter, height) {
  const radius = diameter / 2;
  const geometry = new THREE.CylinderGeometry(radius, radius, height, 48)
    .rotateX(Math.PI / 2).translate(radius, radius, height / 2);
  return {id: `course-${name}`, name, geometry, smooth: true,
    analytic: {type: 'cylinder', size: [diameter, diameter, height]}};
}

function cut(model, name, point, diameter, options = {}) {
  try {
    return {...cutFeature(model, {type: 'through', point, normal, diameter, ...options}), name};
  } finally {
    model.geometry.dispose();
  }
}

function turn(name, profile) {
  const sketch = {start: profile[0], segments: profile.slice(1).map(end => ({end}))};
  const model = sketchShape(sketch, {method: 'revolve', plane: 'xy', offset: 0, action: 'new'});
  return {...model, name};
}

function line(view, coordinates, value, side = 1) {
  return {kind: 'distance', view, points: coordinates, value, side};
}

function diameter(x, y, width, labelDelta) {
  return {kind: 'diameter', view: 'top', value: width, points: [[x - width / 2, y]],
    center: [x, y], rotation: -Math.PI / 4, labelDelta};
}

function plateSheet(twoHoles) {
  const name = twoHoles ? '双孔安装板' : '带通孔的底板';
  const x = twoHoles ? 8 : 6;
  const d = twoHoles ? .8 : 1;
  let model = box(name, [x, 4, 1.2]);
  for (const centerX of twoHoles ? [1.5, 6.5] : [3]) {
    model = cut(model, name, [centerX, 2, 1.2], d);
  }
  const marks = [
    line('top', [[0, 0], [-x, 0]], x, 1),
    line('top', [[-x, 0], [-x, 4]], 4, 1),
    line('front', [[0, 0], [0, -1.2]], 1.2, 1),
    {...diameter(twoHoles ? -6.5 : -3, 2, d, [.25, .2]), quantity: twoHoles ? 2 : 1}
  ];
  const firstX = twoHoles ? -1.5 : -3;
  marks.push(
    line('top', [[0, 2], [firstX, 2]], -firstX, -1),
    line('top', [[firstX, 0], [firstX, 2]], 2, -1),
  );
  if (twoHoles) {
    marks.push(line('top', [[-6.5, 2], [-1.5, 2]], 5, 1));
  }
  return {
    model, tool: 'sheet', unit,
    states: {sheet: {panel: 'paper', paperKind: 'A4', requestedScale: twoHoles ? '1' : '.5',
      showSection: false, showGuides: false, title: name, marks, view: 'top', mode: 'diameter'}},
  };
}

function slantedCylinder() {
  return {
    model: cylinder('斜切圆柱 · Ø40 × 120 mm', 4, 12),
    tool: 'views', unit,
    states: {views: {mode: 'contour', controls: {contour: {
      shape: 'current', direction: 'top', depth: '50', tilt: '36.87', azimuth: '90'
    }}}},
  };
}

export function createContextualCutHandoff(seed) {
  let model,points;
  if(seed?.shape==='cube'){
    model=box('讲义立方体 · 40 mm', [4,4,4]);
    points=[[2,0,0],[0,2,0],[0,0,2]];
  }else if(seed?.shape==='cylinder'){
    model=cylinder('讲义圆柱 · Ø40 × 120 mm',4,12);
    const mid=seed.height/10, slope=seed.slope;
    points=[[2,2,mid],[3,2,mid+slope],[2,3,mid]];
  }else if(seed?.shape==='cone'){
    const height=6, radius=height*Math.tan(Math.PI/6);
    model={name:'讲义圆锥 · 半顶角 30°',smooth:true,
      geometry:new THREE.ConeGeometry(radius,height,72).rotateX(Math.PI/2).translate(radius,radius,height/2)};
    const slope=1/Math.tan(seed.angle*Math.PI/180);
    points=[[radius,radius,2],[radius+1,radius,2+slope],[radius,radius+1,2]];
  }else return null;
  const cut=planeFromPoints(points);
  const given=points.map(point=>point.map(value=>Number((value*unit).toFixed(7))).join(', ')).join('; ');
  return {model,tool:'views',unit,states:{views:{mode:'contour',controls:{contour:{
    shape:'current','cut-mode':'points','cut-points':given,'defined-cut':JSON.stringify(serializeCutPlane(cut)),
  }}}}};
}

function turnedShaftProfile(name,profile){
  const sketch=radialSketch(profile,.1);
  return {...sketchShape(sketch,{method:'revolve',plane:'xy',offset:0,action:'new'}),name};
}

export function createShaftWorkshopHandoff(input) {
  const {length,shoulder,shaftDiameter,flangeDiameter,bushingDiameter}=shaftDimensions;
  const profile=shaftProfiles(input);
  const {state,tipDiameter}=profile;
  const model=turnedShaftProfile('阶梯轴 · 工艺结构',profile.shaft);
  const title= '阶梯轴和配合轴套';
  if(state.mode==='fit'){
    const bushing=turnedShaftProfile('轴套 · Ø20.2 配合孔',profile.bushing);
    const shift=(flangeDiameter-bushingDiameter)/20;
    try{
      return {model,tool:'modeling',unit,name:title,states:{modeling:{tool:'assembly',assembly:{
        axis:2,order:[1,0],selected:1,parts:[
          {model:packWorkshopModel(model),position:[0,0,0],rotation:[0,0,0]},
          {model:packWorkshopModel(bushing),position:[shift,shift,shoulder/10],rotation:[0,0,0]},
        ],
      }}}};
    }finally{bushing.geometry.dispose();}
  }
  const section={id:'course-shaft-axis',label:'A–A',spec:{direction:'front',depth:.5,mode:'full'}};
  const marks=[
    line('front',[[-1.5,0],[-1.5,-length/10]],length/10),
    line('front',[[-3,0],[-3,-shoulder/10]],shoulder/10,-1),
    diameter(-1.5,1.5,flangeDiameter/10,[-.25,-.3]),
    diameter(-1.5,1.5,shaftDiameter/10,[.25,.25]),
  ];
  if(state.chamfer)marks.push(diameter(-1.5,1.5,tipDiameter/10,[.23,0]));
  if(state.groove)marks.push(line('front',[[-2.5,-profile.grooveStart/10],[-2.5,-(profile.grooveStart+state.groove)/10]],state.groove/10));
  return {model,tool:'sheet',unit,name:title,sections:[section],states:{
    views:{mode:'section',controls:{section:{direction:'front',depth:'50','section-mode':'full','saved-section':section.id}}},
    sheet:{panel:'paper',paperKind:'A4',showSection:true,showGuides:false,title:model.name,marks,
      metadata:{drawingNumber:'JX-ZZ-01',material:'教学示例',requirements:
      `${state.chamfer?`轴端 C${state.chamfer}（45°）`:'轴端保留直角'}，${state.fillet?`轴肩 R${state.fillet}`:'轴肩无圆角'}，${state.groove?`退刀槽宽 ${state.groove} mm、深 1.2 mm`:'无退刀槽'}。尺寸单位 mm。 `}},
  }};
}

function sectionedSleeve() {
  const model = turn('带台阶孔的套筒', [[.6, 0], [2.1, 0], [2.1, 3], [1.1, 3], [1.1, 2.2], [.6, 2.2]]);
  const section = {id: 'course-axial-section', label: 'A–A', spec: {direction: 'front', depth: .5, mode: 'full'}};
  return {
    model, tool: 'views', unit, sections: [section],
    states: {
      views: {mode: 'section', controls: {section: {direction: 'front', depth: '50', 'section-mode': 'full', 'saved-section': section.id}}},
      sheet: {panel: 'paper', paperKind: 'A4', showSection: true, title: model.name},
    },
  };
}

function assemblyDemo(base, siblings) {
  const parts = [[base, [0, 0, 0]], ...siblings];
  try {
    return {
      model: base, tool: 'modeling', unit,
      states: {modeling: {tool: 'assembly', assembly: {
        axis: 2, order: [2, 1, 0], selected: 1,
        parts: parts.map(([model, position]) => ({model: packWorkshopModel(model), position, rotation: [0, 0, 0]}))
      }}},
    };
  } finally {
    siblings.forEach(([model]) => model.geometry.dispose());
  }
}

function coverAndScrew() {
  const seat = cut(box('底座', [4, 3, 1.8]), '底座 · Ø10 示意孔，深 12 mm', [2, 1.5, 1.8], 1, {type: 'blind', depth: 1.2});
  const cover = cut(box('盖板', [4, 3, .6]), '盖板 · Ø11 通孔', [2, 1.5, .6], 1.1);
  const screw = turn('M10×1 螺钉 · 14 mm 光杆示意', [[0, 0], [.5, 0], [.5, 1.4], [.8, 1.4], [.8, 1.85], [0, 1.85]]);
  return assemblyDemo(seat, [[cover, [0, 0, 1.8]], [screw, [1.2, .7, 1]]]);
}

function guideAssembly() {
  const seat = cut(box('底板', [4, 4, 1.6]), '底板 · Ø20 通孔', [2, 2, 1.6], 2);
  const sleeve = turn('带凸缘导套 · Ø20 配合段', [[.5, 0], [1, 0], [1, 1.6], [1.4, 1.6], [1.4, 2], [.5, 2]]);
  const pin = turn('销 · Ø9.8 杆', [[0, 0], [.49, 0], [.49, 2.5], [.75, 2.5], [.75, 2.9], [0, 2.9]]);
  return assemblyDemo(seat, [[sleeve, [.6, .6, 0]], [pin, [1.25, 1.25, -.5]]]);
}

export function createGuideSleeveHandoff(input) {
  const config=normalizeGuideSleeve(input);
  if(!config)return null;
  const {mode,flange,cut,profile,part}=config;
  const name='凸缘导套';
  const flangeTop=(16+flange)/10, shoulder=1.6;
  function makeSleeve(){
    return turn(name,[[.5,0],[1,0],[1,shoulder],[1.4,shoulder],[1.4,flangeTop],[.5,flangeTop]]);
  }
  if(mode==='assembly'){
    const base=cutBaseForGuideSleeve();
    const sleeve=makeSleeve();
    const pin=turn('插销 · Ø9.8 杆',[[0,0],[.49,0],[.49,2.5],[.85,2.5],[.85,2.9],[0,2.9]]);
    const result=assemblyDemo(base,[[sleeve,[.9,.9,0]],[pin,[1.45,1.45,flangeTop-2.5]]]);
    result.states.modeling.assembly.selected={all:1,base:0,sleeve:1,pin:2}[part];
    result.name='凸缘导套 · 装配示例';
    return result;
  }
  const model=makeSleeve();
  const section={id:'course-guide-axis-section',label:'A–A',spec:{direction:'front',depth:.5,mode:'full'}};
  const profileOnly=mode==='section'&&(cut>0||profile);
  const activeMode=profileOnly?'contour':mode==='views'?'compare':'section';
  const tool=['dimensions','tolerance','sheet'].includes(mode)?'sheet':'views';
  const marks=[
    line('front',[[-2.8,-shoulder],[-2.8,-flangeTop]],flange/10),
    line('front',[[-2.4,0],[-2.4,-shoulder]],shoulder,-1),
    line('front',[[-.4,0],[-2.4,0]],2),
    diameter(-1.4,1.4,2.8,[-.2,-.3]),
    diameter(-1.4,1.4,1,[.25,.1]),
    {kind:'datum',view:'front',points:[[-2.6,-shoulder]],value:0,datum:'A',rotation:0},
  ];
  return {
    model,name:'凸缘导套 · 制图示例',tool,unit,sections:[section],
    states:{
      views:{mode:activeMode,controls:{
        section:{direction:'front',depth:'50','section-mode':'full','saved-section':section.id},
        contour:{shape:'current',direction:'front',depth:String((14+cut)*100/28),tilt:'0',azimuth:'0'},
      }},
      sheet:{panel:mode==='dimensions'?'measure':'paper',paperKind:'A4',requestedScale:'2',
        showSection:true,showGuides:false,title:name,marks,view:mode==='dimensions'?'top':'front',mode:'diameter',
        metadata:{drawingNumber:'JX-DT-01',material:'45 钢（教学示例）',
          requirements:'Ø10 通孔轴线对安装肩面 A 的垂直度公差带为 Ø0.10 mm。去除毛刺。'}},
    },
  };
}

function cutBaseForGuideSleeve(){
  const base='底板 · Ø20 通孔';
  return cut(box(base,[4.6,4.6,1.6]),base,[2.3,2.3,1.6],2);
}

const factories = {
  'drawing-basics': () => plateSheet(false),
  'point-line-plane': ({feature}) => ({model: MODELS.find(model => model.id === 'slot'), tool: 'views',
    states: {views: {mode:'trace',...(feature===courseSlotEdge?{feature}:{})}}}),
  'auxiliary-sections': slantedCylinder,
  'section-views': sectionedSleeve,
  'standard-parts': coverAndScrew,
  'part-drawings': () => plateSheet(true),
  'assemblies': guideAssembly,
  'surface-development': () => ({
    model: cylinder('展开例题 · Ø40 × 60 mm 圆柱', 4, 6), tool: 'net', unit,
    states: {net: {shape: 'cylinder', size: {edge: 30, width: 24, radius: 20, height: 60}, progress: 0, printView: false, page: 0}},
  }),
};

export function createCourseWorkshopDemo(lessonId,options={}) {
  return Object.hasOwn(factories, lessonId) ? factories[lessonId](options) : null;
}
