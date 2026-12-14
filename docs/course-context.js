import {parseCourseAddress} from './course-address.js';

const point=(x,y,z)=>({x,y,z});
const cases={
  'first-angle':{
    'concept-1':{lab:'linked-point',label:'带同一个点 A 去投影',stages:[point(32,18,24),point(32,30,24),point(32,30,30)]},
    'concept-3':{lab:'linked-point',label:'用当前点核对三等关系',stages:[point(32,18,24),point(32,18,24),point(32,18,24)]},
    'concept-4':{lab:'linked-point',label:'在实验中移动到 H 面或 V 面',stages:[point(32,18,24),point(32,18,0),point(32,0,24)]},
    'extension-1':{lab:'linked-point',label:'带当前正负坐标去投影',stages:[point(26,16,22),point(26,-16,22),point(26,-16,-22)]},
  },
  'point-line-plane':{
    'concept-1':{lab:'linked-point',label:'带已知两图中的点去定位',stages:[point(26,16,22),point(26,16,22)]},
    'concept-2':{lab:'linked-line',label:'带同一条线段去对照三个方向',stages:[{line:'AB',view:'front'},{line:'AB',view:'all'},{line:'AC',view:'front'}]},
    'concept-3':{lab:'linked-plane',label:'继续转动同一矩形面片',stages:[{angle:0},{angle:60},{angle:90}]},
    'concept-4':{lab:'linked-overlap',label:'带 A、B 两点核对重影',stages:[{depth:28,view:'front'},{depth:28,view:'top'},{depth:28,view:'all'}]},
  },
  'auxiliary-sections':{
    'concept-1':{workbench:'cut',label:'带立方体和切平面去取点',stages:[{shape:'cube'},{shape:'cube'},{shape:'cube'}]},
    'concept-2':{workbench:'cut',label:'带圆柱和当前切平面去观察',stages:[{shape:'cylinder',height:60,slope:0},{shape:'cylinder',height:60,slope:.75},{shape:'cylinder',height:10,slope:.75}]},
    'concept-3':{workbench:'cut',label:'带同一椭圆截面看实形',stages:Array.from({length:3},()=>({shape:'cylinder',height:60,slope:.75}))},
    'extension-1':{workbench:'cut',label:'用同一个圆锥观察当前切面',stages:[90,70,30,18].map(angle=>({shape:'cone',angle}))},
  },
  intersections:{
    'concept-1':{workbench:'intersection',label:'把 Y＝9 mm 的同一相贯面带进实验室',stages:[{offset:.9},{offset:.9},{offset:.9,selectPoint:true}]},
    'concept-2':{workbench:'intersection',label:'沿用当前端视点的辅助平面',stages:[.9,.9,1.5].map(offset=>({offset}))},
    'concept-3':{workbench:'intersection',label:'用同一辅助平面继续求点',stages:[0,.9,1.5].map(offset=>({offset}))},
    'concept-4':{workbench:'intersection',label:'到相贯线实验室核对投影遮挡',stages:['top','front','left'].map(view=>({offset:.9,view,selectPoint:true}))},
  },
  'part-drawings':{
    'extension-4':{lab:'shaft-features',label:'在同一根阶梯轴上继续调整',stages:[
      {mode:'views',chamfer:2,fillet:2,groove:3,boreChamfer:2},
      {mode:'views',chamfer:2,fillet:2,groove:4,boreChamfer:2},
      {mode:'fit',chamfer:2,fillet:3,groove:3,boreChamfer:2},
    ]},
  },
};

export function linkedCourseCase(chapterId,item,step=0){
  const entry=Object.hasOwn(cases,chapterId)&&Object.hasOwn(cases[chapterId],item)?cases[chapterId][item]:null;
  if(!entry)return null;
  const stage=Math.max(0,Math.min(entry.stages.length-1,Number.isInteger(step)?step:0));
  return {lab:entry.lab,workbench:entry.workbench,label:entry.label,stage,seed:entry.stages[stage]};
}

export function observationCase(observation) {
  const origin=parseCourseAddress(observation?.returnAddress);
  if(!origin||origin.caseStep===null||origin.chapterId!==observation.id)return null;
  const link=linkedCourseCase(origin.chapterId,origin.item,origin.caseStep);
  return link?.workbench?link:null;
}

export const linkedCourseLabKeys=Object.entries(cases).flatMap(([chapter,entries])=>
  Object.entries(entries).flatMap(([item,entry])=>entry.lab?
    entry.stages.map((_,stage)=>[entry.lab,chapter,item,stage].join(':')):[]));

const range=(value,max)=>Number.isInteger(value)&&value>=0&&value<=max;
export function normalizeShaftState(value) {
  if(!range(value?.chamfer,4)||!range(value.fillet,3)||!range(value.groove,4)||!range(value.boreChamfer,4)||
    !['views','fit'].includes(value.mode))return null;
  const {chamfer,fillet,groove,boreChamfer,mode}=value;
  return {chamfer,fillet,groove,boreChamfer,mode};
}
