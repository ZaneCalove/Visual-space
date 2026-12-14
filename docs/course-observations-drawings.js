const ink='#26384d', muted='#526780', blue='#2759a8', green='#177366', orange='#a65324';
const line=(x1,y1,x2,y2,color=ink,width=2,dash='')=>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}"${dash?` stroke-dasharray="${dash}"`:''}/>`;
const label=(x,y,value,color=ink,size=16,align='start')=>
  `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" text-anchor="${align}">${value}</text>`;
const box=(x,y,w,h,fill='none',color=ink)=>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${color}" stroke-width="2"/>`;
const circle=(x,y,r,color=ink,fill='none')=>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${color}" stroke-width="2"/>`;
const path=(value,color=ink,width=2,fill='none')=>
  `<path d="${value}" fill="${fill}" stroke="${color}" stroke-width="${width}" stroke-linejoin="round"/>`;
const arrow=(x,y,direction,color)=>
  path(`M ${x+direction*7},${y-3} L ${x},${y} L ${x+direction*7},${y+3}`,color,1.8);
function horizontalDimension(x1,x2,base,y,value,color=blue) {
  return line(x1,base,x1,y+5,color,1)+line(x2,base,x2,y+5,color,1)
    +line(x1,y,x2,y,color,1.4)+arrow(x1,y,1,color)+arrow(x2,y,-1,color)
    +label((x1+x2)/2,y-6,value,color,14,'middle');
}

function hatchBox(x,y,w,h,color,direction=1,spacing=10) {
  const segments=[];
  const shift=direction*y;
  for(let phase=Math.floor((x-h-shift)/spacing)*spacing;phase<=x+w+h-shift;phase+=spacing){
    const start=phase+shift;
    const from=Math.max(0,direction>0?x-start:start-x-w);
    const to=Math.min(h,direction>0?x+w-start:start-x);
    if(to>from)segments.push(line(start+direction*from,y+from,start+direction*to,y+to,color,.8));
  }
  return segments.join('');
}

function threadFigure(state) {
  const internal=state==='internal';
  const major=state!=='minor', minor=state!=='major';
  const majorInk=major?blue:'#a1b0c3',minorInk=minor?orange:'#a1b0c3';
  const title=internal?'内螺纹 · 沿轴线剖开':'外螺纹 · 轴向正投影';
  const bounds=internal
    ? box(56,53,368,42,'#e5edf7')+box(56,181,368,42,'#e5edf7')
      +hatchBox(56,53,368,42,'#9caec1')+hatchBox(56,181,368,42,'#9caec1')
      +line(55,95,425,95,ink,3)+line(55,181,425,181,ink,3)
    : path('M64,138 L64,92 L94,92 L94,80 L386,80 L409,103 L409,173 L386,196 L94,196 L94,184 L64,184 Z',ink,2,'#eef3fa');
  const majorY=internal?79:80, minorY=internal?95:102;
  const opposite=y=>276-y;
  return label(240,27,title,ink,18,'middle')+bounds+line(41,138,438,138,muted,1,'9 4 2 4')
    +line(143,majorY,386,majorY,majorInk,internal?1.6:3.5)
    +line(143,opposite(majorY),386,opposite(majorY),majorInk,internal?1.6:3.5)
    +line(143,minorY,386,minorY,minorInk,internal?3.5:1.6)
    +line(143,opposite(minorY),386,opposite(minorY),minorInk,internal?3.5:1.6)
    +line(57,246,85,246,majorInk,internal?1.6:3.5)+label(96,252,'大径',majorInk)
    +line(186,246,214,246,minorInk,internal?3.5:1.6)+label(226,252,'小径',minorInk);
}

function datumFigure(mode) {
  const p=[84,144,344,404];
  const dims=mode==='chain'?
    horizontalDimension(p[0],p[1],158,188,'15 ± 0.1')+
    horizontalDimension(p[1],p[2],158,222,'50 ± 0.1') :
    horizontalDimension(p[0],p[1],158,188,'15 ± 0.1')+
    horizontalDimension(p[0],p[2],158,222,'65 ± 0.1',green);
  return label(240,27,mode==='chain'?'串联标注示例':'从同一基准定位',ink,18,'middle')
    +box(p[0],50,p[3]-p[0],108,'#f2f6fb')+line(p[0],50,p[0],158,green,4)
    +label(73,109,'A',green,18,'end')+line(77,104,84,104,green,1.6)
    +line(p[0],104,p[3],104,muted,1,'8 3 2 3')
    +p.slice(1,3).map(x=>circle(x,104,16,blue,'white')+line(x,76,x,164,muted,1,'8 3 2 3')).join('')
    +dims+label(244,259,mode==='chain'?'右孔距 A 可能为 64.8～65.2 mm':'左、右孔分别从 A 面测量',muted,15,'middle');
}

function assemblyFigure(part) {
  const selected=(key,fill)=>part==='all'||part===key?fill:'#f4f7fa';
  const base=selected('base','#cfe1f8'), sleeve=selected('sleeve','#c8eee5'), pin=selected('pin','#ffdfba');
  const baseHatch=selected('base','#7995bd'), sleeveHatch=selected('sleeve','#639b91');
  return label(240,25,'导向组件 · 轴向剖视示意',ink,18,'middle')
    +box(92,117,96,97,base)+box(292,117,96,97,base)
    +path('M151,117 V92 H216 V214 H188 V117 Z',ink,2,sleeve)
    +path('M329,117 V92 H264 V214 H292 V117 Z',ink,2,sleeve)
    +hatchBox(92,117,96,97,baseHatch,-1,11)+hatchBox(292,117,96,97,baseHatch,-1,11)
    +hatchBox(151,92,65,25,sleeveHatch)+hatchBox(264,92,65,25,sleeveHatch)
    +hatchBox(188,117,28,97,sleeveHatch)+hatchBox(264,117,28,97,sleeveHatch)
    +path('M216,92 H196 V71 H284 V92 H264 V241 H216 Z',ink,2,pin)
    +line(240,56,240,257,muted,1,'9 4 2 4')
    +line(107,152,69,152,blue,1)+label(20,158,'底板',blue)
    +line(315,102,350,68,green,1)+label(353,70,'导套',green)
    +line(262,237,305,237,orange,1)+label(315,243,'插销',orange);
}

function cylinderFigure(unfold) {
  if(unfold) return label(240,28,'侧面摊平 · 每个位置从接缝量起',ink,18,'middle')
    +box(65,57,350,156,'#e6f2fb')+line(65,57,65,213,orange,4)+line(415,57,415,213,orange,4)
    +line(152.5,57,152.5,213,green,2,'7 4')+label(163,98,'四分之一圈',green,15)
    +label(74,192,'接缝',orange,14)+label(406,192,'接缝',orange,14,'end')
    +horizontalDimension(65,415,213,247,'一圈周长 40π mm');
  return label(240,28,'直圆柱 · 先看一周和一根母线',ink,18,'middle')
    +path('M139,81 V206 A101,30 0 0 0 341,206 V81',blue,2,'#e6f2fb')
    +path('M139,206 A101,30 0 0 1 341,206',muted,1)
    +`<ellipse cx="240" cy="81" rx="101" ry="30" fill="#edf6fd" stroke="${blue}" stroke-width="2"/>`
    +line(341,81,341,206,orange,4)+label(350,146,'接缝母线',orange,15)
    +line(240,111,240,236,green,2,'7 4')+label(229,162,'四分之一圈',green,15,'end')
    +label(240,262,'底圆 Ø40 mm · 母线高 60 mm',muted,15,'middle');
}

function coneFigure(unfold) {
  if(unfold) {
    const a=[49.9,55.2],b=[270.1,55.2];
    return label(240,28,'圆锥侧面展开 · 两条半径边最后合拢',ink,18,'middle')
      +path(`M160,91 L${a.join(',')} A116,116 0 1 0 ${b.join(',')} Z`,blue,2,'#e6f2fb')
      +line(160,91,...a,orange,3)+line(160,91,...b,orange,3)
      +label(160,124,'216°',ink,19,'middle')+label(167,197,'圆弧 60π mm',blue,15,'middle')
      +label(302,110,'半径 = 斜高',orange,16)+label(302,136,'50 mm',orange,16);
  }
  return label(240,28,'经过圆锥轴线的截面',ink,18,'middle')
    +path('M210,61 L102,205 H318 Z',ink,2,'#edf5fc')
    +line(210,61,210,205,muted,1.5,'8 4')+line(210,61,318,205,orange,3)
    +line(210,205,318,205,green,3)+path('M210,193 H222 V205',muted,1.3)
    +label(195,140,'轴高 40',muted,16,'end')+label(270,134,'斜高 50',orange,16)
    +label(264,234,'底半径 30',green,16,'middle');
}

export const drawingObservations={
  'standard-parts':[
    {
      title:'从粗细线认出内外螺纹',
      why:'螺纹的简化图用两个直径位置表达螺纹的包络。大径始终离轴线更远。外螺纹的牙顶在大径，内螺纹的牙顶在小径，因此两者的粗细线关系不同。',
      method:'先找轴线，再从轴线向外分辨小径与大径。外螺纹的轴向视图用粗实线画大径、细实线画小径。内螺纹的轴向剖视用粗实线画小径、细实线画大径。看端视时，可见的牙顶通常画粗实线整圆，牙底画约四分之三圈的细实线。',
      check:'沿轴线检查图形是否对称，再确认剖面线画到代表真实材料边界的粗实线。读已旋合的一段时，按外螺纹的画法表达重叠区，分别辨认未旋合部分。',
      example:{
        title:'同轴对照螺柱与螺孔',
        setup:'只画直径位置的示意，图上把牙顶与牙底的间距放大。切换高亮后比较线距和粗细。',
        stages:[
          {label:'外螺纹大径',observation:'蓝色两线离中心轴较远。外螺纹的牙顶画在大径上，所以蓝线较粗。',svg:threadFigure('major')},
          {label:'外螺纹小径',observation:'橙色两线靠近中心轴，表示外螺纹的牙底。它们用细线表示，能与外包络区分。',svg:threadFigure('minor')},
          {label:'内螺纹剖视',observation:'孔内的牙顶围出较小的净空。橙色粗线因此更靠近中心，大径对应的蓝色细线画在材料一侧。',svg:threadFigure('internal')},
        ],
      },
    },
    {
      title:'顺着代号读直径、螺距和用途',
      why:'公称直径决定螺纹规格，螺距 P 表示同一轴截面内相邻牙上对应点的轴向距离。普通粗牙可省略螺距，显式写出的螺距仍须核对。多线螺纹还要区分螺距与转一圈的导程。',
      method:'圈出螺纹类型字母、公称直径和显式螺距。然后查旋向与公差带。盲螺孔另看有效螺纹深度能否满足啮合，最后在剖视图里找底孔的剩余空间。',
      check:'在配对处逐项比较螺纹类型、公称直径、螺距和旋向。普通通行孔的 Ø 尺寸只给孔径。需要确定紧固件长度时，再查零件厚度、所需啮合长度和孔底间距。',
      example:{
        title:'读盖板 Ø11 和底座 M10×1',
        setup:'盖板厚 6 mm，底座螺纹与盖板孔共轴，底座有效螺纹深 12 mm。',
        stages:[
          {label:'看孔的用途',observation:'盖板上的 Ø11 标注对应通行孔，让螺杆通过。底座才标有 M10×1，提供螺纹啮合。'},
          {label:'比较螺距',observation:'两种候选的公称直径都是 10 mm。底座写出了 1 mm 螺距，选同类型、同旋向的 M10×1 螺钉。'},
          {label:'看孔底空间',observation:'12 mm 从有效螺纹起点量取。图上还要另查底孔深度、端部形状和螺钉到孔底的距离。'},
        ],
      },
    },
    {
      title:'从力和运动看常用件的分工',
      why:'夹紧、定位和传递转矩是不同的装配任务。垫圈扩大头部的支承范围，定位销约束相对位置，键借助与键槽侧面的接触传递转矩。零件功能应结合图样和工况判读。',
      method:'先看部件之间需要保留或限制什么运动。沿螺栓轴线查夹紧路径，沿定位销查两件的共同销孔，再从轴与轮毂之间查键和配合槽。用明细表核对名称、规格和数量。',
      check:'试着指出每个标准件接触哪两处表面，并按接触面解释它的作用。标准件的完整规格以明细表、标注和相关标准为准。',
      example:{
        title:'带定位销的盖板与底座',
        setup:'盖板与底座用两根螺钉压紧，另有一根圆柱销跨过两件的接合面。可从常用件实验继续观察齿轮、轴承和弹簧。',
        stages:[
          {label:'沿轴看夹紧',observation:'螺钉头压住盖板，螺纹与底座啮合。夹紧力沿轴线使两件的接合面贴合。'},
          {label:'沿孔看定位',observation:'定位销跨过接合面进入两件的对位孔。装回盖板时，这一组孔帮助恢复平面内的位置。'},
          {label:'由运动找其他件',observation:'若组件换成轴与轮毂，先查相对转动，再沿圆周方向找键和槽侧面。轴承则应回到内外圈和滚动体读图。'},
        ],
        lab:'hardware-drawings',
      },
    },
  ],
  'part-drawings':[
    {
      title:'按四类信息读一张零件图',
      why:'制造者要知道做哪件、形状是什么和尺寸怎么取，检验者还要知道在哪些表面测什么。零件图用图形、尺寸、技术要求和标题栏把这些信息集中表达。',
      method:'先读标题栏确认零件名、图号、材料与比例。按视图方位圈出外形、孔和各类台阶。随后沿尺寸界线找对象，最后逐条把技术要求关联到面、轴线或整个零件。',
      check:'能用图形和数字复述零件几何，再说清标题栏、加工说明及检验要求分别在哪里。缩放图页后仍按标注读工件尺寸。',
      example:{
        title:'在 A4 样图中找到同一个导套',
        setup:'图纸给出一张轴向 A–A 和一张俯视，右下角是图签。',
        stages:[
          {label:'图形和名称',observation:'从图签读到凸缘导套。沿 A–A 的中心线找通孔，沿材料边界找凸缘和小外圆。'},
          {label:'尺寸和比例',observation:'凸缘 Ø28、小外圆 Ø20、内孔 Ø10 都是实际直径。2∶1 只说明纸面图形放大两倍。'},
          {label:'技术要求',observation:'读出孔轴相对安装肩面 A 的垂直度要求，再查图上的基准符号指向哪一面。'},
        ],
        lab:'drawing-sheet',
      },
    },
    {
      title:'让定形、定位和总体尺寸各自说清楚',
      why:'局部形状尺寸使孔或槽的大小确定，定位尺寸把特征放到实体上的指定位置，总体尺寸描述零件外包络。一只孔的大小与圆心位置需要不同条件。',
      method:'为每处特征记录大小及位置，给圆孔写直径并确定圆心的平面坐标。再核查零件整体长、宽、高能否读出。与加工功能有关的孔深或贯通条件单独核对。',
      check:'盖住任意一个尺寸，看是否会让某个位置或大小失去定义。若被盖住的尺寸始终能由其他尺寸算出，检查它是否需要作为参考尺寸出现。',
      example:{
        title:'双孔板的三类尺寸',
        setup:'安装板 80 × 40 × 12 mm，两孔径 Ø8，孔心沿长度距左端 15、65 mm，沿宽度距近侧长边 20 mm。',
        stages:[
          {label:'定形',observation:'「2 × Ø8 通孔」给出孔的数量、直径和贯通条件。画圆时半径取 4 mm。'},
          {label:'定位',observation:'以左端与近侧长边建立两个方向的起点。两个圆心为 (15,20) 与 (65,20) mm。'},
          {label:'总体',observation:'外形 80、40、12 mm 分别描述长、宽、厚。中心距可用 65 − 15＝50 mm 自检，孔边距左右近端各 11 mm。'},
        ],
      },
    },
    {
      title:'从功能基准开始量尺寸',
      why:'功能基准来自安装、贴合或配合决定的位置。相邻尺寸串接后，末端偏差会叠加。由同一基准直接标关键位置，可以独立约束这些位置相对该基准的偏差。',
      method:'从接触面或配合轴线选出各方向的起点。先列出必须直接控制的距离。实际装配若要求孔中心距优先，就直接控制中心距，并重新安排两端距离。用允许范围复核尺寸链。',
      check:'分清直接给出的功能控制尺寸和由它们算出的尺寸。不要用三个独立标注同时约束同一闭合关系，必要时把派生尺寸明确标为参考。',
      example:{
        title:'同一端面标注与串联标注对比',
        setup:'两例的公称孔心位置均为距端面 A 15 和 65 mm。尺寸分别采用示意用的 ±0.1 mm。',
        stages:[
          {label:'两个尺寸从 A 出发',observation:'右孔由 65 ± 0.1 mm 直接控制，范围 64.9～65.1 mm。两个孔之间的中心距由各自的偏差共同决定。',svg:datumFigure('baseline')},
          {label:'第二个从左孔量起',observation:'右孔距 A 等于 15 + 50 mm。两个尺寸都到极限时，右孔的位置可为 64.8～65.2 mm。中心距本身由 50 ± 0.1 mm 直接控制。',svg:datumFigure('chain')},
        ],
        lab:'drawing-dimensions',
      },
    },
    {
      title:'把尺寸放在能看清特征来源的视图',
      why:'视图若把孔积聚成虚线，读者很难直接看出孔的圆心和直径。用露出真实形状的视图读大小和位置，用剖视表达被遮挡的深度与转折。',
      method:'为每个尺寸选一幅最清楚的图。孔径和圆心坐标通常放在看到圆的一幅图，孔深从入口面在轴向剖视中读。安装肩面作为尺寸基准时，让尺寸界线或基准符号清楚地落在相关位置。',
      check:'沿每根尺寸界线指出两端实际对应的几何对象。跨视图再核对高度或深度的起算面，同时检查同一尺寸有没有重复表达。',
      example:{
        title:'给凸缘导套分配尺寸',
        setup:'导套有两个同轴外圆和一个轴向通孔。安装肩面是凸缘下方的接合面。',
        stages:[
          {label:'先看俯视',observation:'俯视有外圆和孔口两个同心可见轮廓，适合标凸缘 Ø28 和通孔 Ø10。'},
          {label:'再看 A–A',observation:'A–A 显示凸缘的轴向厚度、小外圆的 16 mm 长度和安装肩面所在高度。小外圆 Ø20 可在轴向图上用直径标注交代。'},
          {label:'核对尺寸起点',observation:'凸缘厚度从肩面到顶面，小外圆长度从肩面到底面。总高可由两段相加后核对。'},
        ],
        lab:'drawing-dimensions',
      },
    },
  ],
  assemblies:[
    {
      title:'用序号和明细表追踪同一零件',
      why:'序号将装配图中的一个轮廓带回零件名、规格与数量。一个零件的剖开部分可能分成两块，相同规格的多件零件也可能用同一序号。',
      method:'读图签确认组件，再按明细表从支承件到活动件逐件寻找。顺着序号引线找到所指边界，并在相邻视图里沿投影关系确认位置。重复出现的同类件与清单数量核对。',
      check:'给每种零件写出名称、所在位置、数量和作用。应能解释为什么导套剖面在中心线两边各出现一块，却属于一个连续的环形零件。',
      example:{
        title:'从已装配的导向组件点出三件',
        setup:'底板通过孔承托凸缘导套，插销进入导套内孔。',
        stages:[
          {label:'底板',observation:'底板位于下部，剖面在孔的左右两边相连于剖面之外。上表面托住导套的台肩。',svg:assemblyFigure('base')},
          {label:'导套',observation:'青绿色两块是同一个导套。它的小外圆装进底板孔，凸缘向外伸出。',svg:assemblyFigure('sleeve')},
          {label:'插销',observation:'橙色实心件从上方插入通孔，销头留在外面。沿中心线可复核三件同轴的关系。',svg:assemblyFigure('pin')},
        ],
        lab:'drawing-assembly',
      },
    },
    {
      title:'从接触面与极限尺寸读装配配合',
      why:'同轴只说明几何位置。配合要看两处实际相互作用的表面及极限尺寸。孔减轴为正时有间隙，为负时表明过盈。',
      method:'沿中心线找配合段，分开径向配合和端面贴合。把实际给出的孔、轴尺寸分别换算成上下极限，再用最小孔减最大轴求最小间隙，用最大孔减最小轴求最大间隙。',
      check:'最小间隙和最大间隙均为正，说明给定尺寸范围内均有间隙。若两值跨过零，可能出现间隙或过盈。判读时还要说明是哪对孔轴，避免混入其他直径。',
      example:{
        title:'导套内孔和销杆的间隙',
        setup:'假定教学检验值为孔 10.00～10.03 mm、销杆 9.78～9.82 mm。图中保留相对位置，径向细小间隙以文字给出。',
        stages:[
          {label:'找对两处表面',observation:'先看导套的内圆柱面与销杆的外圆柱面。导套外圆与底板孔构成另一组配合。',svg:assemblyFigure('all')},
          {label:'计算最小间隙',observation:'最小孔 10.00 减最大销杆 9.82，得到 0.18 mm。此组合给出最紧的情况。',svg:assemblyFigure('pin')},
          {label:'计算最大间隙',observation:'最大孔 10.03 减最小销杆 9.78，得到 0.25 mm。这组假定尺寸的间隙范围为 0.18～0.25 mm。',svg:assemblyFigure('sleeve')},
        ],
        lab:'drawing-assembly',
      },
    },
    {
      title:'区分装配图尺寸和单件制造尺寸',
      why:'装配图的尺寸服务于连接、安装、总体包络和活动空间。单件加工还需要完整的局部结构及技术要求，部分细节只在单件图或额外资料中指定。',
      method:'边读边注明尺寸属于配合、安装、总体范围还是性能。拆画单件时列出它自己的端面、轴线、台阶和孔，重新挑选能完整显示这些结构的视图，再核对原装配条件。',
      check:'想象把单件重新装回，检查高度、接触位置和剩余活动空间。对原图未给出的倒角、材料和公差，先查原始技术资料。',
      example:{
        title:'把导套从装配图中拆出',
        setup:'底板厚 16 mm，导套小圆柱长 16 mm，凸缘厚 4 mm，销头以下的杆长 25 mm。',
        stages:[
          {label:'找装配高差',observation:'导套肩面压在底板上，导套端面与底板下表面齐平。原图上能读出这些装配关系。'},
          {label:'组织单件尺寸',observation:'零件图还需说明凸缘 Ø28、内孔 Ø10 通孔、小外圆 Ø20 与各自的轴向尺寸，便于单件加工和检验。'},
          {label:'回装核查',observation:'导套总高 16＋4＝20 mm，销头贴合后，25 mm 的销杆伸出底板 5 mm。改变凸缘厚度可观察变化。'},
        ],
        lab:'drawing-assembly',
      },
    },
    {
      title:'用剖面线和轮廓一起划分零件',
      why:'剖面线说明切面经过了材料，可通过方向和间距区别相邻零件。在装配剖视中，轴向剖到符合相应画法的实心销、轴或紧固件时，通常按不剖表达。',
      method:'从图上任选一块剖面区域，沿它的外边界找到同组线，再用明细表确认归属。遇到空白区先判断是孔槽、仅位于切后，还是按规定省略剖面线的零件。',
      check:'同一零件的剖切材料通常采用一致的方向和间距。对相邻剖面沿接触线分别追踪，确认填线有没有穿过通孔、槽或零件分界。',
      example:{
        title:'读导套轴向装配剖视',
        setup:'底板和导套均被轴向切到，插销在图示剖切方向按实心销表达。',
        stages:[
          {label:'先追踪底板',observation:'沿底板上的剖面线找到孔口边界，那里和小外圆属于两个相邻零件。',svg:assemblyFigure('base')},
          {label:'再追踪导套',observation:'在中心线两边寻找相同剖面线方向和间距的区域，它们是同一个导套。凸缘下面与底板上表面接合。',svg:assemblyFigure('sleeve')},
          {label:'判断空白区',observation:'插销有独立轮廓且接入销头，虽无剖面线仍是实心零件。拆掉销后，导套内孔才是空腔。',svg:assemblyFigure('pin')},
        ],
        lab:'drawing-assembly',
      },
    },
  ],
  'surface-development':[
    {
      title:'从接缝建立立体表面和纸样的对应',
      why:'理想展开保留同一片表面上的路径长度。面与面相连可以绕棱转动。沿接缝剪开后，一条边在纸样上变为两条，成形时两条按原方向配对。',
      method:'先在立体中标出剪开的边、保留的折线和需要连回的端边。按同一方向给周界分段并在展开图上保持顺序。为纸模加舌边时，把净边和工艺边分色或标线。',
      check:'核对每对接缝长度一致、方向对应，所有纸样面都能拼回原位置。球面采用分瓣近似时，检查分片数量、接缝和形变。',
      example:{
        title:'沿立柱母线剪开一圈',
        setup:'沿一条竖直母线剪开 Ø40 mm 的圆柱，标记距接缝四分之一圈的另一条母线。',
        stages:[
          {label:'在立体上标记',observation:'橙色母线是剪开的位置。绿色母线和它之间的圆周距离为底周长的四分之一。',svg:cylinderFigure(false)},
          {label:'在平面上查配对',observation:'橙色母线分成两条等长的短边。绿色母线仍距起边一段四分之一周长，从展开图上可直接量取。',svg:cylinderFigure(true)},
        ],
        lab:'net-cases',
      },
    },
    {
      title:'把圆柱周长转成矩形的长边',
      why:'直圆柱侧面可用从接缝量起的周向弧长 s 和从底面量起的高度 z 定位。沿圆周量出的路程在展开后变成直线长度，平行于轴的母线长度仍等于圆柱高。',
      method:'确认直径后取 r＝d/2，用 2πr 求净展开长度。用圆柱高 h 作另一边。需要封两端时，再配两个同直径的圆片，周边净边分别与矩形的上下长边组合。',
      check:'将纸样短边对合后，圆口一周应等于矩形长边。用柱体的周长乘以高度核对侧面积，再检查纸模上的粘贴舌是否留在净图之外。',
      example:{
        title:'Ø40 × 60 mm 的圆柱展开',
        setup:'底面直径 40 mm，高 60 mm。沿竖直母线打开侧面，两个圆端面另外画。',
        stages:[
          {label:'看周长和母线',observation:'半径 r＝20 mm，底面一周是 40π mm。所有竖直母线长度为 60 mm。',svg:cylinderFigure(false)},
          {label:'摊成净纸样',observation:'矩形净尺寸为 40π × 60 mm，长约 125.66 mm。左右短边合拢，上下长边分别围合两个 Ø40 mm 端面。',svg:cylinderFigure(true)},
        ],
      },
    },
    {
      title:'由圆锥斜高和底周长确定扇形',
      why:'每根圆锥母线都从锥顶到底圆，展开后成为从同一圆心发出的半径。底圆的一周则转成扇形弧，两段路程相等。',
      method:'在过轴线的截面上找轴高 h 和底半径 r，用直角三角形求斜高 g＝√(h²＋r²)。以 g 为扇形半径，以 2πr 为扇形弧长，对照半径 g 的整圆求角 360° × r/g。',
      check:'计算所得扇形弧长应等于底圆周长，两条半径边都应等于斜高。圆台可将母线延长找到原锥顶，再比较内外两段弧。球面分瓣的纸样只能近似合拢。',
      example:{
        title:'底半径 30 mm、轴高 40 mm 的圆锥',
        setup:'过轴剖面里，底半径与轴高垂直，锥顶到任一底缘点都是母线。',
        stages:[
          {label:'求母线实长',observation:'斜边长 √(30²＋40²)＝50 mm。摊平以后，从锥顶到弧边仍是 50 mm。',svg:coneFigure(false)},
          {label:'确定扇形圆心角',observation:'底圆周长是 60π mm，半径 50 mm 的整圆周长为 100π mm。保留整圆的 3/5，得到 216° 的扇形。',svg:coneFigure(true)},
          {label:'合拢并核对',observation:'让图中两条橙色半径边重合，扇形弧恰好围成半径 30 mm 的圆口。若要封底，再配一块 Ø60 mm 圆片。',svg:coneFigure(true)},
        ],
        lab:'net-cases',
      },
    },
  ],
};
