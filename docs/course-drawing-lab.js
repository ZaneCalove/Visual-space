import {observationAddress} from './course-links.js?v=20261130-learning-v25';

const stages = [
  ['views', '选视图'],
  ['section', '看剖切'],
  ['dimensions', '定基准与尺寸'],
  ['tolerance', '读几何公差'],
  ['sheet', '出零件图'],
  ['assembly', '读装配图'],
];

const components = [
  ['all', '全部零件'],
  ['base', '1 底板'],
  ['sleeve', '2 导套'],
  ['pin', '3 插销'],
];

const defaultState = {flange:4, cut:0, tilt:6, part:'all', profile:false};
const ink = '#243d47';
const accent = '#087c6a';
const muted = '#5c737c';
const standardLinks = {
  section: '<a href="https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=98FC4489987C8309C89CC2816AFFCE9C" target="_blank" rel="noopener noreferrer">剖视图和断面图 · GB/T 4458.6-2002</a>',
  tolerance: '<a href="https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=C87A687A21B36E2F2D3A09BDF03DCA01" target="_blank" rel="noopener noreferrer">国家标准目录 · GB/T 1182-2018</a>',
  sheet: '<a href="https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=6C3BD0FCD8FFFE7CEC6404FB0180EA96" target="_blank" rel="noopener noreferrer">图纸幅面和格式 · GB/T 14689-2008</a> <a href="https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=0F8577CB9AB82D5819048A87920CABAB" target="_blank" rel="noopener noreferrer">标题栏 · GB/T 10609.1-2008</a>',
};

const clamp = (value, low, high, fallback) =>
  Number.isInteger(value) ? Math.max(low, Math.min(high, value)) : fallback;
const p = value => Number(value.toFixed(3));
const coords = points => points.map(([x,y]) => `${p(x)},${p(y)}`).join(' ');
const label = (x, y, value, size = 14, color = ink, align = 'start') =>
  `<text x="${x}" y="${y}" fill="${color}" stroke="none" font-size="${size}" text-anchor="${align}">${value}</text>`;
const line = (x1,y1,x2,y2,width=1.65,color=ink,dash='') =>
  `<line x1="${p(x1)}" y1="${p(y1)}" x2="${p(x2)}" y2="${p(y2)}" stroke="${color}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
const rect = (x,y,w,h,width=1.65,color=ink,fill='none') =>
  `<rect x="${p(x)}" y="${p(y)}" width="${p(w)}" height="${p(h)}" stroke="${color}" stroke-width="${width}" fill="${fill}"/>`;
const poly = (points, width=1.65, color=ink, fill='none') =>
  `<polygon points="${coords(points)}" fill="${fill}" stroke="${color}" stroke-width="${width}"/>`;
const circle = (x,y,r,width=1.65,color=ink,fill='none',dash='') =>
  `<circle cx="${x}" cy="${y}" r="${p(r)}" fill="${fill}" stroke="${color}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;

function draftSVG(id, title, content, paper = false) {
  const stroke = paper ? '#233138' : '#47746d';
  return `<svg xmlns="http://www.w3.org/2000/svg" ${paper ? 'width="297mm" height="210mm" viewBox="0 0 297 210"' : 'viewBox="0 0 720 360"'} role="img" aria-label="${title}" font-family="system-ui, Microsoft YaHei, sans-serif" stroke-linejoin="round">
    <title>${title}</title>
    <defs>
      <pattern id="${id}-part" width="${paper ? 2.7 : 8}" height="${paper ? 2.7 : 8}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        ${line(0,0,0,paper ? 2.7 : 8,paper ? 0.4 : 1,stroke)}
      </pattern>
      <pattern id="${id}-base" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
        ${line(0,0,0,12,1,'#728798')}
      </pattern>
    </defs>
    ${rect(0,0,paper ? 297 : 720,paper ? 210 : 360,0,ink,'white')}
    ${content}
  </svg>`;
}

function axialPart(x, y, scale, flange, {id, offset=0, outline=false, thin=false, profileOnly=false} = {}) {
  const top = y - (16 + flange) * scale;
  const shoulder = y - 16 * scale;
  const weight = thin ? 0.48 : 1.85;
  const helper = thin ? 0.26 : 1;
  const cDash = thin ? '3 0.7 .6 .7' : '12 3 2 3';
  const hDash = thin ? '1.6 0.9' : '6 4';
  const hatch = `url(#${id}-part)`;
  const centerline = line(x,top-2*scale,x,y+2*scale,helper,muted,cDash);
  if (outline) {
    const silhouette = poly([
      [x-10*scale,y],[x+10*scale,y],[x+10*scale,shoulder],[x+14*scale,shoulder],
      [x+14*scale,top],[x-14*scale,top],[x-14*scale,shoulder],[x-10*scale,shoulder],
    ],weight);
    return silhouette + line(x-14*scale,shoulder,x+14*scale,shoulder,weight) +
      line(x-5*scale,top,x-5*scale,y,helper,muted,hDash) +
      line(x+5*scale,top,x+5*scale,y,helper,muted,hDash) + centerline;
  }
  const halfWidth = radius => Math.sqrt(Math.max(0, radius*radius-offset*offset)) * scale;
  const outerFlange = halfWidth(14), outerBody = halfWidth(10), hole = halfWidth(5);
  const profile = [];
  if (hole > 0) {
    for (const dir of [-1, 1]) {
      profile.push(poly([
        [x+dir*hole,top],[x+dir*outerFlange,top],[x+dir*outerFlange,shoulder],
        [x+dir*outerBody,shoulder],[x+dir*outerBody,y],[x+dir*hole,y],
      ],weight,ink,hatch));
    }
  } else if (outerBody > 0) {
    profile.push(poly([
      [x-outerFlange,top],[x+outerFlange,top],[x+outerFlange,shoulder],[x+outerBody,shoulder],
      [x+outerBody,y],[x-outerBody,y],[x-outerBody,shoulder],[x-outerFlange,shoulder],
    ],weight,ink,hatch));
  } else {
    profile.push(rect(x-outerFlange,top,outerFlange*2,shoulder-top,weight,ink,hatch));
  }
  const rims = offset===0 && !profileOnly
    ? line(x-hole,top,x+hole,top,weight) + line(x-hole,y,x+hole,y,weight)
    : '';
  return profile.join('') + rims + (offset === 0 ? centerline : '');
}

function plan(x, y, scale, {offset, thin=false, hidden=false} = {}) {
  const weight = thin ? 0.48 : 1.85;
  const helper = thin ? 0.25 : 1;
  const centerDash = thin ? '3 .7 .6 .7' : '12 3 2 3';
  const guides = line(x-17*scale,y,x+17*scale,y,helper,muted,centerDash) +
    line(x,y-17*scale,x,y+17*scale,helper,muted,centerDash);
  const shape = circle(x,y,14*scale,weight) + circle(x,y,5*scale,weight) +
    (hidden ? circle(x,y,10*scale,helper,muted,'6 4') : '');
  if (offset === undefined) return shape + guides;
  const level = y + offset*scale;
  const span = 17*scale;
  const color = thin ? ink : accent;
  const arrowWidth = thin ? 0.36 : 1.3;
  const arrow = pos => line(pos,level+3.3*scale,pos,level-arrowWidth*0.8,arrowWidth,color) +
    poly([[pos,level-arrowWidth*1.8],[pos-1.1*arrowWidth,level+arrowWidth],[pos+1.1*arrowWidth,level+arrowWidth]],0,color,color);
  return shape + guides + line(x-span,level,x+span,level,helper,color,offset ? '6 4' : '') +
    arrow(x-span) + arrow(x+span) +
    label(x-span, level+5.2*scale, 'A', thin ? 3 : 12, color, 'middle') +
    label(x+span, level+5.2*scale, 'A', thin ? 3 : 12, color, 'middle');
}

function unitDim(x, a, b, featureA, featureB, value, thin) {
  const width = thin ? 0.26 : 1;
  const arrow = thin ? 1.25 : 4;
  const size = thin ? 3 : 14;
  const tick = pos => poly([[x,pos],[x-arrow*.55,pos+arrow],[x+arrow*.55,pos+arrow]],0,ink,ink);
  return line(featureA,a,x+3*width,a,width) + line(featureB,b,x+3*width,b,width) +
    line(x,a,x,b,width) + tick(a) +
    poly([[x,b],[x-arrow*.55,b-arrow],[x+arrow*.55,b-arrow]],0,ink,ink) +
    label(x+(thin ? 2.5 : 8),(a+b)/2+(thin ? 1 : 4),value,size);
}

function callout(x,y, elbowX, elbowY, value, thin=false, arrow=false) {
  const width = thin ? 0.26 : 1;
  const size = thin ? 3 : 14;
  const dot = thin ? 0.52 : 2;
  let tip = circle(x,y,dot,0,ink,ink);
  if (arrow) {
    const length = Math.hypot(elbowX-x,elbowY-y);
    const ux = (elbowX-x)/length, uy = (elbowY-y)/length;
    const head = thin ? 1.7 : 6;
    const bx = x+head*ux, by = y+head*uy;
    tip = poly([[x,y],[bx-head*.3*uy,by+head*.3*ux],[bx+head*.3*uy,by-head*.3*ux]],0,ink,ink);
  }
  return tip + line(x,y,elbowX,elbowY,width) +
    line(elbowX,elbowY,elbowX+(thin ? 5 : 13),elbowY,width) +
    label(elbowX+(thin ? 6.5 : 16),elbowY+(thin ? 1 : 5),value,size);
}

function datumMark(x,y,thin=false) {
  const unit = thin ? 1 : 3;
  const w = thin ? 0.27 : 1;
  return poly([[x,y],[x-1.4*unit,y+2.4*unit],[x+1.4*unit,y+2.4*unit]],0,ink,ink) +
    line(x,y+2.4*unit,x,y+4.8*unit,w) + rect(x-2.1*unit,y+4.8*unit,4.2*unit,3.6*unit,w,ink,'white') +
    label(x,y+7.45*unit,'A',3*unit,ink,'middle');
}

function sizeAnnotations(x,y,scale,flange,thin=false) {
  const shoulder = y-16*scale;
  const top = shoulder-flange*scale;
  const right = x+(thin ? 22 : 24)*scale;
  const width = thin ? 0.26 : 1;
  const size = thin ? 3 : 14;
  const cap = x-10*scale;
  const left = x-20*scale;
  return unitDim(right,top,shoulder,x+14*scale,x+14*scale,String(flange),thin) +
    unitDim(left,shoulder,y,x-14*scale,x-10*scale,'16',thin) +
    line(cap,y,cap,y+(thin ? 7.5 : 27),width) +
    line(x+10*scale,y,x+10*scale,y+(thin ? 7.5 : 27),width) +
    line(cap,y+(thin ? 6 : 23),x+10*scale,y+(thin ? 6 : 23),width) +
    poly([[cap,y+(thin ? 6 : 23)],[cap+(thin ? 1.4 : 5),y+(thin ? 5.5 : 21)],[cap+(thin ? 1.4 : 5),y+(thin ? 6.5 : 25)]],0,ink,ink) +
    poly([[x+10*scale,y+(thin ? 6 : 23)],[x+10*scale-(thin ? 1.4 : 5),y+(thin ? 5.5 : 21)],[x+10*scale-(thin ? 1.4 : 5),y+(thin ? 6.5 : 25)]],0,ink,ink) +
    label(x,y+(thin ? 5.2 : 20),'Ø20',size,ink,'middle') +
    datumMark(x+12*scale,shoulder,thin);
}

function planAnnotations(x,y,scale,thin=false) {
  return callout(x+14*scale*.866,y-14*scale*.5,x+18*scale,y-16*scale,'Ø28',thin,true) +
    callout(x+5*scale*.707,y+5*scale*.707,x+17*scale,y+15*scale,'Ø10 通孔',thin,true);
}

function viewsFigure(state,id) {
  const scale=4.1, x=193, frontBase=150, topY=259;
  const front = axialPart(x,frontBase,scale,state.flange,{id,outline:true});
  const top = plan(x,topY,scale,{hidden:true});
  const aligned = line(x-14*scale,frontBase+7,x-14*scale,topY-11,0.8,'#abcbc2','5 5') +
    line(x+14*scale,frontBase+7,x+14*scale,topY-11,0.8,'#abcbc2','5 5');
  return draftSVG(id,'第一角主视与俯视，主视显示两段外圆，俯视显示同心圆',
    label(x,29,'主视',15,muted,'middle') + aligned + front + top + label(x,337,'俯视',15,muted,'middle') +
    line(302,42,302,316,1,'#e4eceb') +
    label(334,80,'主视显示台阶和两段轴向长度',17,ink) +
    line(335,113,374,113,1,muted,'6 4') + label(389,118,'被遮挡的通孔侧壁',15,muted) +
    label(334,186,'俯视显示台阶、内孔同轴',17,ink) +
    circle(353,221,12,1.5,ink) + label(389,226,'外缘和孔口为可见轮廓',15,muted) +
    circle(353,262,12,1.2,muted,'5 3') + label(389,267,'小外圆被凸缘遮挡',15,muted));
}

function sectionFigure(state,id) {
  const {flange,cut,profile} = state;
  const scale=5.1, x=513, base=250, planX=182, planY=173;
  const profileOnly = cut!==0 || profile;
  const title = cut!==0 ? 'A–A 偏切断面' : profileOnly ? 'A–A 轴向断面' : 'A–A 轴向全剖';
  return draftSVG(id,'从俯视定位切面，观察轴向全剖或偏切截面',
    label(planX,35,'俯视 · 剖切位置',16,muted,'middle') + plan(planX,planY,scale,{offset:cut}) +
    label(planX,313,cut === 0 ? '切面经过中心轴' : `切面距中心轴 ${cut} mm`,15,accent,'middle') +
    line(351,38,351,321,1,'#e4eceb') +
    label(x,35,title,16,ink,'middle') +
    axialPart(x,base,scale,flange,{id,offset:cut,profileOnly}) +
    label(x,313,profileOnly ? '只显示切面实际经过的材料' : '两端孔口后缘投影为实线',15,muted,'middle'));
}

function dimensionsFigure(state,id) {
  const x=185, y=241, tx=488, ty=180;
  return draftSVG(id,'导套轴向剖视与俯视上的尺寸和基准 A',
    label(x,37,'A–A · 台阶与安装肩面',16,ink,'middle') +
    axialPart(x,y,5.8,state.flange,{id}) + sizeAnnotations(x,y,5.8,state.flange) +
    label(tx,37,'俯视 · 同轴内、外圆',16,ink,'middle') +
    plan(tx,ty,4.8) + planAnnotations(tx,ty,4.8));
}

function toleranceFrame(x,y,unit=1) {
  const h=20*unit, width=105*unit, cell=25*unit;
  return rect(x,y,width,h,unit*1.1) +
    line(x+cell,y,x+cell,y+h,unit) + line(x+width-cell,y,x+width-cell,y+h,unit) +
    label(x+cell/2,y+14*unit,'⟂',15*unit,ink,'middle') +
    label(x+width/2,y+14*unit,'Ø0.10',12*unit,ink,'middle') +
    label(x+width-cell/2,y+14*unit,'A',12*unit,ink,'middle');
}

function toleranceFigure(state,id) {
  const span=state.tilt/100, center=511, zone=58, spread=span/.10*zone;
  const pass=span<=.10;
  const color=pass ? accent : '#a84231';
  return draftSVG(id,'Ø10 通孔的轴线相对基准 A 的垂直度，以及放大的圆柱公差带示意',
    label(183,38,'要求施加在 Ø10 通孔轴线上',16,ink,'middle') +
    axialPart(180,235,5.7,state.flange,{id}) + datumMark(248.4,143.8) +
    line(180,106,180,71,1.1,accent,'8 3 2 3') +
    toleranceFrame(118,272,1.16) +
    line(340,37,340,323,1,'#e4eceb') +
    label(center,38,'垂直度公差带的轴向示意',16,ink,'middle') +
    rect(center-zone/2,81,zone,168,1,'#cce4df','#e9f7f2') +
    line(center,65,center,260,1.2,accent,'9 3 2 3') +
    line(center-spread/2,240,center+spread/2,93,2.6,color) +
    line(center-95,260,center+95,260,1.8,ink) +
    datumMark(center+65,260) +
    label(center,72,'Ø0.10',13,accent,'middle') +
    label(center,325,pass ? '示例轴线可容于公差带' : '示例轴线超出公差带',15,color,'middle') +
    label(center+43,128,'示例轴线',13,color) +
    label(center-48,290,'基准 A',13,muted,'middle'));
}

function sheetFigure(state,id) {
  const x=94, y=88, topY=140, scale=2;
  return draftSVG(id,'带 A4 图框、标题栏、轴向全剖和俯视图的凸缘导套教学样图',
    rect(20,10,267,190,.55) +
    label(29,23,'凸缘导套 · 零件图',5.5,ink) +
    label(277,23,'第一角画法',3.6,muted,'end') +
    label(x,35,'A–A',3.7,ink,'middle') +
    axialPart(x,y,scale,state.flange,{id,thin:true}) +
    sizeAnnotations(x,y,scale,state.flange,true) +
    plan(x,topY,scale,{offset:0,thin:true}) + planAnnotations(x,topY,scale,true) +
    label(x,180,'俯视',3.2,muted,'middle') +
    label(172,69,'技术要求',4.3,ink) +
    label(172,79,'Ø10 通孔轴线对安装肩面 A 的垂直度',3.3,ink) +
    toleranceFrame(172,83,.36) +
    label(172,101,'去除毛刺。尺寸单位为 mm。',3.3,ink) +
    label(172,110,'图签及技术要求为课堂示例。',3.3,ink) +
    rect(166,165,121,35,.48) + line(166,178,287,178,.36) +
    line(166,189,287,189,.36) + line(235,178,235,200,.36) +
    line(263,178,263,200,.36) +
    label(170,173,'零件名称　凸缘导套',4.1) +
    label(170,185,'图号　JX-DT-01',3.5) +
    label(239,185,'比例 2∶1',3.5) +
    label(266,185,'A4',3.5) +
    label(170,196,'材料　45 钢（示例）',3.5) +
    label(239,196,'教学样图',3.5) +
    label(266,196,'1 / 1',3.5), true);
}

function assemblyFigure(state,id) {
  const {flange,part} = state;
  const x=375, scale=6.6, bottom=262, shoulder=bottom-16*scale;
  const top=shoulder-flange*scale, pinHead=top-4*scale, pinEnd=top+25*scale;
  const outer=23*scale, inner=10*scale, pinHalf=4.9*scale;
  const selected=(id,content) => `<g opacity="${part === 'all' || part === id ? '1' : '.23'}">${content}</g>`;
  const base = rect(x-outer,shoulder,outer-inner,bottom-shoulder,1.7,ink,`url(#${id}-base)`) +
    rect(x+inner,shoulder,outer-inner,bottom-shoulder,1.7,ink,`url(#${id}-base)`);
  const sleeve = axialPart(x,bottom,scale,flange,{id});
  const pin = poly([[x-8.5*scale,pinHead],[x+8.5*scale,pinHead],[x+8.5*scale,top],[x+pinHalf,top],
    [x+pinHalf,pinEnd],[x-pinHalf,pinEnd],[x-pinHalf,top],[x-8.5*scale,top]],1.7,ink,'#edf3f4');
  const callouts = selected('base',callout(x+19*scale,shoulder+42,561,205,'1 底板')) +
    selected('sleeve',callout(x+12*scale,shoulder-9,525,shoulder-16,'2 导套')) +
    selected('pin',callout(x+2*scale,pinHead+9,501,72,'3 插销'));
  return draftSVG(id,'底板、凸缘导套和插销的轴向装配剖视，按剖面线区分零件',
    label(42,44,'轴向装配剖视',18,ink) +
    selected('base',base) + selected('sleeve',sleeve) + selected('pin',pin) +
    line(x,Math.max(5,pinHead-15),x,pinEnd+15,1,muted,'11 3 2 3') + callouts +
    label(x,327,`销杆伸出底板 ${25-(16+flange)} mm`,15,accent,'middle'));
}

const diagrams = {
  views:viewsFigure, section:sectionFigure, dimensions:dimensionsFigure,
  tolerance:toleranceFigure, sheet:sheetFigure, assembly:assemblyFigure,
};

function guidance({mode,flange,cut,tilt,part,profile}) {
  if (mode === 'views') return [
    ['先定主视','工作时导套轴线竖直。主视画出两段外圆的台阶和高度，通孔侧壁在这里被遮挡。'],
    ['俯视补充孔形','第一角画法把俯视放在主视下方。圆孔和凸缘在俯视中显形，虚线圆是凸缘下的小外圆。左视与主视提供相同的轮廓。'],
  ];
  if (mode === 'section') {
    const note = cut===0 ? '经过轴线时，孔宽反映真实直径 Ø10 mm。' :
      cut<5 ? `距轴线 ${cut} mm 时，截面中的孔宽是弦长 ${(2*Math.sqrt(25-cut*cut)).toFixed(2)} mm。移动切面即可比较弦长与直径。` :
      cut===5 ? '切面恰好与孔壁相切，孔在截面中的开口宽度为零。' :
      '切面已经离开 Ø10 通孔的范围。这一位置的截面材料连续，原件仍有贯通孔。';
    const material = cut>=10 ? '切面到轴线的距离已达到小外圆的半径，截面只剩凸缘。恰好相切时，小外圆段只留下零面积接触。' :
      '两块有剖面线的区域或一块连续的剖面，对应切面实际经过的材料。';
    const comparison = profile
      ? '断面只画切面接触到的两块材料，所以没有跨过孔口空白的后缘线。'
      : '全剖要画切面后方可见的边。两端孔口的后缘投影为横实线，孔内仍不加剖面线。可切换「只看断面」比较同一个切面。';
    return [['用俯视定位切面',note],['从剖面线找材料',cut===0 ? comparison : material]];
  }
  if (mode === 'dimensions') return [
    ['让基准贴合零件的功能','凸缘下的安装肩面贴住底板，标为基准 A。从肩面分别量凸缘的厚度和小外圆段的长度。'],
    ['把尺寸放到能说明结构的图上',`剖视标凸缘厚 ${flange} mm、小外圆长 16 mm 和外径 Ø20。俯视放 Ø28 与 Ø10 通孔。总高 ${16+flange} mm 可由两段相加得到。`],
  ];
  if (mode === 'tolerance') return [
    ['读三格公差框','第一格表示垂直度，第二格把公差带定义为直径 0.10 mm 的圆柱区域，第三格把安装肩面 A 指定为基准。A 用来确定公差带的方向。孔位和孔径各有对应的标注或技术要求。'],
    ['观察轴线能否容于公差带',`示意把实际轴线简化为一条直线，并沿一个横向放大绘出。该轴线横向总偏移 ${(tilt/100).toFixed(2)} mm，${tilt<=10 ? '可容于直径 0.10 mm 的垂直公差带。' : '超出直径 0.10 mm 的垂直公差带。'}其中公差值是本例的教学设定。`],
  ];
  if (mode === 'sheet') return [
    ['从图签确认图样','右下角列出零件名称、图号、图幅、比例和页码。左侧布置轴向剖视及俯视，右侧说明加工与检验时读到的技术要求。'],
    ['读标注值和输出比例','图形按 2∶1 布置。标注数值按实际零件读取。下载的 SVG 使用 297 × 210 mm 页面，可在打印时选择实际大小。图签所示材料和技术要求为教学设定。'],
  ];
  const entries = {
    all:'底板托住导套的安装肩面，插销沿导套内孔导向。对照序号和明细表逐件追踪边界。',
    base:'底板的剖面线与导套方向不同。沿内侧边界找到底板孔，再看上表面怎样托住导套凸缘。',
    sleeve:'导套的两侧材料用相同方向、相同间距的剖面线表示。装配轴线两侧这两块区域属于同一个导套。',
    pin:'插销在这张纵向装配剖视中按实心销的画法省去剖面线。销杆与孔的公称尺寸差为 0.2 mm，实际间隙结合零件公差读取。',
  };
  return [
    ['沿边界和剖面线拆出零件',entries[part]],
    ['把导套单件装回去核对',`导套下端与底板下表面齐平。销杆从头下到端部共 25 mm，穿过高 ${16+flange} mm 的导套，伸出底板 ${9-flange} mm。`],
  ];
}

const slider = (key,label,min,max,step,value) =>
  `<label class="cdl-slider" data-cdl-field="${key}"><span>${label} <output data-cdl-value="${key}"></output></span>
    <input type="range" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${label}" data-cdl-range="${key}"></label>`;

let instance = 0;

export function mountCourseDrawingLab(root, mode = 'views', options = {}) {
  const memory = options.state ?? {};
  const id = `drawing-case-${++instance}`;
  const selectedMode=options.restoreMode&&Object.hasOwn(diagrams,memory.mode)?memory.mode:mode;
  const state = {
    mode: Object.hasOwn(diagrams,selectedMode) ? selectedMode : 'views',
    flange: clamp(memory.flange,3,8,defaultState.flange),
    cut: clamp(memory.cut,0,13,defaultState.cut),
    tilt: clamp(memory.tilt,0,18,defaultState.tilt),
    part: components.some(([id])=>id===memory.part) ? memory.part : defaultState.part,
    profile: memory.profile===true,
  };
  const events = new AbortController();
  root.innerHTML = `
    <section class="cdl" aria-labelledby="${id}-title">
      <h3 id="${id}-title">同一个导套，从选视图到装配图</h3>
      <p class="cdl-intro">沿同一根轴线对照外形、通孔、安装肩面和装配位置。改变凸缘厚度，可看到尺寸和销杆露出长度一起更新。</p>
      <nav class="cdl-stages" aria-label="导套制图步骤">${stages.map(([key,value])=>
        `<button type="button" data-cdl-stage="${key}" aria-pressed="false">${value}</button>`).join('')}</nav>
      <div class="cdl-controls">
        ${slider('flange','凸缘厚度',3,8,1,state.flange)}
        ${slider('cut','剖切面距轴线',0,13,1,state.cut)}
        ${slider('tilt','示例轴线横向偏移',0,18,1,state.tilt)}
        <button type="button" data-cdl-profile aria-pressed="false" hidden>只看断面</button>
        <button type="button" data-cdl-reset>恢复例题</button>
      </div>
      <div class="cdl-body">
        <figure class="cdl-figure">
          <div class="cdl-graphic" data-cdl-diagram tabindex="0" role="region" aria-label="导套图形，可横向滚动"></div>
          <figcaption data-cdl-caption></figcaption>
        </figure>
        <div class="cdl-side">
          <div class="cdl-guide" data-cdl-guide></div>
          <div class="cdl-parts" data-cdl-parts hidden>
            <table>
              <caption>装配明细</caption>
              <thead><tr><th scope="col">序号及零件</th><th scope="col">数量</th></tr></thead>
              <tbody>${components.slice(1).map(([key,value])=>
                `<tr><th scope="row"><button type="button" data-cdl-part="${key}" aria-pressed="false">${value}</button></th><td>1</td></tr>`).join('')}</tbody>
            </table>
            <button type="button" data-cdl-part="all" aria-pressed="false">查看全部零件</button>
          </div>
        </div>
      </div>
      <div class="cdl-footer"><div data-cdl-sources></div>
        ${options.chapterId?'<a class="course-observe-link" data-cdl-open-workshop>把当前导套带到制图工作台</a>':''}
        <button type="button" data-cdl-download hidden>下载零件图 SVG</button>
      </div>
      ${options.chapterId?'<p class="cdl-handoff-note" data-cdl-handoff-note></p>':''}
    </section>`;
  const find = key => root.querySelector(`[data-cdl-${key}]`);
  const explain = find('guide');
  const diagram = find('diagram');
  const caption = find('caption');
  const ranges = [...root.querySelectorAll('[data-cdl-range]')];
  const fields = {
    cut: root.querySelector('[data-cdl-field="cut"]'),
    tilt: root.querySelector('[data-cdl-field="tilt"]'),
  };
  const committed = {...state};
  function notify() {
    Object.assign(committed,state);
    options.onChange?.({...state});
  }

  function render() {
    for (const button of root.querySelectorAll('[data-cdl-stage]')) {
      button.setAttribute('aria-pressed',String(button.dataset.cdlStage===state.mode));
    }
    for (const button of root.querySelectorAll('[data-cdl-part]')) {
      button.setAttribute('aria-pressed',String(button.dataset.cdlPart===state.part));
    }
    for (const input of ranges) {
      const key=input.dataset.cdlRange;
      input.value=state[key];
      const quantity=key==='tilt' ? (state[key]/100).toFixed(2) : state[key];
      input.setAttribute('aria-valuetext',`${quantity} 毫米`);
      root.querySelector(`[data-cdl-value="${key}"]`).value=`${quantity} mm`;
    }
    fields.cut.hidden=state.mode!=='section';
    fields.tilt.hidden=state.mode!=='tolerance';
    find('profile').hidden=state.mode!=='section' || state.cut!==0;
    find('profile').setAttribute('aria-pressed',String(state.profile));
    find('parts').hidden=state.mode!=='assembly';
    find('download').hidden=state.mode!=='sheet';
    find('sources').innerHTML=standardLinks[state.mode] ?? '';
    diagram.dataset.cdlMode=state.mode;
    diagram.innerHTML=diagrams[state.mode](state,id);
    caption.textContent=`凸缘 Ø28 × ${state.flange} mm · 小外圆 Ø20 × 16 mm · Ø10 通孔`;
    explain.innerHTML=guidance(state).map(([title,body])=>`<div><h4>${title}</h4><p>${body}</p></div>`).join('');
    if (options.chapterId) {
      find('open-workshop').href='#'+observationAddress(options.chapterId,{
        stage:'workshop',returnAddress:options.returnAddress,sleeve:state,
      });
      find('handoff-note').textContent={
        views:'工作台会保留凸缘厚度，可立即转动导套并核对三视图。',
        section:`工作台打开${state.cut?'同位置的偏切截面':'同位置的轴向剖切'}，便于对照材料区和孔口。`,
        dimensions:'工作台打开同一件导套的尺寸图，可继续添加和修改标注。',
        tolerance:'工作台保留基准 A，并在技术要求中注明 Ø0.10 圆柱公差带。示例轴线偏移可在讲义里继续调整。',
        sheet:'工作台打开同一件导套的 A4 图纸，可调整布局、导出或保存工程。',
        assembly:'工作台载入同一套底板、导套与插销，可切换零件和分解观察。',
      }[state.mode];
    }
  }

  root.querySelector('.cdl').addEventListener('click',event=>{
    const target=event.target.closest('button');
    if (!target) return;
    const {cdlStage,cdlPart}=target.dataset;
    if (cdlStage && state.mode!==cdlStage) {
      state.mode=cdlStage;
      render();
      notify();
    } else if (cdlPart && state.part!==cdlPart) {
      state.part=cdlPart;
      render();
      notify();
    } else if (target.hasAttribute('data-cdl-profile')) {
      state.profile=!state.profile;
      render();
      notify();
    } else if (target.hasAttribute('data-cdl-reset')) {
      if (Object.keys(defaultState).every(key=>state[key]===defaultState[key])) return;
      Object.assign(state,defaultState);
      render();
      notify();
    } else if (target.hasAttribute('data-cdl-download')) {
      const markup=sheetFigure(state,`${id}-export`);
      const file=new Blob([markup],{type:'image/svg+xml;charset=utf-8'});
      const url=URL.createObjectURL(file);
      const download=document.createElement('a');
      download.href=url;
      download.download=`凸缘导套-零件图-凸缘${state.flange}mm.svg`;
      document.body.append(download);
      download.click();
      download.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    }
  },{signal:events.signal});
  for (const input of ranges) {
    const key=input.dataset.cdlRange;
    input.addEventListener('input',()=>{
      state[key]=Number(input.value);
      render();
    },{signal:events.signal});
    input.addEventListener('change',()=>{
      if (committed[key]!==state[key]) notify();
    },{signal:events.signal});
  }
  render();
  return ()=>events.abort();
}
