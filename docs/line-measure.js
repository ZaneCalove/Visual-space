// Space and drawing coordinates follow the laboratory's first-angle convention.
// All lengths are computed before conversion to display units or rounding.
export const measurementPlanes=[
  {id:'front',name:'主视图',plane:'V',symbol:'β',keep:['x','z'],lost:'y',difference:'前后差',source:'俯视图中两点到 OX 的距离差',project:p=>[-p.x,-p.z]},
  {id:'top',name:'俯视图',plane:'H',symbol:'α',keep:['x','y'],lost:'z',difference:'高度差',source:'主视图中两点到 OX 的距离差',project:p=>[-p.x,p.y]},
  {id:'left',name:'左视图',plane:'W',symbol:'γ',keep:['y','z'],lost:'x',difference:'左右差',source:'主视图中两点的水平距离',project:p=>[p.y,-p.z]},
];
export const measurementAxes=['x','y','z'];
const axes=measurementAxes;
const position=p=>Object.fromEntries(axes.map(k=>[k,p[k]]));
export const controlExamples=[
  {name:'课件斜棱',a:{x:8,y:0,z:2.5},b:{x:8,y:12,z:7.5},view:'top'},
  {name:'斜面对角线',a:{x:8,y:0,z:2.5},b:{x:0,y:12,z:7.5},view:'top'},
  {name:'竖棱',a:{x:8,y:12,z:0},b:{x:8,y:12,z:7.5},view:'top'},
  {name:'水平棱',a:{x:0,y:12,z:7.5},b:{x:8,y:12,z:7.5},view:'front'},
];

export function measureSegment(a,b) {
  if(![a,b].every(p=>axes.every(k=>Number.isFinite(p?.[k]))))throw new TypeError('需要两个三维点');
  const delta=Object.fromEntries(axes.map(k=>[k,Math.abs(b[k]-a[k])]));
  const length=Math.hypot(delta.x,delta.y,delta.z);
  if(!Number.isFinite(length))throw new RangeError('两点距离超出可用范围');
  const views=measurementPlanes.map(spec=>{
    const projected=Math.hypot(...spec.keep.map(k=>delta[k]));
    const missing=delta[spec.lost];
    const angle=length?Math.atan2(missing,projected)*180/Math.PI:null;
    const kind=!length?'same':!projected?'point':!missing?'parallel':'shortened';
    // C is the perpendicular foot on the plane through A parallel to the view.
    const foot={...position(b),[spec.lost]:a[spec.lost]};
    return {...spec,foot,kind,projected,missing,angle};
  });
  return {a:position(a),b:position(b),delta,length,views};
}

// Face the plane through AB and its perpendicular foot C. A→C becomes
// screen right, C→B screen up. Degenerate triangles keep a stable normal.
export function auxiliaryBasis(segment,view){
  if(!segment.length)return null;
  const right=axes.map(k=>k===view.lost?0:view.projected?(segment.b[k]-segment.a[k])/view.projected:Number(k===view.keep[0]));
  const up=axes.map(k=>k===view.lost?(segment.b[k]<segment.a[k]?-1:1):0);
  const eye=[right[1]*up[2]-right[2]*up[1],right[2]*up[0]-right[0]*up[2],right[0]*up[1]-right[1]*up[0]];
  return {right,up,eye};
}

const kindName={same:'两点重合',point:'积聚为点',parallel:'显实长',shortened:'投影缩短'};
export function measuresFor(model){
  const scale=Number.isFinite(model.mmPerUnit)&&model.mmPerUnit>0?model.mmPerUnit:1;
  const unit=scale===model.mmPerUnit?'mm':'模型单位';
  const fmt=n=>{
    if(!n)return '0';
    if(Math.abs(n)<.01||Math.abs(n)>=1e5)return Number(n.toPrecision(3)).toString();
    return Number(n.toFixed(2)).toString();
  };
  const angle=degrees=>degrees===null?'无定义':degrees>0&&degrees<.05?'＜0.05°':
    degrees<90&&degrees>89.95?'＞89.95°':Number(degrees.toFixed(1))+'°';
  return {scale,unit,length:n=>fmt(n*scale),angle};
}
export function measureExplanation(segment,view,units){
  const {name,plane,symbol,missing,projected,angle,kind,lost,keep,difference,source}=view;
  const value=units.length;
  const short=kindName[kind],tilt=units.angle(angle);
  const title=kind==='same'?'A、B 是同一点':kind==='point'?`AB 垂直于 ${plane} 面`:
    kind==='parallel'?(segment.a[lost]===0?`AB 在 ${plane} 面内`:`AB 平行于 ${plane} 面`):`AB 与 ${plane} 面的夹角 ${symbol} 为 ${tilt}`;
  const line=kind==='same'?'线段长度为零，没有确定的直线方向，倾角无定义。把 B 移开再看。':
    kind==='point'?`沿 AB 的方向看，两个端点叠在一起。${name}只剩一个点，实长就等于${difference}。`:
    kind==='parallel'?`两点的 ${lost.toUpperCase()} 坐标相等，${name}没有丢掉长度，直接量就是实长。`:
    `${name}看不出${difference}。把这段差补在投影的一端，得到的斜边才是 AB 的实长。`;
  const base=projected===0?'两端投影重合，底边长度为 0。':
    `${name}保留 ${keep.join('、').toUpperCase()}。量出两端投影间的距离 ${value(projected)}，用它作底边。`;
  const axis=lost.toUpperCase(),change=`|Δ${axis}|`;
  const rise=missing===0?`两点的 ${axis} 坐标相同，不用再补长度。`:
    `从${source}读出${difference} ${value(missing)}，沿垂直于底边的方向画出。`;
  const result=kind==='shortened'?`连接两条直角边的另两个端点。斜边长 ${value(segment.length)}，它与底边的夹角就是 ${symbol}。`:
    kind==='point'?`投影积聚成一点，竖边就是实长 ${value(segment.length)}，${symbol} 为 90°。`:
    kind==='parallel'?`竖边为零，实长与底边重合，${symbol} 为 0°。`:line;
  return {short,title,line,change,tilt,steps:[base,rise,result]};
}

// Fit the triangle without stretching either axis, including the degenerate cases.
export function triangleGraphic(segment,view,units,step=3){
  const {projected:p,missing:q,kind,symbol}=view;
  const {length:f}=units;
  const {short,tilt,change}=measureExplanation(segment,view,units);
  const ratio=segment.length?Math.min(p?222/p:Infinity,q?130/q:Infinity):0;
  const w=p*ratio,h=q*ratio;
  const x=147-w/2,y=102+h/2,x2=x+w,y2=y-h;
  const ink='#162f56',blue='#1265ca',amber='#af5109',green='#007769';
  const label=(a,b,text,color=ink,anchor='middle',size=15)=>`<text x="${a}" y="${b}" fill="${color}" text-anchor="${anchor}" font-size="${size}" font-weight="650" stroke="#f8fbff" stroke-width="5" stroke-linejoin="round" paint-order="stroke">${text}</text>`;
  const path=(d,color,width=3)=>`<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const vertex=(u,v,c)=>`<circle cx="${u}" cy="${v}" r="4" fill="${c}" stroke="#fff" stroke-width="1.4"/>`;
  let svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 366 204" role="img" aria-label="${view.name}，${short}。投影 ${f(p)}，${change} 为 ${f(q)}，实长 ${f(segment.length)}，倾角${tilt}"><rect width="366" height="204" rx="14" fill="#f8fbff"/>`;
  if(step===3&&w&&h)svg+=`<path d="M${x} ${y}H${x2}V${y2}Z" fill="#e0f2ef"/>`;
  svg+=path(`M${x} ${y}H${x2}`,blue)+label(x+w/2,y+24,`投影 ${f(p)}`,blue);
  if(step>=2){
    svg+=path(`M${x2} ${y}V${y2}`,amber);
    if(Math.min(w,h)>24)svg+=path(`M${x2-10} ${y}v-10h10`,'#6a7b91',1.4);
    const labelX=Math.min(x2+15,268);
    svg+=label(labelX,y-h/2-3,change,amber,'start',14)+label(labelX,y-h/2+16,f(q),amber,'start');
  }
  if(step===3){
    if(segment.length){
      svg+=path(`M${x} ${y}L${x2} ${y2}`,green,3.6);
      if(w>57&&h>48){
        const r=Math.min(32,w*.36,h*.47);
        svg+=path(`M${x+r} ${y}A${r} ${r} 0 0 0 ${x+r*w/Math.hypot(w,h)} ${y-r*h/Math.hypot(w,h)}`,green,1.7);
        if(w>106&&h>70)svg+=label(x+r+9,y-5,symbol,green,'start',14);
      }
    }
    svg+=label(145,22,`实长 ${f(segment.length)}`,green)+label(352,22,kind==='same'?tilt:`${symbol} ${tilt}`,ink,'end',14);
  }
  svg+=vertex(x,y,blue);
  if(w)svg+=vertex(x2,y,blue);
  if(step>=2&&h)svg+=vertex(x2,y2,amber);
  return svg+'</svg>';
}
