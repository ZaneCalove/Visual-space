const ink='#24344e', muted='#52647a', faint='#93a5b9';
const blue='#2357a5', orange='#985025', green='#1e6b59', red='#a6323b';
const pale='#e9f2ff', warm='#fff1e7', soft='#edf7f3';
const escape=text=>String(text).replace(/[&<>"']/g,character=>(
  {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const t=(x,y,value,color=ink,anchor='start',size=15)=>
  `<text x="${x}" y="${y}" fill="${color}" text-anchor="${anchor}" font-size="${size}">${escape(value)}</text>`;
const l=(x1,y1,x2,y2,color=ink,width=1.8,dash='')=>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}"${dash?` stroke-dasharray="${dash}"`:''}/>`;
const r=(x,y,w,h,fill='none',color=ink,width=1.6,round=0)=>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${round}" fill="${fill}" stroke="${color}" stroke-width="${width}"/>`;
const c=(x,y,radius,color=blue,fill='none',width=1.7)=>
  `<circle cx="${x}" cy="${y}" r="${radius}" stroke="${color}" fill="${fill}" stroke-width="${width}"/>`;
const path=(d,color=ink,width=1.8,fill='none',dash='')=>
  `<path d="${d}" stroke="${color}" stroke-width="${width}" fill="${fill}" stroke-linejoin="round" stroke-linecap="round"${dash?` stroke-dasharray="${dash}"`:''}/>`;
const markA=(x,y)=>c(x,y,5,blue,blue);
const markB=(x,y)=>path(`M${x},${y-6} l6,6 -6,6 -6,-6 Z`,orange,1.4,orange);
const cross=(x,y,range=8)=>l(x-range,y,x+range,y,muted,1,'5 2')+l(x,y-range,x,y+range,muted,1,'5 2');
const arrow=(x1,y1,x2,y2,color=ink,width=1.8)=>{
  const direction=Math.atan2(y2-y1,x2-x1);
  const [u,v]=[Math.cos(direction),Math.sin(direction)];
  return l(x1,y1,x2,y2,color,width)+path(
    `M${x2-8*u-4*v},${y2-8*v+4*u} L${x2},${y2} L${x2-8*u+4*v},${y2-8*v-4*u}`,color,width);
};
const hdim=(x1,x2,base,where,label,color=blue)=>
  l(x1,base,x1,where+5,color,1)+l(x2,base,x2,where+5,color,1)+
  arrow((x1+x2)/2,where,x1,where,color,1.2)+arrow((x1+x2)/2,where,x2,where,color,1.2)+
  t((x1+x2)/2,where-7,label,color,'middle',14);
const guide=(x1,y1,x2,y2)=>l(x1,y1,x2,y2,faint,1.25,'5 4');
const heading=label=>t(180,25,label,ink,'middle',17);
const frame=(title,caption,body)=>({
  title,caption,svg:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 240" role="img" aria-label="${escape(title+'。'+caption)}">
    <title>${escape(title)}</title><g font-family="system-ui, Microsoft YaHei, sans-serif">${body}</g></svg>`,
});

function frontSightline(first,second){
  const same=first===second;
  const eye=path('M20 93 Q31 80 45 93 Q31 106 20 93 Z',ink,1.7)+c(32,93,4,ink,ink);
  const point=(name,x)=>name==='A'?markA(x,93):markB(x,93);
  return heading('沿同一条视线从前向后看')+
    t(32,69,'观察者',muted,'middle',14)+eye+
    arrow(51,93,294,93,muted,1.3)+
    l(294,61,294,129,faint,1.8)+t(294,53,'正立面 V',muted,'middle',14)+
    (same?
      markB(157,93)+c(157,93,10,blue,'none',2)+t(157,123,'A、B 在同一位置',ink,'middle',14):
      point(first,103)+t(103,123,`${first} 在前`,first==='A'?blue:orange,'middle',14)+
      point(second,202)+t(202,123,`${second} 在后`,second==='A'?blue:orange,'middle',14))+
    r(66,150,228,66,pale,'#c5d5ea',1,9)+
    (same?markB(119,182)+c(119,182,9,blue,'none',2):
      (first==='A'?markA(119,182):markB(119,182))+c(119,182,10,muted,'none',1))+
    t(139,188,same?'a′、b′ 完全重合':'a′、b′ 落在同一点',ink,'start',15);
}

function separateViews(){
  return heading('换个方向，把两个点分开')+
    r(15,45,156,172,pale,'#c5d5ea',1,9)+r(189,45,156,172,soft,'#c8ded6',1,9)+
    t(93,72,'俯视 · H 面',ink,'middle')+t(267,72,'左视 · W 面',ink,'middle')+
    arrow(43,103,43,184,muted,1.3)+t(39,201,'前',muted,'middle',14)+
    guide(96,100,96,182)+markA(96,110)+t(110,115,'a',blue)+markB(96,169)+t(110,174,'b',orange)+
    guide(216,124,319,124)+markA(227,124)+t(227,110,'a″',blue,'middle')+
    markB(286,124)+t(286,110,'b″',orange,'middle')+
    arrow(217,171,319,171,muted,1.3)+t(318,195,'前',muted,'middle',14);
}

function paperExample(scale){
  const width=81*scale,height=width/2;
  const [left,right]=[180-width/2,180+width/2];
  return heading('图形改变，尺寸数字保持')+
    r(22,41,316,178,'#f8fbff','#b9c9db',1,7)+r(43,53,283,154,'white',ink,1.7)+
    r(243,185,83,22,soft,green,1)+t(284,201,scale===.5?'比例 1∶2':'比例 2∶1',green,'middle',13)+
    r(left,105-height/2,width,height,pale,blue,1.5)+hdim(left,right,105+height/2,168,'60')+
    t(51,74,'图框',muted,'start',13)+arrow(62,56,46,54,muted,1)+
    t(54,198,'纸的外缘',muted,'start',13)+arrow(48,194,23,194,muted,1);
}

function holeView(top){
  const [x,y]=[180,115];
  const outlines=top?
    c(x,y,30,ink,'white',3)+l(x-45,y,x+45,y,blue,1.15,'10 3 2 3'):
    l(x-30,67,x-30,159,orange,1.7,'7 5')+l(x+30,67,x+30,159,orange,1.7,'7 5');
  return heading(top?'从上方看通孔':'从前方看通孔')+
    r(71,66,218,94,pale,ink,2.7)+outlines+
    l(x,56,x,172,blue,1.15,'10 3 2 3')+
    t(180,200,top?'圆边可见 · 粗实线':'孔壁被挡 · 细虚线',top?ink:orange,'middle')+
    t(180,223,'孔轴 · 细点画线',blue,'middle',14);
}

function dimensionsGraphic(detail){
  const outline=path('M66 62 H262 Q284 62 284 84 V129 L270 143 H66 Z',ink,2.35,pale);
  if(!detail) return heading('把尺寸与轮廓分开')+outline+c(162,103,17,ink,'white',2.2)+
    hdim(66,284,143,185,'实物长 48')+
    t(66,208,'尺寸界线',blue,'middle',14)+t(237,208,'尺寸线与箭头',blue,'middle',14);
  return heading('看箭头指向谁')+outline+c(162,103,17,ink,'white',2.2)+
    arrow(112,118,145,104,blue,1.4)+t(67,124,'Ø10',blue)+
    arrow(246,42,270,66,green,1.4)+t(213,52,'R5',green)+
    arrow(264,184,278,136,orange,1.4)+t(235,204,'2×45°',orange,'middle')+
    t(180,229,'孔口、圆角、斜面分别核对',muted,'middle',14);
}

function draftingStep(done){
  return heading(done?'核对后，加深成品轮廓':'先布图，再定位两孔心')+
    r(72,61,216,108,done?pale:'none',done?ink:faint,done?2.6:1)+
    l(56,115,303,115,blue,1.3,'10 3 2 3')+
    [126,234].map((x,index)=>cross(x,115,22)+
      (done?c(x,115,13.5,ink,'white',2)+cross(x,115,16):markA(x,115))+
      t(x,204,index===0?'孔心一':'孔心二',ink,'middle',14)).join('')+
    (done?t(180,223,'圆规按半径开度画两个圆',muted,'middle',14):
      t(180,220,'从同一短边沿中心线定位',muted,'middle',14));
}

function slopeOrTaper(taper){
  if(taper) return heading('锥度看直径差')+
    path('M83 59 L276 78 V142 L83 161 Z',blue,2.2,pale)+l(57,110,300,110,muted,1,'8 4')+
    t(60,65,'Ø32',ink,'end',14)+t(305,82,'Ø20',ink,'start',14)+
    hdim(83,276,163,200,'轴向 60 mm',green)+t(180,224,'(32 − 20) ÷ 60＝1∶5',green,'middle',15);
  return heading('斜度看一个方向的高差')+
    path('M83 144 L276 124.7 V144 Z',blue,2.2,pale)+
    l(276,124.7,304,124.7,orange,1)+l(276,144,304,144,orange,1)+
    l(297,124.7,297,144,orange,1.2)+t(314,138,'6',orange,'middle',14)+
    hdim(83,276,145,192,'基线 60 mm',blue)+t(180,224,'6 ÷ 60＝1∶10',green,'middle',15);
}

function fourCenterEllipse(drawArcs){
  const [x,y]=[180,125], major=82, minor=64;
  const [left,right,top,bottom]=[x-major,x+major,y-minor,y+minor];
  const difference=major-minor;
  const fraction=difference/Math.hypot(major,minor);
  const [fx,fy]=[x-major*fraction,top+minor*fraction];
  const axes=guide(69,y,291,y)+guide(x,40,x,203);
  const ends=t(left-10,y+6,'A',ink,'end')+t(right+10,y+6,'B')+
    t(x+12,top+5,'C')+t(x+12,bottom+6,'D');
  if(!drawArcs){
    return heading('用两次圆规移距找到辅助点 F')+axes+ends+
      l(left,y,x,y,blue,2)+l(x,top,x,y-major,orange,2.5)+l(left,y,x,top,muted,1.3)+
      path(`M${left} ${y} A${major} ${major} 0 0 1 ${x} ${y-major}`,blue,1.7,'none','5 4')+
      path(`M${x} ${y-major} A${difference} ${difference} 0 0 0 ${fx} ${fy}`,orange,1.8,'none','4 3')+
      c(left,y,3,blue,blue)+c(x,top,3,ink,ink)+c(x,y,3,ink,ink)+
      c(x,y-major,3,orange,orange)+c(fx,fy,3,orange,orange)+
      t(x+12,y-major+5,'E',orange)+t(fx-9,fy+15,'F',orange,'end')+t(x+9,y+16,'O')+
      t(180,226,'用 OA 找 E，再用 CE 截出 F',muted,'middle',14);
  }

  // The perpendicular bisector of AF meets the horizontal and vertical axes at centers 1 and 2.
  const [midX,midY]=[(left+fx)/2,(y+fy)/2];
  const leftCenter=midX+(y-midY)*minor/major;
  const lowerCenter=midY+(x-midX)*major/minor;
  const [smallRadius,largeRadius]=[leftCenter-left,lowerCenter-top];
  const centersDistance=Math.hypot(x-leftCenter,lowerCenter-y);
  const [touchX,touchY]=[
    leftCenter+(leftCenter-x)*smallRadius/centersDistance,
    y+(y-lowerCenter)*smallRadius/centersDistance,
  ];
  const joinPoints=[[touchX,touchY],[2*x-touchX,touchY],[2*x-touchX,2*y-touchY],[touchX,2*y-touchY]];
  const arcs=joinPoints.map(([fromX,fromY],index)=>{
    const [toX,toY]=joinPoints[(index+1)%joinPoints.length];
    const radius=index%2===0?largeRadius:smallRadius;
    return path(`M${fromX} ${fromY} A${radius} ${radius} 0 0 1 ${toX} ${toY}`,index%2===0?orange:blue,2.7);
  }).join('');
  return heading('四段弧在四个接点平顺相接')+axes+ends+
    guide(left,y,x,top)+l(touchX,touchY,x,lowerCenter,green,1.25,'5 4')+arcs+
    c(fx,fy,2.6,muted,'white',1.2)+t(fx-8,fy-5,'F',muted,'end',13)+c(midX,midY,2.2,green,green)+
    joinPoints.map(([px,py])=>c(px,py,3.3,green,'white',1.8)).join('')+
    c(leftCenter,y,3,blue,blue)+t(leftCenter,y+18,'1',blue,'middle',14)+
    c(x,lowerCenter,3,orange,orange)+t(x+12,lowerCenter+5,'2',orange,'start',14)+
    c(2*x-leftCenter,y,3,blue,blue)+t(2*x-leftCenter,y+18,'3',blue,'middle',14)+
    c(x,2*y-lowerCenter,3,orange,orange)+t(x+12,2*y-lowerCenter+5,'4',orange,'start',14)+
    t(touchX-8,touchY-8,'接点',green,'end',14)+
    t(180,226,'左右弧用圆心 1、3，上下弧用圆心 2、4',muted,'middle',14);
}

function lineFillet(showLimit){
  const curve='M90,122 A48,48 0 0 0 138,170';
  return heading(showLimit?'切点要落在实际边上':'先作圆心轨迹')+
    l(90,170,237,170,ink,2.5)+l(90,170,90,134,ink,2.5)+guide(90,134,90,68)+
    guide(138,177,138,83)+guide(82,122,241,122)+markA(138,122)+
    t(152,110,'圆心 C',blue)+t(237,190,'X 向边',muted,'end',14)+
    t(75,147,'Y 向边',muted,'end',14)+
    (showLimit?path(curve,orange,2,'none','6 4')+markB(90,122)+markA(138,170)+
      t(193,83,'延长线上得到的切点',orange,'middle',14)+
      arrow(136,89,92,119,orange,1.4)+t(180,218,'现有 Y 向边只到 6 mm',red,'middle',14):
      t(180,214,'平行偏移线都离原边 8 mm',blue,'middle',14));
}

function handleSequence(stage){
  const leftPath='M92 76 C40 77 38 161 92 164';
  const rightPath='M267 90 C321 88 321 159 268 157';
  const bridgeTop='M92 76 C150 77 175 112 228 110';
  const bridgeEnd='M228 110 C243 110 249 90 267 90';
  const bridgeBottom='M92 164 C152 163 190 134 224 136 C246 137 254 157 268 157';
  return heading('手柄轮廓的依赖顺序')+
    guide(38,120,323,120)+c(92,120,17,blue,'white',2)+c(267,120,19,blue,'white',2)+
    cross(92,120,22)+cross(267,120,25)+path(leftPath,blue,2.2)+path(rightPath,blue,2.2)+
    (stage>0?path(bridgeTop,green,2.7):'')+
    (stage>1?path(bridgeEnd,orange,2.7)+path(bridgeBottom,muted,1.6):'')+
    t(180,194,['蓝色 · 已定出的孔和端部','绿色 · R52 借一侧确定','橙色 · R30 同时接两侧'][stage],
      [blue,green,orange][stage],'middle',14)+t(180,219,'课件作图顺序示意',muted,'middle',13);
}

function inclinationExample(angle){
  const radians=angle*Math.PI/180;
  const end=[125+112*Math.cos(radians),161-112*Math.sin(radians)];
  const projectionY=180;
  return heading('同一线段转向三个角度')+
    l(55,projectionY,307,projectionY,muted,1.9)+t(303,204,'水平投影面',muted,'end',14)+
    guide(125,161,125,projectionY)+guide(end[0],end[1],end[0],projectionY)+
    l(125,161,end[0],end[1],blue,3)+markA(125,161)+markB(...end)+
    t(end[0]+14,end[1]+4,'B',orange)+t(111,151,'A',blue,'end')+
    (angle===90?markB(125,projectionY):l(125,projectionY,end[0],projectionY,orange,3.4))+
    t(272,64,`倾角 ${angle}°`,blue,'middle')+
    t(180,225,angle===90?'俯视积聚成一点':`俯视可量 ${angle===0?'30':'15'} mm`,orange,'middle',15);
}

function transferPoint(stage){
  const [ox,oy]=[195,122], [x,y,z]=[141,140,86], side=213;
  return heading('把主视和俯视连起来读')+
    l(28,oy,331,oy,muted,1.5)+l(ox,57,ox,207,muted,1.5)+
    t(35,116,'X',muted)+t(ox+4,63,'Z',muted)+t(ox+6,134,'O',muted,'start',13)+
    t(49,77,'主视',ink)+t(49,185,'俯视',ink)+t(252,76,'左视',ink)+
    l(ox,oy,264,191,faint,1.4,'6 4')+t(271,198,'45°',muted,'start',14)+
    guide(x,z,x,y)+markA(x,z)+markB(x,y)+
    t(x-9,z-8,'a′',blue,'end')+t(x-11,y+12,'a',orange,'end')+
    (stage>=1?arrow(x+7,y,side,y,orange,1.5)+arrow(side,y-1,side,z,orange,1.5):'')+
    (stage>=2?arrow(x+8,z,side,z,blue,1.4)+c(side,z,5,green,green)+t(side+8,z-9,'a″',green):'')+
    t(180,222,['先对齐同一个 X','沿折线转交同一个 Y','同一高度与宽度线相交'][stage],ink,'middle',14);
}

function sideParallelLine(accumulates){
  const option=accumulates?[[58,124,58,124],[180,106,180,154],[266,124,314,124]]
    :[[58,124,58,104],[180,106,180,154],[266,124,314,104]];
  const captions=['主视','俯视','左视'];
  return heading(accumulates?'沿 Y 的线，主视看成一点':'同一条线的三幅投影')+
    option.map(([ax,ay,bx,by],index)=>r(9+index*119,49,105,142,pale,'#c9d8ec',1,8)+
      t(61+index*119,74,captions[index],ink,'middle')+
      l(ax,ay,bx,by,blue,2.7)+(ax===bx&&ay===by?
        markA(ax,ay)+c(ax,ay,10,orange,'none',2):markA(ax,ay)+markB(bx,by))+
      t(61+index*119,178,(accumulates?['积聚','12 mm','12 mm']:['5 mm','12 mm','13 mm'])[index],
        index===2?green:muted,'middle',14)).join('')+
    t(180,222,accumulates?'两端的前后差被主视省去':'左视完整保留宽差和高度差',ink,'middle',14);
}

function segmentRatioBoard(wrong){
  const head=heading('分点要从同一个端点起算');
  const endpoints=[[282,79,76,57],[282,142,76,179]];
  return head+endpoints.map(([ax,ay,bx,by],index)=>{
    const fraction=wrong&&index===1 ? .5 : 1/3;
    const x=ax+(bx-ax)*fraction,y=ay+(by-ay)*fraction;
    return l(ax,ay,bx,by,blue,2)+markA(ax,ay)+markA(bx,by)+markB(x,y)+
      t(ax+10,ay+4,index?'a':'a′',blue)+t(bx-10,by+4,index?'b':'b′',blue,'end')+
      t(x+6,y-10,index?'k':'k′',wrong&&index?red:orange)+
      t(30,index?149:80,index?'俯视':'主视',ink,'start',14);
  }).join('')+
    guide(213.33,81,213.33,149)+
    t(180,223,wrong?'k 偏离同一条投影线':'两图都从 A 端走三分之一',wrong?red:green,'middle',14);
}

function lineCrossing(lifted){
  const a=[153,85],b=[33,185],c0=[153,185],d=[33,85];
  const crossTop=[93,135],crossFront=lifted?[241,117]:[271,142];
  const row=lifted?117:142;
  return heading(lifted?'只抬高 CD，俯视仍交叉':'两幅图用同一个 X 定位交点')+
    r(14,45,157,153,pale,'#c5d5ea',1,9)+r(189,45,157,153,soft,'#c8ded6',1,9)+
    t(93,68,'俯视 · XY',ink,'middle',14)+t(267,68,'主视 · XZ',ink,'middle',14)+
    l(...a,...b,blue,2)+l(...c0,...d,orange,2)+
    l(331,192,211,92,blue,2)+l(331,row,211,row,orange,2)+
    c(...crossTop,5,green,'white',2)+c(...crossFront,5,green,'white',2)+
    (lifted?guide(271,192,271,104)+c(271,142,4,blue,'white',1.8)+c(271,117,4,orange,'white',1.8):'')+
    t(180,224,lifted?'在俯视交叉的同一 X 处，两线高度不同':'俯视与主视的交点来自同一空间位置',lifted?red:green,'middle',14);
}

function triangularPlane(front){
  const [ax,ay]=[257,72], scale=4.8;
  const left=ax-30*scale, cutY=front?180-12*scale:ay+12*scale;
  const floor=front?180:ay;
  const tip=front?36:216;
  const bx=ax-18*scale, px=ax-10*scale;
  return heading(front?'由同一条辅助线读高度':'先在俯视里给点 P 找辅助线')+
    path(`M${ax} ${floor} H${left} L${ax} ${tip} Z`,blue,2.4,pale)+
    t(ax+13,floor+3,'A',blue)+t(left-13,floor+5,'B',blue,'end')+t(ax+13,tip+5,'C',blue)+
    l(bx,cutY,ax,cutY,orange,2.4)+markA(bx,cutY)+markA(ax,cutY)+markB(px,cutY)+
    t(px,cutY-13,front?'p′':'p',orange,'middle')+
    t(bx-12,cutY+5,front?'n′':'n',blue,'end')+t(ax+13,cutY+5,front?'m′':'m',blue)+
    t(88,cutY+23,front?'Z＝12':'Y＝12',orange,'middle',14)+
    (front?t(180,222,'沿同一条线找到 P 的高度',green,'middle',14):'');
}

export const finalsFoundationVisuals = {
  'paper-and-scale':{
    intro:'拿同一块板想一想。图纸上的轮廓可以缩小或放大，零件装到机器里仍是原来那一块。先认清图框和标题栏，再分清量图和读尺寸。',
    frames:[
      frame('缩小画在纸上','比例 1∶2 时，图上的每一段长度都是实际长度的一半。长边在纸上是 30 mm。标注 60 指零件的实际长，比例写入标题栏。',paperExample(.5)),
      frame('放大画在纸上','比例 2∶1 时，同一条长边画成 120 mm，标注仍读 60。放大图要把其余视图和标注空间一起估算，再决定图幅。',paperExample(2)),
    ],
    tips:[
      {title:'先看标题栏，再判断自己读的是哪一种长度',text:'比较同一张图里相邻特征的位置，可用图上长度。制造或核对零件时，优先读尺寸数字。'},
      {title:'图框里还要留阅读位置',text:'选择幅面时先摆出各视图的大致位置，再检查尺寸、文字、标题栏和装订边。'},
    ],
    takeaway:'比例改变画在纸上的大小，尺寸数字读零件实际大小。',
  },
  'drawing-line-conventions':{
    intro:'把图里的线想成几个不同的角色。沿视线能看见的外形、挡在材料后面的边界、用来定位的孔轴，各有自己的画法。',
    frames:[
      frame('俯视先看到孔口','沿孔轴向下看时，孔口的圆形边界露在板面上。粗实线表示圆边，穿过圆心的细点画线给出孔轴位置。',holeView(true)),
      frame('主视的孔壁藏在材料后','观察方向改变以后，前壁挡住孔壁。在本例的主视中用两条细虚线交代孔宽，竖向细点画线仍表示同一个孔轴。',holeView(false)),
    ],
    tips:[
      {title:'问哪一个表面挡在前面',text:'沿当前投射方向想象一条观察线。找到先遇到的实体面，才能说明后面的线为什么应画成虚线。'},
      {title:'用另一视图核对线的归属',text:'主视两条虚线分别对应俯视孔的两侧。中心线穿过圆心，表示孔的轴向位置。'},
    ],
    takeaway:'先查图线来源和可见性，再定线型和粗细。',
  },
  'dimension-notation':{
    intro:'读标注时，沿箭头找到几何要素，再看数字和符号。每个箭头都应该说清量到哪一段、哪一个圆或哪一条弧。',
    frames:[
      frame('找起点和终点','两条竖向尺寸界线从需要量取的边引出。下方的尺寸线和箭头说明量取方向，数字写实物长度。留开图形后更容易分辨轮廓和标注。',dimensionsGraphic(false)),
      frame('符号说明量的是哪种形状','Ø10 指向孔口，包住整圆所对应的直径。R5 指向局部圆角。倒角写成 2×45°，同时给出切掉的线性量和角度。图为标注位置示意。',dimensionsGraphic(true)),
    ],
    tips:[
      {title:'先找清楚的那幅图',text:'孔径优先标到孔口显示为圆的视图。真实圆弧半径标到圆弧显示实形的位置。'},
      {title:'最后检查图面能否读通',text:'按箭头逐项找尺寸对象。把靠内的小尺寸和靠外的大尺寸分开，给数字留清楚的位置。'},
    ],
    takeaway:'尺寸线应独立清楚。数字、符号和箭头一起指向同一个几何要素。',
  },
  'manual-drawing-order':{
    intro:'画两只孔时，先把它们放到同一条中心线上，再在这条线上量各自的位置，比凭眼估两个圆可靠。',
    frames:[
      frame('用浅线找共同基准','先画轻的平板轮廓和中心线，把两个孔心从同一短边量出。检查它们是否排列在同一宽向位置。',draftingStep(false)),
      frame('画孔并整理图线','用同一个圆规开度画两只孔。核对圆心、孔径和间距后，加深板外缘和孔口。中心线仍保留自己的细线型。',draftingStep(true)),
    ],
    tips:[
      {title:'从同一短边读取两个长度坐标',text:'标清两孔心所在的长向中心线，再沿这条线分别量孔位。两孔间距可用两个读数相减核对。'},
      {title:'徒手也先定位',text:'先落轻的角点和孔心，再连轮廓。检查两孔等径、同处宽向中线及位置比例。'},
    ],
    takeaway:'先定基准和孔心，画完核对，最后统一加深。',
  },
  'geometric-construction':{
    intro:'同样斜的外缘可能来自斜块或圆台。先辨认形状，再按方向量取高差或直径差。后两图沿用课件图 1-42 的记号，示范怎样从长短轴画出四段相切的圆弧。',
    frames:[
      frame('斜块只比较一处高差','从左到右沿基线走 60 mm，外轮廓升高 6 mm。斜度取这一处高差除以基线，得到 1∶10。',slopeOrTaper(false)),
      frame('圆台比较两头的直径','轴向距离仍是 60 mm，外径从 32 mm 变到 20 mm。直径变化包含轴线两侧，差为 12 mm，锥度为 1∶5。',slopeOrTaper(true)),
      frame('把长短半轴之差移到 AC 上','圆规取左端 A 到中心 O 的距离，沿短轴向上量到 E。再用 E 到上端 C 的距离为半径，以 C 为圆心在 AC 上截出 F。橙色对应第二次移距。',fourCenterEllipse(false)),
      frame('定出四个圆心并检查接点','作 AF 的中垂线，与长轴、短轴交于圆心 1、2。关于 O 对称得到 3、4。左上接点和对应圆心 1、2 同线，所以两段圆弧在此共用一条切线。',fourCenterEllipse(true)),
    ],
    tips:[
      {title:'作等分先想怎样传同一份长度',text:'在线段外画辅助射线，沿射线取等距分点，再用一组平行线把各分点送到原线段。作正六边形时可以用圆半径作弦。'},
      {title:'画近似椭圆也要保住轴和对称',text:'先确定长轴、短轴及中心。按四心法画完后检查各弧接合和对称关系，需要精确描形时按椭圆定义构造。'},
    ],
    takeaway:'斜度比较单边高差，锥度比较两端直径。四心法从长短轴找圆心，用共同切线保证近似椭圆的弧段接得平顺。',
  },
  'arc-joining':{
    intro:'一段圆弧怎样平滑接上直线？把半径看成一把离边固定距离的尺。找出离两条边都等于这个半径的位置，再定接触点。',
    frames:[
      frame('先找离两边等距的交点','选内侧作圆角，分别平移两条直边。两条偏移线的交点 C 离两条原边都等于半径，所以可先把这里当作圆心候选。',lineFillet(false)),
      frame('检查两个切点是否有效','从 C 向两条原边作垂线，垂足给出切点。上方橙点落在 Y 向边的延长线上，说明有限边无法直接连成这段 R8 圆弧。',lineFillet(true)),
    ],
    tips:[
      {title:'连直线时从垂足找切点',text:'直线在切点处垂直于半径。由圆心向原直边作垂线，交点就给出切点。'},
      {title:'连圆弧时画圆心轨迹',text:'外切的两圆中心距等于半径和，内切等于半径差的绝对值。交点多于一个时，再查切点范围和要保留的一侧。'},
    ],
    takeaway:'按圆心、切点、有效弧段三步构造，再检查两边都接得上。',
  },
  'planar-contour':{
    intro:'把手柄轮廓当作一串彼此依赖的线段或圆弧。先画尺寸已经把位置确定下来的部分，其余圆弧沿着前一步寻找切点。',
    frames:[
      frame('先画能直接定位的部分','由两端的中心位置、孔径以及已经定位的端部弧起笔。它们给出其余轮廓的落脚点，这一阶段先留出中间的外框。',handleSequence(0)),
      frame('再接中间弧','R52 的大小已知。结合它与一侧已画轮廓的关系，选定圆心和要保留的弧段。绿色标的是本步正在确定的部分。',handleSequence(1)),
      frame('最后连两边','两侧位置确定以后，再让 R30 同时满足两边的相接条件。逐处查切点和轮廓是否闭合，最后整理成品图线。橙色用于指示连接弧。',handleSequence(2)),
    ],
    tips:[
      {title:'归类时看位置由什么决定',text:'定形尺寸决定大小。定位尺寸、基准和几何相接条件决定位置。一个半径可对应许多不同位置的弧。'},
      {title:'检查整条边界',text:'沿最终外框走一圈，看每个连接点是否连续。对相切处再检查圆心、半径和切点的关系。'},
    ],
    takeaway:'先画已知段，再作中间段，最后作依赖两侧关系的连接段。',
  },
  'projection-properties':{
    intro:'把一根硬直尺绕端点抬起来。直尺没有伸缩，影子却会变短。正投影的长度等于直尺在投影面内留下的长度。',
    frames:[
      frame('平行投影面，保留实长','线段平放。A 与 B 沿垂直方向落在水平面上，分开的距离保持。原长 30 mm，俯视也量到 30 mm。',inclinationExample(0)),
      frame('倾斜，平面内的长度变短','把 B 抬起来。俯视会舍去抬高的分量，沿原方向保留的一段变短。倾角为 60° 时，俯视长度是原长的一半。',inclinationExample(60)),
      frame('垂直，两个端点落在同一处','把线段竖起来。A、B 的差别只剩高度。俯视舍去高度，两端落到同一个位置，称为积聚成点。',inclinationExample(90)),
    ],
    tips:[
      {title:'认投影先认投射线',text:'透视的投射线汇向一个点。正投影的投射线互相平行，并且垂直于投影面。上图灰色辅助线示意垂直投射。'},
      {title:'用实图核对角度',text:'倾角取空间线段和投影面之间的角。若线段平行该面，则投影留全长。转到垂直时，投影只描述两端重合的位置。'},
    ],
    takeaway:'先观察投射方向，再判断实长、缩短或积聚。',
  },
  'point-two-to-three':{
    intro:'三张图记录的是同一个点。主视告诉你长度和高度，俯视补上前后宽度。左视的位置要同时满足宽度和高度。',
    frames:[
      frame('先找到相同的长度','在主视找 a′，在俯视找 a。两点沿同一条垂直于 OX 的辅助线，说明它们读到同一个 X。俯视到 OX 的距离是前后宽度，主视到 OX 的距离是高度。',transferPoint(0)),
      frame('用转向线把宽换个方向','从 a 向右碰到 45° 转向线，再向上作线。离左视零宽基准的横向距离，等于原来从 OX 量到 a 的竖向距离。',transferPoint(1)),
      frame('和同一高度相交','从 a′ 水平引线，把同一个高度传给左视。绿色点同时落在高度线和转过来的宽度线上，因此是同一个点的 a″。',transferPoint(2)),
    ],
    tips:[
      {title:'固定左视的两项来源',text:'左视图的横向位置来自俯视宽度，竖向位置来自主视高度。交会后分别回查两幅已知图。'},
      {title:'轴上也可能出现一个投影点',text:'Y 为零时，水平投影在 OX 上。Z 为零时，正面投影在 OX 上。另一幅图用自己对应的坐标确定。'},
    ],
    takeaway:'主俯先对长度，主左传高度，俯左通过转向传同一个宽。',
  },
  'relative-and-overlap':{
    intro:'想象两枚图钉一前一后排在视线里。从正前方看，它们占同一个位置。能看到靠近你的一枚，另一枚仍在后面。先看现象，再换方向查证。',
    frames:[
      frame('从正前方看，只看到一个位置','B 靠近观察者，A 在同一条视线的后方。主视把前后距离压掉，于是 a′ 和 b′ 落在同一个位置。这个位置先看到 B。',frontSightline('B','A')),
      frame('换到俯视和左视','俯视保留前后方向，b 在 a 的前方，这里画在它的下方。左视也保留前后方向，b″ 在 a″ 的右方。同一段前后距离在两图里转了九十度。',separateViews()),
      frame('把 B 移到和 A 同一位置','A、B 本来就等长、等高。把前后距离也调成相同后，它们在空间完全重合。这时俯视和左视同样只剩一个位置。',frontSightline('A','A')),
      frame('让 A 变到前方','前后位置交换后，主视仍重合。观察者先看到 A，所以此时看见的是 A。可见性取决于沿视线先遇到谁。',frontSightline('A','B')),
    ],
    tips:[
      {title:'看到重影，先问哪一个方向消失了',text:'主视省掉前后距离，俯视省掉高度，左视省掉长度。同一位置出现两个点名时，到保留该项距离的另一视图找回两点。'},
      {title:'可见性随视向改变',text:'主视从前往后查先后。俯视看上下，左视看左右。若题目还画出了实体表面，再检查观察线是否先撞到实体。'},
    ],
    takeaway:'一幅图重合时，先换方向查被省去的距离。三项都相同，才是空间位置完全重合。',
  },
  'line-position-projection':{
    intro:'两端点的左右、前后、上下差别决定了每幅图留下多少长度。先问这个方向会省掉什么，再判断哪张图能量实长。',
    frames:[
      frame('宽和高都在左视完整保留','这条线只有前后和高度差，左右位置相同。左视能同时保留前后变化与高度变化。主视只剩高度差，俯视只剩前后差，所以两幅都短一些。',sideParallelLine(false)),
      frame('让线变成只沿前后方向','两端高度调到一致后，线只沿 Y 轴方向。主视沿 Y 看，两端重在一点。俯视和左视都完整保留这段宽度。',sideParallelLine(true)),
    ],
    tips:[
      {title:'靠坐标差判断实长',text:'如果被该视图省掉的坐标差为零，它已经保留线段的全部变化。实长可以直接量取。'},
      {title:'一条纸面水平线还要查别的图',text:'见到某幅图的水平线，先确认那张图可不可以读到高度。是否为空间水平线，要看两端的实际高度是否一致。'},
    ],
    takeaway:'被省掉的一项差值为零时，该图能读实长。留下的两项都相同，投影才积聚。',
  },
  'point-on-line-ratio':{
    intro:'如果 K 在线段上，同一个 K 在不同方向都要走到线段的同一份位置。先从 A 端量，再用另一幅图验证。',
    frames:[
      frame('在两图都从 A 走三分之一','AK 和 KB 是一份与两份，合起来三份。有长度的两张投影里，k 都从 a 向 b 走三分之一。竖向辅助线把同一个 X 对齐。',segmentRatioBoard(false)),
      frame('每幅图都在线上，还要核对同一点','俯视的 k 改为中点后，仍在 ab 线上。它和主视 k′ 的 X 对不上。从 A 端量，一个位置是三分之一，一个是二分之一，因此这两个投影给的是不同位置。',segmentRatioBoard(true)),
    ],
    tips:[
      {title:'比例先数总份数',text:'AK∶KB＝1∶2，整段共有三份，AK 占一份。按照题中端点顺序量取。'},
      {title:'积聚的图不能用来量取分段',text:'若线段在该图投成一个点，就到保留长度的另一图定 K，再用投影关系回查积聚位置。'},
    ],
    takeaway:'先让 k 落在线的同面投影，再用相同的端点顺序和分段比例复核。',
  },
  'two-lines-position':{
    intro:'俯视里两根线画成一个叉，只说明这个方向有一处重影。从另一张图查它们有没有碰在同一个高度，才能判定空间是否真相交。',
    frames:[
      frame('两处交叉指向同一个点','蓝色 AB 和橙色 CD 在俯视的交叉处有共同的 X、Y。把这个位置传到主视，两根线给出的高度也相同，因而是空间交点。',lineCrossing(false)),
      frame('抬高 CD，纸面仍可能有叉','整个 CD 向上移动后，俯视不记录高度，于是原来的叉不变。到主视沿原来同一个 X 比较，橙点在蓝点之上，两线在该处已经分开。主视新的叉出现在另一个 X。',lineCrossing(true)),
    ],
    tips:[
      {title:'沿每条线分别回查',text:'从同一张图的表观交点出发，沿 AB 和 CD 各作投影。两次得到同一空间位置，才是两条线的交点。'},
      {title:'判断平行时也要确认方向',text:'遇到侧平线，用能显示其方向的侧视复核。两条线方向一致时，再判断它们是否在同一个空间位置上重合。'},
    ],
    takeaway:'找到纸面交叉后，用同一个坐标去另一图验证。真交点的三项坐标要一致。',
  },
  'plane-elements-and-points':{
    intro:'要在一块斜面上找点 P 的高度，可以先在面上找一条过它的线。像沿着坡面画一条等高线，先用两端点把这条线确定下来。',
    frames:[
      frame('过 P 画一条有两个落脚点的线','在俯视图中沿 Y＝12 经过 p，找它与三角面两边的交点 m、n。m、n 都来自面上的真实边界，所以空间中的线段 MN 属于这个平面。',triangularPlane(false)),
      frame('把辅助线传回主视，找到高度','从边 AC、BC 读出 M 和 N 在空间的高度。这里两点都高 12 mm，所以主视中的连线水平。再把 p 的 X 传上去，和等高线相交得 p′。',triangularPlane(true)),
    ],
    tips:[
      {title:'先选能确定平面的元素',text:'三个不共线的点、两条相交线、两条不同的平行线等都可以建立平面。面内辅助线也要有两点或一个已知点与已知方向作依据。'},
      {title:'检验点是否在所给的面片里',text:'求出空间坐标后，再核对它是否位于有边界的三角形内。同一个平面的延长部分也有相同投影规律。'},
    ],
    takeaway:'面上先取线，线上再定点。用两条真实的面边界为辅助线定位。',
  },
};
