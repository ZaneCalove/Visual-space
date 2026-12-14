import {BufferGeometry,Float32BufferAttribute,ShapeUtils,Vector2,Vector3} from './vendor/three.module.js';

const edgeKey=(a,b)=>a<b?`${a},${b}`:`${b},${a}`;
const directed=(a,b)=>`${a},${b}`;
const pointInside=(x,y,polygon)=>{
  let inside=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const a=polygon[i],b=polygon[j];
    if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)inside=!inside;
  }
  return inside;
};

// Retriangulate only flat connected patches. All vertices along their boundaries are retained.
export function reducePlanarFaces(geometry){
  const position=geometry.getAttribute('position'),count=(geometry.index?.count??position.count)/3;
  const points=[],ids=new Map(),faces=[],edges=new Map();
  function vertex(i){
    const p=new Vector3().fromBufferAttribute(position,geometry.index?.getX(i)??i),key=p.toArray().join(',');
    if(!ids.has(key)){ids.set(key,points.length);points.push(p);}
    return ids.get(key);
  }
  for(let i=0;i<count;i++){
    const corners=[vertex(i*3),vertex(i*3+1),vertex(i*3+2)];
    const [a,b,c]=corners.map(id=>points[id]);
    const normal=b.clone().sub(a).cross(c.clone().sub(a));
    if(!normal.lengthSq())return null;
    const face={corners,normal:normal.normalize(),neighbors:[]};
    faces.push(face);
    for(let j=0;j<3;j++){
      const a=corners[j],b=corners[(j+1)%3],key=edgeKey(a,b);
      const list=edges.get(key)??[];list.push({face,a,b});edges.set(key,list);
    }
  }
  geometry.computeBoundingBox();
  const tolerance=geometry.boundingBox.getSize(new Vector3()).length()*1e-8;
  for(const group of edges.values()){
    if(group.length!==2)continue;
    const [a,b]=group;
    if(a.a===b.b&&a.b===b.a&&a.face.normal.dot(b.face.normal)>1-1e-12){
      a.face.neighbors.push(b.face);b.face.neighbors.push(a.face);
    }
  }
  function retriangulate(group,root){
    const boundary=new Map();
    for(const face of group)for(let i=0;i<3;i++){
      const a=face.corners[i],b=face.corners[(i+1)%3];
      if(!boundary.delete(directed(b,a)))boundary.set(directed(a,b),[a,b]);
    }
    const outgoing=new Map(),incoming=new Set();
    for(const [a,b] of boundary.values()){
      if(outgoing.has(a)||incoming.has(b))return null;
      outgoing.set(a,b);incoming.add(b);
    }
    const loops=[];
    while(outgoing.size){
      const start=outgoing.keys().next().value,loop=[];
      let current=start;
      do{
        const next=outgoing.get(current);
        if(next===undefined)return null;
        loop.push(current);outgoing.delete(current);current=next;
      }while(current!==start);
      if(loop.length<3)return null;
      loops.push(loop);
    }
    if(!loops.length)return null;
    const normal=root.normal;
    const u=new Vector3(Math.abs(normal.x)>.75?0:1,Math.abs(normal.x)>.75?1:0,0).cross(normal).normalize();
    const v=normal.clone().cross(u),origin=points[root.corners[0]];
    const projected=loops.map(loop=>loop.map(index=>{
      const point=points[index].clone().sub(origin);return new Vector2(point.dot(u),point.dot(v));
    }));
    const areas=projected.map(loop=>ShapeUtils.area(loop));
    const outer=areas.findIndex(area=>area>0);
    if(outer<0||areas.filter(area=>area>0).length!==1||areas.includes(0))return null;
    const outline=projected[outer],holes=projected.filter((_,i)=>i!==outer);
    if(holes.some(hole=>!pointInside(hole[0].x,hole[0].y,outline)))return null;
    const map=[...loops[outer],...loops.filter((_,i)=>i!==outer).flat()];
    const triangles=ShapeUtils.triangulateShape(outline,holes).map(face=>face.map(i=>map[i]));
    if(!triangles.length||triangles.length>=group.length)return null;
    const verified=new Map();
    let area=0;
    for(const tri of triangles){
      const [a,b,c]=tri.map(index=>points[index]);
      const signed=b.clone().sub(a).cross(c.clone().sub(a)).dot(normal)/2;
      if(Math.abs(signed)<=tolerance*tolerance)return null;
      if(signed<0)[tri[1],tri[2]]=[tri[2],tri[1]];
      area+=Math.abs(signed);
      for(let i=0;i<3;i++){
        const a=tri[i],b=tri[(i+1)%3],key=directed(a,b);
        if(!verified.delete(directed(b,a)))verified.set(key,[a,b]);
      }
    }
    const expected=areas.reduce((sum,area)=>sum+area,0);
    if(Math.abs(area-expected)>Math.max(tolerance*tolerance,expected*1e-7)||verified.size!==boundary.size||[...boundary.keys()].some(key=>!verified.has(key)))return null;
    return triangles;
  }

  const visited=new Set(),result=[];
  for(const root of faces){
    if(visited.has(root))continue;
    const group=[root];visited.add(root);
    const origin=points[root.corners[0]];
    for(let i=0;i<group.length;i++)for(const neighbor of group[i].neighbors){
      if(visited.has(neighbor)||neighbor.normal.dot(root.normal)<1-1e-12||
         neighbor.corners.some(id=>Math.abs(points[id].clone().sub(origin).dot(root.normal))>tolerance))continue;
      visited.add(neighbor);group.push(neighbor);
    }
    const reduced=group.length>2?retriangulate(group,root):null;
    for(const face of reduced??group.map(face=>face.corners))result.push(...face);
  }
  if(result.length>=count*3)return null;
  const vertices=new Float32Array(result.length*3);
  result.forEach((index,i)=>points[index].toArray(vertices,i*3));
  return new BufferGeometry().setAttribute('position',new Float32BufferAttribute(vertices,3));
}
