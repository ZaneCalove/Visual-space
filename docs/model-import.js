import * as THREE from './vendor/three.module.js';
import {OBJLoader} from './vendor/OBJLoader.js';
import {reducePlanarFaces} from './model-mesh-reduction.js?v=25';
import {STLLoader} from './vendor/STLLoader.js';
import {meshIssueLabels,normalizeMeshDiagnostics} from './mesh-diagnostics.js';

export const modelUnits = {mm:1,cm:10,m:1000,in:25.4};
export const modelAxes = ['+X','-X','+Y','-Y','+Z','-Z'];
export const modelUploadLimit=2*1024*1024;
export const modelTriangleLimit=1500;
export const meshIssuePreviewLimit=60;
const meshInspectionLimit=12000;
const axes={X:[1,0,0],Y:[0,1,0],Z:[0,0,1]};

function axisVector(value) {
  const sign=value[0]==='-'?-1:1;
  return new THREE.Vector3(...axes[value[1]]).multiplyScalar(sign);
}

function cleanOrientation(up,front) {
  if(!modelAxes.includes(up)||!modelAxes.includes(front)||up[1]===front[1]) {
    throw new Error('向上和正面必须是相互垂直的两个方向。');
  }
  const z=axisVector(up), y=axisVector(front), x=new THREE.Vector3().crossVectors(y,z);
  return new THREE.Matrix4().makeBasis(x,y,z).transpose();
}

function readOBJ(content) {
  const object=new OBJLoader().parse(content);
  const vertices=[];
  object.updateMatrixWorld(true);
  object.traverse(child=>{
    if(!child.isMesh)return;
    const geometry=child.geometry.index ? child.geometry.toNonIndexed() : child.geometry;
    const attr=geometry.attributes.position;
    const point=new THREE.Vector3();
    for(let i=0;i<attr.count;i++)vertices.push(...point.fromBufferAttribute(attr,i).applyMatrix4(child.matrixWorld).toArray());
    if(geometry!==child.geometry)geometry.dispose();
    child.geometry.dispose();
  });
  return new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
}

export async function readMeshGeometry(file, extension) {
  try {
    if(extension==='obj')return readOBJ(await file.text());
    return new STLLoader().parse(await file.arrayBuffer());
  } catch {
    throw new Error('无法读取这个网格。请确认文件格式，并用 CAD 软件重新导出 OBJ 或 STL。');
  }
}

export function measureMeshImport(geometry,{up='+Z',front='+Y'}={}) {
  const transform=cleanOrientation(up,front);
  if(!geometry.boundingBox)geometry.computeBoundingBox();
  const box=geometry.boundingBox.clone().applyMatrix4(transform);
  const {x:l,y:w,z:h}=box.getSize(new THREE.Vector3());
  return {l,w,h};
}

export function inspectMeshImport(geometry,limit=modelTriangleLimit) {
  const vertices=geometry.attributes.position;
  const triangleCount=(geometry.index?.count??vertices?.count??0)/3;
  if(!Number.isInteger(triangleCount)||triangleCount<1||triangleCount>limit) {
    throw new Error(`请使用 1–${limit} 个三角面的简单模型。可以先在建模软件中简化网格。`);
  }
  if(!vertices.array.every(Number.isFinite))throw new Error('模型包含无效坐标。请重新导出文件。');
  const size=measureMeshImport(geometry);
  const max=Math.max(size.l,size.w,size.h);
  if (!Number.isFinite(max)||Math.min(size.l,size.w,size.h)<=max/3000)throw new Error('模型需要有可辨认的长、宽、高。请检查文件是否只有轮廓或单一平面。');
  const tolerance=max*1e-6;
  const min=geometry.boundingBox.min.toArray();
  const point=(i)=>{
    const index=geometry.index?.getX(i)??i;
    return [vertices.getX(index),vertices.getY(index),vertices.getZ(index)];
  };
  const key=p=>p.map((v,i)=>Math.round((v-min[i])/tolerance)).join(',');
  const edges=new Map();
  const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
  const locations={boundary:[],nonmanifold:[],inconsistent:[],degenerate:[]};
  const record=(kind,points)=>{if(locations[kind].length<meshIssuePreviewLimit)locations[kind].push(points);};
  let degenerate=0;
  for(let i=0;i<triangleCount*3;i+=3){
    const [p,q,r]=[point(i),point(i+1),point(i+2)];
    const ids=[p,q,r].map(key);
    a.fromArray(p);b.fromArray(q).sub(a);c.fromArray(r).sub(a);
    if(new Set(ids).size<3||b.cross(c).length()<tolerance*tolerance){
      degenerate++;
      record('degenerate',[p.map((v,axis)=>(v+q[axis]+r[axis])/3)]);
      continue;
    }
    const corners=[p,q,r];
    for(let n=0;n<3;n++){
      const first=ids[n],second=ids[(n+1)%3];
      const forward=first<second, pair=forward?`${first}|${second}`:`${second}|${first}`;
      const edge=edges.get(pair)??{count:0,orientation:0,points:[corners[n],corners[(n+1)%3]]};
      edge.count++;edge.orientation+=forward?1:-1;
      edges.set(pair,edge);
    }
  }
  if(degenerate===triangleCount)throw new Error('模型里没有可用的三角面。请清理网格后重试。');
  let boundary=0,nonmanifold=0,inconsistent=0;
  for(const edge of edges.values()){
    if(edge.count===1){boundary++;record('boundary',edge.points);}
    else if(edge.count!==2){nonmanifold++;record('nonmanifold',edge.points);}
    else if(edge.orientation!==0){inconsistent++;record('inconsistent',edge.points);}
  }
  return {triangleCount,boundary,nonmanifold,inconsistent,degenerate,locations};
}

export function prepareMeshImport(geometry,name){
  const mesh=inspectMeshImport(geometry,meshInspectionLimit);
  if(mesh.triangleCount<=modelTriangleLimit)return {geometry,name,mesh};
  const original=measureMeshImport(geometry);
  const reduced=reducePlanarFaces(geometry);
  if(!reduced)return {geometry,name,mesh,previewOnly:true};
  try{
    const after=inspectMeshImport(reduced,meshInspectionLimit),bounds=measureMeshImport(reduced);
    const sameBounds=Object.keys(original).every(axis=>Math.abs(original[axis]-bounds[axis])<=Math.max(original[axis],1)*1e-7);
    const sameTopology=['boundary','nonmanifold','inconsistent','degenerate'].every(key=>after[key]===mesh[key]);
    if(!sameBounds||!sameTopology||after.triangleCount>modelTriangleLimit){reduced.dispose();return {geometry,name,mesh,previewOnly:true};}
    return {geometry:reduced,name,mesh:after,comparison:{original:geometry,mesh,bounds:original}};
  }catch{reduced.dispose();return {geometry,name,mesh,previewOnly:true};}
}

export function disposeMeshImport(source){
  source.geometry?.dispose();
  source.comparison?.original?.dispose();
}

export function mapMeshIssueLocations(source,kind,{up='+Z',front='+Y'}={}) {
  const transform=cleanOrientation(up,front);
  const box=source.geometry.boundingBox.clone().applyMatrix4(transform);
  const dimensions=box.getSize(new THREE.Vector3());
  const scale=3/Math.max(dimensions.x,dimensions.y,dimensions.z);
  return (source.mesh.locations[kind]??[]).map(points=>points.map(point=>
    new THREE.Vector3().fromArray(point).applyMatrix4(transform).sub(box.min).multiplyScalar(scale).toArray()));
}

function meshDiagnosticReport(mesh,locations){
  const counts=Object.fromEntries(Object.keys(meshIssueLabels).map(kind=>[kind,mesh[kind]]));
  return normalizeMeshDiagnostics({version:1,triangleCount:mesh.triangleCount,counts,locations});
}

export function inspectStoredMeshDiagnostics(geometry){
  try{const stats=inspectMeshImport(geometry);return meshDiagnosticReport(stats,stats.locations);}
  catch{return null;}
}

export function createImportedMesh(source,{unit='mm',up='+Z',front='+Y'}={}) {
  if(source.previewOnly)throw new Error(`原模型有 ${source.mesh.triangleCount} 个三角面，仍超出 ${modelTriangleLimit} 面的制图精度范围。请在建模软件中简化曲面后再上传。`);
  if(!Object.hasOwn(modelUnits,unit))throw new Error('请选择原文件使用的长度单位。');
  const dimensions=measureMeshImport(source.geometry,{up,front});
  const max=Math.max(dimensions.l,dimensions.w,dimensions.h);
  const millimeters=max*modelUnits[unit];
  const mmPerUnit=millimeters/3;
  if(!Number.isFinite(mmPerUnit)||mmPerUnit<.001||mmPerUnit>10000)throw new Error('换算后的长度超出制图工具的单位范围。请检查源文件单位。');
  const geometry=source.geometry.clone().applyMatrix4(cleanOrientation(up,front));
  geometry.computeBoundingBox();
  geometry.translate(...geometry.boundingBox.min.toArray().map(value=>-value));
  geometry.scale(3/max,3/max,3/max);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const locations=Object.fromEntries(Object.keys(meshIssueLabels).map(kind=>[kind,mapMeshIssueLocations(source,kind,{up,front})]));
  return {
    id:'upload-'+(globalThis.crypto?.randomUUID?.()??Date.now()), name:source.name,
    level:'自定义',geometry,desc:'已校准尺寸的导入模型',mmPerUnit,
    sourceDimensions:dimensions,sourceUnit:unit,sourceOrientation:{up,front},
    meshDiagnostics:meshDiagnosticReport(source.mesh,locations),
  };
}
