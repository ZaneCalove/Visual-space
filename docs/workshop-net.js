import { dimensions, makeGeometry } from './engine.js?v=20261130-learning-v21-r2';
import { workshopDownload } from './workshop.js?v=20261202-v29';
import { svgPagesToPDF } from './workshop-pdf.js?v=20261130-learning-v22';

const SHAPES = {
  box: '长方体', triangle: '三棱柱', hexagon: '六棱柱', cylinder: '圆柱', cone: '圆锥',
};
const TAU = Math.PI * 2;
const STEPS = 72;
const round = value => Number(value.toFixed(3));
const range = count => Array.from({ length: count }, (_, index) => index);
const pointsAttr = points => points.map(point => point.map(round).join(',')).join(' ');
const closePath = points => [...points,points[0]];
const seamPair = (id,label,first,second,fold=false) => ({id,label,paths:[first,second],fold});

export function netGeometry(shape, size, progress) {
  const { edge, width, height, radius } = size;
  const t = Math.min(1, Math.max(0, progress));
  const panels = [];
  const folds = [];
  const cuts = [];
  const tabs = [];

  if (shape === 'cone') {
    const slant = Math.hypot(radius, height);
    const angle = TAU * radius / slant;
    const tilt = Math.asin(radius / slant) * (1 - t) + Math.PI / 2 * t;
    const ring = range(STEPS + 1).map(index => {
      const phi = angle * index / STEPS / Math.sin(tilt);
      return [slant * Math.sin(tilt) * Math.cos(phi), slant * Math.cos(tilt), slant * Math.sin(tilt) * Math.sin(phi)];
    });
    const apex = [0, 0, 0];
    const center = [(slant + radius + 3) * t, height * (1 - t), 0];
    const base = range(STEPS).map(index => {
      const phi = TAU * index / STEPS;
      return [center[0] + radius * Math.cos(phi), center[1], center[2] + radius * Math.sin(phi)];
    });
    for (let index = 0; index < STEPS; index++) panels.push({ points: [apex, ring[index], ring[index + 1]], surface: 'side' });
    panels.push({ points: base, surface: 'cap' });
    cuts.push([apex, ...ring, apex], closePath(base));
    if (t === 1) {
      const lip = Math.min(5, slant / 10);
      tabs.push([[0,0,0], [slant,0,0], [slant - lip,0,-lip], [lip,0,-lip], [0,0,0]]);
      folds.push([[0,0,0], [slant,0,0]]);
    }
    const seams=[
      seamPair('S','侧面合拢的两条母线',[apex,ring[0]],[apex,ring.at(-1)]),
      seamPair('A','扇形圆弧与圆形底面的边缘',ring,closePath(base)),
    ];
    return { panels, folds, cuts, tabs, seams, flatSize: { slant, angle } };
  }

  const isRound = shape === 'cylinder';
  const sides = shape === 'box' ? [edge, width, edge, width] : Array(shape === 'hexagon' ? 6 : 3).fill(edge);
  const count = isRound ? STEPS : sides.length;
  let corners;
  let cap;
  let perimeter;
  if (isRound) {
    perimeter = TAU * radius;
    const curvature = (1 - t) / radius;
    corners = range(count + 1).map(index => {
      const distance = perimeter * index / count;
      if (curvature < 1e-9) return [distance,0];
      return [Math.sin(curvature * distance) / curvature, 2 * Math.sin(curvature * distance / 2) ** 2 / curvature];
    });
    cap = range(count).map(index => {
      const angle = TAU * index / count;
      return [radius * Math.sin(angle), radius * (1 - Math.cos(angle))];
    });
  } else {
    perimeter = sides.reduce((sum, value) => sum + value, 0);
    const chain = unfoldChain(sides, 1 - t);
    corners = chain;
    cap = unfoldChain(sides, 1).slice(0, -1);
  }
  const bottom = corners.map(([x, y]) => [x,y,0]);
  const top = corners.map(([x, y]) => [x,y,height]);
  for (let index = 0; index < count; index++) {
    panels.push({ points: [bottom[index], bottom[index + 1], top[index + 1], top[index]], surface: 'side', band: index });
    if (index > 0 && !isRound) folds.push([bottom[index], top[index]]);
  }
  const swing = t * Math.PI / 2;
  const diskOffset = isRound ? (radius + Math.min(6,height/5)+2) * t ** 3 : 0;
  const disks = [0, height].map((z, index) => cap.map(([x,y]) => [x-diskOffset, y * Math.cos(swing), z + y * Math.sin(swing) * (index ? 1 : -1)]));
  for (const polygon of disks) {
    panels.push({ points: polygon, surface: 'cap' });
    cuts.push(closePath(polygon));
  }
  cuts.push(bottom, top, [bottom[0], top[0]], [bottom.at(-1), top.at(-1)]);
  if (t === 1) {
    const lip = Math.min(6, height / 5);
    const x = perimeter;
    tabs.push([[x,0,0], [x,0,height], [x+lip,0,height-lip], [x+lip,0,lip], [x,0,0]]);
    folds.push([bottom.at(-1),top.at(-1)]);
    if (!isRound) {
      for (let index = 1; index < count; index++) {
        const a = corners[index][0];
        const b = corners[index + 1][0];
        const d = Math.min(lip, (b - a) / 5);
        for (const [z, sign] of [[0,-1],[height,1]]) {
          tabs.push([[a,0,z],[b,0,z],[b-d,0,z+d*sign],[a+d,0,z+d*sign],[a,0,z]]);
          folds.push([[a,0,z],[b,0,z]]);
        }
      }
      folds.push([bottom[0],bottom[1]],[top[0],top[1]]);
    } else {
      const flaps = Math.ceil(perimeter / 10);
      const length = perimeter / flaps;
      for (let i = 0; i < flaps; i++) {
        const a = i * length;
        const b = a + length;
        const d = Math.min(lip, length / 3);
        for (const [z, sign] of [[0,-1],[height,1]]) {
          if (i === 0) continue; // Leave clearance for the separate end disks.
          tabs.push([[a,0,z],[b,0,z],[b-d,0,z+d*sign],[a+d,0,z+d*sign],[a,0,z]]);
          folds.push([[a,0,z],[b,0,z]]);
        }
      }
    }
  }
  const seams=[seamPair('S','侧面带合拢的两条竖边',[bottom[0],top[0]],[bottom.at(-1),top.at(-1)])];
  for(const [index,edge,prefix,label] of [[0,bottom,'A','下底'],[1,top,'B','上底']]){
    const rim=closePath(disks[index]);
    if(isRound)seams.push(seamPair(prefix,`${label}圆周与侧面边缘`,edge,rim));
    else for(let side=0;side<count;side++){
      seams.push(seamPair(`${prefix}${side+1}`,`${label}第 ${side+1} 条边与对应侧面`,edge.slice(side,side+2),rim.slice(side,side+2),side===0));
    }
  }
  return { panels, folds, cuts, tabs, seams, flatSize: { perimeter, height } };
}

function unfoldChain(lengths, turnShare) {
  const points = [[0,0]];
  for (const [index, length] of lengths.entries()) {
    const angle = index * TAU / lengths.length * turnShare;
    const [x,y] = points.at(-1);
    points.push([x + length * Math.cos(angle), y + length * Math.sin(angle)]);
  }
  return points;
}

function seamMarkup(seams,project,selected,print) {
  const midpoint=path=>path.length===2?path[0].map((value,index)=>(value+path[1][index])/2):path[Math.floor(path.length/2)];
  return seams.map(({id,label,paths,fold})=>{
    const active=id===selected;
    if(selected&&!active&&!print)return '';
    const color=active?'#924116':print?'#3d544c':'#516c60';
    const words=[];
    const marks=paths.map(path=>{
      const polyline=pointsAttr(path.map(project));
      const [x,y]=project(midpoint(path));
      const duplicate=words.some(([a,b])=>Math.hypot(x-a,y-b)<2.2);
      words.push([x,y]);
      const ink=active?`<polyline points="${polyline}" stroke="${color}" stroke-width=".9" fill="none" ${fold?'stroke-dasharray="1.7 1"':''}/>`:'';
      return ink+(duplicate?'':`<text x="${round(x)}" y="${round(y-1.15)}" fill="${color}" stroke="white" stroke-width=".65" paint-order="stroke fill" font-size="2.5" font-weight="bold" text-anchor="middle">${id}</text>`);
    }).join('');
    return `<g data-net-seam="${id}" data-net-seam-selected="${active}"><title>${id} ${label}</title>${marks}</g>`;
  }).join('');
}

function netSVG(shape, size, progress, print = false, showGlue = false, selected = '') {
  const { panels, folds, cuts, tabs, seams } = netGeometry(shape, size, progress);
  const tilt = 1 - progress;
  const project = ([x,y,z]) => [x + y * .8 * tilt, -z + y * .5 * tilt - x * .22 * tilt];
  const all = [...panels.map(panel => panel.points), ...tabs].flat().map(project);
  const bounds = [0,1].map(axis => [Math.min(...all.map(p => p[axis])), Math.max(...all.map(p => p[axis]))]);
  const pad = 5;
  const [width,height] = bounds.map(([a,b]) => round(b - a + pad * 2));
  const map = path => pointsAttr(path.map(project));
  const shade = number => ['#b7cebd','#c5d8c8','#d7e4d5','#a6c1b1'][number % 4];
  const faces = panels.slice().sort((a,b) => meanDepth(a.points) - meanDepth(b.points)).map(({ points,surface,band }) => {
    const fill = surface === 'cap' ? '#dfbb94' : shape === 'cylinder' || shape === 'cone' ? '#c5d8c8' : shade(band);
    const border = progress < 1 && surface === 'cap' ? '#6f7f71' : fill;
    return `<polygon points="${map(points)}" fill="${fill}" stroke="${border}" stroke-width=".18"/>`;
  }).join('');
  const path = (list, color, dash) => list.filter(p => p.length > 1).map(p => `<polyline points="${map(p)}" fill="none" stroke="${color}" stroke-width=".38" ${dash ? 'stroke-dasharray="1.8 1.15"' : ''} stroke-linejoin="round"/>`).join('');
  const outlines = print ? printOutlines(shape, size, cuts) : cuts;
  const tabLines = print ? tabs.map(item => item.slice(1)) : tabs;
  const start = `${round(bounds[0][0]-pad)} ${round(bounds[1][0]-pad)}`;
  const glue = showGlue ? tabs.map(item=>`<polygon points="${map(item)}" fill="#d7e7d8"/>`).join('') : '';
  const seamLabels=print||progress===1||selected?seamMarkup(seams,project,selected,print):'';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${start} ${width} ${height}" ${print ? `width="${width}mm" height="${height}mm"` : ''} role="img" aria-label="${SHAPES[shape]}展开图"><title>${SHAPES[shape]}展开图</title>${print ? '' : faces}${glue}${path(outlines, '#283d35', false)}${path(tabLines,'#283d35',false)}${path(folds,'#586d63',true)}${seamLabels}</svg>`;
}

function meanDepth(points) {
  return points.reduce((sum, [x,y,z]) => sum + y - z * .5 - x * .2, 0) / points.length;
}

function printOutlines(shape, size, cuts) {
  if (shape === 'cone') return [cuts[0].slice(1), cuts[1]];
  if (shape !== 'cylinder') return [cuts[0].slice(1), cuts[1].slice(1), cuts[4]];
  const length = TAU * size.radius / Math.ceil(TAU * size.radius / 10);
  return [cuts[0], cuts[1], cuts[4], [[0,0,0],[length,0,0]], [[0,0,size.height],[length,0,size.height]]];
}

function dimension(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 2 && number <= 150 ? number : fallback;
}

function modelSize(model) {
  const geometry=makeGeometry(model);
  try {return dimensions(geometry);}
  finally {geometry.dispose();}
}

export function paperNetProjectInput(model,unit,canonical=model) {
  if(!model||!Number.isFinite(unit)||unit<=0)return null;
  const viewSize=modelSize(model);
  const builder=canonical.builderState;
  let shape='box', namedRect=canonical.id==='cube'&&!canonical.workshopHoles?.length&&!canonical.workshopAssembly;
  let measured={edge:viewSize.l,width:viewSize.w,height:viewSize.h};
  if(builder&&!builder.baseShape&&!builder.operations?.length&&Array.isArray(builder.cells)&&builder.cells.length){
    const occupied=new Set(builder.cells.map(cell=>cell.join(',')));
    namedRect=occupied.size===Math.round(viewSize.l*viewSize.w*viewSize.h);
  }
  let exact=namedRect;
  const near=(a,b)=>Math.abs(a-b)<=Math.max(Math.abs(a),Math.abs(b),1)*1e-6;
  const analytic=canonical.analytic;
  if(['cylinder','cone'].includes(analytic?.type)) {
    const [l,w,h]=analytic.size;
    if(near(l,w)) {
      shape=analytic.type;
      measured={radius:l/2,height:h};
      exact=true;
    }
  } else if(['tri-prism','hex-prism'].includes(builder?.baseShape?.type)&&!builder.operations?.length&&!builder.cells?.length) {
    const {l,w,h}=canonical===model?viewSize:modelSize(canonical);
    const triangle=builder.baseShape.type==='tri-prism';
    if(near(w,l*Math.sqrt(3)/2)) {
      shape=triangle?'triangle':'hexagon';
      measured={edge:triangle?l:l/2,height:h};
      exact=true;
    }
  }
  const size=Object.fromEntries(Object.entries(measured).map(([key,value])=>[key,Number((value*unit).toPrecision(7))]));
  return {shape,size,exact,fits:Object.values(size).every(value=>dimension(value,null)!==null)};
}

const A4 = [297,210];
const TILE = { x:10,y:18,width:277,height:174,overlap:12 };

export function paperNetTiles(shape,size,selected='') {
  const net = netSVG(shape,size,1,true,true,selected);
  const [minX,minY,width,height] = net.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
  const content = net.slice(net.indexOf('>')+1,net.lastIndexOf('</svg>'));
  const stepX=TILE.width-TILE.overlap,stepY=TILE.height-TILE.overlap;
  const cols=Math.max(1,Math.ceil((width-TILE.overlap)/stepX));
  const rows=Math.max(1,Math.ceil((height-TILE.overlap)/stepY));
  const pages=[];
  const tick=(x,y,id,side)=>`<g data-net-tile-seam="${id}" data-side="${side}"><path d="M${x-2} ${y}H${x+2} M${x} ${y-2}V${y+2}" stroke="#58707c" stroke-width=".42"/><text x="${side==='right'||side==='left'?x+3:x}" y="${side==='right'||side==='left'?y+1:y-3}" fill="#3b535e" font-size="2.2" text-anchor="${side==='right'||side==='left'?'start':'middle'}">${id}</text></g>`;
  for (let row=0;row<rows;row++) for (let col=0;col<cols;col++) {
    const originX=minX+col*stepX,originY=minY+row*stepY;
    const index=pages.length+1;
    const marks=[];
    if (col>0) marks.push([TILE.x+TILE.overlap/2,13,`H${row+1}-${col}`,'left'],[TILE.x+TILE.overlap/2,197,`H${row+1}-${col}`,'left']);
    if (col<cols-1) marks.push([TILE.x+TILE.width-TILE.overlap/2,13,`H${row+1}-${col+1}`,'right'],[TILE.x+TILE.width-TILE.overlap/2,197,`H${row+1}-${col+1}`,'right']);
    if (row>0) marks.push([6,TILE.y+TILE.overlap/2,`V${row}-${col+1}`,'top'],[291,TILE.y+TILE.overlap/2,`V${row}-${col+1}`,'top']);
    if (row<rows-1) marks.push([6,TILE.y+TILE.height-TILE.overlap/2,`V${row+1}-${col+1}`,'bottom'],[291,TILE.y+TILE.height-TILE.overlap/2,`V${row+1}-${col+1}`,'bottom']);
    const title=`${SHAPES[shape]}纸模 · 第 ${index} / ${cols*rows} 页 · 第 ${row+1} 行第 ${col+1} 列`;
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 297 210" role="img" aria-label="${title}" font-family="Microsoft YaHei,sans-serif"><title>${title}</title><rect width="297" height="210" fill="white"/><text x="10" y="10.5" font-size="3.7" fill="#324b42">${title}</text><rect x="10" y="18" width="277" height="174" fill="none" stroke="#bdcbc1" stroke-width=".26" stroke-dasharray="1 1"/><svg x="10" y="18" width="277" height="174" viewBox="${originX} ${originY} 277 174" overflow="hidden">${content}</svg>${marks.map(mark=>tick(...mark)).join('')}<path d="M10 201V204 M10 202.5H60 M60 201V204" fill="none" stroke="#324b42" stroke-width=".32"/><text x="63" y="204" font-size="2.8" fill="#324b42">50 mm · 实际大小打印</text><text x="287" y="204" text-anchor="end" font-size="2.8" fill="#324b42">实线剪切 · 虚线折叠 · 淡绿粘贴 · 十字拼接</text></svg>`;
    pages.push({svg,row,col,originX,originY,joins:[...new Set(marks.map(([, ,id])=>id))]});
  }
  return {pages,cols,rows,width,height,overlap:TILE.overlap};
}

export function mountWorkshopNet(root, { toast,getState,saveState,reportCourse,getModel,getCanonicalModel,getUnitScale }) {
  const events = new AbortController();
  const previous=getState?.('net') || {};
  let progress = 0;
  let frame = 0;
  let start = 0;
  let playing = false;
  let printView = previous.printView===true;
  let page = Number.isInteger(previous.page)?previous.page:0;
  let seam=typeof previous.seam==='string'?previous.seam:'';
  let source=previous.source==='exact'||previous.source==='envelope'?previous.source:'';
  const model=getModel?.();
  const projectSize=paperNetProjectInput(model,getUnitScale?.()??model?.mmPerUnit,getCanonicalModel?.()??model);
  let pdfUrl = '';
  let revision = 0;
  let busy = false;
  let disposed = false;
  root.innerHTML = `
    <div class="wk-net-layout">
      <section class="wk-panel wk-net-controls">
        <h2>立体展开与纸模</h2>
        <label>形体<select data-net="shape">${Object.entries(SHAPES).map(([id,name]) => `<option value="${id}">${name}</option>`).join('')}</select></label>
        <label data-net-field="edge">边长（mm）<input data-net="edge" type="number" min="2" max="150" step="any" required value="30"></label>
        <label data-net-field="width">宽度（mm）<input data-net="width" type="number" min="2" max="150" step="any" required value="24"></label>
        <label data-net-field="radius" hidden>半径（mm）<input data-net="radius" type="number" min="2" max="150" step="any" required value="15"></label>
        <label>高度（mm）<input data-net="height" type="number" min="2" max="150" step="any" required value="40"></label>
        <button type="button" data-net="use-project" ${projectSize?.fits?'':'disabled'}>${projectSize?.exact?'采用当前工程尺寸':'按工程长宽高建立包络纸模'}</button>
        <p data-net="project-size" role="status" class="wk-note"></p>
        <p class="wk-note" data-net="readout"></p>
        <button data-net="export">导出纸模 SVG</button>
        <button data-net="print-preview" aria-pressed="false">预览 A4 分页</button>
        <button data-net="pdf" class="primary">生成 A4 分页 PDF</button>
        <a data-net="pdf-file" hidden>保存分页 PDF</a>
        <p data-net="pdf-status" role="status" class="wk-note"></p>
        <p class="wk-note">按 100% 比例打印。实线沿边剪开，虚线折叠，窄边用于粘贴。</p>
      </section>
      <section class="wk-panel wk-net-preview">
        <h3 data-net="preview-title">从立体到平面</h3>
        <label class="wk-net-seam-picker">查看接缝<select data-net="seam"></select></label>
        <p class="wk-note" data-net="seam-note" aria-live="polite"></p>
        <div class="wk-canvas" data-net="image"></div>
        <div class="wk-toolbar" data-net="animation"><button class="primary" data-net="play">播放展开</button><button data-net="reset">合回立体</button><input data-net="range" type="range" min="0" max="100" value="0" aria-label="展开进度"><output data-net="value">0%</output></div>
        <div class="wk-toolbar" data-net="page-controls" hidden><button data-net="previous-page">上一页</button><label>打印页<select data-net="page"></select></label><button data-net="next-page">下一页</button><span data-net="tile-joins"></span></div>
      </section>
    </div>`;
  const find = value => root.querySelector(`[data-net="${value}"]`);
  const listen = (field,event,fn) => find(field).addEventListener(event,fn,{ signal: events.signal });
  function shapeAndSize() {
    return [find('shape').value, Object.fromEntries(Object.entries({ edge:30,width:24,height:40,radius:15 }).map(([key, fallback]) => [key, dimension(find(key).value, fallback)]))];
  }
  function persist() {
    const [shape,size]=shapeAndSize();
    saveState?.('net',{shape,size,progress,printView,page,seam,source});
  }
  function discardPDF() {
    revision++;
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    pdfUrl='';
    find('pdf-file').hidden=true;
    find('pdf-file').removeAttribute('href');
    find('pdf-status').textContent='';
  }
  function redraw() {
    const [shape,size] = shapeAndSize();
    const {flatSize,seams}=netGeometry(shape,size,1);
    const selected=seams.find(item=>item.id===seam);
    const invalid=activeDimension().find(field=>!field.validity.valid);
    if (printView) {
      const tiles=paperNetTiles(shape,size,seam);
      page=Math.max(0,Math.min(tiles.pages.length-1,page));
      find('page').replaceChildren(...tiles.pages.map(({row,col},index)=>new Option(`第 ${index+1} 页 · ${row+1} 行 ${col+1} 列`,index)));
      find('page').value=String(page);
      find('previous-page').disabled=page===0;
      find('next-page').disabled=page===tiles.pages.length-1;
      find('image').innerHTML=tiles.pages[page].svg;
      find('preview-title').textContent=`A4 打印预览 · ${tiles.pages.length} 页`;
      const joins=tiles.pages[page].joins;
      find('tile-joins').textContent=joins.length?`与相邻页对齐 ${joins.join('、')} 的十字。`:'单页纸模。';
    } else {
      find('preview-title').textContent='从立体到平面';
      find('image').innerHTML = netSVG(shape, size, progress,false,false,seam);
    }
    find('animation').hidden=printView;
    find('page-controls').hidden=!printView;
    find('print-preview').setAttribute('aria-pressed',String(printView));
    find('print-preview').textContent=printView?'回到展开动画':'预览 A4 分页';
    find('range').value = String(Math.round(progress * 100));
    find('value').value = `${Math.round(progress * 100)}%`;
    const text = shape === 'cone'
      ? `侧面展开成扇形。扇形半径 ${round(flatSize.slant)} mm，圆心角 ${round(flatSize.angle*180/Math.PI)}°。`
      : `侧面展开的总长 ${round(flatSize.perimeter)} mm，高 ${size.height} mm。`;
    find('readout').textContent = invalid?'请输入 2–150 mm 的尺寸，预览暂用默认尺寸。':text;
    find('export').disabled=Boolean(invalid);
    find('pdf').disabled=busy||Boolean(invalid);
    find('seam-note').textContent=selected
      ? `${selected.id} · ${selected.label}。${selected.fold?'沿相连的边折叠。':'粘接时对齐同编号的两处。'}`
      : '展开后，相同编号标出需要对齐的两处。可选一组观察合拢位置。';
    find('play').textContent = playing ? '暂停' : progress === 1 ? '重新播放' : '播放展开';
    if (reportCourse) {
      const material = shape === 'cone'
        ? `扇形 R ${round(flatSize.slant)} mm，圆心角 ${round(flatSize.angle*180/Math.PI)}°`
        : `${round(flatSize.perimeter)} × ${size.height} mm`;
      reportCourse([
        ['当前形体', SHAPES[shape]],
        ['侧面净展开', material],
        ['当前显示', printView ? 'A4 打印预览 · 校准尺 50 mm' : `${Math.round(progress*100)}% 已展开`],
      ]);
    }
  }
  function stop() {
    cancelAnimationFrame(frame);
    playing = false;
  }
  function animate(now) {
    progress = Math.min(1, (now-start)/1900);
    if (progress === 1) { stop(); persist(); }
    redraw();
    if (playing) frame = requestAnimationFrame(animate);
  }
  function showDimensions() {
    const shape = find('shape').value;
    const roundShape = shape === 'cone' || shape === 'cylinder';
    root.querySelector('[data-net-field="edge"]').hidden = roundShape;
    root.querySelector('[data-net-field="width"]').hidden = shape !== 'box';
    root.querySelector('[data-net-field="radius"]').hidden = !roundShape;
  }
  function activeDimension() {
    const shape=find('shape').value;
    return (shape==='box'?['edge','width','height']:shape==='cylinder'||shape==='cone'?['radius','height']:['edge','height']).map(find);
  }
  function showSeams() {
    const [shape,size]=shapeAndSize();
    const {seams}=netGeometry(shape,size,1);
    if(!seams.some(item=>item.id===seam))seam='';
    find('seam').replaceChildren(new Option('全部接缝',''),...seams.map(item=>new Option(`${item.id} · ${item.label}`,item.id)));
    find('seam').value=seam;
  }
  function showProjectSize() {
    find('project-size').textContent=!projectSize?'当前工程没有可读取的标定尺寸。'
      :!projectSize.fits?'当前工程尺寸超出纸模工具的 2–150 mm 输入范围。'
      :source==='exact'?'已采用工程的标定尺寸。'
      :source==='envelope'?'已用工程外包长、宽、高创建长方体纸模，孔槽和曲面需另行表达。'
      :projectSize.exact?`已识别当前工程为${SHAPES[projectSize.shape]}，可直接采用标定尺寸。`
      :'当前立体没有适用的展开模板，可取长、宽、高制作外包纸模。';
  }
  function shapeChanged() {
    showDimensions();
    showSeams();
    showProjectSize();
    stop();
    progress = 0;
    page=0;
    discardPDF();
    redraw();
    persist();
  }
  listen('shape','change',()=>{seam='';source='';shapeChanged();});
  for(const key of ['edge','width','height','radius'])listen(key,'input',()=>{
    source='';showProjectSize();discardPDF();redraw();
    if(activeDimension().every(field=>field.validity.valid))persist();
  });
  listen('use-project','click',()=>{
    if(!projectSize?.fits)return;
    find('shape').value=projectSize.shape;
    for(const [key,value] of Object.entries(projectSize.size))find(key).value=value;
    seam='';
    source=projectSize.exact?'exact':'envelope';
    shapeChanged();
  });
  listen('seam','change',()=>{seam=find('seam').value;redraw();persist();});
  listen('image','click',event=>{
    const item=event.target.closest('[data-net-seam]');
    if(!item)return;
    seam=seam===item.dataset.netSeam?'':item.dataset.netSeam;
    find('seam').value=seam;
    redraw();persist();
  });
  listen('play','click',() => {
    if (playing) { stop(); redraw(); persist(); return; }
    if (progress >= 1) progress = 0;
    playing = true;
    start = performance.now() - progress*1900;
    frame = requestAnimationFrame(animate);
    redraw();
  });
  listen('range','input',() => { stop(); progress = Number(find('range').value)/100; redraw(); persist(); });
  listen('reset','click',() => { stop(); progress = 0; redraw(); persist(); });
  listen('export','click',() => {
    const [shape,size] = shapeAndSize();
    workshopDownload(`${SHAPES[shape]}-纸模.svg`, netSVG(shape,size,1,true,true), 'image/svg+xml');
    toast('已导出可按实际尺寸打印的纸模。');
  });
  listen('print-preview','click',()=>{stop();printView=!printView;redraw();persist();});
  listen('previous-page','click',()=>{page--;redraw();persist();});
  listen('next-page','click',()=>{page++;redraw();persist();});
  listen('page','change',()=>{page=Number(find('page').value);redraw();persist();});
  listen('pdf','click',async()=>{
    if (busy) return;
    discardPDF();
    const version=revision,[shape,size]=shapeAndSize(),tiles=paperNetTiles(shape,size);
    busy=true;
    find('pdf').disabled=true;
    try {
      const pdf=await svgPagesToPDF(tiles.pages.map(item=>item.svg),...A4,{cancelled:()=>disposed||revision!==version,onPage:(current,count)=>{find('pdf-status').textContent=`正在生成第 ${current} / ${count} 页…`;}});
      if (!pdf || disposed || revision!==version) return;
      const link=find('pdf-file');
      pdfUrl=URL.createObjectURL(pdf);
      link.href=pdfUrl;
      link.download=`${SHAPES[shape]}-A4纸模.pdf`;
      link.hidden=false;
      find('pdf-status').textContent=`${tiles.pages.length} 页已生成。请选实际大小打印，并对齐同编号的拼接十字。`;
    } catch (error) { if (!disposed) toast(error.message); }
    finally {busy=false;if (!disposed) find('pdf').disabled=activeDimension().some(field=>!field.validity.valid);}
  });
  if (Object.hasOwn(SHAPES,previous.shape)) find('shape').value=previous.shape;
  for (const [key,value] of Object.entries(previous.size??{})) if (find(key)) find(key).value=value;
  progress=Number.isFinite(previous.progress)?Math.min(1,Math.max(0,previous.progress)):0;
  showDimensions();
  showProjectSize();
  showSeams();
  redraw();
  return () => { disposed=true; stop();events.abort();discardPDF(); };
}
