import {computeIntersection} from './intersection-core.js';
import {buildIntersectionSolid} from './intersection-solid.js?v=20261130-learning-v21-r2';
import {criticalPositions} from './intersection-critical.js?v=workshop-refine-20261127';

self.onmessage=({data})=>{
 if(data.type==='critical'){
  try{self.postMessage({type:'critical',id:data.id,key:data.key,positions:criticalPositions(data.scene,data.parameter)});}
  catch(e){self.postMessage({type:'critical',id:data.id,key:data.key,error:e.message});}
  return;
 }
 try{
  const info=computeIntersection(data.scene,data.quality||96),solid=buildIntersectionSolid(data.scene,data.meshQuality||40);
  const positions=solid.geometry.attributes.position.array,normals=solid.geometry.attributes.normal.array;
  const silhouetteEdges=solid.silhouetteEdges;
  solid.geometry.dispose();
  const transfer=[positions.buffer,normals.buffer,solid.edgePositions.buffer,...Object.values(silhouetteEdges).map(edge=>edge.buffer)];
  self.postMessage({id:data.id,info,solid:{positions,normals,edges:solid.edgePositions,silhouetteEdges,
   origin:solid.origin,volume:solid.volume,empty:solid.empty,lines:solid.lines,sourceLines:solid.sourceLines}},transfer);
 }catch(e){self.postMessage({id:data.id,error:e.message});}
};
