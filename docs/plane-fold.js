// First-angle projection. World +X is to the viewer's left, +Y toward
// the viewer, +Z up. Each leaf rotates rigidly about its true hinge line.
export const foldStops=[0,100,190,220];
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
// Integrate by elapsed time, including long frames on low-power devices.
export const advanceFold=(value,direction,elapsedMs,speed)=>
  clamp(value+Math.sign(direction)*Math.max(0,elapsedMs)*.024*speed,0,220);
const rad=Math.PI/180;
const sine=degrees=>degrees===90?1:Math.sin(degrees*rad);
const cosine=degrees=>degrees===90?0:Math.cos(degrees*rad);
export function foldPose(t,angle=34,tilt=27){
  const time=Number.isFinite(t)?clamp(t,0,220):0;
  const finish=clamp((time-190)/30,0,1);
  const camera=1-finish*finish*(3-2*finish);
  const h=clamp(time-10,0,90),w=clamp(time-100,0,90);
  const phase=time<=10?0:time<=100?1:time<=190?2:3;
  return {time,h,w,phase,azimuth:clamp(angle,8,75)*camera,elevation:clamp(tilt,8,68)*camera};
}

export function foldPoint(view,{x,y,z},pose){
  if(view==='front')return [x,0,z];
  if(view==='top')return [x,y*cosine(pose.h),-y*sine(pose.h)];
  if(view==='left')return [-y*sine(pose.w),y*cosine(pose.w),z];
  throw new RangeError('未知投影面');
}
export function foldFromDrawing(view,[u,v],pose){
  if(view==='front')return foldPoint(view,{x:-u,z:-v},pose);
  if(view==='top')return foldPoint(view,{x:-u,y:v},pose);
  return foldPoint(view,{y:u,z:-v},pose);
}

export function foldFrame(d,pose,width=680,height=480){
  const ca=cosine(pose.azimuth),sa=sine(pose.azimuth);
  const cb=cosine(pose.elevation),sb=sine(pose.elevation);
  const raw=([x,y,z])=>[-ca*x+sa*y,sb*(sa*x+ca*y)-cb*z];
  const size=Math.max(d.l,d.w,d.h);
  const l=d.l+size*.13,w=d.w+size*.13,h=d.h+size*.13;
  const origin=[0,0,0],x=[l,0,0],z=[0,0,h];
  const yh=foldPoint('top',{x:0,y:w},pose),yw=foldPoint('left',{y:w,z:0},pose);
  const corners={
    front:[origin,x,[l,0,h],z],
    top:[origin,x,[l,yh[1],yh[2]],yh],
    left:[origin,yw,[yw[0],yw[1],h],z],
  };
  const extents=Object.values(corners).flat().map(raw);
  const [[minX,maxX],[minY,maxY]]=[0,1].map(i=>{
    const values=extents.map(p=>p[i]);
    return [Math.min(...values),Math.max(...values)];
  });
  const scale=Math.min((width-100)/(maxX-minX),(height-86)/(maxY-minY));
  const tx=width/2-scale*(minX+maxX)/2,ty=height/2-scale*(minY+maxY)/2;
  function project(p){
    const [a,b]=raw(p);
    return [tx+scale*a,ty+scale*b];
  }
  // Map the original 2D linework into the same orthographic camera.
  // SVG non-scaling strokes keep screen lineweights independent of model units.
  function matrix(view){
    const [a,b]=raw(foldFromDrawing(view,[1,0],pose));
    const [c,d]=raw(foldFromDrawing(view,[0,1],pose));
    return [scale*a,scale*b,scale*c,scale*d,tx,ty];
  }
  return {project,corners,scale,matrix,tx,ty,width,height,size,eye:[sa*cb,ca*cb,sb]};
}

export const foldLessons=[
  ['先看点 A 投到哪里','把模型放在三个互相垂直的面之间。沿正面、上方和左侧分别向投影面作垂线，三个垂足是 a′、a 和 a″。','正面 V 不动。底下的 H 和右边的 W 可以绕各自的交线打开。'],
  ['沿 OX 把 H 面放下','想象把水平桌面向下翻。a 随桌面转动，离 OX 的距离始终是 Y。转过 90° 后，俯视图就在主视图下方。','跟住 a 和 a′。它们的 X 坐标始终相同，正对图纸时长对正。'],
  ['沿 OZ 把 W 面打开','从物体左侧看，图像落到右侧的 W 面上。把它像门一样向右打开 90°，得到主视图右边的左视图。','跟住 a″ 和 a′。它们的高度 Z 始终相同，正对图纸时高平齐。'],
  ['正对图纸，核对三等关系','三块投影面已经在同一平面。现在只有观察方向在变化，纸上的图形没有再转。','沿橙色折线把 a 的宽度传给 a″。同一个 Y，在俯视图向下量，在左视图向右量。'],
];
