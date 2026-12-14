const ink='#243952',blue='#2859b4',orange='#ad521e',grey='#69819d',grid='#d8e4f1';
const text=(x,y,label,fill=ink)=>`<text x="${x}" y="${y}" fill="${fill}" font-size="16" font-weight="600">${label}</text>`;
const line=(x1,y1,x2,y2,color=ink,width=2,extra='')=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" fill="none" stroke="${color}" stroke-width="${width}" ${extra}/>`;
const path=(d,color=ink,width=2,fill='none',extra='')=>`<path d="${d}" fill="${fill}" stroke="${color}" stroke-width="${width}" ${extra}/>`;
const dot=(x,y,color=blue,r=4)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
const dash='stroke-dasharray="6 5"';

function fillet(step){
  return text(40,36,'两条直边的 R10 相切连接')+
    line(120,212,396,212)+line(120,212,120,57)+
    (step>0?line(180,210,180,72,blue,1.5,dash)+line(119,152,385,152,blue,1.5,dash)+dot(180,152)+text(193,144,'C (10,10)',blue):'')+
    (step>1?path('M 120 152 A 60 60 0 0 0 180 212',orange,3)+dot(120,152,orange)+dot(180,212,orange)+
      text(42,143,'(0,10)',orange)+text(176,236,'(10,0)',orange):'');
}
function slope(step){
  if(step===0)return text(46,36,'平面斜度')+path('M 75 187 H 380 L 380 127 Z',ink,2,'#edf4ff')+
    line(75,219,380,219,blue)+line(75,211,75,229,blue)+line(380,211,380,229,blue)+text(205,245,'L = 60',blue)+
    line(405,127,405,187,orange)+text(392,115,'Δh = 6',orange)+text(138,103,'斜度 Δh/L = 1∶10',ink);
  return text(46,36,step===1?'锥度计入两侧直径':'换算锥体单侧的倾斜')+
    path('M 75 67 L 385 97 V 193 L 75 223 Z',ink,2,'#edf4ff')+line(54,145,417,145,grey,1.5,dash)+
    line(91,69,91,221,blue)+text(104,93,'D = 32',blue)+line(366,95,366,195,blue)+text(290,213,'d = 20',blue)+
    (step===1?text(123,257,'锥度 (D − d)/L = 12/60 = 1∶5',blue):
      path('M 75 67 H 385 V 97 Z',orange,2,'#f9e0ce')+text(137,257,'单侧变化是 6，单侧斜度 1∶10',orange));
}
function signedPoint(y,z){
  const x=192,ox=136,front=ox-z*2.05,top=ox+y*2.05;
  return line(40,ox,443,ox,ink)+text(39,124,'X')+text(424,158,'O')+line(423,53,423,231,grid)+
    line(x,Math.min(front,top,ox),x,Math.max(front,top,ox),grey,1.5,dash)+
    dot(x,front,blue,5)+dot(x,top,orange,5)+text(206,front-(front===top?12:5),`a′ · Z = ${z}`,blue)+
    text(206,top+19,`a · Y = ${y}`,orange)+text(43,33,'V 面正投影 a′ 与 H 面正投影 a');
}
function coneCutCase(step){
  const edges=path('M 117 65 L 32 213 H 202 Z',ink,2,'#edf4ff')+line(117,49,117,228,grey,1.3,dash);
  const alpha=[90,70,30,18][step], span=[68,67,33,19][step], rise=span/Math.tan(alpha*Math.PI/180);
  const cutting=line(123-span,161+rise,123+span,161-rise,orange,3);
  const cutShape=[`<circle cx="338" cy="145" r="54" fill="#edf4ff" stroke="${blue}" stroke-width="3"/>`,
    `<ellipse cx="338" cy="145" rx="77" ry="44" fill="#edf4ff" stroke="${blue}" stroke-width="3"/>`,
    path('M 270 104 Q 336 241 402 104',blue,3),path('M 270 85 Q 334 107 334 133 Q 334 169 270 193 M 405 85 Q 341 107 341 133 Q 341 169 405 193',blue,3)][step];
  return text(50,33,'轴向示意')+text(275,33,'理想二次曲线')+edges+cutting+cutShape+text(45,252,`切面与轴线夹角 α = ${alpha}°`,orange);
}
function fit(step){
  const shaft=[[-20,-5],[-10,10], [25,40]][step];
  const x=value=>187+value*5;
  const scale=Array.from({length:8},(_,i)=>(i-3)*10).map(value=>line(x(value),214,x(value),221,grey,1)+text(x(value)-11,244,value,grey)).join('');
  const bar=(from,to,y,color)=>`<rect x="${x(from)}" y="${y}" width="${x(to)-x(from)}" height="25" fill="${color}" rx="3"/>`+text(x(from),y-9,from,color)+text(x(to)-13,y-9,to,color);
  return text(40,32,'教学数据 · 以 Ø20.000 mm 为零线')+line(x(0),55,x(0),221,grey,1.5,dash)+
    text(37,113,'孔',blue)+text(37,177,'轴',orange)+bar(0,20,95,blue)+bar(...shaft,159,orange)+
    line(32,216,425,216,grey,1)+scale+text(360,270,'偏差 / μm',grey);
}
function axisTolerance(step){
  const datum=line(46,212,437,212,ink,3)+text(57,238,'安装面 A');
  const zone=`<rect x="209" y="60" width="50" height="153" fill="#e6efff" stroke="${blue}" stroke-width="2" stroke-dasharray="7 5"/>`+line(234,47,234,215,grey,1,dash);
  const dx=[0,38,12][step];
  const holeEdges=path(`M ${192+dx} 64 L 192 211 M ${276+dx} 64 L 276 211`,ink,3);
  return text(47,33,step===0?'孔径由两侧边界决定':'轴线相对安装面的垂直度')+datum+(step>0?zone:'')+holeEdges+
    line(234+dx,61,234,212,orange,3)+text(307,151,'孔轴线',orange)+
    (step===0?line(192,172,276,172,blue,1.5)+text(208,166,'Ø10',blue):'');
}
function surfaceTexture(step){
  const samples=[[0,0,-6,5,-8,4,0,-4,7,-5,6,-3,0],[0,10,19,24,19,10,0,-10,-19,-24,-19,-10,0],
    [18,17,17,14,12,9,5,0,-6,-13,-21,-30,-40]][step];
  const draw=samples.map((value,i)=>`${i?'L':'M'} ${60+i*29} ${150-value*2}`).join(' ');
  return text(46,36,['粗糙度 · 小尺度的微观起伏','波纹 · 较长周期的起伏','形状偏差 · 轮廓整体偏离'][step])+
    line(54,150,433,150,grey,1.5,dash)+path(draw,blue,3)+line(51,229,430,229,grey,1.5)+text(98,254,'横向距离，示意未按实际尺度绘制',grey);
}
function rib(step){
  const hatch=path('M 103 193 l 23 -24 M 140 193 l 26 -24 M 179 193 l 24 -24 M 217 193 l 24 -24 M 255 193 l 24 -24 M 292 193 l 26 -24 M 331 193 l 24 -24',grey,1.4);
  if(step===2)return text(38,38,'横向切过肋的材料')+path('M 116 195 H 365 V 168 H 263 V 77 H 218 V 168 H 116 Z',ink,2,'#edf4ff')+
    path('M 219 107 l 30 -30 M 219 136 l 43 -43 M 219 165 l 43 -43 M 241 168 l 21 -21',grey,1.5)+hatch+text(275,113,'肋上出现剖面线',blue);
  return text(38,38,step===0?'底板与加劲肋':'沿肋长方向剖切')+path('M 89 194 H 388 V 168 H 351 V 63 L 137 168 H 89 Z',ink,2,'#edf4ff')+
    line(137,168,351,168,ink)+text(253,141,'肋')+text(105,229,'底板')+(step>0?hatch+text(241,229,'底板画剖面线',blue):'');
}

export const additionalObservations={
  'drawing-basics':[
    {
      title:'圆弧连接的圆心与切点',summary:'已知圆角半径时，先找圆心轨迹的交点，再找切点，就能让圆弧与两条边平滑相接。',
      why:'圆的切线垂直于连到切点的半径。只要圆弧要与一条直边相切，圆心到这条直边的垂直距离就等于半径，两条边给出两条圆心轨迹。',
      method:'先向预定圆心所在的一侧分别平移两条边，距离都取 R。平行线交点是圆心，再从圆心向两条原边作垂线。垂足之间的圆弧就是连接段。',
      check:'若原边是有限长线段，切点必须落在实际边上。遇到圆弧与圆弧相接时，先区分内切或外切，圆心距离分别取半径差或半径和。',
      example:{title:'两条垂直直边用 R10 连接',setup:'把两条直边看成第一象限的坐标轴。观察从原边、辅助线到圆弧的变化。',stages:[
        {label:'确认原边',observation:'先确定平滑连接应落在右上区域。这个条件确定了平移辅助线的方向。',svg:fillet(0)},
        {label:'找圆心',observation:'两边分别平移 10 mm，交点 C(10,10) 到两条边的距离都等于 10 mm。',svg:fillet(1)},
        {label:'定位切点',observation:'切点分别为 (0,10) 和 (10,0)。圆弧的两端各沿原直边的方向离开，连接处没有折角。',svg:fillet(2)},
      ]},
    },{
      title:'斜度与锥度的差别',summary:'斜度比较一侧的高度变化，锥度比较同一锥体两端的直径变化。',
      why:'平面斜度描述某条线相对于给定基线的变化量。圆锥沿轴线向前，轴线两侧对称，所以直径的总变化是单侧半径变化的两倍。',
      method:'斜度用垂直于基线的差值除以沿基线的距离。锥度用两端直径之差除以两截面间的轴向距离，即 (D−d)/L。先画中心线并量轴向距离，换算单侧时再用直径差的一半。',
      check:'图上倾斜的那根边所量得的是斜长，公式中的 L 要从与轴线平行的方向量。把半径差拿去算锥度会让结果缩小一半。',
      example:{title:'同样长 60 mm，为什么数值差一倍',setup:'先观察高度差 6 mm 的斜面，再观察从 Ø32 变到 Ø20 的锥台。',stages:[
        {label:'斜面',observation:'沿基线前进 60 mm，高度改变 6 mm，所以斜度为 1∶10。',svg:slope(0)},
        {label:'锥台直径',observation:'沿轴向前进 60 mm，直径改变 12 mm，所以锥度为 1∶5。',svg:slope(1)},
        {label:'观察锥台单侧',observation:'改为观察中心线一侧，半径改变量回到 6 mm，与前面斜面的单侧变化相同。',svg:slope(2)},
      ]},
    },
  ],
  'first-angle':[
    {
      title:'把点移出第一分角后，OX 两侧怎样读',summary:'投影点相对 OX 的位置分别由高低和前后决定。先辨认是哪一幅投影，再读它的方向。',
      why:'正面投影保留 X 和 Z，水平投影保留 X 和 Y。将 H 面按本讲义的方向展开后，正面前方的 Y 映到 OX 下方，正面后方的 Y 映到 OX 上方。',
      method:'先在 OX 上定位同一个 X，再在同一条投射线上画两个投影点。用 Z 的正负放置 a′，用 Y 的正负放置 a。Y 或 Z 为零时，对应的投影点就在 OX 上。',
      check:'同一个投射线上两个投影落到 OX 同一侧是可能的。只凭它们都在上方或都在下方，无法判断哪一个是 a、哪一个是 a′。这里讨论的是空间点的坐标，通常的物体三视图布置仍按所采用的投影法组织。',
      example:{title:'只改变位置，跟踪 a 与 a′',setup:'固定 X＝26 mm。蓝色是正面投影 a′，橙色是水平投影 a。图中约定 Y 朝前为正、Z 朝上为正。',stages:[
        {label:'前方、上方',observation:'Y=16、Z=22，a 落在 OX 下方，a′ 落在 OX 上方。',svg:signedPoint(16,22)},
        {label:'移到正面后方',observation:'只把 Y 改为 −16，a 移到 OX 上方。Z 仍是 22，所以 a′ 原地不动。',svg:signedPoint(-16,22)},
        {label:'再降到水平面下方',observation:'再把 Z 改为 −22，a′ 移到 OX 下方。Y 未动，所以 a 留在 OX 上方。',svg:signedPoint(-16,-22)},
      ],lab:'projection-angles'},
    },
  ],
  'auxiliary-sections':[
    {
      title:'圆锥截交线为什么会改变类型',summary:'在切面避开锥顶时，切面的方向决定理想圆锥截交线的类型。实际零件的端面还会截掉曲线的一部分。',
      why:'设圆锥半顶角为 β，轴线与切面的锐夹角为 α。夹角大于 β 时，切面穿过单叶并形成闭合截线。夹角等于 β 时，切面平行于一条母线。夹角小于 β 时，切面可与双叶圆锥的两叶相交。',
      method:'先找轴和母线，在能看清两者的图上确定 β。再比较切面与轴线的夹角。确定类型后，逐点校核截线是否落在实际零件的有限区域内，再把点投影或转到辅助视图。',
      check:'若切面经过锥顶，会出现退化情况。对有限圆锥，遇到开口曲线时只画落在实体表面上的那一段，必要时与底面的直线交段组成截面边界。',
      example:{title:'比较四种切面方向',setup:'把半顶角设为 30°。左图仅提示切面方向，右图显示避开顶点的理想截线类型。',stages:[
        {label:'正切轴线',observation:'α=90°。切面垂直于轴线，各点到轴线距离相等，实形是圆。',svg:coneCutCase(0)},
        {label:'斜切并闭合',observation:'α=70°，大于 30°。切面在单叶上围成闭合椭圆。',svg:coneCutCase(1)},
        {label:'平行母线',observation:'α=30°。与一条母线平行，理想曲线为抛物线，零件上通常只保留有限段。',svg:coneCutCase(2)},
        {label:'近于平行轴线',observation:'α=18°，小于 30°。双叶圆锥的两叶各给出一支双曲线，单叶零件只截得其中一支的一部分。',svg:coneCutCase(3)},
      ],workbench:{label:'到截交线工作台移动切面'}},
    },
  ],
  'section-views':[
    {
      title:'肋板纵剖与横剖时，剖面线为何不同',summary:'沿肋的长度纵向剖切时，用轮廓交代肋的形状。横向切过肋的材料时，按所切材料绘制剖面线。',
      why:'剖切时仍要说明肋是薄壁加强结构。沿长度剖过肋时保留肋的可见轮廓，按规定省略肋上的剖面线，可以避免肋与整块底板看起来像同样厚实的材料。',
      method:'先在另一视图确认剖切面沿肋长方向还是横过肋厚。底板按实际切到的区域画剖面线，再单独处理肋。遇到轮辐等结构时，同样先认剖切方向，再对照对应的规定画法。',
      check:'对照另一幅视图才能确认肋的厚度。若沿长度和沿厚度都画成同样的图形，重新找剖切面与肋片的相对方向。',
      example:{title:'底板与薄肋的两种剖切方向',setup:'对照同一个有加劲肋的底板。图线为教学示意，重点观察哪些区域画剖面线。',stages:[
        {label:'辨认肋板',observation:'斜边围出加劲肋，下面的长条是底板。另一视图能看出肋片的真实厚度。',svg:rib(0)},
        {label:'沿肋纵剖',observation:'底板材料画剖面线。肋保留轮廓，内部留白，以便识别薄壁结构。',svg:rib(1)},
        {label:'横切肋片',observation:'切面横过肋厚，窄条显示真实截到的材料，肋的截面也画剖面线。',svg:rib(2)},
      ]},
    },
  ],
  'part-drawings':[
    {
      title:'算出极限尺寸，再判断配合',summary:'孔轴公称尺寸相同，仅表示共同的尺寸基准。能否装合取决于孔、轴实际尺寸所在的允许范围。',
      why:'最紧组合是最小孔配最大轴，最松组合是最大孔配最小轴。只要知道这两端，整个批次可能出现的间隙和过盈范围就清楚了。',
      method:'按给定偏差分别算最小孔、最大孔、最小轴和最大轴。然后两次都用孔减轴，得到最小间隙与最大间隙。两值为正表示均有间隙，两值为负表示均有过盈，一负一正表示可能是两种结果。',
      check:'出现零值时是恰好接触的边界，单独说清另外一端是间隙还是过盈。正式题目若给公差带代号，应按相应的公称尺寸分段查表，不能沿用本例偏差。',
      example:{title:'同一个 Ø20 孔，与三种轴对照',setup:'教学数据用 μm 表示相对于 20.000 mm 的偏差。孔的允许偏差总是 0 到 +20 μm。',stages:[
        {label:'有间隙',observation:'轴为 −20 到 −5 μm。最小间隙为 5 μm，最大间隙为 40 μm。',svg:fit(0)},
        {label:'可能间隙也可能过盈',observation:'轴为 −10 到 +10 μm。最紧时为 −10 μm，最松时为 +30 μm。',svg:fit(1)},
        {label:'有过盈',observation:'轴为 +25 到 +40 μm。孔减轴为 −40 到 −5 μm，过盈量为 5 到 40 μm。',svg:fit(2)},
      ]},
    },{
      title:'孔的直径合格与孔轴垂直是两件事',summary:'尺寸要求约束实际大小。几何公差还可以约束一个面的方向，或约束由工件表面得到的轴线。',
      why:'相同直径的孔，可以直着钻，也可以斜着钻。装配中，倾斜的孔即使大小合适，也可能使插销无法与另一件对齐。',
      method:'先沿直径标注找孔径要求，再按几何公差的指引确认控制的是哪个要素和哪个基准。若给出孔轴对基准 A 的垂直度及直径公差带，则检查孔轴是否可以完全容纳于与 A 垂直的圆柱形公差带内。',
      check:'截面图中的公差带画成两条示意边界，空间公差带应按图上要求解释。图中孔口或孔壁的某一点落在公差带投影内，不能代替核对整条被控制轴线。',
      example:{title:'同一 Ø10 孔，改变孔轴方向',setup:'图为轴向示意，蓝色是垂直度公差带在剖面中的范围，橙色是孔轴。',stages:[
        {label:'先读孔径',observation:'标注控制圆孔的实际直径。此时沿孔轴观察孔口可以核对其直径。',svg:axisTolerance(0)},
        {label:'轴线倾斜较大',observation:'孔径可以保持相同。橙色轴线上端超出蓝色范围，垂直度仍需判为超差。',svg:axisTolerance(1)},
        {label:'轴线留在允许范围',observation:'倾斜减小后，整条孔轴都落在允许范围内。孔轴允许有小偏差，仍能符合图示垂直度要求。',svg:axisTolerance(2)},
      ],lab:'drawing-tolerance'},
    },{
      title:'粗糙度、波纹与形状偏差怎样区分',summary:'同一表面可以同时存在微观起伏、较长周期的波纹和整体形状偏差，图纸会分别给出需要控制的项目。',
      why:'不同尺度的起伏对零件影响不同。微小纹理会影响摩擦或密封，整体弯曲可能影响接触和定位。只给一项控制量通常解决不了另一个尺度的问题。',
      method:'沿粗糙度引线或符号找到被要求的表面，读出给定的参数和限值。若还给平面度或垂直度，另查公差框格和基准。测量时根据课程规定采用对应方法，不能从这幅表面示意图的振幅直接读产品参数。',
      check:'Ra 反映相应粗糙度轮廓的平均偏离程度。同样的 Ra 可以对应不同纹理形状，也仍可能伴随较大的整体弯曲。',
      example:{title:'三种尺度的表面偏差',setup:'观察轮廓曲线与参考线。为了看清变化，示意图放大了起伏。',stages:[
        {label:'细小纹理',observation:'起伏频繁，单段距离短。这类微观纹理与表面粗糙度有直接关系。',svg:surfaceTexture(0)},
        {label:'较长波纹',observation:'出现平滑、有周期的波动。波纹的尺度比微观纹理大，评价时要按相应的尺度区分。',svg:surfaceTexture(1)},
        {label:'整体形状变形',observation:'轮廓随距离持续偏离参考线，即使把微小纹理去掉，整体形状仍有误差。',svg:surfaceTexture(2)},
      ],lab:'drawing-sheet'},
    },{
      title:'阶梯轴上的倒角、圆角与退刀槽',
      summary:'跟随轴端、轴肩和配合面，看三处加工细节分别改变哪条轮廓，怎样影响轴套安装。',
      why:'外倒角把轴端棱变成斜面，便于套入。轴肩圆角让两个直径的过渡更平缓。退刀槽提供加工让位和明确的槽底，尺寸与位置应按具体结构要求确定。',
      method:'在轴向视图里找轴端斜线、轴肩短圆弧和槽的两条边。再到端视确认哪几个轮廓呈同心圆。配合轴段尺寸和轴端倒角尺寸分别注明，槽宽与槽深分开读取。',
      check:'从装配位置复核轴套入口孔是否绕开轴肩圆角。直径差告诉你圆柱配合段的净空，肩面附近另按倒角与圆角检查是否干涉。几何尺寸用于本例观察。',
      example:{title:'同一根阶梯轴怎样画出和装入轴套',setup:'轴的配合直径为 Ø20，轴套孔为 Ø20.2，轴肩离端面 22 mm。把同一零件的工艺结构和装配状态放在一起看。',stages:[
        {label:'读轴端倒角',observation:'当 C＝2 mm 且为 45° 时，轴端面从 Ø20 缩成 Ø16，轴段仍保持 Ø20。同轴观察时两处直径分别形成边界。'},
        {label:'找轴肩与槽口',observation:'调整轴肩圆角和槽宽。圆角处轮廓连续转弯，槽口有两条明确的边。本例槽深固定 1.2 mm。'},
        {label:'核对轴套安装',observation:'将圆角调到 R3，把轴套入口设为 C2。肩面处出现几何干涉。再调到 C3，按本例的几何可恢复贴合。'},
      ],lab:'shaft-features'},
    },
  ],
};
