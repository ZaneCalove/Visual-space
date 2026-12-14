import * as THREE from './vendor/three.module.js';
import {buildProject, newProject} from './builder-core.js';

const millimetersPerModelUnit = 10;
const modelUnits = value => value / millimetersPerModelUnit;
const coordinateRange = [8, 50];
const projectionFrame = {
  l: modelUnits(coordinateRange[1]+8),
  w: modelUnits(coordinateRange[1]+8),
  h: modelUnits(coordinateRange[1]),
};

function addBlock(box) {
  const [x0,y0,z0,x1,y1,z1] = box.map(modelUnits);
  return {action:'add',plane:'xy',from:z0,to:z1,points:[[x0,y0],[x1,y0],[x1,y1],[x0,y1]]};
}

function buildDemo(lessonId,name,boxes,extras = {}) {
  const size = [6,4,3].map((minimum,axis) => {
    const extent = Math.max(...boxes.map(box => box[axis+3]));
    return Math.max(minimum,Math.ceil(modelUnits(extent)));
  });
  const state = newProject('blank',size);
  state.name = name;
  state.operations = boxes.map(addBlock);
  const built = buildProject(state);
  const builderState = built.state;
  return {
    model:{...built,name,builderState,id:`course-demo-${lessonId}`,level:'讲义'},
    builderState,
    ...extras,
  };
}

function triangleDemo() {
  const p = [[10,5,6],[34,5,18],[10,22,6]];
  const origin = p[0];
  const local = p.map(point => point.map((coordinate,axis) => modelUnits(coordinate-origin[axis])));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(local.flat(),3));
  geometry.computeVertexNormals();
  const edgePositions = new Float32Array(local.flatMap((point,index) => [...point,...local[(index+1)%local.length]]));
  return {
    model:{id:'course-demo-point-line-plane',name:'讲义三角形 ABC',level:'讲义',geometry,edgePositions},
    lessonIndex:3,
    lineCase:{
      p,
      shape:'polygon',
      text:'主视图中的 a′ 和 c′ 重合，AC 积聚为一点，整个三角形积聚为线段。AB 在主视图反映实长，长度为 12√5 mm。俯视图和左视图能分别辨认三个顶点。',
    },
  };
}

function firstAngleDemo(coordinates) {
  const [min, max] = coordinateRange;
  const coordinate = (value,fallback) => Number.isFinite(value) ? Math.max(min,Math.min(max,value)) : fallback;
  const x = coordinate(coordinates?.x,32);
  const y = coordinate(coordinates?.y,18);
  const z = coordinate(coordinates?.z,24);
  const baseHeight = Math.min(9,z * .4);
  const demo = buildDemo('first-angle','标记点 A 的凸台模型',[
    [0,0,0,Math.max(54,x+8),Math.max(35,y+8),baseHeight],
    [Math.max(1,x-18),Math.max(1,y-11),baseHeight,x,y,z],
  ],{labPoint:{x:modelUnits(x),y:modelUnits(y),z:modelUnits(z)}});
  demo.model.projectionFrame = projectionFrame;
  return demo;
}

export function courseModelDemo(lessonId, coordinates) {
  if (lessonId === 'first-angle') return firstAngleDemo(coordinates);
  if (lessonId === 'point-line-plane') return triangleDemo();
  if (lessonId === 'solids') return buildDemo(lessonId,'底板与居中矩形凸台',[
    [0,0,0,60,40,12],
    [18,12,12,42,28,30],
  ]);
  if (lessonId === 'axonometric') return buildDemo(lessonId,'宽度不变的一级台阶',[
    [0,0,0,60,40,10],
    [0,0,10,25,40,25],
  ],{labIsometric:true});
  return null;
}
