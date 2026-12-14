// Translates the finite SVG vocabulary emitted by the drawing sheet to PDF paths.
const identity = [1, 0, 0, 1, 0, 0];
export const svgNumbers = value => (String(value ?? '').match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) || []).map(Number);
const numbers = svgNumbers;
const fmt = num => Number(num.toFixed(5));
const list = values => values.map(fmt).join(' ');
const command = (values, op) => `${list(values)} ${op}\n`;
const attribute = (node, name, fallback = 0) => {
  const value = Number.parseFloat(node.attributes[name]);
  return Number.isFinite(value) ? value : fallback;
};

export function matrixProduct([a, b, c, d, e, f], [g, h, i, j, k, l]) {
  return [a*g+c*h, b*g+d*h, a*i+c*j, b*i+d*j, a*k+c*l+e, b*k+d*l+f];
}

export function transformOf(value = '') {
  let result = identity;
  for (const match of value.matchAll(/([a-z]+)\(([^)]*)\)/gi)) {
    const [x, y, z, ...other] = numbers(match[2]);
    let next = identity;
    if (match[1] === 'matrix' && other.length === 3) next = [x, y, z, ...other];
    else if (match[1] === 'translate') next = [1, 0, 0, 1, x, y ?? 0];
    else if (match[1] === 'scale') next = [x, 0, 0, y ?? x, 0, 0];
    else if (match[1] === 'rotate') {
      const t = x*Math.PI/180, c = Math.cos(t), s = Math.sin(t), cx = y ?? 0, cy = z ?? 0;
      next = [c, s, -s, c, cx*(1-c)+cy*s, cy*(1-c)-cx*s];
    }
    if (next.every(Number.isFinite)) result = matrixProduct(result, next);
  }
  return result;
}

export const applyMatrix = ([a,b,c,d,e,f], [x,y]) => [a*x+c*y+e, b*x+d*y+f];
function inverseMatrix([a,b,c,d,e,f]) {
  const determinant = a*d-b*c;
  return [d,-b,-c,a,c*f-d*e,b*e-a*f].map(v=>v/determinant);
}

export function svgArc(start, end, rx, ry, rotation, large, sweep) {
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  if (rx < 1e-8 || ry < 1e-8 || (start[0] === end[0] && start[1] === end[1])) return null;
  const phi = rotation*Math.PI/180, c = Math.cos(phi), s = Math.sin(phi);
  const dx = (start[0]-end[0])/2, dy = (start[1]-end[1])/2;
  const x = c*dx+s*dy, y = -s*dx+c*dy;
  const extent = (x/rx)**2+(y/ry)**2;
  if (extent > 1) { rx *= Math.sqrt(extent); ry *= Math.sqrt(extent); }
  const factor = (large === sweep ? -1 : 1)*Math.sqrt(Math.max(0, (rx*ry)**2-(rx*y)**2-(ry*x)**2)/((rx*y)**2+(ry*x)**2));
  const cx = factor*rx*y/ry, cy = -factor*ry*x/rx;
  const center = [c*cx-s*cy+(start[0]+end[0])/2, s*cx+c*cy+(start[1]+end[1])/2];
  const theta = Math.atan2((y-cy)/ry,(x-cx)/rx);
  const endTheta = Math.atan2((-y-cy)/ry,(-x-cx)/rx);
  let span = endTheta-theta;
  if (sweep && span < 0) span += 2*Math.PI;
  if (!sweep && span > 0) span -= 2*Math.PI;
  const point = t => [center[0]+rx*c*Math.cos(t)-ry*s*Math.sin(t),center[1]+rx*s*Math.cos(t)+ry*c*Math.sin(t)];
  const tangent = t => [-rx*c*Math.sin(t)-ry*s*Math.cos(t),-rx*s*Math.sin(t)+ry*c*Math.cos(t)];
  return {center,rx,ry,theta,span,point,tangent};
}

function arcCubics(start,end,...parameters) {
  const arc=svgArc(start,end,...parameters);
  if(!arc)return [];
  const {theta,span,point,tangent}=arc;
  const slices = Math.max(1, Math.ceil(Math.abs(span)/(Math.PI/2)));
  return Array.from({length:slices}, (_,i) => {
    const a = theta+span*i/slices, b = theta+span*(i+1)/slices, f = 4*Math.tan((b-a)/4)/3;
    const p = point(a), q = point(b), u = tangent(a), v = tangent(b);
    return [p.map((v,i)=>v+f*u[i]),q.map((q,i)=>q-f*v[i]),i===slices-1 ? end : q];
  });
}

export function svgPathSegments(d) {
  const tokens = d.match(/[a-df-zA-DF-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) || [];
  const lengths = {M:2,L:2,H:1,V:1,A:7,C:6,Q:4};
  const segments=[];
  let position = [0,0], start = position, mode = '', i = 0;
  while (i < tokens.length) {
    if (/^[a-z]$/i.test(tokens[i])) mode = tokens[i++];
    const kind = mode.toUpperCase();
    if (kind === 'Z') {segments.push({kind,from:position,end:start});position=start;mode='';continue;}
    const count = lengths[kind];
    if (!count || i+count > tokens.length) throw new Error('图纸中包含无法导出的路径。');
    const args = tokens.slice(i,i+count).map(Number);
    if (!args.every(Number.isFinite)) throw new Error('图纸路径坐标无效。');
    i += count;
    const relative = mode !== kind;
    const xy = (x,y) => relative ? [position[0]+x,position[1]+y] : [x,y];
    const end = kind === 'H' ? xy(args[0],relative?0:position[1]) : kind === 'V' ? xy(relative?0:position[0],args[0]) : xy(...args.slice(-2));
    const controls=kind==='C'?[xy(...args.slice(0,2)),xy(...args.slice(2,4))]:kind==='Q'?[xy(...args.slice(0,2))]:[];
    segments.push({kind,from:position,end,controls,parameters:args.slice(0,5)});
    if(kind==='M') {start=end;mode=relative?'l':'L';}
    position=end;
  }
  return segments;
}

function pathGeometry(d) {
  let output='';
  const points=[];
  const step=(coords,action)=>{points.push(...coords);output+=command(coords.flat(),action);};
  for(const {kind,from,end,controls,parameters} of svgPathSegments(d)) {
    if(kind==='M')step([end],'m');
    else if(kind==='Z')output+='h\n';
    else if(kind==='A'){
      const curves=arcCubics(from,end,...parameters);
      if (curves.length) for (const curve of curves) step(curve,'c');
      else step([end],'l');
    } else if (kind === 'C') step([...controls,end], 'c');
    else if (kind === 'Q') {
      const [p]=controls;
      const one = from.map((x,i)=>x+(p[i]-x)*2/3), two = end.map((x,i)=>x+(p[i]-x)*2/3);
      step([one,two,end],'c');
    } else step([end],'l');
  }
  return { output, points };
}

function geometry(node) {
  const scalar = (name, fallback) => attribute(node,name,fallback);
  if (node.tag === 'path') return pathGeometry(node.attributes.d ?? '');
  if (node.tag === 'line') {
    const a = [scalar('x1'),scalar('y1')], b = [scalar('x2'),scalar('y2')];
    return {output:command(a,'m')+command(b,'l'),points:[a,b]};
  }
  if (node.tag === 'rect') {
    const x = scalar('x'), y = scalar('y'), w = scalar('width'), h = scalar('height');
    return {output:command([x,y,w,h],'re'),points:[[x,y],[x+w,y+h]]};
  }
  if (node.tag === 'circle' || node.tag === 'ellipse') {
    const x = scalar('cx'), y = scalar('cy'), rx = scalar('rx',scalar('r')), ry = scalar('ry',scalar('r'));
    const start = [x+rx,y], end = [x-rx,y];
    const curves = [...arcCubics(start,end,rx,ry,0,0,1),...arcCubics(end,start,rx,ry,0,0,1)];
    return {output:command(start,'m')+curves.map(curve=>command(curve.flat(),'c')).join('')+'h\n',points:[[x-rx,y-ry],[x+rx,y+ry]]};
  }
  if (node.tag === 'polygon' || node.tag === 'polyline') {
    const values = numbers(node.attributes.points);
    const points = Array.from({length:Math.floor(values.length/2)},(_,i)=>values.slice(i*2,i*2+2));
    return {output:points.map((p,i)=>command(p,i?'l':'m')).join('')+(node.tag==='polygon'?'h\n':''),points};
  }
  return {output:'',points:[]};
}

function color(value) {
  const names = {black:'#000',white:'#fff',gray:'#808080',grey:'#808080'};
  const input = names[value] ?? value;
  if (/^#[\da-f]{3}$/i.test(input)) return input.slice(1).split('').map(c=>parseInt(c+c,16)/255);
  if (/^#[\da-f]{6}$/i.test(input)) return input.slice(1).match(/../g).map(c=>parseInt(c,16)/255);
  if (/^rgb\(/i.test(input)) return numbers(input).slice(0,3).map(v=>Math.min(1,Math.max(0,v/255)));
  return null;
}

const styleKeys = ['fill','stroke','stroke-width','stroke-dasharray','stroke-linecap','stroke-linejoin','fill-rule','font-size','text-anchor','font-weight'];
function styleFor(base, node) {
  const style = {...base};
  for (const name of styleKeys) {
    if (Object.hasOwn(node.attributes,name)) style[name] = node.attributes[name];
  }
  return style;
}

const hex = (value,width) => value.toString(16).toUpperCase().padStart(width,'0');
const toUnicode = input => [...input].flatMap(c=>Array.from({length:c.length},(_,i)=>hex(c.charCodeAt(i),4))).join('');
const specialLatin = new Map([['–',0x96],['—',0x97],['−',0x2d],['⌀',0xd8]]);
function latinWidth(character) {
  if (/[0-9]/.test(character)) return .556;
  if (/[mwMW]/.test(character)) return .845;
  if (/[ijlI.,:'|!]/.test(character)) return .25;
  if (/[A-ZØ⌀]/.test(character)) return .667;
  if (character === ' ') return .278;
  if (character === '–' || character === '·') return .52;
  return .556;
}

function textOf(node, style, glyphs) {
  const fill = color(style.fill);
  if (!fill) return '';
  const fontSize = Math.max(.1,Number.parseFloat(style['font-size']) || 12);
  const runs = [];
  const bold = style['font-weight'] === 'bold' || Number(style['font-weight']) >= 600;
  for (const original of node.text) {
    const code = original.codePointAt(0);
    const latin = (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || specialLatin.has(original);
    const font = latin ? (bold?'FB':'FL') : 'FC';
    const encoded = latin ? hex(specialLatin.get(original) ?? code,2) : hex(code <= 0xffff ? code : 0xfffd,4);
    if (!latin) glyphs.add(encoded);
    const width = (latin ? latinWidth(original) : 1)*fontSize;
    const current = runs.at(-1);
    const fallback = original === '⌀' || original === '−' || code > 0xffff;
    if (current?.font === font && !fallback && !current.actual) {
      current.encoded += encoded;
      current.width += width;
    } else runs.push({font,width,encoded,actual:fallback?original:null});
  }
  const width = runs.reduce((sum,run)=>sum+run.width,0);
  const anchor = style['text-anchor'];
  let x = attribute(node,'x')-(anchor==='middle'?width/2:anchor==='end'?width:0);
  const y = attribute(node,'y');
  let output = command(fill,'rg');
  for (const run of runs) {
    if (run.actual) output += `/Span << /ActualText <FEFF${toUnicode(run.actual)}> >> BDC\n`;
    output += `BT /${run.font} ${fmt(fontSize)} Tf ${list([1,0,0,-1,x,y])} Tm <${run.encoded}> Tj ET\n`;
    if (run.actual) output += 'EMC\n';
    x += run.width;
  }
  return output;
}

function reference(input) {
  return (input ?? '').match(/^url\(#([\w.:-]+)\)$/)?.[1];
}

export function viewMatrix([minX,minY,svgW,svgH], x,y,w,h,aspect) {
  if (svgW <= 0 || svgH <= 0) throw new Error('图纸页面的视口尺寸无效。');
  if (aspect === 'none') return [w/svgW,0,0,h/svgH,x-minX*w/svgW,y-minY*h/svgH];
  const scale = aspect?.includes('slice') ? Math.max(w/svgW,h/svgH) : Math.min(w/svgW,h/svgH);
  const alignX = aspect?.includes('xMin') ? 0 : aspect?.includes('xMax') ? 1 : .5;
  const alignY = aspect?.includes('YMin') ? 0 : aspect?.includes('YMax') ? 1 : .5;
  return [scale,0,0,scale,x+(w-svgW*scale)*alignX-minX*scale,y+(h-svgH*scale)*alignY-minY*scale];
}

function isSimpleStripe(pattern, w, h) {
  const [background, line] = pattern.children;
  return pattern.children.length === 2 && background.tag === 'rect' && attribute(background,'width')===w && attribute(background,'height')===h && line.tag==='line' && attribute(line,'x1')===0 && attribute(line,'x2')===0 && attribute(line,'y1')===0 && attribute(line,'y2')===h;
}

function pageCommands(root, width, height, glyphs) {
  const ids = new Map();
  function collect(node) {
    if (node.attributes.id) ids.set(node.attributes.id,node);
    for (const child of node.children) collect(child);
  }
  collect(root);

  function patternPaint(pattern, shape, clipOp) {
    const matrix = transformOf(pattern.attributes.patternTransform);
    const stepX = attribute(pattern,'width'), stepY = attribute(pattern,'height');
    if (stepX <= 0 || stepY <= 0 || !shape.points.length) return '';
    const inverse = inverseMatrix(matrix);
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    for (const point of shape.points) {
      const [x,y] = applyMatrix(inverse,point);
      if (!Number.isFinite(x)||!Number.isFinite(y)) continue;
      minX=Math.min(minX,x); minY=Math.min(minY,y);
      maxX=Math.max(maxX,x); maxY=Math.max(maxY,y);
    }
    if (!Number.isFinite(minX)) return '';
    const x0 = Math.floor(minX/stepX)*stepX;
    const x1 = Math.ceil(maxX/stepX)*stepX;
    const y0 = Math.floor(minY/stepY)*stepY;
    const y1 = Math.ceil(maxY/stepY)*stepY;
    const columns = Math.ceil((x1-x0)/stepX)+1, rows = Math.ceil((y1-y0)/stepY)+1;
    if (columns > 500 || rows > 500) throw new Error('剖面线图案过于密集。');
    let result = 'q\n'+shape.output+clipOp+'\n'+command(matrix,'cm');
    if (isSimpleStripe(pattern,stepX,stepY)) {
      const [rect,stripe] = pattern.children;
      const fill = color(rect.attributes.fill), ink = color(stripe.attributes.stroke);
      if (fill) result += command(fill,'rg')+command([x0,y0,x1-x0,y1-y0],'re')+'f\n';
      if (ink) {
        result += command(ink,'RG')+command([attribute(stripe,'stroke-width',1)],'w');
        for (let i=0; i<columns; i++) {
          const x = x0+i*stepX;
          result += command([x,y0],'m')+command([x,y1],'l');
        }
        result += 'S\n';
      }
    } else {
      if (columns*rows > 5000) throw new Error('图案重复数量超出导出范围。');
      const tile = pattern.children.map(node=>draw(node,{fill:'black'})).join('');
      for (let i=0; i<columns; i++) for (let j=0; j<rows; j++) {
        result += 'q\n'+command([1,0,0,1,x0+i*stepX,y0+j*stepY],'cm')+tile+'Q\n';
      }
    }
    return result+'Q\n';
  }

  function paint(node, style) {
    const shape = geometry(node);
    if (!shape.points.length) return '';
    const fill = node.tag === 'line' ? null : color(style.fill);
    const stroke = color(style.stroke);
    const pattern = ids.get(reference(style.fill));
    const clipOp = style['fill-rule']==='evenodd'?'W* n':'W n';
    let result = pattern?.tag === 'pattern' ? patternPaint(pattern,shape,clipOp) : '';
    if (fill) result += command(fill,'rg');
    if (stroke) {
      result += command(stroke,'RG')+command([Number(style['stroke-width'] ?? 1)],'w');
      const dashes = numbers(style['stroke-dasharray']);
      if (dashes.some(n=>n>0)) result += `[${list(dashes.map(n=>Math.max(0,n)))}] 0 d\n`;
      const cap = {butt:0,round:1,square:2}[style['stroke-linecap']];
      const join = {miter:0,round:1,bevel:2}[style['stroke-linejoin']];
      if (cap !== undefined) result += command([cap],'J');
      if (join !== undefined) result += command([join],'j');
    }
    if (!fill && !stroke) return result;
    const op = fill ? (stroke ? 'B':'f')+(style['fill-rule']==='evenodd'?'*':'') : 'S';
    return result+shape.output+op+'\n';
  }

  function draw(node, inherited, rootSize) {
    if (['defs','title','desc','pattern','clipPath','metadata'].includes(node.tag)) return '';
    const style = styleFor(inherited,node);
    let result = 'q\n';
    if (node.attributes.transform) result += command(transformOf(node.attributes.transform),'cm');
    if (node.tag === 'svg') {
      const x = rootSize ? 0 : attribute(node,'x'), y = rootSize ? 0 : attribute(node,'y');
      const w = rootSize?.[0] ?? attribute(node,'width'), h = rootSize?.[1] ?? attribute(node,'height');
      const box = numbers(node.attributes.viewBox);
      result += command([x,y,w,h],'re')+'W n\n'+command(viewMatrix(box.length===4?box:[0,0,w,h],x,y,w,h,node.attributes.preserveAspectRatio),'cm');
    }
    const clipping = ids.get(reference(node.attributes['clip-path']));
    if (clipping?.tag === 'clipPath') {
      const evenOdd=clipping.attributes['clip-rule']==='evenodd'||clipping.children.some(element=>element.attributes['clip-rule']==='evenodd');
      result+=clipping.children.map(element=>geometry(element).output).join('')+(evenOdd?'W* n\n':'W n\n');
    }
    if (node.tag === 'text') result += textOf(node,style,glyphs);
    else if (node.tag === 'svg' || node.tag === 'g') result += node.children.map(child=>draw(child,style)).join('');
    else result += paint(node,style);
    return result+'Q\n';
  }

  const points = 72/25.4;
  return 'q\n'+command([points,0,0,-points,0,height*points],'cm')+draw(root,{fill:'black'},[width,height])+'Q\n';
}

function unicodeCMap(glyphs) {
  const values = [...glyphs].sort();
  let output = '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /GBText def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n';
  for (let i=0; i<values.length; i+=100) {
    const group = values.slice(i,i+100);
    output += `${group.length} beginbfchar\n${group.map(v=>`<${v}> <${v}>\n`).join('')}endbfchar\n`;
  }
  return output+'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n';
}

const streamOf = value => `<< /Length ${value.length} >>\nstream\n${value}endstream`;

export function vectorPDF(pages, width, height) {
  if (!pages.length || !Number.isFinite(width) || !Number.isFinite(height) || width<=0 || height<=0) throw new Error('无可导出的图纸页面。');
  const glyphs = new Set();
  const data = pages.map(page=>pageCommands(page,width,height,glyphs));
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_,i)=>`${9+2*i} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type0 /BaseFont /STSong-Light /Encoding /UniGB-UCS2-H /DescendantFonts [6 0 R] /ToUnicode 8 0 R >>',
    '<< /Type /Font /Subtype /CIDFontType0 /BaseFont /STSong-Light /CIDSystemInfo << /Registry (Adobe) /Ordering (GB1) /Supplement 4 >> /FontDescriptor 7 0 R /DW 1000 >>',
    '<< /Type /FontDescriptor /FontName /STSong-Light /Flags 6 /FontBBox [-25 -254 1000 880] /ItalicAngle 0 /Ascent 752 /Descent -271 /CapHeight 737 /StemV 58 >>',
    streamOf(unicodeCMap(glyphs)),
  ];
  const size = list([0,0,width*72/25.4,height*72/25.4]);
  data.forEach((commands,i)=>{
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [${size}] /Resources << /Font << /FL 3 0 R /FB 4 0 R /FC 5 0 R >> >> /Contents ${10+2*i} 0 R >>`, streamOf(commands));
  });
  const parts = ['%PDF-1.4\n'], offsets = [0];
  let length = parts[0].length;
  objects.forEach((object,i)=>{
    const block = `${i+1} 0 obj\n${object}\nendobj\n`;
    offsets.push(length);
    parts.push(block);
    length += block.length;
  });
  const xref = offsets.slice(1).map(offset=>`${String(offset).padStart(10,'0')} 00000 n \n`).join('');
  parts.push(`xref\n0 ${offsets.length}\n0000000000 65535 f \n${xref}trailer\n<< /Root 1 0 R /Size ${offsets.length} >>\nstartxref\n${length}\n%%EOF\n`);
  return new Blob(parts,{type:'application/pdf'});
}

function svgNode(element) {
  return {tag:element.localName,attributes:Object.fromEntries([...element.attributes].map(a=>[a.name,a.value])),children:[...element.children].map(svgNode),text:element.localName==='text'?element.textContent:''};
}

export function parseSheetSVG(pages) {
  const parser = new DOMParser();
  return pages.map(svg=>{
    const document = parser.parseFromString(svg,'image/svg+xml');
    if (document.documentElement.localName !== 'svg' || document.querySelector('parsererror')) throw new Error('图纸 SVG 不能转换成 PDF。');
    return svgNode(document.documentElement);
  });
}

export function svgPagesToVectorPDF(pages,width,height) {
  return vectorPDF(parseSheetSVG(pages),width,height);
}
