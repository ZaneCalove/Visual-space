import {buildProject,newProject} from './builder-core.js';
import {contourMilestones} from './workshop-views-core.js?v=20261202-v29';

const modelDetails={
  cylinder:{label:'圆柱',size:[4,4,6]},
  cone:{label:'圆锥',size:[4,4,6]},
  sphere:{label:'球体',size:[4,4,4]},
  block:{label:'长方体',size:[4,4,4]},
  'tri-prism':{label:'三棱柱',size:[4,4,5]},
  pyramid:{label:'四棱锥',size:[4,4,5]},
  tube:{label:'空心圆管',size:[4,4,6]},
  frustum:{label:'圆台',size:[4,4,6]},
};

export const SECTION_CURVE_MODELS=[
  ...Object.entries(modelDetails).map(([id,{label}])=>({id,label})),
  {id:'current',label:'工作台当前模型'},
];

const presets=[
  ['cylinder-transverse','圆柱 · 横截','cylinder','top',50,0,0,'截平面垂直于轴线，整圈截点等高。对照真实的圆和沿平面方向看到的直线。'],
  ['cylinder-oblique','圆柱 · 完整斜截','cylinder','top',50,36.87,90,'先从俯视图圆周上取点，再沿竖直母线在主视图上找高度。检查截面实形的两个轴长。'],
  ['cylinder-longitudinal','圆柱 · 轴向截切','cylinder','front',50,0,0,'这个截平面经过轴线。两条母线和上下端面各提供一条边，围成矩形。'],
  ['cylinder-end','圆柱 · 斜切碰到底面','cylinder','top',9,36.87,90,'只保留落在实体范围内的侧面截弧。截平面与端面相交的直线把边界合上。'],
  ['cone-transverse','圆锥 · 横截','cone','top',50,0,0,'截面是圆。切面越靠近顶点，直径越小。'],
  ['cone-oblique','圆锥 · 完整斜截','cone','top',50,25,90,'椭圆的中心通常偏离轴线与切面的交点。可以比较截交椭圆的最高点和最低点。'],
  ['cone-apex','圆锥 · 过顶点','cone','front',50,0,0,'两条母线在顶点会合，底面上的线段把它们连成三角形。'],
  ['cone-parabola','圆锥 · 平行于一条母线','cone','top',30,Math.atan(3)*180/Math.PI,90,'侧面的交线是抛物线的一段。有限圆锥还有底面，完整截面用底面线段闭合。'],
  ['cone-side','圆锥 · 偏轴纵截','cone','front',67,0,0,'截平面平行于轴线且偏离顶点。侧面交线是双曲线的一支，底面线段与其相连。'],
  ['sphere-near-tangent','球体 · 近相切','sphere','top',98,0,0,'切面越靠近球的外缘，实形圆越小。可用最后接触的前后两步观察变化。'],
  ['sphere-tangent','球体 · 相切','sphere','top',100,0,0,'当球心到切面的距离刚好等于半径时，交集只剩一个点。'],
  ['block-corner','长方体 · 切角','block','top',15,Math.atan(Math.SQRT2)*180/Math.PI,45,'先找被切的三条棱。相邻两个交点处在同一块平面上，各用一段直线连接。'],
  ['prism-oblique','三棱柱 · 斜截','tri-prism','top',50,22,90,'用截平面与各棱的交点找截形顶点。对照实形中的三条边及各视图里的积聚情况。'],
  ['pyramid-transverse','四棱锥 · 横截','pyramid','top',60,0,0,'截平面与底面平行，四条侧棱各给出一个交点。截面的形状与底面相似，尺寸随离顶点的距离变化。'],
  ['tube-annulus','空心管 · 圆环截面','tube','top',50,0,0,'外壁和内孔壁各生成一个闭合圆。中间空区是孔，计算材料面积时要扣掉。'],
  ['tube-longitudinal','空心管 · 轴向截切','tube','front',50,0,0,'一条截平面同时穿过外壁和内孔，截形分成两个矩形。把切面移近内孔边缘，再观察它们如何连成一块。'],
];

export const SECTION_CURVE_PRESETS=presets.map(([id,label,shape,direction,depth,tilt,azimuth,description])=>({
  id,label,shape,direction,depth,tilt,azimuth,description,
}));

export function sectionCurveDemo(shape) {
  if(!Object.hasOwn(modelDetails,shape))return null;
  const {label,size}=modelDetails[shape];
  const result=buildProject(newProject(shape,size));
  return {...result,id:'cut-demo-'+shape,name:label,level:'截交线案例',mmPerUnit:10};
}

export function sectionCurveEventDepth(events,index,action) {
  const event=events?.milestones[index];
  if(!event||events.max<=events.min)return null;
  const span=events.max-events.min;
  const ratio=(event.depth-events.min)/span;
  const sign=action==='contour-before'?-1:action==='contour-after'?1:0;
  const neighbor=events.milestones[index+sign];
  const step=neighbor&&sign?Math.min(.02,Math.abs(neighbor.depth-event.depth)/span*.25):.02;
  return (ratio+sign*step)*100;
}

const pointEps=1e-7;
const directionEps=1e-6;

function result(label,explanation,readouts={}) {
  return {label,explanation,source:'analytic',...readouts};
}

function outside() {
  return result('无交集','截平面位于实体范围之外。移动切面，直到它第一次接触形体。',{contact:'outside'});
}

function measured(label,explanation,dimensionLabel,dimensions,area,scale,extras={}) {
  return result(label,explanation,{dimensionLabel,dimensions:dimensions.map(value=>value*scale),
    area:area*scale**2,...extras});
}

function circle(label,explanation,radius,scale,extras={}) {
  return measured(label,explanation,'直径',[2*radius],Math.PI*radius**2,scale,extras);
}

function sphereInfo(radius,distance,eps,scale) {
  if(distance>radius+eps)return outside();
  if(Math.abs(distance-radius)<=eps)return result('球面相切','截平面与球面仅有一个公共点。',{contact:'point'});
  const cutRadius=Math.sqrt(Math.max(0,(radius-distance)*(radius+distance)));
  return circle('圆形截面','球心到截平面的垂足是截面圆心。倾斜截面之后，实形仍为圆。',cutRadius,scale);
}

function cylinderDimensions(r,i,nz,scale,extras={}) {
  const isCircle=1-nz<directionEps;
  const area=Math.PI*(r*r-i*i)/nz;
  if(i>0){
    return measured(isCircle?'圆环截面':'椭圆环截面','外圆柱面与内孔壁各形成一圈，材料面积为外圈面积减内圈面积。',
      isCircle?'外径、内径':'外长轴、外短轴、内长轴、内短轴',
      isCircle?[2*r,2*i]:[2*r/nz,2*r,2*i/nz,2*i],area,scale,extras);
  }
  return isCircle?circle(extras.contact==='face'?'与端面共面 · 圆':'圆形截面',
    extras.contact==='face'?'截平面与圆柱端面重合，端面的边界是圆。':'截平面垂直于圆柱轴线，所有侧面交点同高。',r,scale,extras):
    measured('椭圆截面','截平面在两端面之间切过一周侧面。沿轴线观察，交线投影为原来的圆。',
      '长轴、短轴',[2*r/nz,2*r],area,scale);
}

function cylinderInfo(r,inner,h,nz,m,offset,eps,scale) {
  if(nz<directionEps) {
    const distance=Math.abs(offset);
    if(distance>r+eps)return outside();
    if(Math.abs(distance-r)<=eps)return result('沿母线相切','截平面平行于轴线，在圆柱外壁上接触一条母线。',{contact:'line'});
    const chord=radius=>2*Math.sqrt(Math.max(0,(radius-distance)*(radius+distance)));
    const width=chord(r);
    if(inner>0&&distance<inner-eps) {
      const strip=(width-chord(inner))/2;
      return measured('两个矩形','平行于轴线的截平面穿过内孔，中间空区将截面分开。',
        '每块宽度、高度',[strip,h],2*strip*h,scale);
    }
    if(inner>0&&Math.abs(distance-inner)<=eps) {
      return measured('内孔壁沿母线接触','截平面刚好接触内孔壁。略微向孔心移动，截面就会分成两块。',
        '外宽、高度',[width,h],width*h,scale);
    }
    return measured('矩形截面','两边来自圆柱的竖直母线，另外两边来自上下端面。','宽、高度',[width,h],width*h,scale);
  }
  const centerZ=offset/nz;
  const rise=r*m/nz;
  if(centerZ+rise<-eps||centerZ-rise>h+eps)return outside();
  if(m<directionEps&&(Math.abs(centerZ)<=eps||Math.abs(centerZ-h)<=eps)) {
    return cylinderDimensions(r,inner,1,scale,{contact:'face'});
  }
  if(Math.abs(centerZ+rise)<=eps||Math.abs(centerZ-rise-h)<=eps) {
    return result('接触端面边缘','偏斜的截平面刚到达圆柱边缘，两者此时只有一个公共点。',{contact:'point'});
  }
  if(centerZ-rise>=-eps&&centerZ+rise<=h+eps)return cylinderDimensions(r,inner,nz,scale);
  return result(inner>0?'侧壁截弧和端面线段':'椭圆弧和端面线段',
    '无限延长柱面得到的椭圆有部分落在实体端面之外。实形由保留下来的侧面截弧和实际端面交线共同形成。');
}

function coneInfo(r,h,nz,m,offset,eps,scale) {
  const slope=r/h;
  const radial=r*m;
  const apex=nz*h;
  const max=Math.max(radial,apex);
  const fromApex=apex-offset;
  const alignment=nz-slope*m;
  if(offset< -radial-eps||offset>max+eps)return outside();
  if(m<directionEps) {
    const z=offset/nz;
    if(z>=h-eps)return result('接触锥顶','截平面与圆锥仅在顶点相交。',{contact:'point'});
    return circle(Math.abs(z)<=eps?'与底面共面 · 圆':'圆形截面',
      '截面直径随截面到锥顶的高度按比例变化。',
      Math.max(0,r*(1-z/h)),scale,Math.abs(z)<=eps?{contact:'face'}:{});
  }
  if(Math.abs(fromApex)<=eps) {
    if(alignment>directionEps)return result('接触锥顶','这个切面只接触锥顶。将它向锥底移动就会得到完整椭圆。',{contact:'point'});
    if(Math.abs(alignment)<=directionEps)return result('与圆锥沿母线相切','截平面经过顶点，沿一条母线接触圆锥。',{contact:'line'});
    const ratio=Math.max(-1,Math.min(1,apex/radial));
    const baseLength=2*r*Math.sqrt(1-ratio*ratio);
    const elevation=h/m;
    return measured('过锥顶的三角形','两条母线与底面线段围成三角形。','底边、斜面高',[baseLength,elevation],baseLength*elevation/2,scale);
  }
  if(Math.abs(offset+radial)<=eps||Math.abs(offset-radial)<=eps&&radial>apex+eps) {
    return result('接触底圆边缘','切面只碰到圆锥底圆的一点。',{contact:'point'});
  }
  if(Math.abs(alignment)<=directionEps)return result('抛物线弧和底面线段','截平面平行于圆锥的一条母线。截到的侧面曲线为抛物线，底面把实形边界闭合。');
  if(alignment<0)return result('双曲线弧和底面线段','截平面比锥面母线更陡，侧面出现双曲线的一支。有限圆锥由底面线段补齐截形。');
  if(fromApex/alignment>h+eps) {
    return result('椭圆弧和底面线段','截平面斜切圆锥，同时穿过了底面。实形由椭圆在侧面上的一段和底面直线组成。');
  }
  const a=1-(slope*m/nz)**2;
  const major=slope*fromApex/(nz*nz*a);
  const minor=slope*fromApex/(nz*Math.sqrt(a));
  return measured('椭圆截面','截平面截过圆锥侧面的一整圈。倾角改变时，椭圆的轴长和中心位置都可能随之改变。',
    '长轴、短轴',[2*major,2*minor],Math.PI*major*minor,scale);
}

// Exact cross-section properties are available for unmodified analytic primitives.
export function sectionCurveAnalyticInfo(data,frame,depth,mmPerUnit) {
  const analytic=data?.analytic;
  const size=analytic?.size;
  if(!size||size.length!==3||!size.every(value=>Number.isFinite(value)&&value>0)||!Number.isFinite(depth))return null;
  const [l,w,h]=size;
  const eps=Math.max(l,w,h)*pointEps;
  if(Math.abs(l-w)>eps)return null;
  const {x,y,z}=frame.n;
  const scale=Number.isFinite(mmPerUnit)&&mmPerUnit>0?mmPerUnit:1;
  const r=l/2;
  const m=Math.hypot(x,y);
  const offset=depth-x*l/2-y*w/2;
  const nz=Math.abs(z);
  const upright=z<0?-offset:offset;
  let analytical;
  if(analytic.type==='sphere'&&Math.abs(l-h)<=eps)analytical=sphereInfo(r,Math.abs(offset-z*h/2),eps,scale);
  if(analytic.type==='cylinder'||analytic.type==='tube') {
    const inner=analytic.type==='tube'?r*(analytic.innerRatio??.5):0;
    analytical=cylinderInfo(r,inner,h,nz,m,upright,eps,scale);
  }
  if(analytic.type==='cone')analytical=coneInfo(r,h,nz,m,upright,eps,scale);
  return analytical?{...analytical,unit:Number.isFinite(mmPerUnit)&&mmPerUnit>0?'mm':'模型单位'}:null;
}

export function sectionCurveMilestones(data,frame,baseline=contourMilestones(data,frame)) {
  const {min,max}=baseline;
  const tolerance=Math.max(1e-8,(max-min)*1e-7);
  const milestones=baseline.milestones.map(event=>{
    const info=sectionCurveAnalyticInfo(data,frame,event.depth);
    return info?.contact&&info.contact!=='outside'?{...event,label:`${event.label} · ${info.label}`}:event;
  });
  const add=(depth,label)=>{
    if(depth>min+tolerance&&depth<max-tolerance&&milestones.every(event=>Math.abs(event.depth-depth)>tolerance)) {
      milestones.push({depth,label,point:null});
    }
  };
  const analytic=data.analytic;
  if(analytic?.type==='tube'){
    const [l,w,h]=analytic.size;
    const {x,y,z}=frame.n;
    const base=x*l/2+y*w/2;
    const radius=Math.hypot(x*l/2,y*w/2)*(analytic.innerRatio??.5);
    const innerContact=Math.abs(z)<directionEps?'沿母线接触内孔壁':'接触内孔口边缘';
    for(const offset of [0,z*h]) {
      add(base+offset-radius,innerContact);
      add(base+offset+radius,innerContact);
    }
  }
  return {...baseline,milestones:milestones.sort((a,b)=>a.depth-b.depth)};
}
