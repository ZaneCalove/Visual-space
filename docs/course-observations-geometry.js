const ink = '#274867';
const blue = '#185cac';
const orange = '#a34923';
const green = '#2a715d';
const grey = '#677b90';
const light = '#eaf3fc';
const amber = '#ffeddc';
const n = value => Number(value.toFixed(3));
const xy = point => point.map(n).join(',');
const line = (points, color=ink, width=2.1, dash='') =>
  `<polyline points="${points.map(xy).join(' ')}" stroke="${color}" stroke-width="${width}" fill="none" stroke-linecap="round" stroke-linejoin="round"${dash?` stroke-dasharray="${dash}"`:''}/>`;
const polygon = (points, fill=light, color=ink, width=2) =>
  `<polygon points="${points.map(xy).join(' ')}" fill="${fill}" stroke="${color}" stroke-width="${width}" stroke-linejoin="round"/>`;
const rect = (x,y,w,h,fill=light,color=ink) => polygon([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],fill,color);
const circle = (x,y,r,fill='none',color=ink,width=2) =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}" stroke="${color}" stroke-width="${width}"/>`;
const ellipse = (x,y,rx,ry,fill='none',color=ink,width=2) =>
  `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}" stroke="${color}" stroke-width="${width}"/>`;
const text = (label,x,y,color=ink,anchor='start',size=15) =>
  `<text x="${n(x)}" y="${n(y)}" fill="${color}" text-anchor="${anchor}" font-family="system-ui,sans-serif" font-size="${size}">${label}</text>`;
const heading = (label,x=29,y=34) => text(label,x,y,ink,'start',17);
const aside = (label,x=29,y=249,color=grey) => text(label,x,y,color,'start',14);
const dot = ([x,y],color=orange) => circle(x,y,4.8,color,'white',1.65);
const note = ([x,y],label,color=orange,dx=8,dy=-8) => dot([x,y],color)+text(label,x+dx,y+dy,color,'start',14);
const dash = (points,color=grey,width=1.65) => line(points,color,width,'6 4');
const arrow = (from,to,color=ink) => {
  const length=Math.hypot(to[0]-from[0],to[1]-from[1]);
  if (!length) return '';
  const d=to.map((value,i)=>(value-from[i])/length), perpendicular=[-d[1],d[0]];
  const tail=inset=>to.map((value,i)=>value-8*d[i]+inset*3.6*perpendicular[i]);
  return line([from,to],color,1.85)+polygon([to,tail(-1),tail(1)],color,color,1);
};
const axes = (x,y,w,h,color=grey) => dash([[x-w,y],[x+w,y]],color,1)+dash([[x,y-h],[x,y+h]],color,1);
const curve = (a,b,transform,count=72) => Array.from({length:count+1},(_,i)=>transform(a+(b-a)*i/count));
const hatch = (id,angle=45) => `<defs><pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle})"><rect width="8" height="8" fill="#f5fbff"/><line x1="0" y1="0" x2="0" y2="8" stroke="#698aa5" stroke-width="1.45"/></pattern></defs>`;
const stage = (label,observation,svg) => ({label,observation,svg});

function complementSheet(mode) {
  const v=([x,z])=>[208-2.24*x,103-2.24*z];
  const h=([x,y])=>[208-2.24*x,148+2.24*y];
  const w=([y,z])=>[280+2.24*y,103-2.24*z];
  const plan=[[0,0],[40,0],[40,40],[0,40]];
  const profile=[[0,0],[40,0],[40,20],[0,20]];
  const corner=[[20,20],[40,20],[40,40],[20,40]];
  const notch=[[0,0],[40,0],[40,20],[20,20],[20,40],[0,40]];
  let art=heading('主视 V',117,44)+heading('左视 W',280,44)+heading('俯视 H',117,133)
    +polygon(profile.map(v))+polygon(profile.map(w));
  if (mode==='given') return art+dash([...plan.map(h),h(plan[0])])+text('待补',134,200,grey);
  if (mode==='limit') {
    const side=w([40,0]), top=h([0,40]);
    return art+polygon(plan.map(h),'none',blue)+dash([v([40,0]),h([40,40])],blue)
      +dash([side,[side[0],top[1]],top],green)+text('40 × 40',127,198,blue);
  }
  if (mode==='point') {
    const V=v([30,15]), H=h([30,12]), W=w([12,15]), T=[W[0],H[1]];
    return art+polygon(plan.map(h),'none','#a4bfd8')+dash([V,H],blue)+dash([V,W],green)+dash([H,T,W],orange)
      +dash([[280,148],[366,234]],grey,1.2)+note(V,'p′',blue)+note(H,'p',orange)+note(W,'p″',green)
      +aside('P 的俯视坐标为 (30, 12) mm',93,260);
  }
  if (mode==='whole') return art+polygon(plan.map(h),light,blue)+text('A · 完整',124,197,blue);
  art+=polygon(notch.map(h),light,blue)+dash([...corner.map(h),h(corner[0])],orange)
    +text('B · 缺角',125,253,orange);
  if (mode==='edge') art+=line([v([20,0]),v([20,20])],orange,2.8)+line([w([20,0]),w([20,20])],orange,2.8)
    +aside('橙色竖线是方案 B 预期增加的内部棱投影',50,272);
  if (mode==='rays') art+=dash([h([30,0]),h([30,40])],orange)+dash([h([0,30]),h([40,30])],green)
    +dot(h([30,10]),orange)+dot(h([10,30]),green)+aside('各投射线仍穿过材料',246,211);
  return art;
}

function envelope(stageNumber) {
  const map=([x,y])=>[296-3.05*x,48+3.05*y];
  const box=(x0,y0,x1,y1)=>[[x0,y0],[x1,y0],[x1,y1],[x0,y1]].map(map);
  const art=heading('固定高度 Z＝10 mm')+polygon(box(0,0,60,60),'#fbfdff','#bfcede')
    +arrow(map([0,0]),map([63,0]))+arrow(map([0,0]),map([0,63]))
    +text('X',91,46)+text('Y',306,244);
  const xRange=polygon(box(0,0,40,60),'#dfeefc',blue,1.1);
  const yRange=polygon(box(0,0,60,40),'#dcefe8',green,1.1);
  return art+(stageNumber===0?xRange+text('主视给出 X 允许带',310,104,blue)
    :stageNumber===1?yRange+text('左视给出 Y 允许带',309,104,green)
    :xRange+yRange+polygon(box(0,0,40,40),'#c5dcf7',blue,2.5)+text('两带交集',187,113,blue)
      +text('40 × 40 mm',185,138,blue)+aside('交集给出可用范围，材料还可继续筛减',110,264));
}

function cubeSlice(stageNumber) {
  const map=([x,y,z])=>[228-2.65*x+2.45*y,165+1.12*x+1.12*y-2.6*z];
  const origin=[0,0,0], onEdges=[[20,0,0],[0,20,0],[0,0,20]];
  const cubeLines=[];
  for (const axis of [0,1,2]) {
    for (const a of [0,40]) for (const b of [0,40]) {
      const ends=[0,40].map(value=>{
        const point=[a,b];
        point.splice(axis,0,value);
        return map(point);
      });
      cubeLines.push(line(ends,'#9db1c3',1.55));
    }
  }
  let art=heading('立方体与同一截平面')+cubeLines.join('');
  if (stageNumber===0) return art+onEdges.map(point=>line([map(origin),map(point)],blue,3)).join('')+aside('从共用原点沿三条棱各量 20 mm',30,273);
  if (stageNumber===2) art+=polygon(onEdges.map(map),amber,orange,2.7);
  return art+onEdges.map((point,i)=>note(map(point),'ABC'[i],orange,i===0?-18:8,i===2?-8:17)).join('')
    +aside(stageNumber===1?'只有这三个棱点落在截平面上':'在三张相邻的面内依次连 A、B、C',30,273);
}

function cylinderCut(height,slope) {
  const cx=110, y0=232, s=1.46;
  const v=([x,z])=>[cx-s*x,y0-s*z];
  const rim=[[-20,0],[20,0],[20,120],[-20,120]];
  const minX=slope?Math.max(-20,-height/slope):-20;
  const alpha=Math.acos(minX/20);
  const side=curve(-alpha,alpha,a=>[322+1.98*20*Math.cos(a)*Math.hypot(1,slope),137-1.98*20*Math.sin(a)]);
  const whole=curve(0,2*Math.PI,a=>[322+1.98*20*Math.cos(a)*Math.hypot(1,slope),137-1.98*20*Math.sin(a)]);
  let shape;
  if (minX>-20) shape=dash(whole,'#9badc0')+polygon(side,amber,orange,2.4)+line([side[0],side.at(-1)],green,3.2);
  else shape=polygon(whole,amber,orange,2.5);
  return heading('主视 V',72,39)+heading('截面实形',269,39)+polygon(rim.map(v))+dash([v([0,-4]),v([0,124])])
    +(minX>-20?dash([v([-20,height+slope*-20]),v([minX,0])],grey):'')
    +line([v([minX,height+slope*minX]),v([20,height+slope*20])],orange,3.0)
    +shape+aside(minX>-20?'绿色直线是切面和底面的交线。':slope?'整圈侧面与斜面相交，实形是椭圆。':'切面与轴垂直，实形是圆。',38,264);
}

function apparentShape(stageNumber) {
  const scale=2.3;
  const v=([x,z])=>[86-scale*x,149-scale*(z-60)];
  const w=([y,z])=>[238+scale*y,149-scale*(z-60)];
  const u=([along,y])=>[388+scale*along,149-scale*y];
  const P=[12,16,69];
  const main=heading('主视 V',58,48)+axes(86,149,57,52)+line([v([-20,45]),v([20,75])],orange,2.9)
    +note(v([P[0],P[2]]),'p′',orange,-17,-8);
  if (stageNumber===0) return main+text('截平面沿 Y 方向不可展开',176,141,blue)+aside('主视的直线保留斜向距离，截面的宽此时积聚。',42,249);
  const left=heading('左视 W',208,48)+axes(238,149,54,50)+ellipse(238,149,46,34.5,light,blue)
    +note(w([P[1],P[2]]),'p″',orange,4,-8);
  if (stageNumber===1) return main+left+text('高 30',306,143,blue)+text('宽 40',223,206,blue)
    +aside('左视保留 Y 和 Z，丢掉了 X，斜向长度被缩短。',38,249);
  return main+left+heading('辅助投影',346,48)+axes(388,149,65,58)+ellipse(388,149,57.5,46,amber,orange)
    +note(u([15,16]),'p₁',orange,5,16)+text('50 × 40 mm',345,219,blue)+aside('在新视图保留沿切面方向的两个独立距离。',42,249);
}

function intersectionLayer(t,flag) {
  const x=Math.sqrt(900-t*t), z=Math.sqrt(225-t*t);
  const map=([x,z])=>[389-x*6.75,145-z*2.65];
  const left=map([45,0])[0], base=map([0,0])[0], a=map([x,z]), b=map([x,-z]);
  let art=heading(`在同一层 Y＝${t} mm 内求交`)
    +arrow([base,145],[left-15,145],grey)+arrow([base,247],[base,50],grey)
    +text('X',left-31,149,grey)+text('Z',base+9,58,grey)
    +line([map([x,-34]),map([x,34])],blue,2.85)+text(`X ≈ ${n(x)}`,a[0]+8,57,blue)
    +line([map([0,z]),map([45,z])],green,2.45);
  if (z) art+=line([map([0,-z]),map([45,-z])],green,2.45);
  if (flag) art+=note(a,z?'P₊':'合一点',orange,-32,-8)+(z?note(b,'P₋',orange,-32,20):'');
  return art+aside('蓝：大柱母线　绿：小柱母线　橙：共有点',35,264);
}

function endCircle(stageNumber) {
  const cx=208,cy=151,s=4.6;
  const map=([y,z])=>[cx+s*y,cy-s*z];
  let art=heading('沿小圆柱轴线看 · 左视 W')+axes(cx,cy,87,87)+circle(cx,cy,15*s,light,blue,2.6)
    +text('Y',303,155,grey)+text('Z',218,60,grey)+text('Ø30',302,121,blue);
  if (stageNumber===1) {
    art+=dash([map([9,-15]),map([9,15])],green)+note(map([9,12]),'+12',orange)+note(map([9,-12]),'−12',orange,8,19)+text('Y＝9',235,242,green);
  } else if (stageNumber===2) {
    art+=dash([map([15,-15]),map([15,15])],green)+note(map([15,0]),'Z＝0',orange)+text('Y＝15',251,241,green);
  }
  return art+aside('圆约束两个坐标。X 要从另一视图或截面得到。',43,268);
}

function overlapSketch(stageNumber) {
  const t=9, a=Math.sqrt(819), z=12;
  if (stageNumber===0) {
    const map=([x,y])=>[398-5.75*x,139+4.9*y];
    const plus=map([a,t]), minus=map([a,-t]);
    return heading('俯视 H · 先查同一根观察线')
      +dash([map([0,0]),map([44,0])])+dash([map([a,-15]),map([a,15])],blue)
      +arrow([plus[0],244],plus,green)+text('主视观察来自 +Y',plus[0]+19,238,green)
      +note(plus,'P · 近侧',orange)+note(minus,'Q · 远侧',grey);
  }
  if (stageNumber===1) {
    const map=([x,z])=>[398-7*x,158-5*z];
    const f=curve(-15,15,z=>map([Math.sqrt(675+z*z),z]));
    return heading('主视 V · 同位置只留一条线')+line(f,orange,3)
      +axes(237,158,86,91)+note(map([a,z]),'p′ 与 q′ 重合',orange,-6,-17)
      +aside('对这个组合体，从 +Y 看先遇到 P 所在的边界。');
  }
  const map=([y,z])=>[225+5.5*y,146-5.5*z];
  return heading('左视 W · Y 坐标使两点分开')
    +axes(225,146,104,92)+circle(225,146,82.5,'none',blue,2)
    +note(map([t,z]),'p″',orange)+note(map([-t,z]),'q″',grey, -29,-8)
    +text('Y = −9',155,253,grey)+text('Y = +9',252,253,orange);
}

function surfaceConstraints(stageNumber) {
  const top=([x,y])=>[128-1.9*x,139+1.9*y];
  const side=([y,z])=>[351+3.8*y,139-3.8*z];
  const first=top([Math.sqrt(819),9]);
  const plus=side([9,12]), minus=side([9,-12]);
  let art=heading('大柱端视 H',70,43)+heading('支管端视 W',299,43)
    +circle(128,139,57,light,blue)+axes(128,139,67,67)
    +circle(351,139,57,'#e7f4ec',green)+axes(351,139,67,67);
  if (stageNumber===0) return art+aside('两个圆分别描述各自的侧面投影。',90,241);
  art+=dash([top([-32,9]),top([32,9])],orange)+dash([side([9,-17]),side([9,17])],orange)
    +text('Y＝9',127,231,orange)+text('Y＝9',345,231,orange);
  if (stageNumber===1) return art+aside('先对准同一层的 Y，再读圆上的交点。',68,263);
  return art+note(first,'X ≈ 28.62',blue,-11,-12)+note(plus,'Z＝12',green,4,-11)
    +note(minus,'Z＝−12',green,4,15)+aside('相同的 Y 才能把两幅端视提供的坐标配成空间点。',45,263);
}

function sleeveViewChoice(stageNumber) {
  const v=([x,z])=>[172+2.02*x,136-2.02*z];
  const h=([x,y])=>[172+2.02*x,205+2.02*y];
  const outside=[[-21,0],[21,0],[21,30],[-21,30]];
  const holeLeft=[[-6,0],[-6,22],[-11,22],[-11,30]];
  const holeRight=[[6,0],[6,22],[11,22],[11,30]];
  const middle=v([0,15]);
  let art=heading('主视 V',114,54)+polygon(outside.map(v),'none',ink)
    +dash([[middle[0],61],[middle[0],146]],grey)+aside('外径 42 · 高 30',225,109,ink);
  if (stageNumber===0) return art+dash(holeLeft.map(v),grey)+dash(holeRight.map(v),grey)
    +aside('虚线给出孔壁的大致位置',27,198);
  const center=h([0,0]);
  art+=heading('俯视 H',77,185)+circle(...center,42.42,'none',ink)
    +circle(...center,22.22,'none',ink)+circle(...center,12.12,'none',ink)
    +axes(...center,48,48)+aside('同心圆定位共同轴线',234,211,ink);
  if (stageNumber===1) return art+dash(holeLeft.map(v),grey)+dash(holeRight.map(v),grey);
  const id='gobs-choose-sleeve';
  const contours=[
    [[6,0],[21,0],[21,30],[11,30],[11,22],[6,22]],
    [[-6,0],[-21,0],[-21,30],[-11,30],[-11,22],[-6,22]],
  ];
  return art+hatch(id)+contours.map(points=>polygon(points.map(v),`url(#${id})`,ink,1.3)).join('')
    +dash([[middle[0],61],[middle[0],146]],grey)+line(holeLeft.map(v),orange,2.15)+line(holeRight.map(v),orange,2.15)
    +aside('轴向剖视明确显示台阶的位置',226,142,orange)+aside('底部通孔 Ø12，顶部沉孔 Ø22',226,232,orange);
}

function rearBossCut(stageNumber) {
  const id='gobs-rear-mat';
  if (stageNumber===0) {
    return heading('俯视 H · 带后部凸台的底板')
      +rect(75,58,310,152,'#f5f9ff',ink)
      +circle(164,147,26,'white',ink)+axes(164,147,30,30)
      +rect(276,82,66,32,'#e4f2e9',green)
      +text('后部凸台',278,77,green)
      +dash([[59,147],[400,147]],orange,2.6)
      +arrow([59,174],[59,138],orange)+arrow([400,174],[400,138],orange)
      +text('A',53,190,orange)+text('A',394,190,orange)+aside('切面过孔。凸台位于切面后方。');
  }
  let art=heading(stageNumber===1?'只看切面内的材料':'剖视 · 加上切面后的可见边')
    +hatch(id)+rect(75,141,63,66,`url(#${id})`)+rect(190,141,195,66,`url(#${id})`)
    +dash([[164,124],[164,221]],grey)+text('孔口留白',133,226,orange);
  if (stageNumber===1) return art+aside('蓝色剖面线只覆盖切到的材料。');
  art+=line([[276,141],[276,100],[342,100],[342,141]],green,2.8)
    +line([[138,141],[190,141]],ink,1.6)+line([[138,207],[190,207]],ink,1.6);
  return art+text('凸台可见边',268,87,green)+aside('凸台没有被 A–A 切到，因此其可见边之间不画剖面线。',44,263);
}

function ringCut(stageNumber) {
  const id='gobs-ring-mat';
  if (stageNumber===0) {
    const v=([x,z])=>[157+3.1*x,211-3.1*z];
    const outside=[[-21,0],[21,0],[21,30],[-21,30]];
    return heading('沿轴线找两个有代表性的切面')
      +polygon(outside.map(v))+dash([v([0,-6]),v([0,34])],grey)
      +line([v([-25,26]),v([25,26])],orange,2.6)+line([v([-25,12]),v([25,12])],green,2.6)
      +text('A–A · 距顶 4 mm',250,135,orange)+text('B–B · 距底 12 mm',250,178,green)
      +aside('两切面都垂直于套筒轴线。',35,262);
  }
  const draw=(cx,inner,color,title)=>circle(cx,138,68,`url(#${id})`,ink)
    +circle(cx,138,68*inner/21,'white',color,2.3)+axes(cx,138,79,79)
    +text(title,cx,222,color,'middle');
  const art=heading('移出断面 · 只画切到的位置')+hatch(id)+draw(129,11,orange,'A–A · 内Ø22');
  if (stageNumber===1) return art+text('外径维持 Ø42',270,126,ink)
    +aside('上段沉孔半径 11 mm，材料围成圆环。',56,260);
  return art+draw(354,6,green,'B–B · 内Ø12')+aside('改变轴向切位，外径不变，内径随孔段变化。',65,261);
}

function sleeveVariant(mode) {
  const pattern='gobs-sleeve-mat';
  const map=([x,z])=>[236+4.18*x,213-4.18*z];
  const shell=[[-21,0],[21,0],[21,30],[-21,30]];
  const right=[[6,0],[21,0],[21,30],[11,30],[11,22],[6,22]];
  const left=right.map(([x,z])=>[-x,z]);
  const base=polygon(shell.map(map),'white',ink);
  const material=points=>polygon(points.map(map),`url(#${pattern})`);
  const center=dash([map([0,-3]),map([0,33])],grey);
  const title={full:'全剖 · 汇总内部构造',half:'半剖 · 对称体兼看内外',local:'局部剖 · 只打开孔肩附近'};
  let art=heading(title[mode])+hatch(pattern)+base;
  if (mode==='full') return art+material(left)+material(right)+center
    +aside('两侧同属一个套筒。对齐内孔的台阶与中心线。',52,257);
  if (mode==='half') {
    const rightBlank=[[0,0],[21,0],[21,30],[0,30]].map(map);
    return art+polygon(rightBlank,'white','none')+material(right)+center
      +text('外形',110,156,ink)+text('内构造',333,156,blue)
      +aside('对称轴是分界。左半保留外形，右半表示剖视。',45,257);
  }
  const leftEdge=map([6,15.5]), rightEdge=map([21,15.5]);
  const wave=`M${xy(leftEdge)} C273,152 282,143 290,149 S304,154 ${xy(rightEdge)}`;
  const clip=`${wave}L${xy(map([21,30]))}L${xy(map([6,30]))}Z`;
  return art+`<defs><clipPath id="gobs-local-cut"><path d="${clip}"/></clipPath></defs>`
    +`<g clip-path="url(#gobs-local-cut)">${material(right)}</g><path d="${wave}" fill="none" stroke="${orange}" stroke-width="2"/>`
    +center+text('波浪线限定剖开的范围',242,233,orange)+aside('保留整件外形，只显示右侧孔肩的局部结构。',41,260);
}

export const geometryObservations = {
  'missing-view': [
    {
      title:'先认清缺图的两个方向',
      why:'一幅正投影视图只保留两个坐标。主视、俯视和左视分别保留 X 与 Z、X 与 Y、Y 与 Z。先说清缺图需要哪两个坐标，才能决定从哪幅已知图取得每个尺寸。',
      method:'补俯视时先从主视带下 X，再从左视转交 Y。给孔心、槽端、台阶角等点标同名，分别对这些点做两次转移。先落实点位，再按原结构的连接次序画线。',
      check:'主视和左视提供的是同一个 Z 坐标，先核对两图上的点确实高平齐。转交 Y 时从各图的宽度零基准开始量。第一角布局中，俯视的正 Y 朝下，左视的正 Y 朝右。',
      example:{
        title:'从主视和左视定位俯视中的一点',
        setup:'已知主视、左视的外框均为 40 × 20 mm。某个表面标记 P 的主视读数为 X＝30、Z＝15 mm，左视读数为 Y＝12、Z＝15 mm，补画它的俯视点。',
        stages:[
          stage('辨认缺图','主视保留长度和高度，左视保留宽度和高度。缺的俯视需要长度与宽度。',complementSheet('given')),
          stage('转移外框','把主视的总长 40 mm 垂直转入俯视，把左视的宽 40 mm 横竖转接。两组方向确定了俯视允许的 40 × 40 mm 外框。',complementSheet('limit')),
          stage('落实点位','从 p′ 竖直投下 X＝30 mm，再通过转向线从 p″ 转交 Y＝12 mm。两条辅助线交成 p；Z＝15 mm 用于确认点对应。',complementSheet('point')),
        ],
        lab:'candidate-compare',
      },
    },
    {
      title:'外轮廓给出形体范围',
      why:'把主视沿 Y 反推，可以确定每一高度允许的 X 范围。左视沿 X 反推，同时约束对应高度的 Y 范围。空间里同一个体素只有同时符合两份约束，才可能存在实体。',
      method:'选一个高度，把该层主视的 X 区间和左视的 Y 区间分别延伸成条带，再保留重叠区。换几个高度重复，遇到一幅图某一层有两个区间时，也分别保留。最后把各层沿 Z 叠起，得到最大包络。',
      check:'反投候选时，已知图要求有材料的每条观察线都要穿过候选。以同一基准画图，按 Z 逐层检查，避免把上层的允许长度和下层的允许宽度错配。孔槽仍须用棱线、虚线和尺寸核对。',
      example:{
        title:'把两幅已知图的轮廓叠成一个水平范围',
        setup:'在 40 × 40 × 20 mm 的包络内取离底面 10 mm 的水平层。主视给出 X 从 0 到 40 mm，左视同一高度给出 Y 从 0 到 40 mm。画出这层允许有材料的区域。',
        stages:[
          stage('主视约束长度','蓝色条带内的 X 符合主视。沿 Y 延伸，表示主视暂时无法确定材料位于哪一段宽度。',envelope(0)),
          stage('左视约束宽度','绿色条带内的 Y 符合左视。它沿 X 延伸，同样对长度位置没有独立的约束。',envelope(1)),
          stage('同层取交集','两个条带交成 40 × 40 mm 的区域。这里画出的是许可范围，画定真实材料还需要其余视图或结构线。',envelope(2)),
        ],
        lab:'candidate-compare',
      },
    },
    {
      title:'区分确定条件与假设',
      why:'两幅外轮廓给出包络，但不同实体可能在同一个方向投出相同的外形。某块材料删去后，只要每条原本命中实体的投射线仍命中其余材料，外轮廓就能保持。',
      method:'先记录题图明确给出的事实，例如外框尺寸和标明的结构。再写候选依赖的假设，例如角口是否贯通。将候选重投到已知两图，按外轮廓、内部边界和线型逐项比对。',
      check:'先判断题目给的是轮廓剪影还是完整工程图。前者只约束是否投到材料；后者还要求已知视图里的内部边界、遮挡棱线准确吻合。能在两幅剪影里保留的候选，仍可能被一条已有的实线或虚线排除。',
      example:{
        title:'完整方块与贯通缺角都可能保留矩形外轮廓',
        setup:'仅给定 40 × 20 mm 的主视和左视外轮廓。A 是完整的 40 × 40 × 20 mm 长方体。B 沿全高度挖去 X、Y 都在 20～40 mm 的角部，观察什么会变、什么会留下。',
        stages:[
          stage('保留完整方块','方案 A 的俯视是 40 mm 见方。任意 X 和 Y 都有实体，因此主视、左视剪影均是矩形。',complementSheet('whole')),
          stage('挖去一角','方案 B 的俯视变成 L 形。X＝30 mm 的主视投射线仍在 Y＝10 mm 处穿过材料，Y＝30 mm 的左视投射线也仍在 X＝10 mm 处穿过材料。',complementSheet('rays')),
          stage('回投检查细节','若按图示方向画完整工程图，缺角的转折在两幅矩形外框里都留下内部棱投影。题面一旦能确定有无这两条橙线，就能进一步筛掉候选。',complementSheet('edge')),
        ],
        lab:'candidate-compare',
      },
    },
  ],
  'auxiliary-sections': [
    {
      title:'截交线位于同一平面',
      why:'截交线上的点同时属于截平面和实体表面。在多面体的一张平面表面内，两平面的交线为直线，因此截面外框通常由若干直线段围成。相邻截线段在原形体的棱上相接。',
      method:'先求各棱与截平面的交点，确认交点落在真实棱段上。其次按原形体的表面配对，同一表面里的相邻交点连成一段。最后沿周界检查能否闭合，再转投到其他视图。',
      check:'每个画出的顶点同时满足截平面的方程和所在棱的范围。每一条边还应该能指出它位于形体的哪张原表面。把所有交点在一张图中按距离任意相连，容易跳过相邻面。',
      example:{
        title:'用一个平面切去立方体的角',
        setup:'40 mm 见方的立方体以一角为坐标原点。截平面 X＋Y＋Z＝20 分别在三条原点棱上留下距原点均为 20 mm 的点。观察截点如何变成完整边界。',
        stages:[
          stage('认出三条经过原点的棱','从原点沿 X、Y、Z 各量 20 mm。蓝线的外端分别落在一条实际棱上。',cubeSlice(0)),
          stage('确定三个截点','得到 A(20,0,0)、B(0,20,0)、C(0,0,20) mm。任意两个坐标都为 0 的轴棱上各有一个截点，其余棱离原点太远。',cubeSlice(1)),
          stage('按原表面闭合','A、B 都在底面；B、C 和 C、A 各在一张相邻侧面。按三张面依次连接，得到同一平面内的三角形。',cubeSlice(2)),
        ],
      },
    },
    {
      title:'曲面先辨位置关系',
      why:'圆柱侧面的母线都平行于轴线。能与每根母线交一次的斜平面，通常在完整圆柱侧面上留下椭圆。实体还有端面；截面进入底面或顶面时，端面也参与形成实际边界。',
      method:'把平面方程代入圆柱的端视范围，先求所有截点可能的最大、最小高度。高度全部落在柱身内时，按侧面形状完整作图。有一部分高度超界时，留下有效侧面截弧，再求它与端面的两个接点。',
      check:'侧面弧与端面截线应在同一空间点接上。正对截平面看到的是实际边界，它可以由曲线和直线共同组成。用端面的高度判断接点，再回到端视圆核对位置。',
      example:{
        title:'圆柱的一张截面怎样从圆变椭圆，再遇到底面',
        setup:'圆柱 Ø40、高 120 mm，轴沿 Z。先在 Z＝60 mm 平切，再改为 Z＝60＋0.75X，最后把同一个斜切面下移到 Z＝10＋0.75X。',
        stages:[
          stage('平切','主视截线水平，每个侧面截点都在同一高度。正对截面时，实形是直径 40 mm 的圆。',cylinderCut(60,0)),
          stage('中部斜切','截点高度从 45 到 75 mm，整圈侧面交线都留在实体内。正对截面，沿斜向的长轴拉长到 50 mm，短轴仍为 40 mm。',cylinderCut(60,.75)),
          stage('向下移到碰底','理论截点高度变为 −5 到 25 mm。低于 0 mm 的椭圆段落在实体外，剩下的橙色椭圆弧由切面与底面的绿色直线封闭。',cylinderCut(10,.75)),
        ],
      },
    },
    {
      title:'实形取决于观察方向',
      why:'正投影把沿视线的分量压成零。观察方向平行于某平面时，面内的一根方向就消失了，整个截面只能投成线。观察方向垂直于截平面时，两条面内方向都完整保留。',
      method:'先在能看见截平面积聚线的视图里取点。在辅助图上以这条斜线的方向为第一轴，再引入切面内的第二轴。用另一幅视图的对应坐标填回消失的分量，最后按截线上原来的顺序连点。',
      check:'斜线长 50 mm 只能控制一个方向。把辅助图的另一个方向也量一次，确认是 40 mm。固定点 P 投到各图时应保持同名；任何一幅图上的重合都不能抹掉原来的点。',
      example:{
        title:'同一个椭圆截面，在主视、左视和辅助视图里的差别',
        setup:'用圆柱 Ø40、切面 Z＝60＋0.75X 的例子。选截点 P(12,16,69) mm，因为 12²＋16²＝20² 且 69＝60＋0.75×12。顺着同一个点观察三种投影。',
        stages:[
          stage('主视压成斜线','主视只保留 X、Z。整个切面沿该观察方向积聚，但斜线两端仍给出 40 mm 的 X 差和 30 mm 的 Z 差。',apparentShape(0)),
          stage('左视出现缩短的椭圆','左视保留 Y、Z，得到宽 40 mm、高 30 mm 的椭圆。它能定位 p″，但斜面沿 X 的分量已经压掉了。',apparentShape(1)),
          stage('把面转到实形方向','辅助图面平行于切面：第一轴的坐标取 1.25X，另一轴取 Y，所以 p₁ 的面内坐标为 (15,16) mm。实形为 50 × 40 mm。',apparentShape(2)),
        ],
        lab:'change-plane',
      },
    },
  ],
  intersections: [
    {
      title:'每个交点都在两个表面上',
      why:'相贯点必须同时是第一个曲面的点和第二个曲面的点。同一张图上的两条线可以在纸面交叉，但两条线对应的空间位置仍可能前后分开。求相贯线要检查同一个三维坐标能否同时满足两个表面及其有效范围。',
      method:'先写清涉及哪两张表面，再从可读的端视圆或已知表面关系确定坐标。把三个坐标代入两个关系，确认它们同时成立。最后检查交点是否落在各实体的端面之间。',
      check:'对大柱，验证 X²＋Y² 是否等于 900；对支管，验证 Y²＋Z² 是否等于 225。两式的 Y 必须相同。本例支管只伸向正 X，代数上出现的负 X 解不属于此支管。',
      example:{
        title:'把两个端视圆给出的坐标组成一个相贯点',
        setup:'大圆柱 Ø60，轴沿 Z；单侧支管 Ø30，轴沿 X，范围 0≤X≤45 mm。它们在同一坐标系中相交。取共同深度 Y＝9 mm，看看各端视能分别确定什么。',
        stages:[
          stage('分别认两个端视圆','大柱俯视圆给出 X、Y 的关系，支管左视圆给出 Y、Z 的关系。单看任何一个圆都读不出完整三维坐标。',surfaceConstraints(0)),
          stage('让两个读数来自同一层','在大柱俯视里沿水平方向标出 Y＝9 mm，在支管左视中按同样的宽量取 Y＝9 mm。两个标记分别是同一个辅助平面在端视图里的投影。',surfaceConstraints(1)),
          stage('组合并核对空间坐标','大柱取正 X 的根 √819 mm，支管给出 Z＝±12 mm。由同一个 Y 得到 P₊、P₋；把各点代入两张曲面的方程可分别核对。',surfaceConstraints(2)),
        ],
        lab:'intersection-cases',
      },
    },
    {
      title:'端视圆能限定相贯点的范围',
      why:'沿圆柱轴看时，一根母线上的全部点积聚为圆周上的一点。圆周能确定母线的位置，也能提供从上到下、从近到远的连点顺序。真实相贯点还要落在另一张表面和现有实体的端面范围内。',
      method:'先在端视圆上找最高、最低、最前、最后等特殊点。再按圆周加中间点，为每个端视点确定一根母线。回到其他视图求出母线上真正相交的位置后，按原圆周的顺序连线。',
      check:'在支管左视中读取的是 Y、Z，X 仍沿轴线方向消去。Y＝15 mm 的极限处只有一个 Z＝0 mm 的点，继续移到 Y＞15 mm 就没有该层的支管母线。画对称支管时再对照正负 Y 的点序。',
      example:{
        title:'用 Ø30 的支管端视圆辨认两个交点和一个切点',
        setup:'从左侧沿支管的 X 轴观察，端视圆方程为 Y²＋Z²＝15²。将 Y 的定位线由 9 mm 向圆周最前侧移，比较它与端视圆的交点个数。',
        stages:[
          stage('定轴与半径','圆周上的点分别对应不同的 X 向母线。圆中心代表轴线的位置，取样前先核对半径为 15 mm。',endCircle(0)),
          stage('读取两根母线','Y＝9 mm 的定位线穿过圆内部，分别在 Z＝12 mm 和 Z＝−12 mm 处与圆相交，因此这层可有两根不同高度的支管母线。',endCircle(1)),
          stage('移到相切位置','Y＝15 mm 时，原来的两个端视点在 Z＝0 mm 合并。它给出可取宽度的极限位置。',endCircle(2)),
        ],
        lab:'intersection-cases',
      },
    },
    {
      title:'选择好求交的辅助截面',
      why:'辅助截面把空间的曲面求交分解成许多层平面问题。选得合适时，每层里只需要求两条直线或两个简单轮廓的交点。对轴分别沿 X 和 Z 的两个圆柱，Y 定值的截面平行于两条轴线，适合用母线求交。',
      method:'在同一 Y 层截取大柱正 X 侧的竖直母线，并从支管截得上、下两根水平母线。在这层画出它们的交点，再换几个 Y 层复做。求出特殊点和足够多的中间点后，从端视图按顺序连曲线。',
      check:'让两组母线所在平面的 Y 值完全一致，再取纸面交点。计算得到的 X 要在支管 0～45 mm 内，Z 要在大柱的两端面之间。最后在端视圆上回查同名点，以免把上支和下支的点接错。',
      example:{
        title:'用 Y＝0、9、15 mm 三张平面取样',
        setup:'以 Ø60 大柱与 Ø30 单侧支管为例。辅助层内大柱给出 X＝√(900−Y²) 的竖直线，支管给出 Z＝±√(225−Y²) 的水平线。逐层比较交点的位置。',
        stages:[
          stage('先找对称中心层','Y＝0 时，大柱母线在 X＝30 mm，支管的两根母线位于 Z＝±15 mm。交点给出整条线的最高点与最低点。',intersectionLayer(0,true)),
          stage('增加中间层','Y＝9 mm 时，竖直母线移至 X≈28.62 mm，上下两根水平母线移至 Z＝±12 mm。两点依然来自同一层。',intersectionLayer(9,true)),
          stage('检查端视边界层','Y＝15 mm 时，大柱母线在 X≈25.98 mm，两根支管母线合并为 Z＝0 mm 的一根。沿端视圆继续取点时，应在这里从上支接入下支。',intersectionLayer(15,true)),
        ],
        lab:'intersection-cases',
      },
    },
    {
      title:'曲线虚实要按视图分别判定',
      why:'每幅视图的前后次序由自己的观察方向决定。从 +Y 看主视时先看到 Y 较大的表面，从 +Z 看俯视时则需重新比较 Z。重合位置由可见的那条线控制，图上通常只保留一次。',
      method:'先标出哪个坐标在当前视图里被省去，再从靠近观察者的一侧向内查看。用另一张能保留深度的视图判断两点的先后，并检查这条观察线是否会先遇到其他表面。对每幅投影分别核对虚实。',
      check:'如果 p′ 和 q′ 重合，用仍保留 Y 的图找出哪个更靠前。辨认重合线后查同一段上是否出现遮挡分界。转到左视时，这对点在纸上分开，其可见性要沿 X 再判。',
      example:{
        title:'看同高的前后两个相贯点如何在主视重合',
        setup:'仍取同一正交单侧支管。点 P 与 Q 都有 X＝√819 mm、Z＝12 mm；P 的 Y＝9 mm，Q 的 Y＝−9 mm。以从 +Y 看主视为起点。',
        stages:[
          stage('先看被省略的深度','俯视保留 Y。主视的同一条观察线先遇到 Y＝9 mm 的 P，再到 Y＝−9 mm 的 Q，正负号表明前后位置。',overlapSketch(0)),
          stage('在主视合成一个投影位置','主视丢掉 Y，两点投到同一个 X、Z 位置。该组合体的近侧点所在曲线可见，重合位置只画一条可见线。',overlapSketch(1)),
          stage('换方向重新比较','左视保留 Y、Z，两点落在圆的两处。图上能分开时再沿 +X 观察是否有前方表面，主视的近远排序不能直接套用。',overlapSketch(2)),
        ],
        lab:'intersection-cases',
      },
    },
  ],
  'section-views': [
    {
      title:'按要表达的结构选视图',
      why:'视图应覆盖零件最重要的外形、孔槽和工作位置。主视从能表达主要形状及用途的方向挑选，其他视图补全它缺少的信息。若外形一角或斜面的细节不清楚，可以补画局部或斜视。',
      method:'先指出读图的人一定要知道的三四项结构，再试选能同时表现其中多项的方向。用其他视图补足其余信息，内部结构多时考虑剖视。若只为了表达一处局部，先圈定需要继续展示的位置。',
      check:'判断每幅图各自增加了哪项信息，避免多画只重复同一外形的图。圆孔在轴向看是圆，而孔深、孔肩在沿轴切开的视图更容易标清。先说明要读什么，再决定保留哪些视图。',
      example:{
        title:'为带台阶孔的套筒选择视图',
        setup:'圆柱套筒外径 Ø42、高 30 mm，沿轴有 Ø12 通孔，顶端有 Ø22 深 8 mm 的沉孔。对照外形、圆口和轴向剖视分别能说清什么。',
        stages:[
          stage('先看沿轴的高度关系','主视中的矩形给出套筒外径与高度。虚线能提示孔壁，却不容易立即看出孔肩和空腔。',sleeveViewChoice(0)),
          stage('补一幅俯视认同心位置','俯视能直接看出外轮廓和两级圆口同心。这个视图适合标定直径并确认轴线，但沿观察方向读不到 8 mm 的深度。',sleeveViewChoice(1)),
          stage('用轴向剖视表达深度','剖切经过轴线后，孔壁和台肩都由可见线交代。这样可从顶面清楚地量到台肩，俯视继续负责确认圆口和共同轴线。',sleeveViewChoice(2)),
        ],
        lab:'drawing-section',
      },
    },
    {
      title:'剖视图',
      why:'剖视图先移去观察者与切面之间遮挡视线的材料，再沿原方向看保留下来的部分。切面刚好穿过的材料用剖面线区分，切面后方仍能看见的棱另画成相应可见轮廓。',
      method:'在原视图上按 A–A 标定切面和箭头，找它通过的孔、槽和实体表面。先画实际切面里的材料、空腔和边界，再沿箭头方向补看切面后面的结构。',
      check:'每片剖面线都应能对应到确实被平面切到的材料。空腔、孔和切面后才露出的实体轮廓都不应随意加剖面线。用另一幅视图画出切面位置核对，避免把后方结构漏掉。',
      example:{
        title:'切过底板上的孔，同时读到切面后方的凸台',
        setup:'底板上一处竖直通孔位于 A–A 上，另有一个较高的凸台在 A–A 后方，其 X 范围与该孔分开。从前方沿箭头看被切开的底板。',
        stages:[
          stage('在俯视定位 A–A','剖切路径穿过圆孔中心。箭头从前方指向后方，绿色凸台在切面之后，因此它不会出现在切面材料内。',rearBossCut(0)),
          stage('先留下被切到的材料','中心通孔把切面的材料分成两块，孔内留空。只有左右两块实体区域画剖面线。',rearBossCut(1)),
          stage('沿箭头补后方的可见边','剖开后，凸台高于底板的轮廓露出来，孔的远侧边界也能沿视线看到。补上这些可见线，图中仍只有实际切到的材料带剖面线。',rearBossCut(2)),
        ],
        lab:'drawing-section',
      },
    },
    {
      title:'断面图',
      why:'断面图关注一个切口的材料形状，适合解释轴、管材或型材某处的横截面。把断面放在原图外称为移出断面，画在相关位置的轮廓上可形成重合断面。读断面时先确认对应的剖切位置。',
      method:'沿轴找出要说明的切位，判断切面是否通过孔、键槽或台肩。沿剖切方向只画该位置截到的边界并布置剖面线。更换切位后重新判断该层属于哪个结构段。',
      check:'切位落在沉孔段就读沉孔孔径，落在小孔段就读小孔孔径。需要说明空腔在轴向多深时，应同时看主视、轴向剖视或尺寸。一张横断面只约束它所在的一层。',
      example:{
        title:'同一个套筒，两处横断面都是圆环，但内径不同',
        setup:'套筒外径 Ø42，顶端 Ø22 沉孔深 8 mm，下端 Ø12 通孔贯穿。对照距顶面 4 mm 的 A–A 与距底面 12 mm 的 B–B。',
        stages:[
          stage('在轴向图上找切位','A–A 离顶面 4 mm，落在沉孔段。B–B 离底面 12 mm，落在细孔段。两者都垂直于轴线。',ringCut(0)),
          stage('画上段横断面','A–A 只看这一层真实切到的材料。外径 Ø42、内径 Ø22，这一层的材料是两个同心圆之间的圆环。',ringCut(1)),
          stage('对照下段横断面','B–B 外径保持 Ø42，内径改为 Ø12，圆环更厚。改变的是剖切位置所在的孔段，两个断面仍有同一轴线。',ringCut(2)),
        ],
        lab:'drawing-section',
      },
    },
    {
      title:'全剖、半剖和局部剖',
      why:'同一零件有几种剖切表达，选择取决于哪些结构需要说明。全剖把内部结构完整展开；对称零件用半剖可在同一幅图中兼看外形和内部；只有一处需要说明时，可用局部剖保留其余轮廓。',
      method:'先问内部结构是否分散，再问形成剖面的形状与外形对当前方向是否对称。选全剖时明确剖切方向；选半剖时沿对称中心线分出两半；选局部剖时只切开要说明的范围，并画出局部剖的分界。',
      check:'半剖的内外分界通常是中心线。局部剖的边界应限制在需要切开的材料范围里；示例采用波浪线表达。孔处留白，冗余的隐线应按表达目的处理。',
      example:{
        title:'同一个套筒，按表达目的切换三种画法',
        setup:'仍用带 Ø12 通孔和 Ø22 沉孔的轴对称套筒。先要求完整交代孔深，再要求兼看外形，最后只看右侧的一处孔肩。',
        stages:[
          stage('全剖给出贯通关系','过轴线整幅剖开，两边的材料、下部通孔和上部沉孔同时出现，最容易核对开口总长与孔肩深度。',sleeveVariant('full')),
          stage('半剖兼顾外形与内形','套筒关于竖直中心线对称，左半保留外形，右半显示剖面。中心线把两种表达分开，保留了外圆的一半外观。',sleeveVariant('half')),
          stage('局部剖只揭开孔肩','右侧波浪线限制局部剖开的范围，只把孔肩附近切到的材料画上剖面线。其余部分继续保留原来的外形。',sleeveVariant('local')),
        ],
        lab:'drawing-section',
      },
    },
  ],
};
