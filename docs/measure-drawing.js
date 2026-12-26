import {drawingLinework} from './projection-geometry.js';
import {measurementPlanes,measureExplanation,triangleGraphic} from './line-measure.js';

const red='#bc345e',navy='#154eaa',teal='#00796c',orange='#ba520b';
const line=(a,b,stroke,width,dash='')=>`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" ${dash?'stroke-dasharray="'+dash+'"':''}/>`;
const dot=([x,y],fill,r)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="#fff" stroke-width="2"/>`;
const label=([x,y],name,fill,size=16)=>`<text x="${x}" y="${y}" font-family="system-ui,sans-serif" font-size="${size}" text-anchor="middle" font-weight="750" fill="${fill}" stroke="#fff" stroke-width="4" stroke-linejoin="round" paint-order="stroke">${name}</text>`;
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const limit=(v,a,b)=>Math.max(a,Math.min(b,v));
const svgTag=(a,b,name,c,w,h,size)=>{
  const shift=a[0]<b[0]?-1:1;
  let u=a[0]+shift*size,v=a[1]+(a[1]<b[1]?-.52:.98)*size;
  if(u<12||u>w-12)u=a[0]-shift*size;
  if(v<16||v>h-6)v=a[1]+(v<16?1:-1)*size;
  return label([limit(u,16,w-16),limit(v,16,h-7)],name,c,size);
};
function endpoints(a,b,w,h,{size=16,merged=false,names=['A','B'],together='A=B'}={}){
  if(merged)return dot(a,red,size*.44)+dot(a,navy,size*.21)+svgTag(a,b,together,navy,w,h,size);
  if(distance(a,b)<size*.62){
    return dot(a,navy,size*.32)+dot(b,red,size*.26)+svgTag(a,[a[0]+1,a[1]],names[0],navy,w,h,size)+svgTag(b,[b[0]-1,b[1]],names[1],red,w,h,size);
  }
  return dot(a,navy,size*.32)+dot(b,red,size*.32)+svgTag(a,b,names[0],navy,w,h,size)+svgTag(b,a,names[1],red,w,h,size);
}

// A, C, B are projected from the same model coordinates after every camera change.
// The translucent right triangle is a construction above the solid, not a new face.
export function spatialGuide(segment,view,step,project,w,h){
  const [a,c,b]=[segment.a,view.foot,segment.b].map(project);
  let drawing='';
  if(step>=2&&view.kind==='shortened'){
    drawing+=`<polygon points="${[a,c,b].join(' ')}" fill="#fff9df" fill-opacity=".52"/>`;
  }
  drawing+=line(a,c,'#ffffff',5)+line(a,c,'#1365ca',2.7,'7 4');
  if(step>=2)drawing+=line(c,b,'#fff',5)+line(c,b,orange,2.7,'6 4');
  if(step===3)drawing+=line(a,b,'#fff',6)+line(a,b,teal,3.3);
  if(step>=2&&distance(c,b)>19&&distance(a,c)>19){
    drawing+=dot(c,orange,4)+svgTag(c,a,'C',orange,w,h,13);
  }
  return drawing+endpoints(a,b,w,h,{merged:!segment.length,size:14});
}

// Keep the laboratory's linework and first-angle transforms. The extra strip
// between the views is reserved for the missing coordinate's dimension line.
export function measureProjection(data){
  const {l,w,h}=data.d;
  const scale=Math.min(410/(l+w),246/(h+w),229/l,196/w,174/h);
  const dx=(560-l*scale-w*scale-84)/2+l*scale;
  const dy=51+h*scale,ox=dx+42,oy=dy+42;
  const origins={front:[dx,dy],top:[dx,dy+84],left:[dx+84,dy]};
  const content=measurementPlanes.map(v=>{
    const [x,y]=origins[v.id];
    const pos=([u,z])=>[x+u*scale,y+z*scale];
    const lines=drawingLinework(data.views[v.id]);
    const titleX=v.id==='left'?x+Math.max(42,w*scale/2):x-Math.max(42,l*scale/2);
    return label([titleX,v.id==='top'?y-30:21],v.name+' '+v.plane,'#4a6384',18)+
      [false,true].map(vis=>lines.filter(e=>e.visible===vis).map(e=>line(pos(e.a),pos(e.b),vis?'#244363':'#9d5a25',vis?2.25:1.6,vis?'':'6 4')).join('')).join('');
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 405" role="img" data-projection-scale="${scale}" data-projection-ox="${ox}" data-projection-oy="${oy}" data-projection-gap="42" data-projection-width="${l*scale}" data-projection-depth="${w*scale}">
   ${line([16,oy],[544,oy],'#c8d5e5',1.2,'6 5')}${line([ox,4],[ox,400],'#c8d5e5',1.2,'6 5')}
   ${label([ox+13,oy+17],'O','#657f99',14)}${content}</svg>`;
}

function differenceGuide(maps,selected,layout){
  if(!selected.missing)return '';
  const z=selected.lost==='z',y=selected.lost==='y';
  // Depth comes from top. X and Z come from front. Only measure parallel
  // to the axis; using a sloping projection here would double count a component.
  const [a,b]=maps[y?1:0], [left,bottom]=layout.offsets.front;
  const outX=left-(layout.width||Math.max(left-a[0],left-b[0]))-30;
  const at=point=>z?[outX,point[1]]:y?[left+29,point[1]]:[point[0],bottom+27];
  const e=at(a),g=at(b);
  const ticks=[e,g].map(([x,t])=>y||z?line([x-6,t],[x+6,t],orange,2):line([x,t-6],[x,t+6],orange,2)).join('');
  return line(a,e,orange,1.6,'4 5')+line(b,g,orange,1.6,'4 5')+
    line(e,g,'#fff',6)+line(e,g,orange,3.4)+ticks;
}
export function drawingGuide(segment,selected,layout,units){
  const maps=segment.views.map(view=>[segment.a,segment.b].map(p=>layout.map(view.id,view.project(p))));
  const marked=segment.views.map((v,i)=>{
    const [a,b]=maps[i],on=selected.id===v.id;
    const mark={front:'′',top:'',left:'″'}[v.id],names=['a'+mark,'b'+mark];
    const near=segment.a[v.lost]>segment.b[v.lost]?0:1;
    // Coincident projections do not imply coincident space points.
    const together=segment.length?`${names[near]}(${names[1-near]})`:names.join('=');
    return `<g data-measure-projection="${v.id}">
      ${line(a,b,'#fff',on?8:6)}${line(a,b,on?'#1068d6':'#5282ad',on?4.6:2.6)}
      ${endpoints(a,b,560,405,{merged:v.projected===0,size:on?19:17,names,together})}</g>`;
  });
  const [x,y]=layout.offsets.left;
  const mid=x+(560-x)/2,base=Math.min(326,y+142);
  marked.push(`<g>${label([mid,base-18],selected.name+'投影',navy,18)}
    ${label([mid,base+11],units.length(selected.projected),navy,25)}
    ${label([mid,base+43],selected.difference+' '+units.length(selected.missing),orange,18)}</g>`);
  return differenceGuide(maps,selected,layout)+marked.join('');
}

// A drawing can collapse several different model points to one paper position.
// Offer the coincident group instead of silently choosing the furthest point.
export function drawingCandidates(points,views,layout,local,radius){
  let best=null;
  for(const view of views){
    for(const [index,feature] of points.entries()){
      const at=layout.map(view.id,view.project(feature.point)),dist=distance(at,local);
      if(dist<=radius&&(!best||dist<best.dist))best={view,index,at,dist};
    }
  }
  if(!best)return null;
  const {view,at}=best;
  const indices=[];
  points.forEach(({point},i)=>{
    if(distance(layout.map(view.id,view.project(point)),at)<.0001)indices.push(i);
  });
  indices.sort((i,j)=>points[j].point[view.lost]-points[i].point[view.lost]);
  return {view,indices};
}

export function measureSheet(svg,segment,view,units,{approximate=false}={}){
  const {change,tilt,short}=measureExplanation(segment,view,units);
  const {length:f}=units;
  const coords=p=>[p.x,p.y,p.z].map(f).join('，');
  const flat=svg.replace('<svg ','<svg x="18" y="125" width="560" height="405" ');
  const triangle=triangleGraphic(segment,view,units).replace('<svg ','<svg x="596" y="195" width="366" height="204" ');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="982" height="620" viewBox="0 0 982 620" font-family="system-ui,Microsoft YaHei,sans-serif" fill="#142f53">
  <rect width="982" height="620" fill="#fff"/>
  <text x="38" y="48" font-size="25" font-weight="700">实长与倾角 · ${view.name}作图</text>
  <text x="38" y="89" font-size="16">A（${coords(segment.a)}）　B（${coords(segment.b)}）　坐标顺序 X、Y、Z　单位 ${units.unit}</text>
  ${flat}${triangle}
  <text x="614" y="158" font-size="18">${short}　${change} = ${f(view.missing)}　${view.symbol} ${tilt}</text>
  <text x="614" y="448" font-size="18" font-weight="650">AB 实长 ${f(segment.length)} ${units.unit}</text>
  <text x="614" y="490" font-size="16">${segment.views.map(v=>v.name+' '+f(v.projected)).join('　')}</text>
  <text x="38" y="574" font-size="15" fill="#4d617b">第一角投影 · 小写字母表示投影，重影时括号内的点较远。${approximate?'含网格近似。':''}数值经舍入，仅供学习。　视界工坊</text>
  </svg>`;
}
