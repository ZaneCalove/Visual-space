import {contourAt,inspectModel,inspectProjection,projectPoint,projectionBounds,sectionAt} from './workshop-views-core.js?v=20261202-v29';

const clamp=(value,min,max)=>Number.isFinite(value)?Math.max(min,Math.min(max,value)):min;
const rounded=value=>Number(value.toFixed(3));
const esc=text=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const sectionExpressionNames={original:'原视图',full:'全剖视图',local:'局部剖视图',removed:'移出断面',overlay:'重合断面'};
let svgSequence=0;
const EPS=1e-7;

function polygonArea(points){
  let twice=0;
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length];
    twice+=a[0]*b[1]-a[1]*b[0];
  }
  return twice/2;
}

export function sectionExpressionDefaults(mesh,model,frame){
  const extent=projectionBounds(mesh,frame);
  const blind=model?.workshopHoles?.find(item=>item.type==='blind'&&item.entry?.length===3&&item.direction?.length===3&&item.depth>0);
  if(!blind)return {depth:.5,position:.5,center:[.5,.58],size:[.44,.68]};
  const axis=frame.n.clone().fromArray(blind.direction);
  if(Math.abs(axis.dot(frame.n))>.9)return {depth:.5,position:.5,center:[.5,.58],size:[.44,.68]};
  const mouth=frame.n.clone().fromArray(blind.entry);
  const middle=mouth.clone().addScaledVector(axis,blind.depth/2);
  const local=projectPoint(frame,middle);
  const fraction=(value,i)=>clamp((value-extent.min[i])/Math.max(EPS,extent.max[i]-extent.min[i]),.07,.93);
  return {depth:fraction(local[2],2),position:fraction(local[0]+blind.diameter*.28,0),
    center:[fraction(local[0],0),fraction(local[1],1)],size:[.42,.65]};
}

function localBoundary(extent,center,size){
  const radii=size.map((value,index)=>clamp(value,.12,.86)*(extent.max[index]-extent.min[index])*.5);
  const midpoint=center.map((value,index)=>extent.min[index]+clamp(value,0,1)*(extent.max[index]-extent.min[index]));
  return Array.from({length:90},(_,i)=>{
    const angle=2*Math.PI*i/90;
    const wave=1+.063*Math.sin(angle*9)+.058*Math.cos(angle*4+.65);
    return [midpoint[0]+radii[0]*wave*Math.cos(angle),midpoint[1]+radii[1]*wave*Math.sin(angle)];
  });
}

function transverseProfile(mesh,frame,extent,position){
  const depth=extent.min[0]+clamp(position,0,1)*(extent.max[0]-extent.min[0]);
  const profileFrame={u:frame.n.clone().negate(),v:frame.v.clone(),n:frame.u.clone()};
  const contour=contourAt(mesh,profileFrame,depth);
  const center=-(extent.min[2]+extent.max[2])/2;
  const rotated=([u,v])=>[depth+u-center,v];
  return {
    contour,loops:contour.loops.map(loop=>loop.map(rotated)),open:contour.open.map(chain=>chain.map(rotated)),
    sourceLine:[[depth,extent.min[1]],[depth,extent.max[1]]],depth,frame:profileFrame,
  };
}

export function sectionExpressionGeometry(mesh,frame,{depth=.5,position=.5,center=[.5,.58],size=[.44,.68]}={}){
  const original=inspectProjection(mesh,frame);
  const cut=sectionAt(mesh,frame,clamp(depth,.001,.999),'full');
  let full;
  try {
    const projected=cut.model.geometry.attributes.position.count?inspectProjection(inspectModel(cut.model),frame):{lines:[]};
    full={...projected,caps:cut.caps.flatMap(cap=>cap.loops),open:cut.caps.flatMap(cap=>cap.open),sectionDepth:cut.caps[0]?.depth};
  } finally {
    cut.model.geometry.dispose();
  }
  const profile=transverseProfile(mesh,frame,original.extent,position);
  const extent={min:original.extent.min.slice(),max:original.extent.max.slice()};
  for(const point of [...profile.loops,...profile.open].flat()){
    for(let axis=0;axis<2;axis++){
      extent.min[axis]=Math.min(extent.min[axis],point[axis]);
      extent.max[axis]=Math.max(extent.max[axis],point[axis]);
    }
  }
  const silhouette=mesh.triangles.map(({points})=>points.map(point=>projectPoint(frame,point).slice(0,2)))
    .filter(loop=>Math.abs(polygonArea(loop))>EPS);
  const wave=localBoundary(original.extent,center,size);
  return {extent,original,full,local:{wave,silhouette},profile,overlay:{loops:profile.loops,open:profile.open},wave};
}

export function renderSectionExpression(kind,result,{label=sectionExpressionNames[kind],showSource=false}={}){
  if(!Object.hasOwn(sectionExpressionNames,kind))return '';
  const width=360,height=245,padding=34,id='section-expression-'+(++svgSequence);
  const {min,max}=result.extent;
  const physicalScale=Math.min((width-2*padding)/Math.max(EPS,max[0]-min[0]),(height-2*padding)/Math.max(EPS,max[1]-min[1]));
  const map=([u,v])=>[width/2+(u-(min[0]+max[0])/2)*physicalScale,height/2+(v-(min[1]+max[1])/2)*physicalScale].map(rounded);
  const points=items=>items.map(point=>map(point).join(',')).join(' ');
  const path=(items,closed=true)=>'M'+items.map(point=>map(point).join(',')).join('L')+(closed?'Z':'');
  const paths=items=>items.map(item=>path(item)).join('');
  const edges=view=>view.lines.filter(item=>item.visible).map(item=>`<polyline points="${points([item.a,item.b])}"/>`).join('');
  const ink=view=>`<g fill="none" stroke="#233947" stroke-width="1.65" stroke-linejoin="round" data-expression-outline>${edges(view)}</g>`;
  const hatch=(loops,strokeWidth)=>loops.length?`<path d="${paths(loops)}" fill="url(#${id}-hatch)" fill-rule="evenodd" stroke="#345565" stroke-width="${strokeWidth}" data-expression-hatch/>`:'';
  const gaps=lines=>lines.map(line=>`<path d="${path(line,false)}" fill="none" stroke="#aa401e" stroke-width="1.2" stroke-dasharray="4 3"/>`).join('');
  const source=showSource?`<polyline points="${points(result.profile.sourceLine)}" fill="none" stroke="#3468a0" stroke-width="1" stroke-dasharray="8 3 2 3" data-expression-source/>`:'';
  const pattern=`<pattern id="${id}-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M 0 0 V 6" stroke="#578093" stroke-width=".65"/></pattern>`;
  const wave=path(result.wave);
  const clip=kind==='local'?`<clipPath id="${id}-wave"><path d="${wave}"/></clipPath>
    <clipPath id="${id}-outside"><path d="M0 0H${width}V${height}H0Z${wave}" fill-rule="evenodd" clip-rule="evenodd"/></clipPath>
    <clipPath id="${id}-silhouette">${result.local.silhouette.map(polygon=>`<path d="${path(polygon)}"/>`).join('')}</clipPath>`:'';
  let contents=ink(result.original)+source;
  if(kind==='full')contents=hatch(result.full.caps,1.35)+ink(result.full)+gaps(result.full.open);
  if(kind==='local')contents=`<g clip-path="url(#${id}-outside)">${ink(result.original)}</g>
    <g clip-path="url(#${id}-wave)">${hatch(result.full.caps,1.35)}${ink(result.full)}${gaps(result.full.open)}</g>
    <path d="${wave}" clip-path="url(#${id}-silhouette)" fill="none" stroke="#355d70" stroke-width=".9" data-expression-wave/>`;
  if(kind==='removed')contents=hatch(result.profile.loops,2)+gaps(result.profile.open);
  if(kind==='overlay')contents=hatch(result.overlay.loops,.75)+gaps(result.overlay.open)+ink(result.original)+source;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}" data-section-expression="${kind}" data-section-expression-scale="${physicalScale}">
    <title>${esc(label)}</title><defs>${pattern}${clip}</defs><rect width="${width}" height="${height}" fill="white"/>${contents}
  </svg>`;
}
