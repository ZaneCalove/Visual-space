import {drawingLinework} from './projection-geometry.js';

const VIEW_KEYS = ['front', 'top', 'left'];
const VIEW_NAMES = { front:'主视图', top:'俯视图', left:'左视图' };
const PRECISION = 1e-6;
const fmt = value => Number(value.toFixed(3));

export const drawingMetadataLimits = { drawingNumber:24, material:24, requirements:140 };

export function normalizeDrawingMetadata(value) {
  return Object.fromEntries(Object.entries(drawingMetadataLimits).map(([key,limit])=>{
    const text=typeof value?.[key]==='string'?value[key].replace(/\s+/gu,' ').trim():'';
    return [key,[...text].slice(0,limit).join('')];
  }));
}

export function pointDistance(a, b) {
  return Math.hypot(...b.map((value, index) => value - a[index]));
}

export function pointAngle(a, origin, b) {
  const A = a.map((value, index) => value - origin[index]);
  const B = b.map((value, index) => value - origin[index]);
  const length = Math.hypot(...A) * Math.hypot(...B);
  if (length < PRECISION) return null;
  return Math.acos(Math.max(-1, Math.min(1, A.reduce((sum,value,index) => sum + value * B[index], 0) / length)));
}

export function circleThrough(a, b, c) {
  const [ax,ay] = a;
  const [bx,by] = b.map((value,index) => value - a[index]);
  const [cx,cy] = c.map((value,index) => value - a[index]);
  const determinant = 2 * (bx * cy - by * cx);
  if (Math.abs(determinant) < 1e-9) return null;
  const b2 = bx * bx + by * by;
  const c2 = cx * cx + cy * cy;
  const center = [ax + (cy * b2 - by * c2) / determinant, ay + (bx * c2 - cx * b2) / determinant];
  return { center, radius: pointDistance(center, a) };
}

export function matchingArc(lines, selected) {
  const { a, b } = selected;
  const chord = pointDistance(a, b);
  if (chord < PRECISION) return null;
  const endpoints = [];
  for (const line of lines) {
    if (line === selected) continue;
    for (const key of ['a','b']) {
      if (Math.min(pointDistance(line[key],a), pointDistance(line[key],b)) < 1e-5) endpoints.push(line[key === 'a' ? 'b' : 'a']);
    }
  }
  const candidates = endpoints.map(point => circleThrough(a,b,point)).filter(circle => circle && circle.radius >= chord && circle.radius < chord * 300);
  let best = null;
  let score = 3;
  for (const circle of candidates) {
    const onCircle = p => Math.abs(pointDistance(circle.center,p) - circle.radius) <= Math.max(1e-6, circle.radius * .0005);
    const match = lines.filter(line => onCircle(line.a) && onCircle(line.b) && pointDistance(line.a,line.b) < circle.radius * .8).length;
    if (match > score) { best = circle; score = match; }
  }
  return best;
}

export function viewLayout(data, bounds, requestedScale = Infinity) {
  const { l, w, h } = data.d;
  const { x, y, width, height, gap } = bounds;
  const widthScale = (width-gap)/(l+w);
  const heightScale = (height-gap)/(h+w);
  const scale = Math.min(requestedScale, widthScale, heightScale);
  const ox = x + l*scale;
  const oy = y + h*scale;
  const origins = { front:[ox,oy], top:[ox,oy+gap], left:[ox+gap,oy] };
  return {
    scale,
    fits: requestedScale <= scale * (1+1e-9),
    width: (l+w)*scale+gap,
    height: (h+w)*scale+gap,
    origins,
    point: (key,p) => p.map((value,index) => origins[key][index] + value*scale),
  };
}

export function svgLine(a,b,extras='') {
  return `<line x1="${fmt(a[0])}" y1="${fmt(a[1])}" x2="${fmt(b[0])}" y2="${fmt(b[1])}" ${extras}/>`;
}

export function svgText(p,text,extras='') {
  return `<text x="${fmt(p[0])}" y="${fmt(p[1])}" ${extras}>${text}</text>`;
}

export function projectionGuides(data,layout) {
  const {l,w,h} = data.d;
  const {origins,scale} = layout;
  const [fx,fy] = origins.front;
  const [tx,ty] = origins.top;
  const [lx,ly] = origins.left;
  const axisX = (fx+lx)/2, axisY = (fy+ty)/2;
  const thin = 'stroke-width=".22" stroke-dasharray="1.8 1.3"';
  const guides = [
    svgLine([fx-l*scale-3,axisY],[lx+w*scale+3,axisY],`stroke="#879b90" ${thin}`),
    svgLine([axisX,fy-h*scale-3],[axisX,ty+w*scale+3],`stroke="#879b90" ${thin}`),
    svgText([fx-l*scale-1,axisY-1.2],'OX','fill="#566f60" font-size="2.4"'),
    svgText([axisX+1,axisY-1.2],'O','fill="#566f60" font-size="2.4"'),
    svgLine([lx,ty],[lx+w*scale,ty+w*scale],`stroke="#5e91a0" ${thin}`),
  ];
  for (const length of [0,l]) {
    const x = fx-length*scale;
    guides.push(svgLine([x,fy-h*scale],[x,ty+w*scale],`stroke="#ab855e" ${thin}`));
  }
  for (const height of [0,h]) {
    const y = fy-height*scale;
    guides.push(svgLine([fx-l*scale,y],[lx+w*scale,y],`stroke="#72936c" ${thin}`));
  }
  for (const width of [0,w]) {
    const x = lx+width*scale, y = ty+width*scale;
    guides.push(svgLine([tx,y],[x,y],`stroke="#5e91a0" ${thin}`),svgLine([x,y],[x,ly],`stroke="#5e91a0" ${thin}`));
  }
  return `<g data-sheet-projection-guides="true" aria-label="第一角投影辅助线">${guides.join('')}</g>`;
}

export function normalizeDetail(input) {
  if (!input || !VIEW_KEYS.includes(input.view) || !Array.isArray(input.crop) || input.crop.length!==4) return null;
  const [x,y,w,h] = input.crop;
  if (![x,y,w,h].every(Number.isFinite) || x<0 || y<0 || w<.03 || h<.03 || x+w>1.000001 || y+h>1.000001) return null;
  const zoom = [2,4,8].includes(input.zoom) ? input.zoom : 4;
  const name = typeof input.name==='string' ? input.name.trim().slice(0,20) : '';
  return {id:typeof input.id==='string'?input.id.slice(0,64):'',name:name||'局部详图',view:input.view,crop:[x,y,w,h],zoom};
}

export function viewExtent(data,key) {
  const {l,w,h} = data.d;
  return {x:key==='left'?0:-l,y:key==='top'?0:-h,width:key==='left'?w:l,height:key==='top'?w:h};
}

export function detailExtent(data, detail) {
  const extent = viewExtent(data,detail.view);
  const [x,y,w,h] = detail.crop;
  return {x:extent.x+x*extent.width,y:extent.y+y*extent.height,width:w*extent.width,height:h*extent.height};
}

export function clipLineToExtent(line,{x,y,width,height}) {
  const [ax,ay] = line.a, [bx,by] = line.b;
  const dx = bx-ax, dy = by-ay;
  let first=0,last=1;
  for (const [p,q] of [[-dx,ax-x],[dx,x+width-ax],[-dy,ay-y],[dy,y+height-ay]]) {
    if (Math.abs(p)<1e-10) { if (q<0) return null; else continue; }
    const at = q/p;
    if (p<0) first=Math.max(first,at);
    else last=Math.min(last,at);
    if (first>=last) return null;
  }
  return {...line,a:[ax+dx*first,ay+dy*first],b:[ax+dx*last,ay+dy*last]};
}

export function detailLinework(lines, extent, map, printing = true) {
  const drawing=drawingLinework(lines);
  return [false,true].map(visible=>drawing.filter(line=>line.visible===visible).map(line=>clipLineToExtent(line,extent)).filter(Boolean).map(line=>{
    const style = visible
      ? `stroke="#344a42" stroke-width="${printing ? .38 : 1.5}"`
      : `stroke="#61776d" stroke-width="${printing ? .25 : 1}" stroke-dasharray="${printing?'2.4 1.4':'5 3'}"`;
    return svgLine(map(line.a),map(line.b),style);
  }).join('')).join('');
}

export function viewsMarkup(data, layout, { active, editMode, labelOffset = 3, pointLimit = 260, print = false } = {}) {
  return VIEW_KEYS.map(key => {
    const lines = data.views[key];
    const drawing = drawingLinework(lines);
    const interactive = key === active;
    const color = interactive ? '#25473b' : '#344a42';
    const map = p => layout.point(key,p);
    const crisp = print ? '' : 'vector-effect="non-scaling-stroke"';
    let result = `<g data-wk-view="${key}" aria-label="${VIEW_NAMES[key]}">`;
    for (const visible of [false,true]) {
      result += drawing.map(line => {
        if (line.visible !== visible) return '';
        const lineStyle = visible
          ? `stroke="${color}" stroke-width="${print ? .44 : 1.25}"`
          : `stroke="#61776d" stroke-width="${print ? .27 : .85}" stroke-dasharray="${print ? '2.4 1.4' : '4 3'}"`;
        return svgLine(map(line.a),map(line.b),`${lineStyle} ${crisp}`);
      }).join('');
    }
    if (interactive && editMode === 'line') {
      for (const visible of [false,true]) result += lines.map((line,index)=>line.visible===visible
        ? svgLine(map(line.a),map(line.b),`data-wk-line="${index}" stroke="transparent" stroke-width="10" pointer-events="stroke" ${crisp}`) : '').join('');
    }
    if (interactive && editMode === 'point') {
      const points = new Map();
      for (const line of lines) for (const point of [line.a,line.b]) points.set(point.map(fmt).join(','),point);
      const stride = Math.max(1, Math.ceil(points.size / pointLimit));
      result += [...points.entries()].filter((_,index) => index%stride===0).map(([id,point]) => {
        const [x,y] = map(point).map(fmt);
        return `<circle data-wk-point="${id}" cx="${x}" cy="${y}" r="4.4" fill="#5b8f7e" stroke="white" stroke-width="1.2" aria-label="投影点 ${id}"/>`;
      }).join('');
    }
    const [a,b] = layout.origins[key];
    const label = key === 'top' ? [a,b+data.d.w*layout.scale+labelOffset] : [a,b+labelOffset];
    result += svgText(label,VIEW_NAMES[key],`fill="#4f655d" text-anchor="${key==='left'?'start':'end'}"`);
    return result+'</g>';
  }).join('');
}

function arrow(point, direction, size) {
  const [x,y] = point;
  const [u,v] = direction;
  const vertices = [[x,y], [x-u*size+v*size*.4,y-v*size-u*size*.4], [x-u*size-v*size*.4,y-v*size+u*size*.4]];
  return `<polygon points="${vertices.map(p => p.map(fmt).join(',')).join(' ')}" fill="#965334"/>`;
}

export const toleranceTypes = {flatness:'平面度',parallel:'平行度',perpendicular:'垂直度'};

export function markText(mark, millimeters) {
  const quantity = Number.isInteger(mark.quantity) && mark.quantity > 1 ? `${mark.quantity}×` : '';
  if (mark.kind==='datum') return `基准 ${mark.datum}`;
  if (mark.kind==='tolerance') return `${toleranceTypes[mark.toleranceType]} ${fmt(mark.value)}${mark.reference?' ｜ '+mark.reference:''}`;
  if (mark.kind === 'hole') {
    const size=value=>fmt(value*millimeters);
    const bore=`${quantity}⌀${size(mark.value)}`;
    const {type,depth,counterDiameter,counterDepth}=mark.holeInfo ?? {};
    if (type==='blind') return `${bore} 深 ${size(depth)}`;
    if (type==='counterbore') return `${bore} 通孔 · 阶梯沉孔 ⌀${size(counterDiameter)} 深 ${size(counterDepth)}`;
    if (type==='countersink') return `${bore} 通孔 · 锥形沉孔 ⌀${size(counterDiameter)} 深 ${size(counterDepth)}`;
    return `${bore} 通孔`;
  }
  if (mark.kind === 'angle') return `${fmt(mark.value*180/Math.PI)}°`;
  const prefix = mark.kind === 'diameter' ? '⌀' : mark.kind === 'radius' ? 'R' : '';
  return `${quantity}${prefix}${fmt(mark.value*millimeters)}`;
}

export function effectiveSheetMarks(marks) {
  const datums = new Set(marks.filter(mark=>mark.kind==='datum'&&!mark.review).map(mark=>mark.datum));
  return marks.filter(mark=>!mark.review&&(mark.kind!=='tolerance'||!mark.reference||datums.has(mark.reference)));
}

function technicalSymbol(mark,anchor,layout,style,lineStyle,hitStyle,drag) {
  const {font,offset,stroke}=style;
  const direction=mark.rotation ?? -Math.PI/4;
  const normal=[Math.cos(direction),Math.sin(direction)];
  const side=normal[0]>=0?1:-1;
  const edge=anchor.map((component,i)=>component+normal[i]*offset+(mark.labelDelta?.[i]||0)*layout.scale);
  const height=font*1.48;
  const tag=mark.kind==='datum';
  const cellWidths=tag?[font*1.55]:[font*1.45,Math.max(font*1.6,fmt(mark.value).length*font*.68),...(mark.reference?[font*1.3]:[])];
  const width=cellWidths.reduce((sum,part)=>sum+part,0);
  const x=side>0?edge[0]:edge[0]-width, y=edge[1]-height/2;
  const color=mark.review?'#986022':'#563f36';
  const lines=`stroke="${color}" fill="none" stroke-width="${stroke}"`;
  const annotation=tag?mark.datum:mark.toleranceType;
  let content=svgLine(anchor,edge,lineStyle)+(hitStyle?svgLine(anchor,edge,hitStyle):'');
  content+=`<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(width)}" height="${fmt(height)}" fill="white" stroke="${color}" stroke-width="${stroke}"${style.draggable?' pointer-events="all"':''}${style.printParts?' data-sheet-mark-label="true"':''}${drag('label')}/>`;
  const text=(position,value)=>svgText([position,edge[1]+font*.27],value,`font-size="${font}" fill="${color}" text-anchor="middle"`);
  const end=[anchor[0]+normal[0]*font*.7,anchor[1]+normal[1]*font*.7];
  if (tag) {
    const d=font*.34;
    content+=`<polygon points="${[anchor,[end[0]-normal[1]*d,end[1]+normal[0]*d],[end[0]+normal[1]*d,end[1]-normal[0]*d]].map(point=>point.map(fmt).join(',')).join(' ')}" fill="${color}"/>`;
    content+=text(x+width/2,mark.datum);
  } else {
    const [first,second]=cellWidths;
    const a=x+first*.5, b=edge[1], k=font*.32;
    const pt=(u,v)=>[a+k*u,b+k*v];
    const line=(u,v)=>svgLine(pt(...u),pt(...v),lines);
    if (annotation==='flatness') content+=line([-1,-.55],[1.2,-.55])+line([1.2,-.55],[.65,.55])+line([.65,.55],[-1.55,.55])+line([-1.55,.55],[-1,-.55]);
    else if (annotation==='parallel') content+=line([-1,.85],[-.15,-.85])+line([.15,.85],[1,-.85]);
    else content+=line([-1,.7],[1,.7])+line([0,.7],[0,-.95]);
    const divider=position=>svgLine([position,y],[position,y+height],lines);
    content+=arrow(anchor,normal.map(value=>-value),font*.7)+divider(x+first)+text(x+first+second/2,fmt(mark.value));
    if (mark.reference) content+=divider(x+first+second)+text(x+width-cellWidths[2]/2,mark.reference);
  }
  return `<g data-sheet-annotation="${mark.kind}" aria-label="${markText(mark,1)}">${content}</g>`;
}

export function marksMarkup(marks,layout,millimeters,style) {
  const { font, offset, stroke, draggable = false } = style;
  return marks.map((mark,index) => {
    const lineStyle = mark.review ? `stroke="#946216" stroke-width="${stroke}" stroke-dasharray="5 3" fill="none"` : `stroke="#965334" stroke-width="${stroke}" fill="none"`;
    const textStyle = `fill="${mark.review?'#845819':'#86482d'}" paint-order="stroke" stroke="white" stroke-width="${stroke*4}"`;
    const map = p => layout.point(mark.view,p);
    const label = markText(mark,millimeters)+(mark.review?' · 待复核':'');
    const drag = part => draggable ? ` data-wk-mark="${index}" data-wk-part="${part}" tabindex="0" aria-label="移动${part==='line'?'尺寸线':'尺寸文字'} ${label}"` : '';
    const mainLine = lineStyle+(style.printParts?' data-sheet-mark-line="true"':'');
    const text = (point, extra) => {
      const moved = point.map((value,i)=>value+(mark.labelDelta?.[i]||0)*layout.scale);
      return svgText(moved,label,`${textStyle} ${extra}${style.printParts?' data-sheet-mark-label="true"':''}${drag('label')}`);
    };
    const hitStyle = draggable ? `stroke="transparent" stroke-width="14" fill="none" pointer-events="stroke"${drag('line')}` : '';
    if (mark.kind==='datum'||mark.kind==='tolerance') {
      return technicalSymbol(mark,map(mark.points[0]),layout,style,mainLine,hitStyle,drag);
    }
    if (mark.kind === 'angle') {
      const [a,o,b] = mark.points.map(map);
      const start = Math.atan2(a[1]-o[1],a[0]-o[0]);
      const raw = Math.atan2(b[1]-o[1],b[0]-o[0]) - start;
      const span = Math.atan2(Math.sin(raw),Math.cos(raw));
      const r = Math.max(font*.55,Math.min(offset*2, pointDistance(a,o)*.72, pointDistance(b,o)*.72)+(mark.lineDelta||0)*layout.scale);
      const polar = (angle,radius) => [o[0] + Math.cos(angle)*radius, o[1] + Math.sin(angle)*radius];
      const p = polar(start,r), q = polar(start+span,r);
      const d = `M${p.map(fmt).join(' ')} A${fmt(r)} ${fmt(r)} 0 0 ${span>0?1:0} ${q.map(fmt).join(' ')}`;
      return `<path d="${d}" ${mainLine}/>`+(hitStyle?`<path d="${d}" ${hitStyle}/>`:'')
        + text(polar(start+span/2,r+font*.8),'text-anchor="middle"');
    }
    if (mark.center) {
      const center = map(mark.center);
      const original = map(mark.points[0]);
      const length = Math.max(PRECISION,pointDistance(center,original));
      const direction = mark.rotation ?? Math.atan2(original[1]-center[1],original[0]-center[0]);
      const normal = [Math.cos(direction),Math.sin(direction)];
      const rim = center.map((value,index)=>value+normal[index]*length);
      const end = rim.map((value,index) => value + normal[index]*offset*1.6);
      const other = rim.map((value,index) => 2*center[index]-value);
      const begin = mark.kind === 'diameter' ? other : mark.kind === 'hole' ? rim : center;
      return svgLine(begin,end,mainLine)+arrow(rim,normal.map(value=>-value),font*.8)
        + (mark.kind === 'diameter' ? arrow(other,normal,font*.8) : '')
        + (hitStyle ? svgLine(begin,end,hitStyle) : '')
        + text([end[0]+(normal[0]>=0?font*.45:-font*.45),end[1]],`text-anchor="${normal[0]>=0?'start':'end'}"`);
    }
    const [a,b] = mark.points.map(map);
    const distance = pointDistance(a,b);
    if (distance < PRECISION) return '';
    const unit = [(b[0]-a[0])/distance,(b[1]-a[1])/distance];
    const normal = [-unit[1],unit[0]];
    const distanceFromEdge = offset*(mark.side ?? 1)+(mark.lineDelta||0)*layout.scale;
    const shift = p => p.map((value,index) => value+normal[index]*distanceFromEdge);
    const start = shift(a), end = shift(b);
    const tip = Math.min(font*.85, distance*.25);
    return svgLine(a,start,lineStyle)+svgLine(b,end,lineStyle)+svgLine(start,end,mainLine)+arrow(start,unit.map(value=>-value),tip)+arrow(end,unit,tip)
      + (hitStyle ? svgLine(start,end,hitStyle) : '')
      + text([(start[0]+end[0])/2,(start[1]+end[1])/2-font*.42],'text-anchor="middle"');
  }).join('');
}

export function pdfFromJPEG(jpeg, widthMM, heightMM, widthPixels, heightPixels) {
  return pdfFromJPEGPages([{jpeg,widthMM,heightMM,widthPixels,heightPixels}]);
}

export function pdfFromJPEGPages(pages) {
  if (!pages.length) throw new Error('图纸没有可导出的页面。');
  const point = mm => Number((mm*72/25.4).toFixed(5));
  const enc = new TextEncoder();
  const chunks = [];
  const offsets = [0];
  let length = 0;
  function add(bytes) {
    const value = typeof bytes === 'string' ? enc.encode(bytes) : bytes;
    chunks.push(value);
    length += value.length;
  }
  function object(...parts) {
    offsets.push(length);
    add(`${offsets.length-1} 0 obj\n`);
    for (const part of parts) add(part);
    add('\nendobj\n');
  }
  add('%PDF-1.4\n');
  add(new Uint8Array([37,226,227,207,211,10]));
  object('<< /Type /Catalog /Pages 2 0 R >>');
  object(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_,index)=>`${3+3*index} 0 R`).join(' ')}] >>`);
  for (const [index,{jpeg,widthMM,heightMM,widthPixels,heightPixels}] of pages.entries()) {
    const width = point(widthMM), height = point(heightMM);
    const image = 4+3*index;
    object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /Image1 ${image} 0 R >> >> /Contents ${image+1} 0 R >>`);
    object(`<< /Type /XObject /Subtype /Image /Width ${widthPixels} /Height ${heightPixels} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,jpeg,'\nendstream');
    const draw = `q\n${width} 0 0 ${height} 0 0 cm\n/Image1 Do\nQ\n`;
    object(`<< /Length ${draw.length} >>\nstream\n${draw}endstream`);
  }
  const xref = length;
  add(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const offset of offsets.slice(1)) add(`${String(offset).padStart(10,'0')} 00000 n \n`);
  add(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks,{type:'application/pdf'});
}
