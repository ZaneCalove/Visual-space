import * as THREE from './vendor/three.module.js';
import {applyMatrix, matrixProduct, parseSheetSVG, svgArc, svgNumbers, svgPathSegments, transformOf, viewMatrix} from './workshop-vector-pdf.js?v=20261201-v28';
import {engineeringDxf} from './workshop-dxf-file.js?v=20261201-v28';

const DEG=180/Math.PI;
const EPS=1e-7;
const get=(node,key,fallback=0)=>Number.isFinite(Number(node.attributes[key]))?Number(node.attributes[key]):fallback;
const near=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<EPS;
const difference=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const cross=(a,b)=>a[0]*b[1]-a[1]*b[0];
const ref=value=>value?.match(/^url\(#([\w.:-]+)\)$/u)?.[1];
const property=(node,key)=>Object.hasOwn(node.attributes,key);
const nodesToSkip=new Set(['defs','title','desc','clipPath','pattern','metadata']);
const styles=['stroke','fill','stroke-dasharray','font-size','text-anchor','dominant-baseline'];
const layoutLayers={title:'TITLE',requirements:'TITLE',section:'SECTION',profile:'SECTION',detail:'DETAIL',assembly:'ASSEMBLY',ruler:'CALIBRATION'};
const empty=()=>({type:'LWPOLYLINE',points:[],closed:false});
const line=(a,b,layer,linetype)=>({type:'LINE',a,b,layer,linetype});
const asDegrees=rad=>(rad*DEG+360)%360;

function rectangle(x,y,w,h) {
  return [[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
}

function nodeLayer(node,inherited) {
  const a=node.attributes;
  if(a['data-wk-view'])return a['data-wk-view'].toUpperCase()+'_VISIBLE';
  if(a['data-sheet-print-area'])return layoutLayers[a['data-sheet-print-area']]??inherited;
  if(property(node,'data-sheet-print-frame'))return 'FRAME';
  if(property(node,'data-sheet-print-title')||property(node,'data-sheet-title-block')||property(node,'data-sheet-draft'))return 'TITLE';
  if(property(node,'data-sheet-bore-centerlines'))return 'AXES';
  if(property(node,'data-sheet-cut-source'))return 'CUT_SOURCE';
  if(property(node,'data-sheet-detail-card'))return 'DETAIL';
  if(property(node,'data-sheet-section-graphic'))return 'SECTION';
  if(property(node,'data-sheet-assembly-table')||property(node,'data-sheet-balloon'))return 'ASSEMBLY';
  if(property(node,'data-sheet-projection-guides'))return 'GUIDES';
  if(property(node,'data-sheet-print-mark'))return 'MARKS';
  return inherited;
}

const pointString=node=>{
  const points=svgNumbers(node.attributes.points);
  return Array.from({length:Math.floor(points.length/2)},(_,i)=>points.slice(2*i,2*i+2));
};

function closedLoops(node) {
  if(node.tag==='rect')return [rectangle(get(node,'x'),get(node,'y'),get(node,'width'),get(node,'height'))];
  if(node.tag==='polygon'||node.tag==='polyline')return [pointString(node)];
  if(node.tag!=='path')return [];
  const loops=[];
  for(const segment of svgPathSegments(node.attributes.d??'')){
    if(segment.kind==='M')loops.push([segment.end]);
    else if(segment.kind!=='Z')loops.at(-1)?.push(...curvePoints(segment));
  }
  return loops;
}

function curvePoints({kind,from,end,controls,parameters}) {
  if(kind==='A'){
    const arc=svgArc(from,end,...parameters);
    if(!arc)return [end];
    const size=Math.max(6,Math.ceil(Math.abs(arc.span)*24/Math.PI));
    return Array.from({length:size},(_,i)=>i===size-1?end:arc.point(arc.theta+arc.span*(i+1)/size));
  }
  if(kind!=='C'&&kind!=='Q')return [end];
  return Array.from({length:24},(_,i)=>{
    let list=[from,...controls,end];
    while(list.length>1)list=list.slice(1).map((point,index)=>mix(list[index],point,(i+1)/24));
    return list[0];
  });
}

function cleanLoop(points){
  const cleaned=points.filter((point,index)=>index===0||!near(point,points[index-1]));
  if(cleaned.length>1&&near(cleaned[0],cleaned.at(-1)))cleaned.pop();
  return cleaned;
}

function contains(point,polygon){
  let inside=false;
  for(const [index,next] of polygon.entries()){
    const prev=polygon.at(index-1);
    const edge=difference(next,prev), relative=difference(point,prev);
    if(Math.abs(cross(edge,relative))<EPS&&relative[0]*edge[0]+relative[1]*edge[1]>=-EPS&&
      relative[0]*edge[0]+relative[1]*edge[1]<=edge[0]**2+edge[1]**2+EPS)return true;
    if((next[1]>point[1])!==(prev[1]>point[1])&&point[0]<(prev[0]-next[0])*(point[1]-next[1])/(prev[1]-next[1])+next[0])inside=!inside;
  }
  return inside;
}
const containsLoops=(point,loops)=>loops.reduce((odd,loop)=>contains(point,loop)!==odd,false);
const inClips=(point,clips)=>clips.every(group=>group.some(loops=>containsLoops(point,loops)));
const loopsFrom=(node,transform)=>closedLoops(node).map(points=>cleanLoop(points.map(point=>applyMatrix(transform,point))))
  .filter(points=>points.length>=3);

function clipLine(a,b,clips) {
  if(!clips.length)return [[a,b]];
  const params=[0,1],along=difference(b,a);
  for(const polygon of clips.flat(2)){
    for(const [i,end] of polygon.entries()){
      const start=polygon.at(i-1), side=difference(end,start);
      const divisor=cross(along,side);
      if(Math.abs(divisor)<EPS)continue;
      const delta=difference(start,a),t=cross(delta,side)/divisor,u=cross(delta,along)/divisor;
      if(t>EPS&&t<1-EPS&&u>=-EPS&&u<=1+EPS)params.push(t);
    }
  }
  params.sort((x,y)=>x-y);
  return params.slice(1).flatMap((next,i)=>{
    const previous=params[i];
    return next-previous>EPS&&inClips(mix(a,b,(previous+next)/2),clips)?[[mix(a,b,previous),mix(a,b,next)]]:[];
  });
}

function winding(polygon) {
  return polygon.reduce((sum,point,index)=>sum+cross(polygon.at(index-1),point),0)/2;
}

function classify(loops) {
  return loops.map(points=>({points,parents:loops.filter(other=>other!==points&&contains(points[0],other))}));
}

function triangles(loops){
  const nodes=classify(loops);
  const toVectors=points=>points.map(point=>new THREE.Vector2(...point));
  return nodes.filter(node=>node.parents.length%2===0).flatMap(node=>{
    const holes=nodes.filter(other=>other.parents.length===node.parents.length+1&&other.parents.includes(node.points)).map(other=>other.points);
    const all=[...node.points,...holes.flat()];
    return THREE.ShapeUtils.triangulateShape(toVectors(node.points),holes.map(toVectors)).map(face=>face.map(i=>all[i]));
  });
}

function intersectTriangle(points,triangle) {
  const direction=Math.sign(winding(triangle));
  for(const [index,next] of triangle.entries()){
    if(!points.length)break;
    const previous=triangle.at(index-1),edge=difference(next,previous);
    const side=point=>direction*cross(edge,difference(point,previous));
    points=points.flatMap((end,i)=>{
      const start=points.at(i-1),a=side(start),b=side(end),results=[];
      if((a>=-EPS)!==(b>=-EPS))results.push(mix(start,end,a/(a-b)));
      if(b>=-EPS)results.push(end);
      return results;
    });
  }
  return cleanLoop(points);
}

function hatchLoops(loops,clips) {
  if(!clips.length)return classify(loops).map(({points,parents})=>({points,hole:parents.length%2===1}));
  let faces=triangles(loops);
  for(const clip of clips){
    const mask=clip.flatMap(triangles);
    faces=faces.flatMap(face=>mask.map(piece=>intersectTriangle(face,piece))).filter(points=>points.length>=3&&Math.abs(winding(points))>EPS);
  }
  return faces.map(points=>({points,hole:false}));
}

function transformedArc(segment,matrix){
  const arc=svgArc(segment.from,segment.end,...segment.parameters);
  if(!arc)return null;
  const [a,b,c,d]=matrix;
  const scale=Math.hypot(a,b);
  if(Math.abs(arc.rx-arc.ry)>1e-5||Math.abs(scale-Math.hypot(c,d))>1e-5||Math.abs(a*c+b*d)>1e-6)return null;
  const center=applyMatrix(matrix,arc.center);
  const angle=point=>{const [x,y]=difference(applyMatrix(matrix,point),center);return asDegrees(Math.atan2(y,x));};
  const ccw=arc.span*(a*d-b*c)>0;
  return {type:'ARC',center,radius:arc.rx*scale,start:angle(ccw?segment.from:segment.end),end:angle(ccw?segment.end:segment.from)};
}

function ringEntity(center,rx,ry,matrix) {
  const origin=applyMatrix(matrix,center);
  const u=[matrix[0]*rx,matrix[1]*rx], v=[matrix[2]*ry,matrix[3]*ry];
  const lengths=[Math.hypot(...u),Math.hypot(...v)];
  if(Math.min(...lengths)<=EPS)return null;
  if(Math.abs(lengths[0]-lengths[1])<.0015)return {type:'CIRCLE',center:origin,radius:(lengths[0]+lengths[1])/2};
  const major=lengths[0]>=lengths[1]?u:v;
  return {type:'ELLIPSE',center:origin,major,ratio:Math.min(...lengths)/Math.max(...lengths)};
}

function viewportEntities(tree,page,width,height,offset,blocks) {
  const ids=new Map();
  const collect=node=>{if(node.attributes.id)ids.set(node.attributes.id,node);node.children.forEach(collect);};
  collect(tree);
  const emit=[];
  const draftOffset=page.worksheet.cadDimensions??{};
  const styleOf=(node,parent)=>({...parent,...Object.fromEntries(styles.filter(key=>property(node,key)).map(key=>[key,node.attributes[key]]))});
  const coord=(node,x,y)=>[get(node,x),get(node,y)];
  const visibleStroke=stroke=>stroke&&stroke!=='none'&&stroke!=='transparent';
  const lineType=(style,layer)=>/AXES/.test(layer)?'CENTER':style['stroke-dasharray']?'HIDDEN':undefined;
  const actualLayer=(layer,style)=>style['stroke-dasharray']&&layer.endsWith('_VISIBLE')?layer.replace('_VISIBLE','_HIDDEN'):layer;

  function drawSegments(points,closed,layer,linetype,clips,out) {
    const path=cleanLoop(points);
    if(path.length<2)return;
    if(clips.length){
      const vertices=closed?[...path,path[0]]:path;
      for(const [index,b] of vertices.slice(1).entries())for(const [a,z] of clipLine(vertices[index],b,clips))out.push(line(a,z,layer,linetype));
    }else if(path.length===2)out.push(line(path[0],path[1],layer,linetype));
    else out.push({type:'LWPOLYLINE',points:path,closed,layer,linetype});
  }

  function nativeRings(node,matrix,inherited,layer,clips,out) {
    const parts=node.children;
    if(!page.worksheet.cadAnalytic||clips.length||!node.attributes['data-wk-view'])return parts;
    const rest=[];
    for(let cursor=0;cursor<parts.length;cursor++){
      const sample=parts.slice(cursor,cursor+128);
      if(sample.length!==128||sample.some(item=>item.tag!=='line')){rest.push(parts[cursor]);continue;}
      const style=styleOf(sample[0],inherited);
      const good=sample.every((item,index)=>near(coord(item,'x2','y2'),coord(sample[(index+1)%128],'x1','y1'))&&
        item.attributes.stroke===sample[0].attributes.stroke&&item.attributes['stroke-dasharray']===sample[0].attributes['stroke-dasharray']);
      if(!good){rest.push(parts[cursor]);continue;}
      const points=sample.map(item=>coord(item,'x1','y1'));
      const x=points.map(p=>p[0]),y=points.map(p=>p[1]);
      const xr=[Math.min(...x),Math.max(...x)],yr=[Math.min(...y),Math.max(...y)];
      const radius=[(xr[1]-xr[0])/2,(yr[1]-yr[0])/2];
      const center=[xr[0]+radius[0],yr[0]+radius[1]];
      const ellipse=radius.every(r=>r>EPS)&&points.every(p=>Math.abs(((p[0]-center[0])/radius[0])**2+
        ((p[1]-center[1])/radius[1])**2-1)<.005);
      if(!ellipse){rest.push(parts[cursor]);continue;}
      const native=ringEntity(center,...radius,matrix);
      if(native)out.push({...native,layer:actualLayer(layer,style),linetype:lineType(style,layer)});
      cursor+=127;
    }
    return rest;
  }

  function draw(node,matrix,inherited,layer,clips,out,root=false,fromDimension=false) {
    if(nodesToSkip.has(node.tag)||node.attributes.display==='none'||node.attributes.opacity==='0')return;
    const style=styleOf(node,inherited);
    const nextLayer=nodeLayer(node,layer);
    const ownMatrix=matrixProduct(matrix,transformOf(node.attributes.transform));
    const clipping=ids.get(ref(node.attributes['clip-path']));
    const mask=clipping?.children.map(item=>loopsFrom(item,matrixProduct(ownMatrix,transformOf(item.attributes.transform)))).filter(loops=>loops.length);
    const active=mask?.length?[...clips,mask]:clips;
    if(node.tag==='svg'){
      const view=svgNumbers(node.attributes.viewBox);
      const size=root?[0,0,width,height]:['x','y','width','height'].map(key=>get(node,key));
      if(!size[2]||!size[3])return;
      const mapped=view.length===4?matrixProduct(ownMatrix,viewMatrix(view,...size,node.attributes.preserveAspectRatio)):ownMatrix;
      const viewport=rectangle(...size).map(point=>applyMatrix(ownMatrix,point));
      const nextClip=root?active:[...active,[[viewport]]];
      node.children.forEach(item=>draw(item,mapped,style,nextLayer,nextClip,out));
      return;
    }
    if(node.tag==='g'){
      const dimension=draftOffset[node.attributes['data-sheet-print-mark']];
      if(!fromDimension&&dimension){
        const name='*D'+(blocks.length+1),items=[];
        draw(node,matrix,inherited,layer,clips,items,false,true);
        const text=items.find(item=>item.type==='TEXT');
        const native=text&&dimensionEntity(dimension,items,text,offset,height,name);
        if(native){blocks.push({name,items});out.push(native);}
        else out.push(...items);
      }else nativeRings(node,ownMatrix,style,nextLayer,active,out).forEach(item=>draw(item,ownMatrix,style,nextLayer,active,out));
      return;
    }
    const map=point=>applyMatrix(ownMatrix,point);
    const effectiveLayer=actualLayer(nextLayer,style);
    const linetype=lineType(style,nextLayer);
    if(node.tag==='text'){
      const at=map(coord(node,'x','y'));
      if(!node.text.trim()||!inClips(at,active))return;
      const tangent=map([get(node,'x')+1,get(node,'y')]);
      const fontHeight=parseFloat(style['font-size']??'3')*.86*Math.hypot(tangent[0]-at[0],tangent[1]-at[1]);
      const rotation=Math.atan2(tangent[1]-at[1],tangent[0]-at[0])*DEG;
      if(style['dominant-baseline']==='middle')at[1]-=fontHeight*.34;
      out.push({type:'TEXT',at,text:node.text,height:fontHeight,
        align:{middle:1,end:2}[style['text-anchor']]??0,rotation,layer:nextLayer});
      return;
    }
    if(node.tag==='circle'||node.tag==='ellipse'){
      const rx=get(node,'rx',get(node,'r')),ry=get(node,'ry',get(node,'r'));
      const center=coord(node,'cx','cy');
      const native=ringEntity(center,rx,ry,ownMatrix);
      if(native&&!active.length){out.push({...native,layer:effectiveLayer,linetype});return;}
      const points=Array.from({length:96},(_,i)=>map([center[0]+rx*Math.cos(i*Math.PI/48),center[1]+ry*Math.sin(i*Math.PI/48)]));
      drawSegments(points,true,effectiveLayer,linetype,active,out);
      return;
    }
    const pattern=ids.get(ref(style.fill));
    const filled=pattern?.tag==='pattern'&&['path','rect','polygon'].includes(node.tag);
    const solid=node.tag==='polygon'&&style.fill&&style.fill!=='none'&&style.fill!=='white';
    if(filled||solid){
      const loops=hatchLoops(loopsFrom(node,ownMatrix),active);
      if(loops.length){
        const basis=pattern?matrixProduct(ownMatrix,transformOf(pattern.attributes.patternTransform)):ownMatrix;
        const hatchBase=applyMatrix(basis,[0,0]);
        const hatch=linePattern(pattern,basis,hatchBase);
        out.push({type:'HATCH',layer:filled?'SECTION_HATCH':nextLayer,loops,...hatch});
      }
    }
    if(!visibleStroke(style.stroke))return;
    if(node.tag==='line'){
      const a=map(coord(node,'x1','y1')),b=map(coord(node,'x2','y2'));
      drawSegments([a,b],false,effectiveLayer,linetype,active,out);
    }else if(node.tag==='rect'||node.tag==='polygon'||node.tag==='polyline'){
      const points=node.tag==='rect'?rectangle(get(node,'x'),get(node,'y'),get(node,'width'),get(node,'height')):pointString(node);
      drawSegments(points.map(map),node.tag!=='polyline',effectiveLayer,linetype,active,out);
    }else if(node.tag==='path') {
      let path=empty();
      const flush=()=>drawSegments(path.points,path.closed,effectiveLayer,linetype,active,out);
      for(const segment of svgPathSegments(node.attributes.d??'')){
        if(segment.kind==='M'){flush();path={...empty(),points:[map(segment.end)]};continue;}
        if(segment.kind==='Z'){path.closed=true;flush();path=empty();continue;}
        const arc=segment.kind==='A'&&!active.length?transformedArc(segment,ownMatrix):null;
        if(arc){
          flush();
          out.push({...arc,layer:effectiveLayer,linetype});
          path={...empty(),points:[map(segment.end)]};
        }else path.points.push(...curvePoints(segment).map(map));
      }
      flush();
    }
  }
  draw(tree,[1,0,0,-1,offset,height],{fill:'none'},'TEXT',[],emit,true);
  return emit;
}

function linePattern(pattern,matrix,base) {
  if(!pattern)return {};
  const axis=difference(applyMatrix(matrix,[0,1]),base);
  const across=difference(applyMatrix(matrix,[get(pattern,'width',6),0]),base);
  const spacing=Math.abs(cross(axis,across))/Math.hypot(...axis);
  return {angle:asDegrees(Math.atan2(axis[1],axis[0]))%180,spacing:Math.max(spacing,.05),base};
}

function dimensionEntity(info,items,label,x,y,block) {
  const point=([u,v])=>[x+u,y-v];
  const annotation={type:'DIMENSION',layer:'MARKS',block,at:label.at,text:label.text};
  const points=info.points.map(point);
  if(info.kind==='angle'){
    const arc=items.find(item=>item.type==='ARC');
    if(!arc)return null;
    const angle=(arc.start+((arc.end-arc.start+360)%360)/2)/DEG;
    const def=[arc.center[0]+arc.radius*Math.cos(angle),arc.center[1]+arc.radius*Math.sin(angle)];
    return {...annotation,style:5,subclass:'AcDb3PointAngularDimension',definition:def,points:{13:points[0],14:points[2],15:points[1],16:def}};
  }
  if(info.kind==='radius'||info.kind==='diameter'){
    if(!info.center)return null;
    const center=point(info.center);
    const base=info.rotation??0,distance=Math.hypot(...difference(points[0],center));
    const rim=Number.isFinite(info.rotation)?[center[0]+distance*Math.cos(base),center[1]-distance*Math.sin(base)]:points[0];
    const radius=info.kind==='radius';
    const definition=radius?center:mix(rim,center,2);
    return {...annotation,style:radius?4:3,subclass:radius?'AcDbRadialDimension':'AcDbDiametricDimension',definition,points:{15:rim}};
  }
  if(!['distance','line'].includes(info.kind)||points.length!==2)return null;
  const axis=[...items].reverse().find(item=>item.type==='LINE');
  if(!axis)return null;
  return {...annotation,style:1,subclass:'AcDbAlignedDimension',definition:axis.b,points:{13:points[0],14:points[1]}};
}

export function drawingDxfFromTrees(trees,pages,width,height) {
  if(!trees.length||trees.length!==pages.length||!(width>0&&height>0))throw new Error('图纸没有可导出的页面。');
  const blocks=[];
  const source=pages[0].worksheet;
  const entities=trees.flatMap((tree,index)=>viewportEntities(tree,pages[index],width,height,index*(width+18),blocks));
  return engineeringDxf(entities,blocks,source.paperScale>0&&Number.isFinite(source.cadUnit)?source.cadUnit/source.paperScale:1);
}

export function drawingDxf(pages,width,height,{svg=page=>page.worksheet.svg}={}) {
  return drawingDxfFromTrees(parseSheetSVG(pages.map(svg)),pages,width,height);
}
