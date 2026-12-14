const ink = '#31465c';
const blue = '#2755ba';
const orange = '#ad521e';
const soft = '#e8f0ff';
const axis = '#62778e';
const guide = '5 5';
const pt = ([x,y]) => `${Number(x.toFixed(2))},${Number(y.toFixed(2))}`;
const line = (a,b,color=ink,width=2,dash='') =>
  `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash}" stroke-linecap="round"/>`;
const polygon = (points,fill=soft,stroke=blue,width=2) =>
  `<polygon points="${points.map(pt).join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round"/>`;
const rectangle = (x,y,w,h,fill='none',stroke=ink,width=2) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const circle = ([x,y],r,color=blue,fill='none',width=2) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${color}" stroke-width="${width}"/>`;
const label = ([x,y],value,color=ink,anchor='middle',size=14) =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}" fill="${color}" font-size="${size}" font-weight="600">${value}</text>`;
const path = (d,color=ink,width=2,fill='none',dash='') =>
  `<path d="${d}" fill="${fill}" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash}" stroke-linecap="round" stroke-linejoin="round"/>`;
const point = (p,color=orange) => circle(p,4,color,color);

function arrowEnd(a,b,color,width=1.5) {
  const angle = Math.atan2(b[1]-a[1],b[0]-a[0]);
  const end = 7;
  const sides = [-.44,.44].map(turn => [b[0]-end*Math.cos(angle+turn),b[1]-end*Math.sin(angle+turn)]);
  return line(sides[0],b,color,width)+line(sides[1],b,color,width);
}

const vector = (a,b,color=axis) => line(a,b,color,1.5)+arrowEnd(a,b,color);
const measure = (a,b,color=orange) => line(a,b,color,1.25)+arrowEnd(a,b,color,1.25)+arrowEnd(b,a,color,1.25);
const mid = (a,b) => a.map((v,i)=>(v+b[i])/2);

function plateScale(numerator,denominator) {
  const scale = numerator/denominator;
  const outer = 60*2*scale;
  const depth = 40*2*scale;
  const x = 240-outer/2;
  const y = 140-depth/2;
  const bottom = y+depth+18;
  return label([240,27],`出图比例 ${numerator}∶${denominator}`,blue)
    +rectangle(x,y,outer,depth,soft,ink,2.5)+circle([240,140],10*scale,ink,'white')
    +line([x,y+depth],[x,bottom+4],axis,1)+line([x+outer,y+depth],[x+outer,bottom+4],axis,1)
    +measure([x,bottom],[x+outer,bottom])+label([240,bottom+21],`纸面长度 ${60*scale} mm`,orange);
}

function boreView(front,showAxis=false) {
  if (front) {
    return label([240,54],'主视图',blue)
      +rectangle(120,113,240,48,soft,ink,2.6)
      +line([220,114],[220,160],orange,1.8,'6 4')+line([260,114],[260,160],orange,1.8,'6 4')
      +(showAxis?line([240,94],[240,180],blue,1.5,'11 4 2 4'):'')
      +label([240,206],showAxis?'橙色为隐藏孔壁投影 · 蓝色为孔轴':'两条孔壁轮廓隐藏在材料后',orange);
  }
  return label([240,34],'俯视图',blue)+rectangle(120,60,240,160,soft,ink,2.6)
    +circle([240,140],20,orange,'white',2.6)+label([240,251],'孔口边可见',orange);
}

function boreSize(scale) {
  const r = 45*scale;
  const center = [218,135];
  return label([240,31],`比例 ${scale === 1 ? '1∶1' : '1∶2'}`,blue)
    +circle(center,r,ink,soft,2.5)
    +line([center[0]-r-13,135],[center[0]+r+13,135],axis,1.1,'11 3 2 3')
    +line([218,135-r-13],[218,135+r+13],axis,1.1,'11 3 2 3')
    +measure([218-r,135],[218+r,135])
    +line([218+r,135],[334,94],orange,1.2)+label([339,99],'⌀10',orange,'start',19)
    +label([240,230],`纸面直径 ${10*scale} mm`);
}

function holeLocation(u,v) {
  const center = [112+4*u,64+4*v];
  return label([240,27],'俯视图 · 由左边与上边定位',blue)
    +rectangle(112,64,240,160,soft,ink,2.5)+circle(center,20,blue,'white',2.5)+point(center)
    +line([112,64],[112,47],axis,1)+line([center[0],center[1]],[center[0],47],axis,1,guide)
    +measure([112,51],[center[0],51])+label([mid([112,0],center)[0],44],`${u}`,orange)
    +line([112,64],[86,64],axis,1)+line([center[0],center[1]],[86,center[1]],axis,1,guide)
    +measure([91,64],[91,center[1]])+label([77,(64+center[1])/2+5],`${v}`,orange)
    +label([240,253],'孔径 ⌀10 保持一致');
}

function coordinateBoard(coords, {shown=['front','top','left'],transfer=false,measureDepth=false}={}) {
  const {x,y,z} = coords;
  const origin = [237,139];
  const s = 3;
  const front = [origin[0]-x*s,origin[1]-z*s];
  const top = [front[0],origin[1]+y*s];
  const left = [origin[0]+y*s,front[1]];
  const miter = [left[0],top[1]];
  const marks = {front,top,left};
  const names = {front:'a′',top:'a',left:'a″'};
  const title = label([27,39],'主视 V',ink,'start')+label([27,250],'俯视 H',ink,'start')+label([375,39],'左视 W',ink,'start');
  const charge = (key,p) => point(p)+(key === 'top' && y===0 ? label([p[0]+10,p[1]+19],names[key],orange,'start',16)
    : label([p[0]+9,p[1]-7],names[key],orange,'start',16));
  return title+vector(origin,[66,139])+vector(origin,[237,51])+vector(origin,[237,250])+vector(origin,[403,139])
    +label([74,129],'X',axis)+label([252,60],'Z',axis)+label([404,159],'Y',axis)+label([253,251],'Y',axis)+label([224,157],'O',axis)
    +(shown.includes('front')&&shown.includes('top') ? line(front,top,blue,1.6,guide) : '')
    +(shown.includes('front')&&shown.includes('left') ? line(front,left,blue,1.6,guide) : '')
    +(transfer ? line(origin,[349,251],axis,1.2,guide)+line(top,miter,blue,1.5,guide)+line(miter,left,blue,1.5,guide)
      +label([350,238],'45°',axis) : '')
    +(measureDepth ? label([378,216],`Z＝${z} mm`,orange)+label([378,238],`Y＝${y} mm`,orange) : '')
    +shown.map(key=>charge(key,marks[key])).join('');
}

function steppedView(view,x,y) {
  const shape = {
    front: () => path(`M${x} ${y+56}V${y}H${x+50}V${y+31}H${x+132}V${y+56}Z`,ink,2.5,soft),
    top: () => rectangle(x,y,132,57,soft,ink,2.5)+line([x+50,y],[x+50,y+57],blue,2),
    left: () => rectangle(x,y,57,56,soft,ink,2.5)+line([x,y+31],[x+57,y+31],orange,1.5,'5 4'),
  };
  return shape[view]()+label([x+(view==='left'?28.5:66),y-10],{front:'主视图',top:'俯视图',left:'左视图'}[view]);
}

function viewsLayout(mode) {
  if (mode==='front') return label([240,31],'先确定观察方向',blue)+steppedView('front',174,102);
  if (mode==='first') {
    return label([240,28],'第一角布置',blue)+steppedView('front',122,76)+steppedView('top',122,175)+steppedView('left',306,76)
      +line([253,132],[306,132],axis,1,guide)+line([122,132],[122,175],axis,1,guide)
      +line([254,132],[254,175],axis,1,guide);
  }
  return label([240,28],'第三角布置',blue)+steppedView('front',193,163)+steppedView('top',193,61)+steppedView('left',93,163)
    +line([150,219],[193,219],axis,1,guide)+line([193,118],[193,163],axis,1,guide)
    +line([325,118],[325,163],axis,1,guide);
}

function linePanel(views) {
  const parts = {
    front:{name:'主视 XZ',points:[[64,157],[16,133]],foot:'AB 实长 12√5 mm'},
    top:{name:'俯视 XY',points:[[64,150],[16,150]],foot:'AB 投影长 24 mm'},
    left:{name:'左视 YZ',points:[[40,157],[40,133]],foot:'AB 投影长 12 mm'},
    point:{name:'AC 的主视投影',points:[[40,148],[40,148]],foot:'AC 积聚成一点'},
  };
  return views.map((view,index)=>{
    const p = parts[view];
    const off = (index+1)*480/(views.length+1)-40;
    const positions = p.points.map(([x,y])=>[x+off,y]);
    const [a,b] = positions;
    return label([off+40,78],p.name,blue)+line(a,b,blue,3)+point(a)
      +(view==='point'?label([a[0]+9,a[1]-10],'a′ ≡ c′',orange,'start'):point(b)
        +label([a[0]+6,a[1]+17],'A',orange,'start')+label([b[0]-6,b[1]-10],'B',orange,'end'))
      +label([off+40,208],p.foot,ink,'middle',13);
  }).join('');
}

function planePanels(angle) {
  const rad = angle * Math.PI/180;
  const width = 110;
  const projected = [60*Math.sin(rad),60*Math.cos(rad)];
  return label([240,36],`矩形面绕 X 轴倾转 ${angle}°`,blue)+['主视 XZ','俯视 XY'].map((caption,i)=>{
    const x = i===0 ? 62 : 308;
    const y = 146+(i===0?0:-31);
    const extent = projected[i];
    return label([x+width/2,81],caption)+(extent<1
      ? line([x,y],[x+width,y],orange,3)
      : (i===0?rectangle(x,y-extent,width,extent,soft,blue,2.5):rectangle(x,y,width,extent,soft,blue,2.5)))
      +label([x+width/2,224],extent<1?'积聚成线':extent>59?'反映实形':'显示缩短后的面积',extent<1?orange:ink,'middle',13);
  }).join('');
}

function overlapPoints(split,ray=false) {
  const x = 210;
  const front = [x,106];
  const far = [x,173], near = [x,226];
  return label([78,104],'主视',ink)+point(front)
    +label([x+11,102],'a′ ≡ b′',orange,'start')+line([74,144],[406,144],axis,1.2,guide)
    +(split ? label([78,191],'俯视',ink)+line(front,near,axis,1.2,guide)
      +point(far,blue)+point(near)+label([x+11,168],'a · 离前方较远',blue,'start')
      +label([x+11,222],'b · 离前方较近',orange,'start') : '')
    +(ray ? vector([x,262],[x,185],orange)+label([244,266],'从前向后看',orange,'start') : '');
}

function roundBodies(axesVisible) {
  const x1 = 140, x2 = 340, r = 38, top = 77, bottom = 177;
  const form = axesVisible
    ? rectangle(x1-r,top,2*r,bottom-top,soft,blue,2.5)+polygon([[x2,top],[x2+r,bottom],[x2-r,bottom]],soft,blue,2.5)
    : circle([x1,138],r,blue,soft,2.5)+circle([x2,138],r,blue,soft,2.5);
  const center = x=>axesVisible ? line([x,top-12],[x,bottom+12],axis,1.1,'11 4 2 4')
    : line([x-48,138],[x+48,138],axis,1.1,'11 4 2 4')+line([x,90],[x,186],axis,1.1,'11 4 2 4');
  return label([240,39],axesVisible?'垂直于轴线观察':'沿轴线观察',blue)
    +form+center(x1)+center(x2)+label([x1,221],'直圆柱')+label([x2,221],'直圆锥');
}

function buildSolid(stage) {
  const solid = stage === 0 ? 'M108 171.2H372V224H108Z' : stage === 1
    ? 'M108 171.2H187.2V92H292.8V171.2H372V224H108Z'
    : 'M108 171.2H187.2V92H222.4V127.2H257.6V92H292.8V171.2H372V224H108Z';
  return label([240,40],'同一个主视方向',blue)+path(solid,ink,2.6,soft)
    +(stage>0 ? line([187.2,171.2],[187.2,92],orange,3)+line([292.8,92],[292.8,171.2],orange,3) : '')
    +(stage===2 ? path('M222.4 92V127.2H257.6V92',blue,3) : '')
    +label([240,252],['主体底板','两侧新增凸台轮廓','槽底与两壁进入轮廓'][stage]);
}

function innerRectangle(kind) {
  const title = kind === 'boss' ? '俯视相同 · 主视的台阶升高' : kind === 'recess'
    ? '俯视相同 · 主视的孔槽边界被遮挡' : '俯视图的线框需要另一视图解释';
  const front = kind === 'boss'
    ? path('M124 96H193V66H287V96H356V128H124Z',ink,2.5,soft)+line([124,96],[356,96],axis,1.3)
    : kind === 'recess'
      ? rectangle(124,66,232,62,soft,ink,2.5)+path('M193 66V97H287V66',orange,1.7,'none','5 5') : '';
  return label([240,35],title,blue)
    +front+(front ? line([193,128],[193,196],axis,1.15,guide)+line([287,128],[287,196],axis,1.15,guide) : '')
    +rectangle(124,156,232,98,soft,ink,2.5)+rectangle(193,183,94,44,'white',orange,2.2)
    +label([103,210],'俯视',ink,'end');
}

function joiningFaces(stage) {
  if (stage===0) {
    return label([240,42],'分解时先画出两块原坯',blue)
      +rectangle(78,92,150,98,soft,blue,2.5)+rectangle(252,92,150,98,'#fff2de',orange,2.5)
      +label([153,147],'左块')+label([327,147],'右块');
  }
  if (stage===1) {
    return label([240,42],'并成一体 · 正面连续共面',blue)+rectangle(78,92,324,98,soft,ink,2.5)
      +line([240,93],[240,190],axis,1.3,'3 5')+label([240,229],'灰色是分解草图的参考位置',axis);
  }
  return label([240,42],'右侧降高 · 上部折转处形成棱',blue)
    +path('M78 190V92H240V138H402V190Z',ink,2.5,soft)
    +line([240,92],[240,138],orange,3)+line([240,138],[240,190],axis,1.3,'3 5')
    +label([240,229],'橙色是可见竖棱 · 下部仍共面',orange);
}

const isoCos = Math.sqrt(3)/2;
function isoPoint(origin,scale,[x,y,z]) {
  return [origin[0]+(y-x)*isoCos*scale,origin[1]+((x+y)*.5-z)*scale];
}

function isoAxes(origin,length) {
  const axes = [[length,0,0,'X'],[0,length,0,'Y'],[0,0,length,'Z']];
  return point(origin,axis)+axes.map(([x,y,z,name])=>{
    const end = isoPoint(origin,1,[x,y,z]);
    return vector(origin,end)+label([end[0]+(name==='X'?-13:13),end[1]+8],name,axis);
  }).join('');
}

function isoBlock(origin,scale,w,d,h) {
  const top = [[0,0,h],[w,0,h],[w,d,h],[0,d,h]];
  const faces = [
    [[[w,0,h],[w,d,h],[w,d,0],[w,0,0]],'#ceddfa'],
    [[[0,d,h],[w,d,h],[w,d,0],[0,d,0]],'#a9c4f3'],
    [top,'#eff4ff'],
  ];
  return faces.map(([points,fill])=>polygon(points.map(p=>isoPoint(origin,scale,p)),fill,blue,2.5)).join('');
}

function isoDirections(stage) {
  const origin = [240,158];
  const base = [[0,0,0],[48,0,0],[48,36,0],[0,36,0]];
  return label([240,30],['以底角定原点','同一底面上的两组平行边','沿 Z 统一抬高顶面'][stage],blue)
    +isoAxes(origin,105)
    +(stage===1 ? polygon(base.map(p=>isoPoint(origin,1.8,p)),soft,blue,2.6) : '')
    +(stage===2 ? isoBlock(origin,1.8,48,36,27) : '');
}

function isoScale(ratio,simple) {
  const origin = [246,164];
  const block = isoBlock(origin,2.2*ratio,40,30,24);
  return label([240,29],simple?'简化正等画法 · 轴向 1∶1':'正等轴测投影 · 轴向系数约 0.816',blue)
    +isoAxes(origin,104)+block
    +label([240,260],`40 mm、30 mm、24 mm 的轴向取长乘 ${simple?'1':'0.816'}`,orange);
}

function isoFeatures(stage) {
  const left = [116,154], right = [355,146];
  const projectLeft = p=>isoPoint(left,1.55,p);
  const projectRight = p=>isoPoint(right,1.55,p);
  const ends = [[-17,-12,0],[30,23,0]].map(projectLeft);
  const c = [0,0,0], r = 21;
  const tangencies = [[r,0,0],[0,r,0],[-r,0,0],[0,-r,0]];
  const outline = [[-r,-r,0],[r,-r,0],[r,r,0],[-r,r,0]];
  const curve = Array.from({length:65},(_,index)=>{
    const t = index*2*Math.PI/64;
    return projectRight([r*Math.cos(t),r*Math.sin(t),0]);
  });
  const grid = (o,project) => [[[-26,0,0],[34,0,0]],[[0,-26,0],[0,34,0]]]
    .map(([a,b])=>line(project(a),project(b),axis,1.15,guide)).join('')+point(o,axis);
  return label([116,53],'用两端定斜棱',blue)+label([355,53],'用切点定位轴测椭圆',blue)
    +grid(left,projectLeft)+grid(projectRight(c),projectRight)
    +(stage>0?line(ends[0],ends[1],orange,2.6):'')
    +ends.map((p,i)=>point(p,orange)+label([p[0]+8,p[1]-6],i?'Q':'P',orange,'start')).join('')
    +polygon(outline.map(projectRight),stage<2?soft:'white',blue,1.5)
    +(stage===2?polygon(curve,'#e8f0ff',orange,2.6):'')
    +(stage>0?tangencies.map(p=>point(projectRight(p),orange)).join(''):'');
}

const samplePoint = {x:32,y:18,z:24};

const drawingBasics = [
  {
    title:'比例改的是图形在纸上所占的长度',
    why:'比例是纸面线性尺寸与零件实际线性尺寸的比。同一个零件能在不同幅面的纸上按不同的比例表达，标注的实际尺寸由零件决定。',
    method:'读出比例 a∶b，将实际长度乘 a÷b 得到纸上长度。根据总长、总宽、高度和标注空间选择比例。同纸上有局部放大图时，读各图自己的比例。',
    check:'纸面测量前先核对打印缩放和校准尺。若标为 1∶2，取两个方向各一条已知尺寸，纸上量得的值均应为实际值的一半。',
    example:{
      title:'在同一张示意纸面上切换三种比例',
      setup:'取一块外形长 60 mm、宽 40 mm 的带孔底板。屏幕示意使用统一的绘制单位，观察比较外框和圆孔大小。',
      stages:[
        {label:'1∶1',observation:'外框的纸面长度为 60 mm。这个状态提供等大基准，孔与外框可一并比较。',svg:plateScale(1,1)},
        {label:'1∶2',observation:'外框长缩为纸面 30 mm，圆孔也缩到原先的一半。两个方向均乘了 1÷2。',svg:plateScale(1,2)},
        {label:'2∶1',observation:'外框纸面长变为 120 mm，孔口也相对等大图放大两倍。纸面需留出更宽的放置空间。',svg:plateScale(2,1)},
      ],
    },
    lab:'drawing-sheet',
  },
  {
    title:'从观察方向推导线型',
    why:'轮廓能否看见取决于视线先穿过哪些表面。从同一方向看，某条空间轮廓可能藏在零件后，而中心线只用来说明轴的位置。',
    method:'先确定正投影视线方向。从图上疑问处沿视线回到实体，检查所描边界是否先与实体表面相遇。整理时分别处理可见粗实线、隐藏细虚线、细点画中心线与尺寸线。',
    check:'从俯视图找到圆口后，侧向回查孔壁的两个投影位置。在主视图中，隐藏孔壁分列孔轴两侧，轴用点画线并适当伸出轮廓。',
    example:{
      title:'同一个竖向通孔的三种线',
      setup:'底板厚 12 mm，有直径 10 mm 的竖向通孔。从上方直接看到入口，再改看主视和孔轴。',
      stages:[
        {label:'俯视孔口',observation:'从上方能直接看到入口圆边，因此橙色圆是连续的轮廓线。',svg:boreView(false)},
        {label:'正面看孔壁',observation:'改为从前方观察后，圆口方向改变。外壁先被看见，孔的两个边界投影在材料后方，以细虚线表达。',svg:boreView(true)},
        {label:'叠加孔轴',observation:'两条虚线中间出现细点画线。这条线定位孔轴，延伸到轮廓外也没有增加一条零件边。',svg:boreView(true,true)},
      ],
    },
    lab:'drawing-sheet',
  },
  {
    title:'读尺寸先读数字，再读形状符号',
    why:'工程图尺寸用于制造和检验，纸面长度还会随视图比例与打印缩放而变化。数字前的 ⌀ 表明量的是直径，R 表明量的是半径。',
    method:'从所标曲线找到圆心位置。若标 ⌀d，用 d 作为跨过圆心的尺寸，用 d÷2 画到圆边。若标 Rr，从圆心到圆弧取 r。',
    check:'纸上圆缩小以后，比较两张图里的数字和符号。相同的 ⌀10 都对应真实直径 10 mm、半径 5 mm。纸面实量时按各自比例换算。',
    example:{
      title:'同一个孔在两张图上的直径标注',
      setup:'给一个实物直径为 10 mm 的圆孔出图。保持零件和标注一致，只改出图比例。',
      stages:[
        {label:'等大图',observation:'按 1∶1 绘制时，纸面直径为 10 mm，尺寸数字标 ⌀10。',svg:boreSize(1)},
        {label:'缩小图',observation:'按 1∶2 绘制时，纸面直径缩为 5 mm。尺寸数字仍是 ⌀10，因为孔的实际加工尺寸完全一致。',svg:boreSize(.5)},
      ],
    },
    lab:'drawing-dimensions',
  },
  {
    title:'把尺寸拆成大小、位置和外包范围',
    why:'孔的大小决定要加工多少材料，孔位决定在哪个位置加工。外形尺寸约束板的最大范围。三类信息合起来，图样才足以重建同一个零件。',
    method:'先写外轮廓长、宽等总体尺寸。从两条互相垂直、便于引出的基准边定位孔心。孔径与孔深分别交代大小和轴向范围。',
    check:'从标出的基准边读出两项孔心距离，再根据孔径向两侧取半径。确认圆孔全部落在外框内，而且每项独立尺寸都能追到明确的基准或几何特征。',
    example:{
      title:'保留孔径，只把孔心移到右上',
      setup:'用底板当前俯视图的左边、上边作为两个基准。板仍长 60 mm、宽 40 mm，孔径仍为 10 mm。',
      stages:[
        {label:'孔在板中央',observation:'距左边 30 mm，距上边 20 mm。两项定位值刚好等于对应总体尺寸的一半。',svg:holeLocation(30,20)},
        {label:'孔心右移并靠上',observation:'定位值改为 42 mm 和 12 mm 后，圆移到右上侧。圆的大小和底板外形都保持一致。',svg:holeLocation(42,12)},
      ],
    },
    lab:'drawing-dimensions',
  },
];

const firstAngle = [
  {
    title:'观察方向是投影中被舍去的坐标方向',
    why:'沿一组平行视线看同一空间点，视线方向上的多少深度会落到同一投影位置。主视沿 Y 轴方向观察，俯视沿 Z 轴方向观察，左视沿 X 轴方向观察。',
    method:'先确定当前视线平行于哪根轴。用另外两根轴构成纸面坐标，按轴正向量取点。比较两投影时，先指认同一个空间点，再核对共用坐标。',
    check:'试着沿一个坐标轴平移模型点。沿该轴观察的图应保持原位置，其他两图应在对应方向上同量移动。',
    example:{
      title:'只改变点 A 的前后位置',
      setup:'点 A 初始坐标为 (32, 18, 24) mm。先把 Y 增大到 30 mm。保持新的 Y，再只改变 Z。',
      stages:[
        {label:'参考位置',observation:'主视保留 X、Z，俯视保留 X、Y，左视保留 Y、Z。相同的整体位置在三图中有三种记录。',svg:coordinateBoard(samplePoint)},
        {label:'向前移动 12 mm',observation:'Y 增大，俯视点下移 12 mm，左视点右移 12 mm。主视省去 Y，所以主视点保持原位。',svg:coordinateBoard({...samplePoint,y:30})},
        {label:'再升高 6 mm',observation:'Z 由 24 mm 变为 30 mm 后，主视与左视的点同升 6 mm。俯视继续记录相同的 X、Y。',svg:coordinateBoard({...samplePoint,y:30,z:30})},
      ],
    },
    lab:'projection-angles',
  },
  {
    title:'区别看向哪一面和视图摆在哪里',
    why:'视图轮廓来自观察方向。排布来自采用的投影法。识读合成图时先确认投影法，再按约定从主视图找到其余两图。',
    method:'在第一角排布中先放主视，再把从上方看到的俯视放在其下，把从左边看到的左视放在其右。在只有视图的题目里，先查题目约定、视图名或投影法符号。',
    check:'在同一布置中，主、俯共用长度范围并竖向对齐，主、左共用高度范围并横向对齐。能看到哪些线由实际观察方向决定。',
    example:{
      title:'同一个阶梯件按两种投影法排布',
      setup:'固定三个观察方向，阶梯沿宽向贯满。对照第一角和第三角中三个单幅视图的相对位置。',
      stages:[
        {label:'先看主视',observation:'高台阶和低台阶组成主视外轮廓。它给出长度和高度，可作为其余视图的共同基准。',svg:viewsLayout('front')},
        {label:'按第一角排图',observation:'俯视置于主视下方，左视置于右方。俯视中的分界线沿上下贯通，说明台阶贯满宽度。',svg:viewsLayout('first')},
        {label:'对照第三角',observation:'俯视换到上方，左视换到左方。同一观察方向看到的线形一致，变化发生在视图布置上。',svg:viewsLayout('third')},
      ],
    },
    lab:'projection-angles',
  },
  {
    title:'用同名点把三等关系落实到局部',
    why:'若只对齐总长、总宽、总高，内部特征仍可能投错位置。一个空间点的三个投影成对保留同一个坐标，孔心、棱端和台阶转角都能这样逐个核对。',
    method:'先给对应的点统一命名。从主视向下传 X，向右传 Z。用同一宽度基准或 45° 转向线，把俯视中的 Y 变成左视图的水平位置。',
    check:'左视点同时在主视引出的等高线上，又满足由俯视转来的宽。两幅图里有多个点同 X 时，用相邻的棱或几何特征辨认同名点。',
    example:{
      title:'一步一步把点 A 从两图传到第三图',
      setup:'已知点 A 在主、俯中的 X 都是 32 mm，主视 Z＝24 mm，俯视 Y＝18 mm。图中三个视图在同一个轴线坐标系下展开。',
      stages:[
        {label:'先检查长对正',observation:'a′ 与 a 落在同一条竖向辅助线上，表明两图记录了同一个长度坐标。',svg:coordinateBoard(samplePoint,{shown:['front','top']})},
        {label:'用转向线传宽',observation:'从 a 向右投到 45° 线，再向上投。新竖线离左视的零宽基准正好 18 mm。',svg:coordinateBoard(samplePoint,{shown:['front','top'],transfer:true})},
        {label:'与等高线相交',observation:'等高线从主视 a′ 水平延伸。它与宽度竖线的相交处是左视 a″，同时满足 Y＝18 mm、Z＝24 mm。',svg:coordinateBoard(samplePoint,{transfer:true})},
      ],
    },
  },
  {
    title:'在 OX 上下分别量取两项独立坐标',
    why:'OX 是 V 面和 H 面的交线。第一分角内的点位于 H 面上方、V 面前方。V 图从 OX 向上量 Z，H 图展开后从 OX 向下量 Y，这两个值可以独立变化。',
    method:'用同一条从 X 坐标引出的竖线贯穿 OX。在上侧按 Z 放 a′，在下侧按 Y 放 a。画板若另留排版空隙，使用标明的视图基准或辅助线恢复对应关系。',
    check:'Z 等于零时，点位于 H 面上，a′ 落到 OX。Y 等于零时，点位于 V 面上，a 落到 OX。两点到轴的距离分别由各自坐标给出。',
    example:{
      title:'把同一个点分别移到 H 面和 V 面',
      setup:'以 A=(32, 18, 24) mm 为基准。先只清零 Z，最后回到基准并只清零 Y。每一步都观察轴上哪一个投影发生变化。',
      stages:[
        {label:'点在第一分角内',observation:'a′ 距 OX 上方 24 mm，a 距 OX 下方 18 mm。同一条竖线保证 X 对正，两侧的距离各有含义。',svg:coordinateBoard(samplePoint,{shown:['front','top'],measureDepth:true})},
        {label:'落到 H 面',observation:'Z 变为 0，主视点 a′ 落在 OX 上。Y 保持 18 mm，俯视点仍在原处。',svg:coordinateBoard({...samplePoint,z:0},{shown:['front','top'],measureDepth:true})},
        {label:'落到 V 面',observation:'回到参考位置后把 Y 变为 0，俯视点 a 落在 OX，主视点仍距 OX 24 mm。',svg:coordinateBoard({...samplePoint,y:0},{shown:['front','top'],measureDepth:true})},
      ],
    },
  },
];

const pointLinePlane = [
  {
    title:'还原空间点要取齐三个坐标',
    why:'每个正投影视图记录两个坐标。同一空间点在主视和俯视中共用 X，但两图分别给出 Z 和 Y。对齐共享坐标后可以合成完整位置。',
    method:'确认两投影点的名称和所连棱对应。把 X 按同一基准只读一次，从俯视读 Y，从主视读 Z。到左视从零宽基准向右量 Y，从水平基准向上量 Z。',
    check:'把第三视图反向投回两幅已知图，同时核对 X、Y、Z。若发现同名投影的 X 有冲突，先查视图比例、投影方向和点的对应关系。',
    example:{
      title:'用两幅已知图还原另一个空间点',
      setup:'点 A 的主视坐标为 X＝26 mm、Z＝22 mm，俯视坐标为 X＝26 mm、Y＝16 mm。',
      stages:[
        {label:'合并两组坐标',observation:'在两幅已知图中沿同一竖线找到 X＝26 mm。从上面的点读高 22 mm，从下面的点读宽 16 mm。',svg:coordinateBoard({x:26,y:16,z:22},{shown:['front','top']})},
        {label:'求左视位置',observation:'左视 a″ 出现在横向 16 mm 和竖向 22 mm 的交点。借它与已知图反查，三项坐标都能找到独立来源。',svg:coordinateBoard({x:26,y:16,z:22},{transfer:true})},
      ],
    },
  },
  {
    title:'用两端坐标差区别实长、缩短和点积聚',
    why:'投影线段长度是它在图面上两项坐标差的平方和开根号。视线方向上的差为零时，投影保留实长。图面两项差都为零时，两个端点积聚。',
    method:'先算端点的 ΔX、ΔY、ΔZ。依视图取其中两项，判断各图长度。若要由三坐标求真实长度，用三项差的平方和开根号。',
    check:'三个普通视图的投影长度都应小于或等于实长。两端点出现重影时，到至少一幅保留差值的图中复核两点。',
    example:{
      title:'同一条 AB 在不同图中的长度',
      setup:'A=(10, 5, 6) mm、B=(34, 5, 18) mm。另取 C=(10, 22, 6) mm，与 A 仅有前后位置差。',
      stages:[
        {label:'找出能看见实长的图',observation:'AB 的 Y 差为 0，主视记录它全部的水平和高度变化。线长为 √(24²＋12²)＝12√5 mm。',svg:linePanel(['front'])},
        {label:'对照两个缩短投影',observation:'俯视只保留 AB 的 24 mm 长度差，线呈水平。左视只保留 12 mm 高差，线呈竖直。',svg:linePanel(['front','top','left'])},
        {label:'沿 AC 的方向观察',observation:'AC 仅沿 Y，相对主视是沿视线重合。主视中 a′ 与 c′ 落在同一点，AC 的空间长度仍是 17 mm。',svg:linePanel(['front','point'])},
      ],
    },
    lab:'change-plane',
  },
  {
    title:'跟随平面倾斜，读出实形、缩小形和积聚线',
    why:'投影面平行于所看表面时，表面内两个独立方向都被完整保留。面片倾斜时，有些边或两点距离会在投影里缩短。面片沿视线侧立时，每条沿视线的截线积聚为点，整体聚成线。',
    method:'找表面上一条基准边，确定这条边及另一条相邻边的方向。按顺序投影各顶点。利用其他视图观察表面倾斜关系，必要时构造与它平行的辅助投影面。',
    check:'在显示实形的视图中，边长、角度和面积都能和真实面片对应。若四个顶点在某图中共线，到另一图中确认哪些边、哪些顶点重合。',
    example:{
      title:'矩形围绕一边倾转',
      setup:'把长 33 mm、宽 18 mm 的矩形面片平放在水平面，用与 X 轴平行的长边当转轴。从 0° 转到 60° 与 90°，对照主、俯两个投影。',
      stages:[
        {label:'水平 0°',observation:'俯视中能看到实形。主视中所有点等高，整块面聚成一条水平线。',svg:planePanels(0)},
        {label:'倾转 60°',observation:'主视中，离转轴越远的点升得越高，开始展开一块面积。俯视宽度缩为面片宽度的 cos 60°，只剩一半。两图的 X 向长度都保持不变。',svg:planePanels(60)},
        {label:'竖直 90°',observation:'矩形与正立投影面平行，主视展现实形。俯视中的 Y 范围缩到零，原矩形积聚为沿 X 的直线。',svg:planePanels(90)},
      ],
    },
    lab:'change-plane',
  },
  {
    title:'重影点要回到能分开的视图判断前后',
    why:'正投影中的重影表示两点沿着该观察方向排列。另一个视图能显示原来省去的深度，足以先区分位置。真实可见性还取决于视线上是否有遮挡表面。',
    method:'给两个空间点不同名称并记录其重影。换到保留深度的投影，沿原来的观察方向比较先后顺序。对实体还要检查视线是否先碰到第三个面。',
    check:'主视从前向后看时，两点若同 X、同 Z，前后由 Y 判断。本站第一角俯视中朝下是朝前，常可直接沿对应竖线比较两点的 Y。',
    example:{
      title:'同一个主视点下藏着两处空间位置',
      setup:'A=(18, 12, 20) mm、B=(18, 28, 20) mm。两点 X、Z 相同，B 在前、A 在后。',
      stages:[
        {label:'正面发生重影',observation:'主视省去 Y，两个点叠成 a′ ≡ b′，单凭这张图无法比较前后。',svg:overlapPoints(false)},
        {label:'俯视把点分开',observation:'俯视保留 Y。b 比 a 低 16 mm，说明 B 比 A 向前 16 mm。',svg:overlapPoints(true)},
        {label:'沿主视视线看过去',observation:'从前往后沿线追踪时，先到 B、再到 A。若 B 所在表面不透明且遮住该视线，A 会在主视重影位置被挡住。',svg:overlapPoints(true,true)},
      ],
    },
  },
];

const solids = [
  {
    title:'把回转体的轴向图和侧向图配对读',
    why:'沿回转体轴观察时，垂直于轴的圆形端面面向投影面。转到垂直轴线的方向时，横向宽度如何沿轴变化，就画出圆柱、圆锥等不同侧轮廓。',
    method:'先找到中心线和圆的视图，到另一幅投影追踪轴线。核对沿轴长度、各横截位置的直径变化和端部形状。对于球体，可比较不同正投影中相同的圆形外轮廓。',
    check:'有一个圆形轴向轮廓时，检查同轴的侧向轮廓。两端同径且宽度恒定支持直圆柱，宽度均匀收至一个顶点支持直圆锥。',
    example:{
      title:'从上方看一样，再从侧面看',
      setup:'选底面直径、高度相同的直圆柱和直圆锥，轴线都朝上。',
      stages:[
        {label:'沿轴对照',observation:'两件的俯视外轮廓都为同一大小的圆。两个底面平行于水平投影面，圆周保留实形。',svg:roundBodies(false)},
        {label:'垂直于轴对照',observation:'圆柱侧影宽度恒定，形成矩形。圆锥的截面向顶点逐渐减小，形成三角形。',svg:roundBodies(true)},
      ],
    },
    lab:'drawing-views',
  },
  {
    title:'分解形体时追踪每次增料或去料改变了什么',
    why:'按照底板、凸台、缺口等局部分解，可把很多棱线拆到各自来源。材料加减后，新的表面可能露出，原有边界也可能合并。',
    method:'从主形体开始，画出外包范围。依次叠加或切掉各基本体，并把变化的顶点传到另两图。每次操作后检查空间表面连接和当前方向的遮挡。',
    check:'确认整体的长、宽、高和各特征的局部尺寸。相邻表面合成同一平面时，整理掉分解草稿留下的多余接缝。',
    example:{
      title:'从底板到凸台，再切成带槽凸台',
      setup:'底板长 60 mm、宽 40 mm、高 12 mm。居中加一段长 24 mm、高 18 mm 且贯满宽向的凸台。最后从凸台顶面去掉一条沿宽向贯通的槽，槽的长向尺寸为 8 mm、深 8 mm。',
      stages:[
        {label:'画出主体',observation:'从主视观察，底板为 60 mm × 12 mm 的矩形。先留出上方安放凸台的范围。',svg:buildSolid(0)},
        {label:'向上叠加凸台',observation:'最高处升到 30 mm，中间出现左右两条边。凸台与底板在正面接成同一平面，交接处的横线可以清掉。',svg:buildSolid(1)},
        {label:'切去中间槽',observation:'沿宽向贯通的槽切穿前侧，主视可见槽的两壁与落在 22 mm 高处的槽底，形成向上的开口。',svg:buildSolid(2)},
      ],
    },
  },
  {
    title:'封闭框的含义要看对应的高低和虚实',
    why:'从上向下的正投影舍去 Z。凸台上表面、凹槽口和某些面边界都可以投成相同的封闭框。侧向图保留高度，可查清这圈线的来源。',
    method:'追踪封闭框的两条边或两个转角到侧向图。看对应表面处于原平面上方还是下方，以及中间是否有材料遮挡。内部边界复杂时，到剖视沿实体和空腔的分界继续追踪。',
    check:'先给出一种形体假设，再跟着它的棱线回投到每幅已知图。所有高度、遮挡与封闭框位置都吻合，假设才有图线支持。',
    example:{
      title:'相同的矩形俯视框，分别对应凸台和盲槽',
      setup:'准备两件外部平面范围相同的零件，其俯视中的中央矩形同样大、同样居中。第一件中央凸起，第二件中央向下挖盲槽。',
      stages:[
        {label:'先只看俯视',observation:'两件从上方都显示同样的外框和居中的小矩形。小矩形在该图只说明平面位置和范围。',svg:innerRectangle('top')},
        {label:'对照凸台的主视',observation:'沿小矩形两边上投，主视的对应位置有高出台阶。侧向轮廓因此在中间出现一个可见的凸起。',svg:innerRectangle('boss')},
        {label:'对照盲槽的主视',observation:'主视外框保持为矩形。槽壁和槽底在外壁后，内部分界改用虚线，槽底停在材料内。',svg:innerRectangle('recess')},
      ],
    },
    lab:'drawing-section',
  },
  {
    title:'区分草图分块线与成品外表面的真实棱线',
    why:'分解形体时的接合位置只是作图线索。合为一个整体后，共面且连续的外表面沿接合位置没有转折。两面方向改变并在实际表面相遇时，才可能出现真实棱线。',
    method:'沿疑似边界两侧检查表面高度、位置和法向。连续共面的位置从成品轮廓中清理。发生折转时追踪折转的范围，再按该观察方向决定虚实。',
    check:'区分组合体与装配体。这里举例为同一个实体的连续表面。若两个面分别属于不同零件，还需按装配图及课程采用的表达约定处理接触边界。',
    example:{
      title:'同一接合线由草稿走向成品图',
      setup:'把两个同宽、同高且前表面齐平的长方体沿竖直面拼在一起，当作同一个实体。之后降低右半的上表面。',
      stages:[
        {label:'画出两块原坯',observation:'分解草图里，左右两块都有各自的外框，朝向彼此的侧面也能分别指认。',svg:joiningFaces(0)},
        {label:'合成连续表面',observation:'两块并合后，正面法向和高度连续。灰色虚线只是原来分块的参考，正式图保留周围的外框。',svg:joiningFaces(1)},
        {label:'降低右侧高度',observation:'上部露出折转形成的竖棱，在主视中是橙色可见线。低台阶以下的正面仍连续，参照位置不单独描线。',svg:joiningFaces(2)},
      ],
    },
  },
];

const axonometric = [
  {
    title:'三条轴确定每一组相互平行的边',
    why:'正等轴测由同一正投影同时记录三个坐标方向。三条正向轴在图纸平面内互成 120°。常用布置中，两根水平轴分别朝左右下，与水平线成 30°，Z 竖直朝上。',
    method:'在便于取尺寸的底角取原点，依次画 X、Y、Z。沿 X 和 Y 量取底边，在端点分别作与另一根轴平行的线形成底面。把底面顶点沿 Z 等量向上平移，得到顶面。',
    check:'一组空间中平行的棱在同一正等轴测中仍应平行。水平顶面的四条棱分属 X、Y 两组，直立棱与 Z 平行。',
    example:{
      title:'用三条轴搭出长方体',
      setup:'长方体沿 X 长 48 mm、沿 Y 宽 36 mm、高 27 mm。先画正向轴，再记录角点，从同一底角依次搭出底面和侧面。',
      stages:[
        {label:'建立三个方向',observation:'X、Y 分别向左下、右下，Z 向上。用这三条轴确定每组边的纸面走向。',svg:isoDirections(0)},
        {label:'两轴围成底面',observation:'沿 X、Y 取点并画平行线，长方形底面变为平行四边形。两组对边分别与原来的 X、Y 方向平行。',svg:isoDirections(1)},
        {label:'沿 Z 升出顶面',observation:'各顶点沿 Z 移相同距离，顶面与底面仍平行。可见的竖棱对应同一组 Z 向线。',svg:isoDirections(2)},
      ],
    },
    lab:'axonometry',
  },
  {
    title:'轴向长度乘同一个伸缩系数',
    why:'物体沿三个轴对投影面有相同倾斜关系，精确正等轴测投影中每轴的单位长度都缩为约 0.816。简化画法让三个轴都用原长，整体比精确正等投影大约 1.225 倍。',
    method:'读题明确采用精确投影还是简化取值。列出三方向的真实尺寸，统一乘相同系数后沿对应轴量取。每个方向的累加距离都用同一换算。',
    check:'精确投影中，取长除以原长的结果三轴都约为 0.816。简化画法中三轴比值都是 1。两张画法的轴间角和轮廓比例保持一致。',
    example:{
      title:'把同一模型在两种取长约定下并排对照',
      setup:'长方体的长、宽、高分别是 40、30、24 mm。屏幕使用同一绘制单位，分别采用两套轴向系数。',
      stages:[
        {label:'精确正等轴测',observation:'三组边沿纸面轴向分别取约 32.6、24.5、19.6 mm。缩小幅度一致，图的三组边方向照旧。',svg:isoScale(.816,false)},
        {label:'简化正等画法',observation:'将三组轴向取长改为 40、30、24 mm，形体一致放大。各边与原来的轴平行，形体的长宽高比例也一致。',svg:isoScale(1,true)},
      ],
    },
    lab:'axonometry',
  },
  {
    title:'斜棱先定端点，圆先用外接框定切点',
    why:'斜棱在三个坐标上可能都有改变量，纸面倾角由各轴分量叠加决定。坐标面上的圆随该面一起投影，图上呈椭圆。原外接正方形变为轴测菱形，中点保持其相对位置。',
    method:'先用各轴方向的坐标确定斜棱两端，连出两个投影端点。圆先在所在轴测面画外接菱形，标四条边的中点作为切点。需精细画椭圆时，可继续把圆周上额外取样点按坐标转入轴测图。',
    check:'斜棱的两端要与三视图中的同名点对应。椭圆与四边要在标出的四个中点相切，曲线保持在菱形内。检查图例的孔口具体落在哪个坐标面。',
    example:{
      title:'在同一轴测方向处理斜边和圆孔',
      setup:'左边单独示意同一平面上的斜线 PQ，右边示意一个在 XY 面内的圆形孔口，外接正方形的边平行于 X 和 Y。',
      stages:[
        {label:'定端点和外接菱形',observation:'P、Q 由两轴各自转移后落到两个位置。圆孔的外接框沿 X、Y 轴方向形成菱形，确定了曲线的范围。',svg:isoFeatures(0)},
        {label:'连斜棱并标切点',observation:'P、Q 连成橙色斜线。菱形四边中点亮起，保留了原圆在外接正方形上的四个相切位置。',svg:isoFeatures(1)},
        {label:'核对完整椭圆',observation:'椭圆通过四个切点并在相应边上平滑相切。形状的长短方向取决于 XY 面的投影倾斜。',svg:isoFeatures(2)},
      ],
    },
  },
];

export const foundationObservations = {
  'drawing-basics': drawingBasics,
  'first-angle': firstAngle,
  'point-line-plane': pointLinePlane,
  solids,
  axonometric,
};
