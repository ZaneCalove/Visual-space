const ink = '#21344e';
const blue = '#215ab6';
const teal = '#11736f';
const warm = '#a14e2f';
const guide = '#7087a5';
const soft = '#eef4fe';
const cyan = '#dcefeb';
const amber = '#f7e9da';
const construction = { stroke: guide, width: 1.25, dash: '4 4' };
const hidden = { stroke: blue, width: 1.8, dash: '6 4' };
const active = { stroke: blue, width: 2.5 };
const center = { stroke: teal, width: 1.35, dash: '8 3 2 3' };

function escapeSvg(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
}

function outline({ stroke = ink, width = 2.2, fill = 'none', dash } = {}) {
  return `fill="${fill}" stroke="${stroke}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ''}`;
}

function line(x1, y1, x2, y2, style) {
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${outline(style)}/>`;
}

function path(points, style, closed = false) {
  return `<${closed ? 'polygon' : 'polyline'} points="${points.map(point => point.join(',')).join(' ')}" ${outline(style)}/>`;
}

function box(x, y, width, height, style) {
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" ${outline(style)}/>`;
}

function ellipse(cx, cy, rx, ry, style) {
  return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" ${outline(style)}/>`;
}

function dot(x, y, color = blue) {
  return `<circle cx="${x}" cy="${y}" r="4" fill="${color}"/>`;
}

function label(x, y, value, { color = ink, align = 'start', size = 15 } = {}) {
  return `<text x="${x}" y="${y}" fill="${color}" text-anchor="${align}" font-size="${size}" font-weight="650">${escapeSvg(value)}</text>`;
}

function arrow(x1, y1, x2, y2, color = blue) {
  const straight = Math.atan2(y2 - y1, x2 - x1);
  const barb = offset => [x2 - 8 * Math.cos(straight + offset), y2 - 8 * Math.sin(straight + offset)];
  return line(x1, y1, x2, y2, { stroke: color, width: 1.65 }) +
    path([barb(0.55), [x2, y2], barb(-0.55)], { stroke: color, width: 1.65 });
}

function paper(name, height, contents) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 ${height}" role="img" aria-label="${escapeSvg(name)}"><rect width="400" height="${height}" rx="12" fill="#f8faff"/><g font-family="system-ui, Microsoft YaHei, sans-serif" stroke-linecap="round" stroke-linejoin="round">${contents}</g></svg>`;
}

function frame(title, caption, height, contents) {
  return { title, caption, svg: paper(title, height, contents) };
}

function steppedViews(showGuides) {
  return label(47, 30, '主视 · XZ') + label(245, 30, '左视 · YZ') + label(47, 213, '俯视 · XY') +
    path([[47, 136], [145, 136], [145, 56], [95, 56], [95, 94], [47, 94]], { fill: soft }, true) +
    box(245, 56, 64, 80, { fill: soft }) + line(245, 94, 309, 94) +
    box(47, 224, 98, 64, { fill: soft }) + line(95, 224, 95, 288) +
    (showGuides ? line(95, 56, 95, 245, construction) + line(95, 56, 267, 56, construction) +
      line(95, 245, 267, 245, construction) + line(267, 56, 267, 245, construction) +
      line(246, 224, 310, 288, { stroke: teal, width: 1.65 }) +
      dot(95, 56) + dot(95, 245) + dot(267, 56) + dot(267, 245, teal) +
      label(105, 50, 'P 的主投影', { color: blue }) +
      label(154, 266, '深度换向', { color: teal }) +
      label(321, 281, '45°', { color: teal }) : '');
}

function bracketPieces() {
  return path([[36, 182], [230, 182], [306, 143], [112, 143]], { fill: '#edf0da' }, true) +
    path([[36, 182], [230, 182], [230, 199], [36, 199]], { fill: '#d7e2ba' }, true) +
    path([[230, 182], [306, 143], [306, 160], [230, 199]], { fill: '#c3d1a2' }, true) +
    path([[197, 169], [270, 133], [270, 87], [197, 123]], { fill: cyan }, true) +
    path([[170, 156], [197, 169], [197, 123], [170, 110]], { fill: '#b8ddd6' }, true) +
    path([[73, 176], [173, 127], [209, 110], [210, 163], [185, 176]], { fill: amber }, true) +
    path([[179, 80], [247, 47], [273, 102], [205, 135]], { fill: '#b6cff6' }, true) +
    ellipse(258, 74, 29, 33, { fill: soft }) + ellipse(192, 107, 29, 33, { fill: '#d2e2fa' }) +
    ellipse(192, 107, 15, 19, { fill: '#f8faff' }) +
    line(204, 101, 199, 115, { stroke: guide, width: 1.2 }) +
    arrow(79, 224, 112, 191, teal) + label(26, 235, '底板', { color: teal }) +
    arrow(79, 127, 124, 151, warm) + label(25, 123, '肋板', { color: warm }) +
    arrow(330, 118, 248, 138, teal) + label(335, 123, '托板', { color: teal }) +
    arrow(313, 34, 267, 51, blue) + label(318, 39, '圆筒', { color: blue });
}

function bracketElevation(x, y, highlighted = false) {
  return path([[x, y + 118], [x + 154, y + 118], [x + 154, y + 134], [x, y + 134]], { fill: soft }, true) +
    box(x + 99, y + 83, 45, 35, { fill: highlighted ? cyan : soft }) +
    path([[x + 18, y + 118], [x + 96, y + 62], [x + 104, y + 84], [x + 94, y + 118]], { fill: highlighted ? amber : soft }, true) +
    ellipse(x + 113, y + 56, 27, 27, { fill: soft }) +
    ellipse(x + 113, y + 56, 13, 13, highlighted ? active : undefined) +
    (highlighted ? line(x + 81, y + 56, x + 145, y + 56, center) + line(x + 113, y + 25, x + 113, y + 89, center) : '');
}

function cutViews(cut) {
  const elevation = cut
    ? path([[56, 135], [170, 135], [170, 90], [125, 48], [56, 48]], { fill: soft }, true)
    : box(56, 48, 114, 87, { fill: soft });
  return label(56, 27, '主视') + label(56, 183, '俯视') + elevation +
    box(56, 196, 114, 65, { fill: soft }) +
    (cut ? path([[125, 48], [170, 48], [170, 90]], construction) + line(125, 48, 170, 90, active) +
      line(125, 48, 125, 261, construction) + line(125, 196, 125, 261, active) +
      arrow(241, 38, 162, 61, warm) + label(251, 40, '去掉的楔块', { color: warm }) +
      arrow(248, 219, 129, 219) + label(256, 223, '斜面上沿', { color: blue }) :
      path([[125, 48], [170, 48], [170, 90]], { fill: amber, stroke: warm }, true) +
      arrow(252, 60, 167, 65, warm) + label(258, 58, '待去料', { color: warm }) +
      label(237, 218, '基础外包体'));
}

function planCircle(x, y) {
  return box(x, y, 84, 75, { fill: soft }) + ellipse(x + 42, y + 37, 21, 21, active) +
    line(x + 14, y + 37, x + 70, y + 37, center) + line(x + 42, y + 10, x + 42, y + 65, center);
}

function thirdView(step) {
  const v = [[46, 110], [203, 110], [164, 36], [85, 36]];
  let main = path(v, { fill: soft }, true);
  if (step === 3) {
    main = path([[46, 110], [102, 110], [87, 83], [162, 83], [147, 110], [203, 110], [164, 36], [85, 36]], { fill: soft }, true) +
      path([[102, 110], [87, 83], [162, 83], [147, 110]], active);
  }
  const side = step === 1
    ? [[255, 110], [367, 110], [350, 36], [272, 36]]
    : [[255, 110], [367, 110], [350, 36], [326, 36], [326, 60], [294, 60], [294, 36], [272, 36]];
  const nearSlotEdge = [[102, 171], [87, 177], [162, 177], [147, 171]];
  const farSlotEdge = [[147, 283], [162, 277], [87, 277], [102, 283]];
  const planOutline = step === 3
    ? path([[46, 171], ...nearSlotEdge, [203, 171], [203, 283], ...farSlotEdge, [46, 283]], { fill: soft }, true)
    : box(46, 171, 157, 112, { fill: soft });
  const plan = planOutline +
    path([[46, 171], [85, 188], [164, 188], [203, 171]], {}) +
    path([[46, 283], [85, 266], [164, 266], [203, 283]], {}) +
    (step === 1 ? line(85, 188, 85, 266) + line(164, 188, 164, 266) :
      line(85, 188, 85, 210) + line(85, 242, 85, 266) + line(164, 188, 164, 210) + line(164, 242, 164, 266));
  const notch = step >= 2 ? line(72, 210, 177, 210, active) + line(72, 242, 177, 242, active) +
    line(72, 210, 72, 242, active) + line(177, 210, 177, 242, active) +
    line(294, 60, 326, 60, active) + line(72, 60, 177, 60, hidden) : '';
  const lowerSlot = step === 3 ?
    [87, 102, 147, 162].map(x => line(x, 177, x, 277, hidden)).join('') +
    path(nearSlotEdge, active) + path(farSlotEdge, active) +
    [102, 147].map(x => line(x, 171, x, 177, active) + line(x, 277, x, 283, active)).join('') +
    line(87, 83, 87, 177, construction) + line(162, 83, 162, 177, construction) +
    line(261, 83, 361, 83, hidden) +
    arrow(220, 226, 164, 224) + label(229, 231, '中段被挡', { color: blue }) +
    arrow(220, 269, 164, 276) + label(229, 274, '端部露出', { color: blue }) :
    label(224, 245, step === 1 ? '先画外包轮廓' : '从左视搬槽宽', { color: blue });
  return label(46, 23, '已知主视') + label(255, 23, '已知左视') + label(46, 158, '补俯视') +
    main + path(side, { fill: soft }, true) + plan + notch + lowerSlot +
    (step === 1 ? line(46, 110, 46, 171, construction) + line(203, 110, 203, 171, construction) +
      label(223, 270, '长取主视 · 宽取左视', { color: teal }) : '');
}

function recoverViews(showHoles) {
  return label(45, 25, '主视') + label(45, 198, '俯视') +
    path([[45, 155], [283, 155], [283, 56], [223, 56], [164, 118], [45, 118]], { fill: soft }, true) +
    box(45, 212, 238, 97, { fill: soft }) +
    path([[45, 258], [164, 258], [164, 309], [45, 309]], { fill: cyan }, true) +
    line(164, 212, 164, 258) + line(223, 212, 223, 309) +
    line(78, 118, 78, 295, construction) + line(126, 118, 126, 295, construction) +
    (showHoles ? ellipse(78, 283, 11, 11, active) + ellipse(126, 283, 11, 11, active) +
      [67, 89, 115, 137].map(x => line(x, 118, x, 155, hidden)).join('') +
      line(57, 283, 147, 283, center) + line(78, 262, 78, 304, center) + line(126, 262, 126, 304, center) +
      arrow(320, 130, 138, 134) + label(310, 118, '孔壁', { color: blue }) :
      arrow(326, 274, 150, 276, teal) + label(302, 257, '缺口底面', { color: teal }) +
      dot(78, 283, teal) + dot(126, 283, teal));
}

export const finalsCombinationVisuals = {
  'chapter-three-review': {
    intro: '进到组合体之前，先分清两种边界的来源。截交线由截平面和实体表面共同决定。相贯线由两个形体表面共同决定。认出来源后，再看这条边界投到各个视图时发生了什么。',
    frames: [
      frame('斜切圆柱 · 同一圈边界出现三种形状',
        '自编示意。截平面对主投影面垂直，对俯投影面倾斜。主视中，截交线积聚成一条斜直线。俯视中，它与竖直圆柱的圆外轮廓重合。左视中，同一圈截交线投成椭圆。',
        223, label(67, 35, '主视', { align: 'middle' }) + label(200, 35, '俯视', { align: 'middle' }) +
          label(331, 35, '左视', { align: 'middle' }) +
          path([[29, 147], [104, 147], [104, 65], [29, 103]], { fill: soft }, true) +
          line(29, 103, 104, 65, active) + line(67, 72, 67, 160, center) +
          ellipse(200, 104, 38, 38, { ...active, fill: soft }) +
          line(155, 104, 245, 104, center) + line(200, 59, 200, 149, center) +
          path([[294, 146], [369, 146], [369, 85], [294, 85]], { fill: soft }, true) +
          ellipse(331, 85, 37.5, 19, { ...active, fill: soft }) +
          line(331, 58, 331, 159, center) +
          label(67, 190, '斜直线', { color: blue, align: 'middle' }) +
          label(200, 190, '圆', { color: blue, align: 'middle' }) +
          label(331, 190, '椭圆', { color: blue, align: 'middle' })),
      frame('相贯圆柱 · 两个圆柱同时限定交点',
        '图示为等径、轴线正交且相交的特殊情形。沿两轴所在平面的法向投影，两个圆柱面都把同一空间点限制在自己的表面上，两组相贯线因此投成两条对角倾斜线段。直径或轴线关系一变，要重新找点。',
        226, label(102, 28, '两圆柱的投影带', { align: 'middle' }) +
          label(295, 28, '取共同点', { align: 'middle' }) +
          box(78, 45, 48, 137, { fill: soft }) + box(32, 90, 140, 48, { fill: cyan }) +
          line(102, 39, 102, 188, center) + line(26, 114, 178, 114, center) +
          box(272, 45, 48, 137, { fill: soft }) + box(226, 90, 140, 48, { fill: cyan }) +
          line(296, 39, 296, 188, center) + line(220, 114, 372, 114, center) +
          box(272, 90, 48, 48, construction) + line(272, 90, 320, 138, active) +
          line(272, 138, 320, 90, active) + [272, 320].flatMap(x => [90, 138].map(y => dot(x, y))).join('') +
          label(296, 211, '相贯线的投影', { color: blue, align: 'middle' }))
    ],
    tips: [
      { title: '截交先找会转折的位置', text: '圆柱上先找最高点、最低点和轮廓素线上的点，再补中间点。已知一个视图里的点时，用坐标对应关系去另外两图找同一点。' },
      { title: '相贯逐点看两个表面', text: '画出辅助截面的两条截线。它们的交点才会同时在两个曲面上。连接各点前，先判断哪些点属于同一段空间曲线。' }
    ],
    takeaway: '先说清边界由谁形成，再决定从哪个视图找点、在哪个视图连线。'
  },
  'three-view-directions': {
    intro: '把空间点看成三个坐标。主视保留长和高，俯视保留长和宽，左视保留宽和高。三等关系，就是同一个坐标在两幅图中各保存了一次。',
    frames: [
      frame('把三幅图排在第一角位置',
        '主视在上，俯视放在主视正下方，左视放在主视右方。画布上相距很远的点，只要代表同一空间位置，仍可用投影关系对应起来。',
        311, steppedViews(false)),
      frame('给台阶上角点 P 对长、平高、转宽',
        '沿主视的竖向投影线把长度传给俯视。沿主视的水平投影线把高度传给左视。俯、左两图的深度方向在画布上互相垂直，用 45° 换向线将同一深度转过去。',
        311, steppedViews(true))
    ],
    tips: [
      { title: '找 OX 上下成对的点', text: '展开投影面后，同一个点的主投影和俯投影处于同一条垂直 OX 的投影线上。各自离 OX 的距离分别对应高与深，两段距离可不同。' },
      { title: '先确定观察的前、后侧', text: '碰到左视左右位置反了，先在俯视标定靠近主视的一侧，再沿换向线传到左视。全图始终使用相同的观察方向和基准。' }
    ],
    takeaway: '共用坐标先投齐，缺少的坐标从第三个可用方向取。'
  },
  'surface-joins': {
    intro: '想象用手指顺着外表面走过组合位置。一路平滑且紧贴时，连接处通常只用来定位。遇到台阶或方向突变，再判断形成的交线从当前方向能否看见。',
    frames: [
      frame('共面接合 · 保留外边界，省略拼接缝',
        '左边虚线是示意用分块线。合起来后，两块正面的法向一致，表面连续，右边的正式投影只画外轮廓。边线仍可在另一个视图上因错位或台阶出现。',
        171, label(106, 31, '分块分析', { align: 'middle' }) + label(295, 31, '正式投影', { align: 'middle' }) +
          box(37, 55, 136, 74, { fill: soft }) + box(106, 55, 67, 74, { stroke: 'none', fill: cyan }) +
          box(37, 55, 136, 74) + line(106, 56, 106, 128, construction) +
          arrow(181, 92, 215, 92) + box(226, 55, 137, 74, { fill: soft }) +
          label(106, 153, '分析辅助线', { color: teal, align: 'middle' })),
      frame('相切接合 · 先用截面找切点',
        '这是垂直于切接线的截面示意。上方直线与圆只在标记处相切，经过该处方向连续。作图时可用切点辅助找轮廓的过渡位置，正式表达中不另加一条拼接线。',
        190, ellipse(122, 98, 45, 45, { fill: soft }) + line(122, 53, 297, 53) +
          line(122, 34, 122, 154, center) + dot(122, 53) + arrow(237, 111, 131, 59) +
          label(246, 115, '切点', { color: blue }) + label(122, 171, '圆柱截面', { align: 'middle' }) +
          label(297, 40, '平面截线', { align: 'end' })),
      frame('相交接合 · 先找截面交点，再判断可见性',
        '同一平面下移后，截线穿过圆，得到两处真实交点。沿圆柱轴方向检查其他截面，可找到对应的两条空间交线。在目标视图里，可见段画实线，被材料遮挡的段按需画虚线。',
        190, ellipse(123, 96, 48, 48, { fill: soft }) + line(55, 68, 297, 68) +
          dot(84, 68) + dot(162, 68) + arrow(228, 106, 166, 74) +
          label(239, 109, '截面交点', { color: blue }) + label(123, 171, '圆柱截面', { align: 'middle' }) +
          label(298, 56, '平面截线', { align: 'end' }))
    ],
    tips: [
      { title: '共面时把拼接线留给草稿', text: '先用细线分区，检查连接处两侧是否同平面、是否延展为一整片。正式图中擦去同平面内的临时边界。' },
      { title: '区分轮廓转折和表面接缝', text: '圆柱的轮廓素线来自观察方向。即使两形体相切，圆柱仍可能有轮廓线。把几何交线和投影外缘分开判断。' }
    ],
    takeaway: '依次检查共面、相切和相交，再问这条边在当前方向是否露出。'
  },
  'draw-stacked-bracket': {
    intro: '图 4-10 的支架由底板、托板、肋板和圆筒组成。每一块先在最清楚的视图落笔，再按三等关系补其他视图，最后一起处理接合边和遮挡。',
    frames: [
      frame('拆出支架的四个组成部分',
        '依图 4-10 重画的单元示意，简化了孔和小边。底板给整体的长宽基准。托板在圆筒下方，肋板斜向连到底板。圆筒的孔轴与底板平行。',
        252, bracketPieces()),
      frame('比较 A 与 D，选能看清孔和肋板的方向',
        '图 4-10 选 A 为主视方向。A 沿圆筒轴线观察，圆孔、托板和肋板的形状集中在一张图里。D 容易看出前后位置，圆孔会积聚成受遮挡的边，且课件中的排图方案更占图幅。',
        220, label(34, 28, 'A · 沿圆筒轴线', { color: blue }) +
          label(225, 28, 'D · 比较方向') + bracketElevation(31, 35, true) +
          box(225, 151, 147, 18, { fill: soft }) + box(243, 107, 106, 44, { fill: cyan }) +
          box(232, 66, 125, 53, { fill: soft }) + line(232, 83, 357, 83, hidden) +
          line(232, 103, 357, 103, hidden) + line(226, 93, 365, 93, center) +
          label(104, 203, '圆孔与肋板清楚', { color: blue, align: 'middle' }) +
          label(298, 203, '孔壁需要虚线', { color: blue, align: 'middle' })),
      frame('分配每块的起笔视图',
        '圆筒、托板和肋板先画主视。底板的长宽和孔位容易在俯视定位，先落俯视。细线投完各视图后，再描深正式轮廓，检查孔的可见性以及共面、相切的接边。',
        318, label(39, 29, '主视起笔') + bracketElevation(38, 32, true) +
          arrow(248, 73, 172, 80) + label(257, 77, '圆筒与孔', { color: blue }) +
          arrow(247, 122, 180, 143, teal) + label(257, 126, '托板', { color: teal }) +
          arrow(247, 147, 122, 128, warm) + label(257, 155, '肋板', { color: warm }) +
          line(39, 167, 39, 231, construction) + line(192, 167, 192, 231, construction) +
          label(39, 221, '俯视起笔') + box(38, 232, 154, 64, { fill: '#edf0da', stroke: teal }) +
          line(39, 264, 192, 264, center) +
          arrow(247, 270, 195, 270, teal) + label(257, 274, '底板外形', { color: teal }))
    ],
    tips: [
      { title: '选主视时盯住最有辨识度的形状', text: '把圆孔、肋板斜边和托板边依次想象成正对自己。参照 A、D 比较，选较少依赖虚线且容易读出各部分高低关系的一面。' },
      { title: '画一个部件，就对齐它的另外两图', text: '例如圆筒先定轴线和端面圆，再向俯、左视传外径、内径和位置。底板对齐后，回头检查肋板底边是否和底板的真实外轮廓重合。' }
    ],
    takeaway: '选一个能充分说明支架形状的主视，随后让每一块在最合适的视图起笔。'
  },
  'draw-cut-solid': {
    intro: '切割式组合体先画出便于定位的基础外包体，再一刀一刀去料。每次下刀，找出材料消失的区域、新露出的表面，以及跟原来轮廓重合的边。',
    frames: [
      frame('先把缺掉的一角补成简单方块',
        '自编楔形去料示意。先将主体保留为一个完整长方体，用浅褐色指出将在全深范围内切掉的材料。先把原体对正，可以固定长度、高度和深度的基准。',
        286, cutViews(false)),
      frame('去料后，把新露出的边投到俯视',
        '斜切后，主视的蓝线代替原来的右上角边界。切削贯穿深度，斜面上沿的 X 位置固定，俯视中出现贯穿深度的蓝色直线，外包矩形则仍可看见。',
        286, cutViews(true))
    ],
    tips: [
      { title: '一次只追一刀', text: '完成第一刀的三图后，再动第二刀。每一刀都问三件事：哪条旧边被削掉，哪条新边出现，哪条边因遮挡要改变线型。' },
      { title: '区分斜线和斜面', text: '主视斜线可能是一个斜面沿投影方向积聚的结果。检查俯、左视中的邻接范围，确定新边跨多宽、是否贯穿。' }
    ],
    takeaway: '保留原体作基准，每次去料都把新旧投影成对检查。'
  },
  'read-combination': {
    intro: '读一个线框时，先给出可能的形体，再找能够排除其他解释的一笔线。只看某一幅图的圆和矩形，很难判断是孔、凸台，还是不同高度上的边恰好重叠。',
    frames: [
      frame('单看俯视，同一段圆周可以有两种来源',
        '自编示意。两张俯视图的外框和蓝色圆周完全相同。它可以是贯穿底板的孔口，也可以是圆凸台的外圆。把这两种解释保留到下一幅视图，用投影证据判断。',
        174, label(104, 29, '可能是圆孔', { align: 'middle' }) +
          label(295, 29, '可能是圆凸台', { align: 'middle' }) +
          planCircle(62, 47) + planCircle(253, 47) +
          label(200, 153, '两张俯视线形相同', { align: 'middle', color: blue })),
      frame('看主视的孔壁虚线或凸台实线',
        '左边的虚线在底板内部，对应从前方看不见的孔壁。右边的实线高出底板，对应可见的凸台。蓝色部分说明该圆周属于去掉的体积还是加上的体积。',
        254, label(45, 27, '主视 · 圆孔') + label(238, 27, '主视 · 圆凸台') +
          box(62, 83, 84, 35, { fill: soft }) +
          line(83, 83, 83, 118, hidden) + line(125, 83, 125, 118, hidden) +
          box(253, 83, 84, 35, { fill: soft }) +
          path([[274, 83], [274, 47], [316, 47], [316, 83]], active) +
          line(83, 118, 83, 201, construction) + line(125, 118, 125, 201, construction) +
          line(274, 118, 274, 201, construction) + line(316, 118, 316, 201, construction) +
          label(44, 149, '投到俯视') + planCircle(62, 163) + planCircle(253, 163))
    ],
    tips: [
      { title: '形体分析先分区', text: '像例 4-2 一样，把支承类零件拆成容易说清的底板、支承、筋板等形体。圈其中一块，在另外两图找只属于它的对应轮廓。' },
      { title: '线面分析追出邻接面', text: '遇到一条难懂的线，先列出两侧可能的表面。回到其他视图确认表面是否真的接触，或者其中一片面沿投影方向积聚成线。' }
    ],
    takeaway: '先分出形体，再拿另外两图验证每个主要线框代表哪一块材料或哪一个缺口。'
  },
  'complete-third-view': {
    intro: '用图 4-33 的顺序学习补俯视。先画四棱台的外包形，再搬顶部槽，最后从底面燕尾槽找隐线。主视提供每条线的长度坐标，左视提供宽度坐标。',
    frames: [
      frame('先把四棱台的底口和顶口投到俯视',
        '依图 4-33 重画的简化示意，槽均暂缓处理。主视给两个矩形的长度，左视给它们的宽度。对应连接相邻的顶口和底口角点，俯视出现斜面交棱。',
        301, thirdView(1)),
      frame('把左视的顶部槽宽转进俯视',
        '左视上的 U 形缺口确定槽在前后方向的两条边及深度。把这两条宽度位置横移到俯视，再利用主视斜面和槽底的交点定槽底长度。原顶口两条侧边被槽挖断。',
        301, thirdView(2)),
      frame('从主视补底面燕尾槽的实线与虚线',
        '主视里的燕尾槽四个角给出四个长度位置。俯视的前、后两端可以看见燕尾槽与端斜面的交界，用蓝色实线表示。中间仍有材料盖住槽壁，对应位置改画蓝色虚线。',
        301, thirdView(3))
    ],
    tips: [
      { title: '把已知视图分工写下来', text: '补俯视时写“主视取长，左视取宽”。补左视时写“主视取高，俯视取宽”。先在设计草稿上标同名点，再决定是否连线。' },
      { title: '遇到同轮廓时把隐藏条件一起考虑', text: '两幅图的外框可能容许几个模型。检查孔有无贯穿、槽在哪一侧开口、隐藏线是否齐全。条件仍不足时，清楚说明采用的是哪一种几何假设。' }
    ],
    takeaway: '一项去料单独补图，确认边的两个坐标、两个端点和一段段可见性。'
  },
  'recover-drawing-lines': {
    intro: '检查漏线可以从材料变化入手。拿原体和成品对照，沿台阶、开口、孔壁逐项走一遍。每碰到一条新边，就问它在另一幅图中是线、点、重合线，还是被挡住的线。',
    frames: [
      frame('先定位左前缺口及其底面',
        '图 4-34 挖去左前方材料，缺口底面露出。图解简化外围阶梯，绿色区只表示露出的底面。先在俯视找孔心所在的平面，再把两个孔心的长度位置传回主视。',
        328, recoverViews(false)),
      frame('画俯视可见孔口，核对主视被挡孔壁',
        '本例两孔从缺口底面贯穿到零件底部。俯视向下能看见两条圆边。主视沿水平方向看，孔壁仍被前面的材料挡住，孔壁虚线只画在孔实际贯穿的厚度范围。',
        328, recoverViews(true))
    ],
    tips: [
      { title: '检查是否把线画过头', text: '孔壁一般从孔口所在表面画到终止表面。孔在局部台阶内时，虚线随台阶高度终止，检查它有没有错误延伸到旁边的厚区域。' },
      { title: '先看真边，再看它在投影中的重合', text: '两个空间边可能投到同一条位置。先确认它们分别属于哪里，再按当前可见性取正式线型，避免在一条可见实线上叠一条虚线。' }
    ],
    takeaway: '每处去料独立核对，在三幅图上标清新边可见、不可见或重合的去向。'
  },
  'dimension-extension': {
    intro: '课件将尺寸注法标为「略」。这里用底板和圆筒演示尺寸分类，帮助看懂图纸中分别说明大小、位置和整体范围的标注。',
    frames: [
      frame('定形回答多大，定位回答在哪',
        '自编标注分类示意，省略数值。圆筒或孔的直径告诉你有多大，从底板基准边到圆心轴线的两个距离告诉你它在哪。确定孔和圆筒是否同轴，再决定是否共用定位尺寸。',
        226, label(86, 27, '俯视 · 底板与圆筒') +
          box(87, 48, 168, 119, { fill: soft }) +
          ellipse(181, 96, 32, 32, { fill: '#d8e6fa' }) + ellipse(181, 96, 15, 15, active) +
          line(142, 96, 225, 96, center) + line(181, 57, 181, 134, center) +
          line(181, 134, 181, 201, construction) + line(87, 172, 87, 201, construction) +
          arrow(135, 190, 87, 190, teal) + arrow(135, 190, 181, 190, teal) +
          arrow(276, 73, 196, 93) + label(283, 78, '孔径', { color: blue }) +
          line(44, 48, 83, 48, construction) + line(44, 96, 86, 96, construction) +
          arrow(54, 72, 54, 48, teal) + arrow(54, 72, 54, 96, teal) +
          label(30, 122, '横向定位', { color: teal }) + label(100, 216, '纵向定位', { color: teal })),
      frame('用一个基准检查总体高度',
        '自编尺寸关系示意，省略数值。板厚和筒高从各自的实际接触面量起。总高从底面量到最上表面。按图纸用途选择必要尺寸，在核算时用总高复查，避免形成未经说明的闭合尺寸链。',
        224, label(64, 29, '主视 · 高度关系') +
          box(58, 149, 173, 25, { fill: soft }) + box(109, 58, 76, 91, { fill: cyan }) +
          line(132, 58, 132, 149, hidden) + line(161, 58, 161, 149, hidden) +
          line(147, 46, 147, 187, center) +
          [58, 149, 174].map(y => line(y === 58 ? 188 : 234, y, 320, y, construction)).join('') +
          arrow(249, 106, 249, 58) + arrow(249, 106, 249, 149) +
          arrow(249, 162, 249, 149, teal) + arrow(249, 162, 249, 174, teal) +
          arrow(320, 116, 320, 58, warm) + arrow(320, 116, 320, 174, warm) +
          label(257, 104, '筒高', { color: blue }) + label(256, 167, '板厚', { color: teal }) +
          label(330, 112, '总高', { color: warm }) + label(284, 205, '以底面核算', { color: warm }))
    ],
    tips: [
      { title: '先选能复现的位置基准', text: '孔中心可从稳定加工面或有意义的对称轴量起。两个孔共用基准时，用同一基准检查相互位置。' },
      { title: '同一个尺寸挑一个清楚的视图', text: '孔径优先标在投影是圆且孔轮廓清楚的视图上，板厚优先标在能看见两平行边的视图。按需要另列由其他尺寸计算出的参考信息。' }
    ],
    takeaway: '先写形体大小，再确定彼此位置，最后用总体范围检查整组标注。'
  }
};
