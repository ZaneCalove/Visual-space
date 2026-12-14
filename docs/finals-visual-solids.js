const ink = '#1c2e44';
const blue = '#246094';
const purple = '#654693';
const orange = '#a64322';
const paper = '#f5f8fd';
const seam = '#8498af';
const toNum = n => Number(n.toFixed(2));
const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const start = (title,body) => `<svg viewBox="0 0 360 214" role="img" aria-label="${escape(title)}" xmlns="http://www.w3.org/2000/svg"><title>${escape(title)}</title><rect width="360" height="214" rx="12" fill="${paper}"/><g font-family="system-ui, 'Microsoft YaHei', sans-serif" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;
const label = (x,y,value,{color=ink,size=13,anchor='start',bold=false}={})=>`<text x="${x}" y="${y}" fill="${color}" font-size="${size}" text-anchor="${anchor}"${bold?' font-weight="700"':''}>${escape(value)}</text>`;
const line = (x1,y1,x2,y2,{color=ink,width=1.7,dash=''}={})=>`<line x1="${toNum(x1)}" y1="${toNum(y1)}" x2="${toNum(x2)}" y2="${toNum(y2)}" stroke="${color}" stroke-width="${width}"${dash?` stroke-dasharray="${dash}"`:''}/>`;
const path = (points,{close=false,color=ink,width=1.8,fill='none',dash=''}={})=>`<path d="${points.map(([x,y],i)=>`${i?'L':'M'}${toNum(x)} ${toNum(y)}`).join('')}${close?'Z':''}" stroke="${color}" stroke-width="${width}" fill="${fill}"${dash?` stroke-dasharray="${dash}"`:''}/>`;
const rect = (x,y,w,h,{fill='none',color=ink,width=1.6,rx=0,dash=''}={})=>`<rect x="${toNum(x)}" y="${toNum(y)}" width="${toNum(w)}" height="${toNum(h)}" rx="${rx}" fill="${fill}" stroke="${color}" stroke-width="${width}"${dash?` stroke-dasharray="${dash}"`:''}/>`;
const ellipse = (x,y,rx,ry,{fill='none',color=ink,width=1.7,dash=''}={})=>`<ellipse cx="${toNum(x)}" cy="${toNum(y)}" rx="${toNum(rx)}" ry="${toNum(ry)}" fill="${fill}" stroke="${color}" stroke-width="${width}"${dash?` stroke-dasharray="${dash}"`:''}/>`;
const dot = (x,y,color=orange)=>ellipse(x,y,3.4,3.4,{fill:color,color:'#fff',width:1.2});
const guides = {color:blue,width:1.25,dash:'5 4'};
const hidden = {color:purple,width:2,dash:'5 4'};
const section = {color:orange,width:2.6};
const panel = (x,y,w,h,title)=>rect(x,y,w,h,{fill:'#fff',color:'#c8d6e6',width:1,rx:9})+label(x+11,y+21,title,{bold:true});
function arrow(a,b,color=blue) {
  const theta=Math.atan2(b[1]-a[1],b[0]-a[0]);
  const wing=angle=>[b[0]-7*Math.cos(theta+angle),b[1]-7*Math.sin(theta+angle)];
  return line(...a,...b,{color,width:1.4})+path([wing(-.42),b,wing(.42)],{color,width:1.4});
}

const loop = (n,draw,from=0,to=2*Math.PI)=>Array.from({length:n+1},(_,i)=>draw(from+(to-from)*i/n));
const iso = (x,y,scale=1)=>([u,v,z])=>[x+(v-u)*.82*scale,y+(u+v)*.36*scale-z*scale];
const faces = (p,polygons,colors)=>polygons.map((group,i)=>path(group.map(p),{close:true,fill:colors[i]})).join('');
const marker = ([x,y],name,dx=7,dy=-6,color=orange)=>dot(x,y,color)+label(x+dx,y+dy,name,{color,bold:true,size:12});

function solidComparison(pyramid) {
  const p=iso(90,157,.87);
  const base=[[-35,-35,0],[35,-35,0],[35,35,0],[-35,35,0]];
  const top=base.map(([x,y])=>[x,y,65]);
  const s=[0,0,65];
  const solid=pyramid
    ? faces(p,[[s,base[1],base[2]],[s,base[2],base[3]]],['#e1eaf8','#b9d2ec'])
    : faces(p,[[base[1],base[2],top[2],top[1]],[base[2],base[3],top[3],top[2]],top],['#cedff1','#adc9e5','#eef5fc']);
  const front=pyramid?path([[216,91],[242,43],[268,91]],{close:true,fill:'#eef5fc'})
    :rect(216,43,52,48,{fill:'#eef5fc'});
  const left=pyramid?path([[284,91],[310,43],[336,91]],{close:true,fill:'#eef5fc'})
    :rect(284,43,52,48,{fill:'#eef5fc'});
  const plan=rect(216,126,52,52,{fill:'#eef5fc'})+(pyramid?path([[216,126],[242,152],[268,178]],{})+path([[268,126],[242,152],[216,178]],{})+dot(242,152):'');
  return start(pyramid?'棱锥的侧棱汇聚于顶点':'棱柱的四条侧棱相互平行',panel(9,12,161,190,pyramid?'空间里的正四棱锥':'空间里的直棱柱')+
    solid+label(23,187,pyramid?'锥顶在底面中心上方':'上下底全等且平行',{size:12})+
    panel(181,12,170,190,'第一角投影')+line(201,111,335,111,guides)+line(242,92,242,126,guides)+
    front+left+plan+label(242,108,'主视',{anchor:'middle',size:11})+label(310,108,'左视',{anchor:'middle',size:11})+
    label(242,193,'俯视 · 底面实形',{anchor:'middle',size:11}));
}

function surfacePoint(finish) {
  const s=[83,55], b=[30,160], c=[139,160], t=[109,160], m=[97.3,112.8];
  const sf=[249,56], bf=[199,154], cf=[344,154], tf=[305,154], mf=[279.8,109.9];
  return start(finish?'在同名辅助线上还原点':'选择点所在的三角侧面',
    panel(9,12,155,190,'同一个三角侧面')+path([s,b,c],{close:true,fill:'#e2eefc'})+path([s,t],{...section})+
    [[s,'S',6,-6],[b,'B',-12,15],[c,'C',6,15],[t,'T',-4,16],[m,'M',-3,-10]].map(args=>marker(...args)).join('')+
    label(30,194,'S、M、T 共线',{size:12})+
    panel(175,12,176,190,finish?'点落在辅助线投影上':'主视先确定 m′')+path([sf,bf,cf],{close:true,fill:'#e2eefc'})+
    (finish?path([sf,tf],section)+line(187,mf[1],344,mf[1],guides)+marker(tf,'t′',8,16)+marker(mf,'m′',7,-7)
      :marker(mf,'m′ 已知',7,-7)+path([sf,tf],guides))+
    marker(sf,'s′',7,-6)+label(191,194,finish?'换到另两图重复对位':'将辅助线延伸到底边',{size:12}));
}

function curvedPoint(kind) {
  if(kind==='cylinder'){
    return start('圆柱侧面点的水平投影在圆周上',panel(9,12,163,190,'主视 · 找高度')+rect(29,51,122,99,{fill:'#ebf3fc'})+
      line(90,44,90,160,guides)+line(29,98,151,98,guides)+marker([113,98],'a′',6,-8)+
      label(31,185,'同高点投在同一水平处',{size:11})+
      panel(184,12,167,190,'俯视 · 区分前后')+ellipse(266,110,53,53,{fill:'#f0f6fd'})+
      line(287,52,287,167,guides)+marker([287,61.34],'a₁',7,-5)+marker([287,158.66],'a₂',7,14,purple)+
      label(195,185,'两个候选都在圆周上',{size:11}));
  }
  if(kind==='sphere'){
    return start('球的纬圆半径由球心到切面的距离确定',panel(9,12,163,190,'过球心的辅助图')+
      ellipse(89,110,58,58,{fill:'#edf5fd'})+line(39,80,139,80,section)+line(89,80,89,110,guides)+line(89,110,138.64,80,{color:blue,width:1.8})+
      marker([89,110],'球心',-23,17,blue)+label(96,103,'d',{color:blue,bold:true})+label(113,107,'R',{color:blue,bold:true})+label(67,72,'r',{color:orange,bold:true})+
      panel(184,12,167,190,'观察辅助圆的实形')+ellipse(267,110,58,58,{color:seam,dash:'5 4'})+
      ellipse(267,110,49.64,49.64,{color:orange,fill:'#f9e8df'})+line(267,110,316.64,110,section)+label(293,102,'r',{color:orange,bold:true})+
      label(202,191,'外虚圆表示球的最大圆',{size:11}));
  }
  return start('同高圆定位圆锥侧面点',panel(9,12,163,190,'主视 · 取同高截线')+path([[90,43],[27,162],[153,162]],{close:true,fill:'#ebf3fc'})+
    line(90,43,90,164,guides)+line(58.24,103,121.76,103,section)+marker([104,103],'a′',8,-8)+
    label(30,184,'较高处的纬圆较小',{size:11})+
    panel(184,12,167,190,'俯视 · 找辅助纬圆')+ellipse(267,110,58,58,{color:seam,dash:'5 4'})+
    ellipse(267,110,29.24,29.24,{color:orange,width:2.3})+line(280,57,280,159,guides)+
    marker([280,136.19],'a',8,12)+label(201,187,'橙圆对应 a′ 的高度',{size:11}));
}

function torusPoint() {
  const centerZ = 110;
  const majorRadius = 40;
  const tubeRadius = 18;
  const height = 9;
  const frontCenter = 90;
  const topCenter = 266;
  const pointX = 15;
  const radialHalfWidth = Math.sqrt(tubeRadius ** 2 - height ** 2);
  const inner = majorRadius - radialHalfWidth;
  const outer = majorRadius + radialHalfWidth;
  const sliceY = centerZ - height;
  const matter = '#eaf2fc';
  const outline = [
    ...loop(24, angle => [frontCenter + majorRadius + tubeRadius * Math.cos(angle), centerZ + tubeRadius * Math.sin(angle)], -Math.PI / 2, Math.PI / 2),
    ...loop(24, angle => [frontCenter - majorRadius + tubeRadius * Math.cos(angle), centerZ + tubeRadius * Math.sin(angle)], Math.PI / 2, 3 * Math.PI / 2),
  ];
  const meridians = [-majorRadius, majorRadius].map(offset =>
    ellipse(frontCenter + offset, centerZ, tubeRadius, tubeRadius, {color:seam, dash:'3 3', width:1.3})
  ).join('');
  const topX = topCenter + pointX;
  const candidates = [
    {radius:outer, side:-1, color:orange},
    {radius:inner, side:-1, color:purple},
    {radius:inner, side:1, color:purple},
    {radius:outer, side:1, color:orange, selected:true},
  ].map(({radius, side, color, selected}) => {
    const y = centerZ + side * Math.sqrt(radius ** 2 - pointX ** 2);
    return selected ? marker([topX, y], 'e', 7, 6, color)
      : ellipse(topX, y, 3.15, 3.15, {color, fill:'#fff', width:1.7});
  }).join('');
  return start('圆环所在同一水平层有内外两条纬圆，主视投影对应俯视的多个候选点',
    panel(9,12,163,190,'主视辅助图 · 读半径')+
    path(outline,{close:true,fill:matter})+meridians+
    line(frontCenter,60,frontCenter,149,guides)+line(26,sliceY,151,sliceY,guides)+
    dot(frontCenter+inner,sliceY,purple)+dot(frontCenter+outer,sliceY,orange)+
    marker([frontCenter+pointX,sliceY],'e′',-7,-10,blue)+
    label(23,154,'紫点标出内圈半径',{color:purple,size:11})+
    label(23,173,'橙点标出外圈半径',{color:orange,size:11})+
    label(23,189,'均从竖直回转轴量起',{size:11})+
    panel(184,12,167,190,'俯视 · 找环面上的点')+
    ellipse(topCenter,centerZ,majorRadius+tubeRadius,majorRadius+tubeRadius,{fill:matter})+
    ellipse(topCenter,centerZ,majorRadius-tubeRadius,majorRadius-tubeRadius,{fill:'#fff'})+
    ellipse(topCenter,centerZ,outer,outer,{color:orange,width:2})+
    ellipse(topCenter,centerZ,inner,inner,{color:purple,width:1.8,dash:'4 3'})+
    line(topX,48,topX,174,guides)+candidates+
    label(200,187,'示意选中靠前的外圈点',{size:11}));
}

function planeOnPrism(projected) {
  const p=iso(112,155,.95), bottom=[[-33,-33,0],[33,-33,0],[33,33,0],[-33,33,0]];
  const cut=bottom.map(([x,y])=>[x,y,57+.36*x]);
  const coords=cut.map(p);
  const front=path([[31,155],[31,59],[137,91],[137,155]],{close:true,fill:'#e3effa'})+line(31,59,137,91,section)+
    marker([31,59],'2′·3′',7,-5)+marker([137,91],'1′·4′',-47,-7);
  const plan=rect(220,62,95,95,{fill:'#f9e8df',color:orange,width:2})+
    [[[315,62],'1'],[[220,62],'2'],[[220,157],'3'],[[315,157],'4']].map(([point,name])=>marker(point,name,point[0]<250?7:-15,point[1]<100?-7:15)).join('');
  return projected?start('同一截交线在主视积聚、在俯视展开',panel(9,12,165,190,'主视 · 切面成斜线')+front+
    label(23,184,'按同一条棱找交点',{size:11})+panel(186,12,165,190,'俯视 · 依次接 1–4')+plan+
    label(201,184,'边界沿同一截面闭合',{size:11}))
    :start('斜切棱柱得到由棱交点组成的边界',panel(9,12,190,190,'切过四条竖棱')+
      faces(p,[[bottom[1],bottom[2],cut[2],cut[1]],[bottom[2],bottom[3],cut[3],cut[2]],cut],['#d9e8f7','#bbd3ee','#f6d5c2'])+
      path(coords,{close:true,...section})+coords.map((point,i)=>marker(point,String(i+1),i===1?-14:6,i===2?13:-6)).join('')+
      panel(211,12,140,190,'顺着被截面走')+label(224,75,'1 → 2 → 3',{color:orange,bold:true})+
      label(224,104,'3 → 4 → 1',{color:orange,bold:true})+label(224,142,'每一段都在',{size:12})+
      label(224,160,'同一个侧面上',{size:12}));
}

function tiltCylinder(touchCap) {
  const capX=29+(150-29)*.7;
  const front=touchCap?path([[29,105],[capX,64]],section)+line(capX,64,150,46.43,guides):path([[29,141],[150,72]],section);
  let cut;
  if(touchCap){
    const t=Math.acos(.4), outline=loop(62,a=>[267+65*Math.cos(a),109+46*Math.sin(a)],t,2*Math.PI-t);
    cut=path(outline,{close:true,fill:'#fae7de',color:orange,width:2.4})+line(...outline[0],...outline.at(-1),{color:blue,width:2.8})+
      marker(outline[0],'B',6,12,blue)+marker(outline.at(-1),'A',6,-4,blue)+label(201,186,'蓝色直边来自端面',{size:12});
  }else{
    cut=ellipse(267,109,65,48,{fill:'#fae7de',color:orange,width:2.5})+line(202,109,332,109,guides)+line(267,60,267,158,guides)+
      marker([202,109],'A',-2,18)+marker([332,109],'B',-6,18)+label(201,186,'所有点均来自圆柱侧面',{size:12});
  }
  return start(touchCap?'切面与端面相交，椭圆弧被直边截断':'斜截圆柱的实形是完整椭圆',
    panel(9,12,164,190,'主视 · 切面积聚')+rect(29,64,121,97,{fill:'#eaf2fc'})+line(89.5,56,89.5,171,guides)+front+
    (touchCap?marker([capX,64],'端面',-30,-8,blue):marker([29,141],'A′',7,15)+marker([150,72],'B′',-23,-6))+
    label(21,186,touchCap?'切面已越过端面':'两端之间完整通过',{size:12})+
    panel(185,12,166,190,'沿切面观察实形')+cut);
}

function coneAngles() {
  const cone=(cx)=>path([[cx,55],[cx-60,164],[cx+60,164]],{close:true,fill:'#eaf2fc'})+line(cx,52,cx,172,guides);
  return start('圆锥截线随切面方向改变',panel(9,12,164,190,'切面垂直于轴线')+cone(91)+line(56,120,126,120,section)+
    label(27,186,'切面内为圆',{size:12})+
    panel(185,12,166,190,'切面平行于母线')+cone(268)+line(273,164,317,84,section)+
    label(194,181,'有限锥面上为抛物线弧',{size:12}));
}

function sphereSection() {
  const cx=91, cy=112, r=60, d=32, half=Math.sqrt(r*r-d*d);
  return start('球面截圆的圆心与半径',panel(9,12,164,190,'球心与切面的位置')+ellipse(cx,cy,r,r,{fill:'#eaf2fc'})+
    line(cx-half,cy-d,cx+half,cy-d,section)+line(cx,cy,cx,cy-d,guides)+line(cx,cy,cx+half,cy-d,{color:blue,width:1.6})+
    marker([cx,cy],'O',8,15,blue)+marker([cx,cy-d],'C',-3,-9)+label(32,187,'O 到切面的垂足为 C',{size:11})+
    panel(185,12,166,190,'在切面内看见圆')+ellipse(266,113,half,half,{fill:'#fae7de',color:orange,width:2.3})+
    marker([266,113],'C',7,16)+line(266,113,266+half,113,section)+label(277,105,'截圆半径',{size:11,color:orange})+
    label(205,188,'切面越远，截圆越小',{size:12}));
}

function slotCylinder(mode) {
  const r=43, a=18, b=Math.sqrt(r*r-a*a);
  const xL=252, xR=338, xMid=(xL+xR)/2, yT=64, floor=100, yB=163;
  const endL=xMid-b,endR=xMid+b;
  const left=path([[xL,yB],[xL,floor],[endL,floor],[endL,yT],[endR,yT],[endR,floor],[xR,floor],[xR,yB]],
    {close:true,fill:'#e6eff9'})+line(endL,floor,endR,floor,hidden)+line(xMid,yT-8,xMid,yB+7,guides);
  const front=path([[52,122],[52,55],[77,55],[77,82],[113,82],[113,55],[138,55],[138,122]],{close:true,fill:'#e6eff9'})+
    path([[77,55],[77,82],[113,82],[113,55]],section)+line(95,50,95,124,guides);
  const top=(x,y,s=1)=>ellipse(x,y,r*s,r*s,{fill:'#e7f1fb'})+[-a,a].map((dx,index)=>
    line(x+dx*s,y-b*s,x+dx*s,y+b*s,section)+marker([x+dx*s,y+b*s],index?'Ⅳ':'Ⅱ',dx>0?8:-19,13)).join('');
  if(mode===0) return start('圆柱方槽的前两幅图确立槽位置',panel(9,12,163,190,'主视 · 槽口与槽深')+
    front+label(25,157,'槽底高度由主视取得',{size:12})+label(25,179,'左右槽壁保持平行',{size:12})+
    panel(184,12,167,190,'俯视 · 宽度转移')+top(267,115)+
    label(196,191,'槽壁与圆周交点定宽',{size:11}));
  if(mode===1) return start('从方槽主俯视转移宽度和槽底高度',panel(9,12,221,190,'把高度和宽度交给左视')+
    `<g transform="translate(0 6) scale(.78)">${front}</g>`+
    top(184,81,.71)+
    label(47,130,'主视',{color:blue,bold:true})+label(172,130,'俯视',{color:orange,bold:true})+
    line(22,159,124,159,guides)+arrow([124,159],[217,159],blue)+label(28,180,'槽底高度和交点宽度',{size:12})+
    panel(239,12,112,190,'左视 · 判虚实')+left+label(251,188,'槽底被挡段',{size:11,color:purple,bold:true}));
  return start('槽底中段被近侧圆柱壁挡住',panel(9,12,163,190,'俯视 · 从 +X 观察')+
    top(97,118)+arrow([26,99],[58,99],blue)+label(24,184,'近侧圆柱壁挡住中段',{size:11})+
    panel(184,12,167,190,'左视 · 分开虚线和实线')+
    `<g transform="translate(-30 0)">${left}</g>`+
    label(199,186,'紫色虚线表示遮挡',{size:12,color:purple,bold:true}));
}

function shiftedCylinders(offset) {
  const large=53, small=27, delta=offset?20:0;
  const center=[91,115], vx=267, vy=169;
  const curve=(sign)=>loop(64,t=>{
    const x=small*Math.cos(t),y=delta+sign*small*Math.sin(t);
    return [vx+x*2.15,vy-Math.sqrt(large*large-y*y)*1.9];
  },0,Math.PI);
  const near=curve(1), far=curve(-1);
  return start(offset?'前移导致两侧的相贯线投影分开':'正交时前后两侧相贯线投影重合',
    panel(9,12,164,190,'俯视 · 小圆柱位置')+
    rect(25,54,132,116,{fill:'#e9f2fb'})+line(25,112,157,112,guides)+
    ellipse(center[0],center[1]+delta,small,small,{fill:'#fae7de',color:orange,width:2})+
    (offset?ellipse(center[0],center[1],small,small,{color:seam,dash:'4 4'})+arrow([91,115],[91,136],blue):'')+
    label(21,189,offset?'小圆柱只沿前后方向移动':'两轴在同一空间点相交',{size:11})+
    panel(185,12,166,190,'主视 · 上方一支')+
    line(202,68.3,332,68.3,guides)+path(far,offset?{color:purple,dash:'5 4',width:2.4}:section)+
    path(near,section)+near.filter((_,i)=>i===0||i===32||i===64).map(([x,y])=>dot(x,y)).join('')+
    label(201,138,offset?'橙色：前侧共有点':'两侧同高，同一投影',{size:11,color:orange,bold:true})+
    label(201,160,offset?'紫色：后侧共有点':'换到俯视可分开两侧',{size:11,color:offset?purple:ink}));
}

function helperPlane(upper) {
  const height=upper?.60:.35;
  const coneRadius=50*(1-height);
  const cylinderY=Math.sqrt(30**2-((height-.45)*75)**2);
  const dx=coneRadius>=cylinderY?Math.sqrt(coneRadius**2-cylinderY**2):null;
  const cy=108, cx=268, level=165-107*height;
  let common='';
  if (dx!==null) {
    common=[-1,1].flatMap(side=>[-1,1].map(sign=>[cx+sign*dx,cy+side*cylinderY])).map(([x,y])=>dot(x,y)).join('');
  }
  return start(upper?'辅助层移高后两条实际截线无交点':'同层的圆与两条直线求共有点',
    panel(9,12,164,190,'主视 · 确定同一层')+
    path([[90,58],[32,165],[148,165]],{close:true,fill:'#e3eefb'})+
    rect(20,72,141,85,{color:seam,width:1.2,dash:'4 4'})+line(20,level,161,level,section)+
    label(25,level-7,'辅助平面',{color:orange,bold:true,size:11})+
    label(20,185,upper?'切面向上移，锥的纬圆变小':'这一层同时切到圆锥和圆柱',{size:11})+
    panel(185,12,166,190,'俯视 · 叠合同层截线')+
    ellipse(cx,cy,coneRadius,coneRadius,{color:blue,width:2,fill:'#e3eefb'})+
    [-1,1].map(sign=>line(204,cy+sign*cylinderY,332,cy+sign*cylinderY,{color:purple,width:2})).join('')+common+
    label(201,185,upper?'这一层无共有点':'橙点同时在圆和直线上',{size:11,color:orange,bold:true}));
}

function parallelCylinders(tangent) {
  const r=28, d=tangent?56:38, x=90, y=112;
  const cap=tangent?0:Math.sqrt(r*r-(d/2)**2);
  const leftPoints=tangent?[[x,y]]:[[x,y-cap],[x,y+cap]];
  let wires='';
  for(const [,h] of leftPoints) wires+=line(201,h,327,h,section)+dot(201,h)+dot(327,h);
  return start(tangent?'截圆相切时得到一条轴向接触线':'两个截圆交点沿平行轴向形成两条直线',
    panel(9,12,163,190,'垂直轴向的共同截面')+
    ellipse(x-d/2,y,r,r,{fill:'#e3eefb',color:blue,width:2})+
    ellipse(x+d/2,y,r,r,{color:purple,width:2})+leftPoints.map(([u,v],i)=>marker([u,v],tangent?'P':i?'Q':'P',6,i?15:-7)).join('')+
    label(23,185,tangent?'两个圆只有一个共同点':'两个圆有两个共同点',{size:11})+
    panel(184,12,167,190,'让截面沿轴向移动')+
    rect(201,69,126,86,{color:seam,width:1.2,dash:'4 4'})+arrow([207,61],[325,61],blue)+wires+
    label(199,185,tangent?'一个点形成一条接触线':'两个点各形成一条线段',{size:11}));
}

export const finalsSolidVisuals = {
  'identify-solids': {
    intro:'先看俯视中的实形底面，再查主视和左视里的侧棱是平行还是汇聚。两幅图使用同一个底面方向，便于看清顶面的变化。',
    frames:[
      {title:'棱柱：上下底平行',caption:'看右侧的三幅图。俯视给出底面实形，竖直棱在俯视里积聚到顶点。主视和左视读到相同的高度。',svg:solidComparison(false)},
      {title:'棱锥：侧棱汇聚到顶点',caption:'保持底面方向，观察上部改成锥顶后的变化。俯视图中，侧棱从底面顶点连到锥顶投影。',svg:solidComparison(true)},
    ],
    tips:[
      {title:'沿同一顶点对照',text:'先认俯视底面的一个角，再找主视、左视中对应的位置。对正的是同一顶点所在的坐标。'},
      {title:'区分重合的棱',text:'主视中投影重合时，俯视可以显示两条棱的前后位置。描图时保留能从该方向看到的线。'},
    ],
    takeaway:'认底面，再看侧棱。按对应位置补每条真实存在的棱。',
  },
  'points-on-faces': {
    intro:'先确定 M 属于哪个侧面，再在该面内作一个能投影的辅助线。用同一条线把给定位置带到其他视图。',
    frames:[
      {title:'在侧面内选 S、M、T',caption:'左图放大同一个侧面。令 S 为锥顶，T 为同一底边上的点，连接 S 和 T 经过 M。右图先标出题给的 m′。',svg:surfacePoint(false)},
      {title:'把 M 落在同名辅助线上',caption:'得到 s′、t′ 后，可核对 m′ 落在 s′t′ 上。求另两幅时都使用这条空间直线，蓝色投影联系线用来传递坐标。',svg:surfacePoint(true)},
    ],
    tips:[
      {title:'一个投影点可能看见多个表面',text:'从这一面沿视线找可能所在的近侧与远侧面，再用题给的可见性或另一幅图排除不符合的面。'},
      {title:'先投端点',text:'先定位 S、T 在各幅图的投影，之后才沿同名辅助线定位 M。确定每幅图的可见性要重新看它的观察方向。'},
    ],
    takeaway:'点属于面，辅助线也属于这个面。完成另两幅后，再回投题给的一幅。',
  },
  'curved-surfaces': {
    intro:'取点前先看这层与曲面交出的形状。正常横切直立圆柱、圆锥或球面时，会得到一条纬圆。切入圆环管身内部时，同一高度会有内外两条纬圆。',
    frames:[
      {title:'圆柱：看俯视圆周',caption:'从主视读取高度。对应的俯视联系线可以与圆周交于两点，分别代表不同的前后位置。',svg:curvedPoint('cylinder')},
      {title:'圆锥：取同高纬圆',caption:'过 a′ 取一层，从主视轮廓读取当层的半径。俯视的橙圆是这一层的辅助纬圆。',svg:curvedPoint('cone')},
      {title:'球：先求辅助圆半径',caption:'左图经过球心，R 是球半径，d 是球心到辅助平面的距离，r 是该层圆的半径。右图比较辅助圆和球的最大圆。',svg:curvedPoint('sphere')},
      {title:'圆环：同一层读出内外两圈',caption:'过 e′ 画同高线，在辅助母圆上读紫、橙两个交点。把到回转轴的距离画成俯视两条纬圆，再用 e′ 的投影联系线得到四个候选。示意条件给出 E 在外圈靠前的一侧，于是选中实心点 e。',svg:torusPoint()},
    ],
    tips:[
      {title:'在圆周上的两个候选都要检查',text:'将前后两个候选都临时标在俯视图，拿题图可见性、表面位置或其他坐标逐个比对。'},
      {title:'层越靠近顶点，圆锥纬圆越小',text:'主视对应高度从同一锥顶量取。对圆环，还要看该层可能有内外两个圆。'},
    ],
    takeaway:'先选一层，再在该层找点。用别的视图检查分支与遮挡。',
  },
  'polyhedron-section': {
    intro:'截交线上的顶点从切平面与棱的交点来。沿着被截的侧面走一圈，可以避免在投影图里把不相邻的顶点错连。',
    frames:[
      {title:'顺着截面边界编号',caption:'橙色边界是斜切后保留下来的截交线。沿这些点走一圈，1→2→3→4→1，每一段都属于同一个原侧面。',svg:planeOnPrism(false)},
      {title:'同一条截线，积聚与展开',caption:'左图的 2′ 和 3′ 重合，1′ 和 4′ 也重合。右图可把四个点分开，再把对应交点送到需要补的视图。',svg:planeOnPrism(true)},
    ],
    tips:[
      {title:'总是先标棱，再标交点',text:'在主视重合的一组交点，可以去俯视找它们分别落在哪一条棱上。'},
      {title:'确认切面保留哪一侧',text:'逐条检查原棱还剩多长。用保留下来的原棱和新出现的截线一起围成轮廓。'},
    ],
    takeaway:'沿棱求点，按面连线。每个视图核对一次保留范围。',
  },
  'cylinder-section': {
    intro:'主视里的一条斜线能够代表空间中的一圈截交线。要看真实形状，换到切面的垂直观察方向，再判断切面是否越过圆柱端面。',
    frames:[
      {title:'斜切完整圆柱侧面',caption:'切面两端都落在圆柱的端面之间。右侧为切面内的完整椭圆，A、B 可用左图中的转向轮廓定位。',svg:tiltCylinder(false)},
      {title:'移高切面直到截入端面',caption:'沿蓝色虚线延伸时已经越过实体。右图的蓝色直边来自切面与端面，剩余橙色曲边来自圆柱侧面。',svg:tiltCylinder(true)},
    ],
    tips:[
      {title:'用俯视圆周上的点找母线',text:'沿圆周圈一个位置，到主视找到对应的竖直母线，用它和切线的交点获取高度。'},
      {title:'曲边和直边在接点处对上',text:'把圆柱端面与斜截面的交点送到截面实形，确认它们同时是椭圆弧和端面直边的端点。'},
    ],
    takeaway:'先判断切面方向，再检查端面。用母线、端面交点逐段确定轮廓。',
  },
  'cone-sphere-section': {
    intro:'圆锥截线会随切面方向变化。球面被平面正常截切时，截面内的形状始终为圆，切面距离球心决定半径。',
    frames:[
      {title:'在同一个圆锥上改变切面方向',caption:'左图切面垂直于轴线，切面内为圆。右图切面平行于一条母线，有限锥体侧面得到抛物线的一段，还可以与底面出现交会。',svg:coneAngles()},
      {title:'在球上用球心到切面的距离找截圆',caption:'O 是球心，C 是垂足。转到正对切面的方向看到截圆实形。切面越远离球心，截圆半径越小。',svg:sphereSection()},
    ],
    tips:[
      {title:'圆锥要区分角度和位置',text:'先照轴线、母线比较方向，再看切面过不过顶点、是否遇到底面。有限范围决定实际画到哪里。'},
      {title:'球要先找截圆圆心',text:'从球心向切面作垂线，截圆圆心在垂足。用球半径、垂距和截圆半径组成直角三角形检查。'},
    ],
    takeaway:'圆锥先比方向，球先找垂足。两者都要回到有限实体核对边界。',
  },
  'slots-and-multiple-cuts': {
    intro:'以图 28 同类的顶部贯穿方槽为示意。主视给出槽底高度，俯视的槽壁与圆周交点给出宽度位置。把这两组证据放进左视，再判前面有没有圆柱壁挡住。',
    frames:[
      {title:'读已知图里的槽深和槽壁位置',caption:'在主视找橙色槽底，在俯视找槽壁的两条弦。弦与圆周的交点给出槽壁旁边圆柱体还能保留到哪里。',svg:slotCylinder(0)},
      {title:'把高度与宽度同时带到左视',caption:'左视图上缘向内收窄，下部仍保留圆柱原宽。先画出原轮廓，再用俯视的弦端点确定两边台肩，用主视定槽底高度。',svg:slotCylinder(1)},
      {title:'沿左视方向查槽底为什么是虚线',caption:'看俯视图里的蓝色观察箭头。经过槽的中部时，近侧圆柱壁在槽底边之前。右图用紫色虚线表示被挡的投影段。两端无同样的遮挡，边界可见。',svg:slotCylinder(2)},
    ],
    tips:[
      {title:'区分边界来自哪个表面',text:'槽壁与圆柱侧面相交，槽底与槽壁相交，圆柱自身还有转向轮廓。求点时在旁边标注来源，连线时核对两端来源一致。'},
      {title:'逐条查出保留范围',text:'槽向更深的位置移动时，观察同一条轮廓在哪些地方被截断。把多个切面分别求线，再保留真正围住实体的部分。'},
    ],
    takeaway:'先定槽底的高，再转槽壁的宽，最后沿视线分开实线和虚线。',
  },
  'crossed-cylinders': {
    intro:'对照例 3-15、例 3-16。这里固定两根圆柱的半径和轴向，只把小圆柱沿前后方向挪动。右图计算同一上方分支的前后两侧点，颜色用于追踪来源。',
    frames:[
      {title:'两轴相交：两个空间点能重投在一起',caption:'沿主视方向，前后对称点有相同的长与高，主视图的两条轨迹因此重合。左侧俯视图仍能分清小圆柱前后两侧。',svg:shiftedCylinders(false)},
      {title:'小圆柱前移：重新找两表面的共有点',caption:'虚圆是小圆柱的旧位置。当前圆各处到大圆柱轴线的前后距离改变，右侧得到不同高度的两条轨迹。把轨迹与保留的实体叠合，再判断图面该画实段或虚段。',svg:shiftedCylinders(true)},
    ],
    tips:[
      {title:'从同一个俯视点出发',text:'在小圆柱的圆周上选一点，找这一前后位置对应的大圆柱表面高度。改变前移量后，用新的前后位置重新求高度。'},
      {title:'先锁定特殊点，再补曲线中段',text:'先对照课件里的Ⅰ–Ⅳ，再查一般点Ⅴ、Ⅵ。各幅图都沿同一个空间分支连，随后逐段判定可见性。'},
    ],
    takeaway:'相贯点属于两根圆柱。移动一个圆柱，就重新求一组共有点。',
  },
  'common-section-method': {
    intro:'把辅助平面想象成一张同时穿过两个曲面的薄片。只在这张薄片上找交点，就可以把三维寻找压缩到一幅平面小图里。',
    frames:[
      {title:'同一辅助层上，圆与直线相交',caption:'左图橙线给出当前层。右图蓝圆来自圆锥，紫色平行线来自横向圆柱侧面。橙点同时落在两者上，才进入相贯线草图。',svg:helperPlane(false)},
      {title:'移动辅助层，检查还有没有共同点',caption:'换到更高的一层，圆锥纬圆缩小，圆柱截线位置也改变。这里两种截线已不相交，这一层就没有新的相贯点。',svg:helperPlane(true)},
    ],
    tips:[
      {title:'同层是第一条检查',text:'给辅助平面先标高度。分别从两个立体取得这一层截线，重叠检查时保持同一比例和坐标基准。'},
      {title:'找从有点到无点的交界',text:'把切平面移到有交点和没有交点之间，观察切触或分支端点出现的位置，再结合真实端面范围确认。'},
    ],
    takeaway:'一层只做一次共同坐标核对。两条截线真正相交的地方，才是该层的相贯点。',
  },
  'special-intersections': {
    intro:'先把空间特殊关系转成好读的截面。平行轴圆柱在垂直轴线的面上都是圆，同一个截面上的共同点数量决定接触或相交分支的数量。',
    frames:[
      {title:'平行轴圆柱，截圆相交于两点',caption:'左图的 P、Q 随共同截面沿轴线移动。只要两有限侧面同时存在，P 与 Q 的横向位置固定，分别形成右侧两条直线段。',svg:parallelCylinders(false)},
      {title:'移开圆柱直到截圆相切',caption:'截面里两个交点合到 P。右图对应一条轴向接触线。继续移开后，截圆不交，两个侧面的共同线随之消失。',svg:parallelCylinders(true)},
    ],
    tips:[
      {title:'同轴先查母线剖面',text:'两个同轴回转体的母线在离轴位置有孤立交点时，绕共同轴线得到圆。母线有重合区间时，要考虑相应的共同表面。'},
      {title:'简化画法需要保持连接关系',text:'题意允许简化时，先指出真实分支怎么走，再检查近似线保留哪些接合位置和线型。'},
    ],
    takeaway:'先找共同点的数量与位置，再追踪它们在空间里扫出的线。',
  },
};
