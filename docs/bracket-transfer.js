export const BRACKET_TRANSFER_STAGES = [
  {
    id: 'slope', title: '斜面怎样投成线', view: 'front', kind: 'face',
    instruction: '在主视图找外轮廓的斜线，再切到俯视图和左视图对照高亮的斜面。',
    observation: '斜面沿 Y 延展。主视方向压掉 Y，斜面积聚成斜线。俯视保留 X、Y，左视保留 Y、Z，两幅图中斜面都有面积。',
  },
  {
    id: 'opening', title: '从俯视图认孔口', view: 'top', kind: 'edge',
    instruction: '俯视图里两个圆的位置由孔轴决定。先看高亮的 Ø10 盲孔孔口，再找旁边的 Ø8 通孔。',
    observation: '视线沿孔轴向下，能看见两个孔口的圆边。两个孔口外形相似，孔的终止位置需要结合其他视图判断。',
    hole: 'bracket-blind', end: 'opening', visible: true,
  },
  {
    id: 'blind-bottom', title: '找被挡住的孔底', view: 'front', kind: 'edge',
    instruction: '打开隐藏线，找主视图中连接盲孔两侧虚线的水平孔底线。转动立体，看蓝色遮挡面和橙色取样点的位置。',
    observation: '主视方向先遇到支架正面，孔底藏在它后面。盲孔深 11 mm，孔底距支架底面 7 mm。',
    hole: 'bracket-blind', end: 'bottom', visible: false,
  },
  {
    id: 'section', title: '用 A–A 剖视复核', view: 'front', kind: 'edge', section: true,
    instruction: '先看 Ø8 通孔的下口怎样与支架底边重影，再打开同一个支架的 A–A 剖视查看孔的终止位置。',
    observation: 'A–A 经过两个孔轴。剖开后，Ø8 孔的空隙一直通到底面，Ø10 孔在底面上方结束，余下的材料厚 7 mm。',
    hole: 'bracket-through', end: 'bottom', visible: false,
  },
];

function distanceToTarget(point, target) {
  return point.toArray().reduce((sum, value, axis) => sum + (value - target[axis]) ** 2, 0);
}

export function pickBracketFeature(model, stage, createProjectionInspection) {
  const config = BRACKET_TRANSFER_STAGES.find(item => item.id === (stage?.id ?? stage));
  if (model?.id !== 'teaching-bracket' || !config) return null;
  const data = createProjectionInspection(model);
  const {kind, view} = config;

  if (kind === 'face') {
    // The inclined profile rises 1.6 over a horizontal run of 1.9.
    const normalLength = Math.hypot(1.6, 1.9);
    const index = data.entities.face.findIndex(face => (-1.6 * face.normal.x + 1.9 * face.normal.z) / normalLength > .9999);
    return index < 0 ? null : {kind, index, view};
  }

  const hole = model.workshopHoles?.find(feature => feature.id === config.hole);
  if (!hole) return null;
  const depth = config.end === 'bottom' ? hole.depth : 0;
  const center = hole.entry.map((value, axis) => value + depth * hole.direction[axis]);
  const radius = hole.diameter / 2;
  const target = [center[0], center[1] + radius, center[2]];
  const projected = data.projected[view];
  let nearest = null;

  data.entities.edge.forEach((feature, index) => {
    const onRing = feature.span.every(p => Math.abs(p.z - center[2]) < .001 &&
      Math.abs(Math.hypot(p.x - center[0], p.y - center[1]) - radius) < .003);
    if (!onRing) return;

    for (const segmentIndex of projected.lineIndex.get(feature.id) ?? []) {
      const line = projected.lines[segmentIndex];
      if (line.visible !== config.visible) continue;
      const midpoint = line.span[0].clone().lerp(line.span[1], .5);
      const distance = distanceToTarget(midpoint, target);
      if (nearest && distance >= nearest.distance) continue;
      const direction = feature.span[1].clone().sub(feature.span[0]);
      const t = midpoint.sub(feature.span[0]).dot(direction) / direction.lengthSq();
      nearest = {index, t, distance};
    }
  });

  return nearest ? {kind, index: nearest.index, view, t: nearest.t} : null;
}
