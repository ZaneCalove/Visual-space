import { getProjectionData } from './engine.js?v=20261130-learning-v21-r2';
import { escapeWorkshopText as escape, workshopDownload } from './workshop.js?v=20261202-v29';
import { svgPagesToVectorPDF } from './workshop-vector-pdf.js?v=20261201-v28';
import { drawingDxf } from './workshop-sheet-dxf.js?v=20261201-v28';
import { assemblySheetData, bindWorkshopHole } from './workshop-geometry.js?v=20261202-v29';
import {sheetCheckGroups, sheetExportReadiness, sheetManualKeys, sheetReviewKey, validSheetCutSource} from './workshop-sheet-check.js?v=20261202-v29';
import {readSheetLayout} from './workshop-sheet-layout.js?v=20261201-output';
import {sheetBoreCenterlines} from './workshop-sheet-bores.js?v=20261201-v28';
import {MAX_SHEET_DETAILS,planSheetPages,sheetPageRequests} from './workshop-sheet-pages.js?v=20261130-workbench-v24';
import {
  circleThrough, detailExtent, detailLinework, drawingMetadataLimits, effectiveSheetMarks, matchingArc, marksMarkup, markText,
  normalizeDetail, normalizeDrawingMetadata, pointAngle, pointDistance, projectionGuides, svgLine, svgText,
  toleranceTypes, viewExtent, viewLayout, viewsMarkup,
} from './workshop-sheet-core.js?v=20261202-v28';

const viewNames = { front:'主视图', top:'俯视图', left:'左视图' };
const modes = {
  distance:'两点距离', line:'棱线投影长', angle:'三点夹角', radius:'圆弧半径', diameter:'圆或孔直径',
  hole:'加工孔说明', datum:'基准标识', tolerance:'几何公差',
  radiusPoints:'三点求半径', diameterPoints:'三点求直径',
};
const papers = { A4:[297,210], A3:[420,297] };
const assemblyPageSize = 6;
const assemblyContinuationSlot = 100;
const layouts = { fit:Infinity, '2':2, '1':1, '.5':.5, '.2':.2, '.1':.1 };
const font = 'font-family="Microsoft YaHei, PingFang SC, Noto Sans CJK SC, sans-serif"';
const drawingLayout = data=>viewLayout(data,{x:58,y:35,width:525,height:311,gap:40});
const isProfile=entry=>entry?.kind==='profile';
const formatProfileSpan=(entry,unit)=>Array.isArray(entry.span)
  ? entry.span.map(value=>Number((value*unit).toPrecision(6))).join(' × ')+' mm'
  : '';

function scaleLabel(scale) {
  if (Math.abs(scale - 1) < 1e-6) return '1∶1';
  const ratio = scale > 1 ? scale : 1/scale;
  const rounded = String(Number(ratio.toFixed(3)));
  const approx = Math.abs(ratio-Number(rounded)) > 1e-6 ? '约 ' : '';
  return approx+(scale > 1?`${rounded}∶1`:`1∶${rounded}`);
}

function sectionViewBox(section,index) {
  if (typeof section?.svg !== 'string' || !section.svg) return null;
  const start = section.svg.match(/<svg\b[^>]*>/i);
  const bounds = start?.[0].match(/\bviewBox\s*=\s*["']([^"']+)["']/i)?.[1];
  if (!start || !bounds || !/^[0-9.eE, +\-]+$/.test(bounds)) return null;
  const values=bounds.trim().split(/[ ,]+/).map(Number);
  if (values.length!==4 || !values.every(Number.isFinite) || values[2]<=0 || values[3]<=0) return null;
  const end = section.svg.lastIndexOf('</svg>');
  if (end < start.index+start[0].length) return null;
  const prefix = `sheet-section-${index}-`;
  const content = section.svg.slice(start.index+start[0].length,end)
    .replace(/<[a-z][^<>]*>/gi,tag=>tag.replace(/\s(data-expression-(?:outline|hatch|source|wave))(?=[\s/>])/g,' $1="true"'))
    .replace(/\bid=(["'])([\w.:-]+)\1/g,(_,quote,id)=>`id="${prefix}${id}"`)
    .replace(/url\(#([\w.:-]+)\)/g,(_,id)=>`url(#${prefix}${id})`);
  return {bounds,content,width:values[2],height:values[3]};
}

function calibrationRuler(height) {
  const x=12,y=height-22;
  const line='stroke="#3b554c" stroke-width=".28"';
  return '<g data-sheet-print-area="ruler">'+svgLine([x,y],[x+50,y],line)+Array.from({length:6},(_,index)=>{
    const at=x+index*10;
    return svgLine([at,y],[at,y+2.3],line)+svgText([at,y+5.5],index===5?'50 mm':String(index*10),'fill="#324b42" font-size="2.35" text-anchor="middle"');
  }).join('')+'</g>';
}

function detailCard(data,detail,box,mainScale,unit,label) {
  const extent = detailExtent(data,detail);
  const scale = Math.min((box.width-5)/extent.width,(box.height-5)/extent.height,mainScale*detail.zoom);
  const start = [box.x+(box.width-extent.width*scale)/2,box.y+(box.height-extent.height*scale)/2];
  const map = ([x,y])=>[start[0]+(x-extent.x)*scale,start[1]+(y-extent.y)*scale];
  const lines = detailLinework(data.views[detail.view],extent,map);
  const edge = 'stroke="#be7952" stroke-width=".23" stroke-dasharray="2 1.3" fill="none"';
  const ink = 'fill="#61776d" font-size="2.5" text-anchor="middle"';
  const exactScale = scaleLabel(scale/unit);
  return {linework:`<g data-sheet-detail-card="${label}">${lines}</g>`,exactScale,scale,edge,ink};
}

function cutSourceSymbols(sections, layout) {
  const cutStyle='stroke="#3b5147" stroke-width=".36" fill="none"';
  const dashStyle=cutStyle+' stroke-dasharray="4 1 .7 1"';
  return sections.map(({entry}) => {
    const {source,label}=entry;
    if (!validSheetCutSource(entry)) return '';
    const points=source.points.map(point=>layout.point(source.view,point));
    const direction=source.direction;
    const along=[-direction[1],direction[0]];
    const distance=points.at(-1).reduce((sum,value,i)=>sum+(value-points[0][i])*along[i],0);
    const extension=(distance<0?-1:1)*2.8;
    points[0]=points[0].map((value,i)=>value-along[i]*extension);
    points[points.length-1]=points.at(-1).map((value,i)=>value+along[i]*extension);
    const pointList=points.map(point=>point.map(value=>Number(value.toFixed(4))).join(',')).join(' ');
    const ends=[points[0],points.at(-1)].map(point=>{
      const at=(forward,side=0)=>point.map((value,i)=>value+direction[i]*forward+along[i]*side);
      const tip=at(1.8), tail=at(-3.2);
      return svgLine(tail,tip,cutStyle)+`<polygon points="${[tip,at(-.2,-.65),at(-.2,.65)].map(p=>p.join(',')).join(' ')}" fill="#3b5147"/>`
        +svgText(at(-4.05),label[0],'fill="#273a32" text-anchor="middle" dominant-baseline="middle" font-size="2.75" font-weight="bold"');
    }).join('');
    return `<g data-sheet-cut-source="${label}" data-sheet-source-view="${source.view}" aria-label="${label} 剖切位置和观察方向"><polyline points="${pointList}" ${dashStyle}/>${ends}</g>`;
  }).join('');
}

function paperTextLines(value, limit) {
  const chars=[...value];
  const lines=[];
  for(let start=0;start<chars.length;start+=limit)lines.push(chars.slice(start,start+limit).join('').trim());
  return lines;
}

function drawingStamp(name,metadata,width,height,layoutNotes,frame,pencil) {
  const x=width-118, top=height-30, split=55.5;
  const field=(value,label,offset)=>{
    const content=`${label} ${value||'—'}`;
    const size=Math.min(2.65,49/Math.max(1,[...content].length));
    return svgText([x+offset+4,top+13.8],escape(content),`${pencil} font-size="${size}"`);
  };
  const block=`<rect x="${x}" y="${top}" width="111" height="23" data-sheet-print-area="title" ${frame}/>`
    +svgText([x+4,top+5.2],escape(name),`${pencil} font-size="${Math.min(3.25,103/Math.max(1,[...name].length))}"`)
    +svgLine([x,top+7.8],[x+111,top+7.8],frame)
    +svgLine([x,top+15.8],[x+111,top+15.8],frame)
    +svgLine([x+split,top+7.8],[x+split,top+15.8],frame)
    +field(metadata.drawingNumber,'图号',0)+field(metadata.material,'材料',split)
    +svgText([x+4,top+21.4],layoutNotes,`${pencil} font-size="2.9"`);
  if(!metadata.requirements)return `<g data-sheet-title-block="true">${block}</g>`;
  const notesWidth=x-32, notesTop=height-39;
  const lines=paperTextLines(metadata.requirements,Math.floor((notesWidth-8)/2.55));
  return '<g data-sheet-title-block="true">'+block+`<rect x="12" y="${notesTop}" width="${notesWidth}" height="14" data-sheet-print-area="requirements" ${frame}/>`
    +svgText([15,notesTop+3.25],'技术要求',`${pencil} font-size="2.4" font-weight="bold"`)
    +lines.map((line,index)=>svgText([15,notesTop+6.5+index*2.8],escape(line),`${pencil} font-size="2.35"`)).join('')+'</g>';
}

function assemblyTable(entries,box,continuation) {
  const border='stroke="#364f45" stroke-width=".26" fill="none"';
  const text='fill="#263c31" font-size="2.5"';
  const center=text+' text-anchor="middle"';
  const caption=`<rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" data-sheet-print-area="assembly" ${border}/>`
    +svgText([box.x+3,box.y+4],continuation?'装配明细（续）':'装配明细',text+' font-weight="bold"')
    +svgLine([box.x,box.y+5.7],[box.x+box.width,box.y+5.7],border);
  let top=box.y+5.7;
  const items=entries.map(({item,lines,quantity,height},index)=>{
    const y=top;
    top+=height;
    const content=svgText([box.x+5,y+3.35],String(item),center)
      +lines.map((line,index)=>svgText([box.x+12,y+3.35+index*2.75],escape(line),text)).join('')
      +svgText([box.x+box.width-8,y+3.35],String(quantity),center)
      +(index+1<entries.length?svgLine([box.x,top],[box.x+box.width,top],border):'');
    return index?`<g data-sheet-assembly-row="${item}">${content}</g>`:content;
  }).join('');
  const columns=[10,box.width-16].map(delta=>svgLine([box.x+delta,box.y+5.7],[box.x+delta,box.y+box.height],border)).join('');
  return `<g data-sheet-assembly-table="true" aria-label="装配明细表">${caption}${items}${columns}</g>`;
}

function assemblyBalloons(rows,data,layout) {
  const line='stroke="#465e52" stroke-width=".28" fill="none"';
  return Object.keys(viewNames).map(view=>{
    const extent=viewExtent(data,view);
    const start=layout.point(view,[extent.x,extent.y]);
    const entries=rows.filter(row=>row.anchor?.view===view).sort((a,b)=>a.anchor.point[0]-b.anchor.point[0]);
    const spread=Math.max(extent.width*layout.scale,entries.length*7);
    const centerX=start[0]+extent.width*layout.scale/2;
    return entries.map(({item,anchor},index)=>{
      const point=layout.point(view,anchor.point);
      const bubble=[Math.max(11,centerX+spread*((index+.5)/entries.length-.5)),start[1]-4.5];
      const circle=`<circle cx="${bubble[0]}" cy="${bubble[1]}" r="2.25" fill="white" stroke="#465e52" stroke-width=".3"/>`;
      return `<g data-sheet-balloon="${item}">${svgLine(point,bubble,line)}<circle cx="${point[0]}" cy="${point[1]}" r=".62" fill="#465e52"/>${circle}${svgText([bubble[0],bubble[1]+.86],String(item),'fill="#263c31" text-anchor="middle" font-size="2.65"')}</g>`;
    }).join('');
  }).join('');
}

export function sheetSVG(data, name, marks, section, paper, unit, scaleOption, options = {}) {
  const [width,height] = papers[paper];
  const requested = options.referenceScale??layouts[scaleOption]*unit;
  const sections = (Array.isArray(section) ? section : section ? [section] : []).slice(0,8)
    .map((entry,index)=>({entry,key:options.cutKeys?.[index],box:entry?.review?null:sectionViewBox(entry,index)})).filter(item=>item.box);
  const details = (Array.isArray(options.details)?options.details:[]).map((raw,index)=>({
    type:'detail',detail:normalizeDetail(raw),key:options.detailKeys?.[index],label:options.detailLabels?.[index]??`D${index+1}`,
  })).filter(({detail})=>detail).slice(0,4);
  const cards = [...sections.map(({entry,box,key})=>({type:isProfile(entry)?'profile':'section',entry,box,key})),...details];
  const assembly=(options.assembly ?? []).slice(0,assemblyPageSize);
  const usable = width - 30;
  const columns = cards.length>4 ? 2 : 1;
  const mainWidth = cards.length||assembly.length||options.pageCount>1 ? usable*(columns===1 ? .59 : .47) : usable;
  const x = 16;
  const y = 28;
  const panelHeight = height-70;
  const layout = viewLayout(data,{ x,y,width:mainWidth-10,height:panelHeight,gap:16 },requested);
  const bore=sheetBoreCenterlines(options.boreAxes,options.holes,layout);
  const cutSymbols = cutSourceSymbols(sections,layout);
  const sheetScale = scaleLabel(layout.scale/unit);
  const layoutNotes = `${paper}  ·  第一角投影  ·  ${sheetScale}  ·  尺寸单位 mm`;
  const frame = `stroke="#334c43" stroke-width=".45" fill="none"`;
  const pencil = 'fill="#334c43"';
  const stamp=drawingStamp(name,normalizeDrawingMetadata(options.metadata),width,height,layoutNotes,frame,pencil);
  const sideX = 12 + mainWidth;
  const sideWidth = width-18-sideX;
  const nameLimit=Math.max(8,Math.floor((sideWidth-30)/2.55));
  const entries=[{item:'序号',name:'零件名称',quantity:'数量'},...assembly].map(row=>{
    const lines=paperTextLines(row.name,nameLimit);
    return {...row,lines,height:4.8+2.75*Math.max(0,lines.length-1)};
  });
  const tableHeight=assembly.length?5.7+entries.reduce((sum,row)=>sum+row.height,0):0;
  const table=assembly.length?assemblyTable(entries,{x:sideX,y:25+panelHeight+3-tableHeight,width:sideWidth,height:tableHeight},options.assemblyContinuation):'';
  const balloons=assembly.length?assemblyBalloons(assembly,data,layout):'';
  const cardWidth = sideWidth/columns;
  const cardHeight = (panelHeight+3-tableHeight)/Math.max(1,Math.ceil(cards.length/columns));
  const sectionScales = [], profileScales = [];
  const printedCards=[];
  let detailSymbols = '', clampedDetails = 0;
  const extraPanels = cards.length ? svgLine([sideX-3,22],[sideX-3,height-38],'stroke="#bdcac4" stroke-width=".25"')+cards.map((card,index)=>{
    const box = {x:sideX+(index%columns)*cardWidth+1,y:25+Math.floor(index/columns)*cardHeight,width:cardWidth-2,height:cardHeight-3};
    const viewport = {x:box.x+1,y:box.y+6,width:box.width-2,height:box.height-10};
    const centerX = box.x+box.width/2;
    const captionStyle = `${pencil} font-size="3.05" text-anchor="middle"`;
    const noteStyle = 'fill="#61776d" font-size="2.4" text-anchor="middle"';
    const base = `<rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" data-sheet-print-area="${card.type}" ${card.key?`data-sheet-card="${escape(card.key)}"`:''} fill="none" stroke="#c6d3ca" stroke-width=".21"/>`;
    if (card.type==='section'||card.type==='profile') {
      const profile=card.type==='profile';
      const exact = Math.min(viewport.width/card.box.width,viewport.height/card.box.height)*card.entry.svgUnitsPerModelUnit/unit;
      const ratio = Number.isFinite(exact)&&exact>0 ? scaleLabel(exact) : '';
      (profile?profileScales:sectionScales).push(ratio);
      printedCards.push({key:card.key,scale:ratio});
      const fallback=profile?'移出断面':'剖视图';
      const span=profile?formatProfileSpan(card.entry,unit):'';
      const note=profile?[ratio?'比例 '+ratio:'',span?'外包约 '+span:''].filter(Boolean).join(' · ')
        : ratio?'剖视图比例 '+ratio:'剖视图独立适配幅面';
      return base+svgText([centerX,box.y+4],escape(card.entry.name || fallback),captionStyle)+
        `<svg x="${viewport.x}" y="${viewport.y}" width="${viewport.width}" height="${viewport.height}" viewBox="${card.box.bounds}" preserveAspectRatio="xMidYMid meet" data-sheet-section-graphic="true">${card.box.content}</svg>`+
        svgText([centerX,box.y+box.height-1.8],note,noteStyle);
    }
    const {detail,label} = card;
    const detailView = detailCard(data,detail,viewport,layout.scale,unit,label);
    const extent = detailExtent(data,detail);
    const start = layout.point(detail.view,[extent.x,extent.y]);
    detailSymbols += `<rect x="${start[0]}" y="${start[1]}" width="${extent.width*layout.scale}" height="${extent.height*layout.scale}" ${detailView.edge}/>`+
      svgText([start[0]+.8,start[1]-1],label,'fill="#97582d" font-size="2.55"');
    const clamped=detailView.scale+1e-6<layout.scale*detail.zoom;
    if(clamped)clampedDetails++;
    printedCards.push({key:card.key,scale:detailView.exactScale,clamped});
    return base+svgText([centerX,box.y+4],`${label} ${escape(detail.name)}`,captionStyle)+detailView.linework+
      svgText([centerX,box.y+box.height-1.8],`${viewNames[detail.view]} · 比例 ${detailView.exactScale}`,detailView.ink);
  }).join('') : '';
  const printedMarks=new Set(effectiveSheetMarks(marks));
  const cadDimensions=Object.fromEntries(marks.flatMap((mark,index)=>printedMarks.has(mark)&&
    ['distance','line','angle','radius','diameter'].includes(mark.kind)?[[index,{kind:mark.kind,rotation:mark.rotation,
      points:mark.points.map(point=>layout.point(mark.view,point)),
      center:mark.center?layout.point(mark.view,mark.center):null}]]:[]));
  const markDrawing=marks.map((mark,index)=>printedMarks.has(mark)
    ? `<g data-sheet-print-mark="${index}">${marksMarkup([mark],layout,unit,{font:3,offset:5,stroke:.25,printParts:true})}</g>`:''
  ).join('');
  const pageNumber=options.pageNumber && options.pageCount>1?`第 ${options.pageNumber} / ${options.pageCount} 页`:'';
  const pageStamp=pageNumber?svgText([width-126,height-11],pageNumber,`${pencil} font-size="3" text-anchor="end"`):'';
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}mm" height="${height}mm" ${font} role="img" aria-label="${paper} 工程图纸"><rect width="${width}" height="${height}" fill="white"/><rect x="7" y="7" width="${width-14}" height="${height-14}" data-sheet-print-frame="true" ${frame}/>${svgText([12,17],escape(name),`${pencil} font-size="${Math.min(5.2,(width-112)/Math.max(1,[...name].length))}" font-weight="bold" data-sheet-print-title="true"`)}${options.showGuides?projectionGuides(data,layout):''}<g font-size="2.8">${viewsMarkup(data,layout,{labelOffset:4.6,print:true})}</g>${bore.markup}${cutSymbols}${detailSymbols}<g font-size="3">${markDrawing}</g>${extraPanels}${table}${balloons}${stamp}${calibrationRuler(height)}${pageStamp}${svgText([12,height-11], '视界工坊 · 工程制图',`fill="#637b71" font-size="2.85"`)}</svg>`,
    layout,
    sheetScale, paperScale:layout.scale, sectionScale:sectionScales[0] || null, sectionScales, profileScales, clampedDetails,
    printedSections:sections.map(({entry})=>entry).filter(entry=>!isProfile(entry)),
    printedProfiles:sections.map(({entry})=>entry).filter(isProfile), printedAssemblyCount:assembly.length, printedCards,
    fits: layout.fits || !Number.isFinite(requested),
    missingBoreAxes:bore.unresolved,
    cadDimensions,cadUnit:unit,cadAnalytic:data.analytic===true,
  };
}

export function createWorkshopSheetBook(data,name,marks,items,paper,unit,scaleOption,options={}) {
  const checkedItems=items.map(item=>item.state==='ready'&&item.kind!=='detail'&&!sectionViewBox(item.entry,0)
    ?{...item,state:'unavailable',reason:'断面或剖视图缺少有效图形，请回工作台重新保存。'}
    :item);
  const assembly=options.assembly ?? [];
  const plan=planSheetPages(checkedItems,options.requests,paper==='A4'&&assembly.length>3?3:4);
  const pagePlans=plan.pages.map((page,index)=>({...page,assembly:index===0?assembly.slice(0,assemblyPageSize):[]}));
  for(let index=assemblyPageSize;index<assembly.length;index+=assemblyPageSize){
    const slot=assemblyContinuationSlot+index/assemblyPageSize;
    pagePlans.push({slot,number:pagePlans.length+1,items:[],assembly:assembly.slice(index,index+assemblyPageSize),assemblyContinuation:true});
  }
  const pages=[];
  for(const page of pagePlans) {
    const cuts=page.items.filter(item=>item.kind!=='detail');
    const crops=page.items.filter(item=>item.kind==='detail');
    const front=page.number===1;
    const worksheet=sheetSVG(data,name,front?marks:[],cuts.map(item=>item.entry),paper,unit,scaleOption,{
      pageNumber:page.number,pageCount:pagePlans.length,referenceScale:front?undefined:pages[0].worksheet.paperScale,
      showGuides:options.showGuides,boreAxes:options.boreAxes,holes:options.holes,assembly:page.assembly,
      assemblyContinuation:page.assemblyContinuation,metadata:options.metadata,
      details:crops.map(item=>item.entry),detailLabels:crops.map(item=>item.label),
      cutKeys:cuts.map(item=>item.key),detailKeys:crops.map(item=>item.key),
    });
    pages.push({...page,worksheet});
  }
  const printed=new Map(pages.flatMap(page=>page.worksheet.printedCards.map(item=>[item.key,item])));
  const ledger=plan.ledger.map(item=>{
    if(item.state!=='ready')return item;
    const onPaper=printed.get(item.key);
    return onPaper?{...item,state:'printed',...onPaper}
      :{...item,state:'overflow',page:null,reason:'图形未进入输出，请返回工作台复核或选择另一页。'};
  });
  return {pages,ledger,signature:pages.map(page=>sheetReviewKey(page.worksheet.svg)).join(':')};
}

export function draftSheetSVG(svg,paper) {
  const [width]=papers[paper];
  const stamp=svgText([width-14,17],'草稿 · 待复核','fill="#79501d" font-size="3.2" text-anchor="end" data-sheet-draft="true"');
  return svg.replace(/<\/svg>$/u,`${stamp}</svg>`);
}

export function mountWorkshopSheet(root, context) {
  const { getModel, getSection, reportCourse, toast } = context;
  const model = getModel();
  const data = getProjectionData(model);
  const saved=context.getState?.('sheet') || {};
  let paperKind = Object.hasOwn(papers,saved.paperKind) ? saved.paperKind : 'A4';
  const sharedUnits = context.getUnitScale?.() ?? saved.millimeters;
  let millimeters = Number.isFinite(sharedUnits) && sharedUnits>0 ? sharedUnits : 1;
  let requestedScale = Object.hasOwn(layouts,saved.requestedScale) ? saved.requestedScale : 'fit';
  let panel = saved.panel==='paper'?'paper':'measure';
  const marks = structuredClone(saved.marks ?? []);
  const detailIds=new Set();
  const details = (Array.isArray(saved.details)?saved.details:[]).map(normalizeDetail).filter(Boolean).slice(0,MAX_SHEET_DETAILS).map(detail=>{
    if(!detail.id||detailIds.has(detail.id))detail.id=crypto.randomUUID();
    detailIds.add(detail.id);
    return detail;
  });
  const pageRequests=sheetPageRequests(saved.pageRequests);
  const excludedDetails=new Set(Array.isArray(saved.excludedDetails)?saved.excludedDetails.filter(id=>detailIds.has(id)):[]);
  let paperSlot=Number.isInteger(saved.paperSlot)&&saved.paperSlot>=1?saved.paperSlot:1;
  let currentBook=null;
  let readiness=null;
  let exportFormat='pdf';
  let layoutCache=new Map();
  const sectionIds = value => Array.isArray(value) ? value.filter(id=>typeof id==='string'&&id.length<=128).slice(0,16) : [];
  const excludedSections = new Set(sectionIds(saved.excludedSections));
  let sectionOrder = sectionIds(saved.sectionOrder);
  let drag=null;
  let paperDrag=null;
  let paperLocated=null;
  let paperLayout=null;
  let detailDrag=null;
  let draft = null;
  let points = [];
  let reviewing = null;
  let editingDetail = null;
  let defaultCut = null;
  let cutLoading = false;
  let disposed = false;
  let pdfUrl = '';
  let pdfSource = '';
  let pdfIsDraft=false;
  let assemblyRows;
  let locatedMark = null;
  let checkSignature = typeof saved.checkSignature==='string' ? saved.checkSignature : '';
  const confirmed=new Set(Array.isArray(saved.checkConfirmed)?saved.checkConfirmed.filter(key=>sheetManualKeys.includes(key)):[]);
  const checkActions=new Map();
  const events = new AbortController();
  const initialTitle = typeof saved.title==='string' ? saved.title : model.name;
  const metadata=normalizeDrawingMetadata(saved.metadata);
  root.innerHTML = `
    <div class="wk-panel">
      <div class="wk-toolbar"><button data-sheet-tab="measure">测量与标注</button><button data-sheet-tab="paper">整张工程图</button><button type="button" data-sheet="open-check" aria-expanded="false">出图检查</button></div>
    </div>
    <div class="wk-sheet-layout" data-sheet-pane="measure" style="margin-top:.8rem">
      <section class="wk-panel wk-sheet-controls">
        <h2>测量与标注</h2>
        <label>测量视图<select data-sheet="view">${Object.entries(viewNames).map(([key,value])=>`<option value="${key}">${value}</option>`).join('')}</select></label>
        <label>测量项目<select data-sheet="mode">${Object.entries(modes).map(([key,value])=>`<option value="${key}">${value}</option>`).join('')}</select></label>
        <label data-sheet="datum-fields" hidden>基准字母<select data-sheet="datum-letter"><option>A</option><option>B</option><option>C</option></select></label>
        <div data-sheet="tolerance-fields" hidden>
          <label>公差项目<select data-sheet="tolerance-type">${Object.entries(toleranceTypes).map(([key,value])=>`<option value="${key}">${value}</option>`).join('')}</select></label>
          <label>公差值（mm）<input data-sheet="tolerance-value" type="number" min="0.001" max="100" value="0.10" step="any"></label>
          <label data-sheet="tolerance-reference-label" hidden>关联基准<select data-sheet="tolerance-reference"><option>A</option><option>B</option><option>C</option></select></label>
        </div>
        <label>1 模型单位等于多少毫米<input data-sheet="units" type="number" min=".001" max="10000" step="any" value="${millimeters}"></label>
        <p class="wk-note">测量采用所选视图的投影长度和角度。</p>
        <label>从列表选取<select data-sheet="pick" aria-label="从列表选择投影点或线"></select></label>
        <button data-sheet="keyboard">选取</button>
        <p data-sheet="status" class="wk-note" role="status"></p>
        <div class="wk-toolbar"><button class="primary" data-sheet="add">添加标注</button><button data-sheet="clear">重新选取</button></div>
        <button data-sheet="flip" hidden>把尺寸线放到另一侧</button>
      </section>
      <section class="wk-panel wk-sheet-preview">
        <h3>在图上选点或线</h3>
        <div data-sheet="drawing" class="wk-canvas wk-sheet-drawing"></div>
        <h3 style="margin-top:1rem">图上标注</h3>
        <p class="wk-note">拖动标注的尺寸线或文字可以调整位置。用键盘选中后按方向键也能微调。</p>
        <ul class="wk-sheet-marks" data-sheet="marks"></ul>
      </section>
    </div>
    <div class="wk-sheet-layout" data-sheet-pane="paper" hidden style="margin-top:.8rem">
      <section class="wk-panel wk-sheet-controls">
        <h2>整张工程图</h2>
        <label>图纸标题<input data-sheet="title" type="text" maxlength="24" value="${escape(initialTitle.slice(0,24))}"></label>
        <details class="wk-sheet-metadata" ${Object.values(metadata).some(Boolean)?'open':''}>
          <summary>标题栏和技术要求</summary>
          <label>图号<input data-sheet="drawingNumber" type="text" maxlength="${drawingMetadataLimits.drawingNumber}" value="${escape(metadata.drawingNumber)}"></label>
          <label>材料<input data-sheet="material" type="text" maxlength="${drawingMetadataLimits.material}" value="${escape(metadata.material)}"></label>
          <label>技术要求<textarea data-sheet="requirements" rows="3" maxlength="${drawingMetadataLimits.requirements}">${escape(metadata.requirements)}</textarea></label>
        </details>
        <label>纸张<select data-sheet="paper"><option>A4</option><option>A3</option></select></label>
        <label>三视图比例<select data-sheet="scale"><option value="fit">适合页面</option><option value="2">2∶1</option><option value="1">1∶1</option><option value=".5">1∶2</option><option value=".2">1∶5</option><option value=".1">1∶10</option></select></label>
        <label><span><input data-sheet="guides" type="checkbox" ${saved.showGuides?'checked':''}> 显示 OX 轴和投影辅助线</span></label>
        <label><span><input data-sheet="section" type="checkbox" ${saved.showSection===false?'':'checked'}> 加入剖视图</span></label>
        ${model.workshopAssembly?.components?.length?`<label><span><input data-sheet="assembly" type="checkbox" ${saved.showAssembly===false?'':'checked'}> 加入装配明细与零件标号</span></label>`:''}
        <div data-sheet="section-list" class="wk-sheet-section-list"></div>
        <label><span><input data-sheet="profiles" type="checkbox" ${saved.showProfiles===false?'':'checked'}> 加入断面与剖切表达</span></label>
        <div data-sheet="profile-list" class="wk-sheet-section-list"></div>
        <button data-sheet="choose-section">去设置剖切位置</button>
        <details class="wk-sheet-detail-editor" ${details.length?'open':''}>
          <summary>局部详图</summary>
          <label>从哪张图取局部<select data-sheet="detail-view">${Object.entries(viewNames).map(([key,label])=>`<option value="${key}">${label}</option>`).join('')}</select></label>
          <label>详图名称<input data-sheet="detail-title" type="text" maxlength="20" value="局部详图"></label>
          <div data-sheet="detail-drawing" class="wk-canvas" style="touch-action:none;cursor:crosshair" aria-label="拖动选择局部范围"></div>
          <div class="wk-sheet-detail-fields">${[['left','左边距',30],['top','上边距',30],['width','宽度',40],['height','高度',40]].map(([key,label,initial])=>
            `<label>${label}（%）<input data-sheet="detail-${key}" type="number" min="${key==='width'||key==='height'?3:0}" max="100" step="any" value="${initial}"></label>`).join('')}</div>
          <label>相对三视图的最大放大倍数<select data-sheet="detail-zoom"><option value="2">2 倍</option><option value="4" selected>4 倍</option><option value="8">8 倍</option></select></label>
          <p class="wk-note" data-sheet="detail-note">在小图上拖出选区，或输入大小与位置。</p>
          <div class="wk-toolbar"><button type="button" data-sheet="detail-add">加入局部详图</button><button type="button" data-sheet="detail-cancel" hidden>取消编辑</button></div>
          <ul class="wk-sheet-marks" data-sheet="detail-list"></ul>
        </details>
        <p class="wk-note" data-sheet="paper-note" aria-live="polite"></p>
        <p class="wk-sheet-readiness" data-sheet="export-status" role="status"></p>
        <div class="wk-toolbar"><button data-sheet="svg">导出 SVG</button><button type="button" data-sheet="dxf" title="图纸坐标为纸面毫米，多页在 CAD 模型空间横排">导出工程图 DXF</button><button class="primary" data-sheet="pdf">导出矢量 PDF</button></div>
        <a data-sheet="pdf-file" hidden>保存 PDF 文件</a>
      </section>
      <section class="wk-panel wk-sheet-preview">
        <h3>打印预览</h3>
        <div class="wk-toolbar sheet-view-focus" aria-label="放大图纸上的单幅视图">${Object.entries(viewNames).map(([id,label])=>`<button type="button" data-sheet-focus-view="${id}">放大${label}</button>`).join('')}</div>
        <dialog class="sheet-focused-dialog" data-sheet="focus-dialog"><section><h3 data-sheet="focus-title"></h3><button type="button" data-sheet="focus-close">返回整页</button></section><div data-sheet="focused-view"></div></dialog>
        <nav class="wk-sheet-page-nav" aria-label="图纸页码" data-sheet="page-nav" hidden>
          <button type="button" data-sheet-page-step="-1">上一页</button>
          <label>预览页码<select data-sheet="page-picker"></select></label>
          <button type="button" data-sheet-page-step="1">下一页</button>
        </nav>
        <div class="wk-sheet-paper-edit" data-sheet="paper-edit" hidden>
          <strong data-sheet="paper-edit-mark"></strong>
          <p class="wk-note">拖动图上的标注，或先选要移动的部分，再用箭头微调。</p>
          <div class="wk-toolbar">
            <button type="button" data-sheet-paper-part="label" aria-pressed="true">移动文字</button>
            <button type="button" data-sheet-paper-part="line" aria-pressed="false">移动尺寸线</button>
            ${[['ArrowLeft','←','左'],['ArrowUp','↑','上'],['ArrowDown','↓','下'],['ArrowRight','→','右']].map(([key,symbol,name])=>
              `<button type="button" data-sheet-nudge="${key}" aria-label="向${name}微调">${symbol}</button>`).join('')}
            <button type="button" data-sheet="paper-edit-close">收起定位</button>
          </div>
        </div>
        <div class="wk-sheet-paper" data-sheet="paper-preview"></div>
      </section>
      <section class="wk-panel wk-sheet-page-plan" aria-labelledby="wk-sheet-page-title">
        <h3 id="wk-sheet-page-title">出图内容与页码</h3>
        <p class="wk-note">三视图和尺寸标注在首页。续页保留三视图和当前页对应的剖切位置，方便定位。</p>
        <p class="wk-note" data-sheet="page-summary" aria-live="polite"></p>
        <ul data-sheet="page-plan"></ul>
        <ul data-sheet="assembly-plan" aria-label="装配明细页次" hidden></ul>
      </section>
      <details data-sheet="check" class="wk-panel wk-sheet-check">
        <summary><strong>出图检查</strong><span data-sheet="check-count" aria-live="polite"></span></summary>
        <div class="wk-sheet-check-body">
          <p class="wk-note">系统检查出图设置和纸面位置。按题意阅读图样后，勾选人工核对项。出图内容更新时，人工核对会重置。</p>
          <div class="wk-sheet-check-groups" data-sheet="check-groups"></div>
        </div>
      </details>
    </div>
    <dialog class="wk-sheet-export-review" data-sheet="export-review" aria-labelledby="wk-sheet-export-title">
      <h3 id="wk-sheet-export-title">导出前核对</h3>
      <p data-sheet="export-scope"></p>
      <div data-sheet="export-findings"></div>
      <div class="wk-toolbar">
        <button type="button" data-sheet="export-cancel" autofocus>取消</button>
        <button type="button" data-sheet="export-check">返回出图检查</button>
        <button type="button" class="primary" data-sheet="export-draft">导出标记为草稿的文件</button>
      </div>
    </dialog>`;
  const get = key => root.querySelector(`[data-sheet="${key}"]`);
  const listen = (key,type,fn) => get(key).addEventListener(type,fn,{signal:events.signal});
  get('paper').value = paperKind;
  get('scale').value = requestedScale;
  if (Object.hasOwn(viewNames,saved.view)) get('view').value=saved.view;
  if (Object.hasOwn(modes,saved.mode)) get('mode').value=saved.mode;
  const readMetadata=()=>normalizeDrawingMetadata(Object.fromEntries(Object.keys(drawingMetadataLimits).map(key=>[key,get(key).value])));

  function persist() {
    context.saveState?.('sheet',{panel,marks:structuredClone(marks),millimeters,paperKind,requestedScale,
      title:get('title').value,metadata:readMetadata(),showSection:get('section').checked,showProfiles:get('profiles').checked,showGuides:get('guides').checked,
      showAssembly:get('assembly')?.checked,excludedSections:[...excludedSections],sectionOrder,details:structuredClone(details),view:view(),mode:mode(),
      paperSlot,pageRequests:Object.fromEntries(pageRequests),excludedDetails:[...excludedDetails],
      checkSignature,checkConfirmed:[...confirmed]});
  }

  const mode = () => get('mode').value;
  const view = () => get('view').value;
  const directLine = () => ['line','radius','diameter','hole','datum','tolerance'].includes(mode());
  const currentLines = () => data.views[view()];
  const displayPoint = p => p.map(value => Number(value.toFixed(3))).join('，');
  const formatSize = (axes, factor) => `${axes.map(axis => Number((data.d[axis]*factor).toFixed(3))).join(' × ')} mm`;
  const measurementLabel = (mark, factor = millimeters) => markText(mark,factor)+(['angle','hole','datum'].includes(mark.kind)?'':' mm');
  const hasDatum = datum => marks.some(mark=>mark.kind==='datum'&&mark.datum===datum&&!mark.review);
  const reviewReason = mark => mark.review || (mark.reference&&!hasDatum(mark.reference)?`请先添加有效的基准 ${mark.reference}。`:'');

  function summarizeMarks(entries, factor) {
    const labels = [...new Set(entries.map(mark => measurementLabel(mark,factor)))];
    return labels.length ? labels.slice(0,6).join('、')+(labels.length>6?' 等':'') : '0 条';
  }

  function courseDimensionRows() {
    const printed = effectiveSheetMarks(marks);
    return [
      ['模型长 × 宽 × 高', formatSize(['l','w','h'],millimeters)],
      ['有效尺寸标注', summarizeMarks(printed,millimeters)],
    ];
  }

  function fillPickList() {
    const eligible = new Map();
    for (const line of currentLines()) for (const point of [line.a,line.b]) {
      const key = point.map(value=>Number(value.toFixed(3))).join(',');
      eligible.set(key,point);
    }
    const opts = directLine()
      ? currentLines().slice(0,1500).map((line,i) => [String(i), `${displayPoint(line.a)} 到 ${displayPoint(line.b)}`])
      : [...eligible].slice(0,1500).map(([key,p])=>[key,displayPoint(p)]);
    get('pick').replaceChildren(...opts.map(([value,label]) => new Option(label,value)));
    get('keyboard').disabled = opts.length === 0;
  }

  function draw(message) {
    get('datum-fields').hidden = mode()!=='datum';
    get('tolerance-fields').hidden = mode()!=='tolerance';
    get('tolerance-reference-label').hidden = get('tolerance-type').value==='flatness';
    const layout = drawingLayout(data);
    const markers = points.map(point => {
      const [x,y] = layout.point(view(),point);
      return `<circle cx="${x}" cy="${y}" r="6" fill="#bc6d45" stroke="white" stroke-width="2" pointer-events="none"/>`;
    }).join('');
    const focused=marks[locatedMark];
    const location=focused&&(focused.center??focused.points[focused.kind==='angle'?1:0]);
    const [cx,cy]=location?layout.point(focused.view,location):[];
    const target=location?`<circle cx="${cx}" cy="${cy}" r="12" fill="#ffe399" fill-opacity=".4" stroke="#a8651b" stroke-width="2.5" stroke-dasharray="4 2" pointer-events="none"/>`:'';
    const style = {font:13,offset:26,stroke:1.3};
    const previewMarks=marks.map(mark=>({...mark,review:reviewReason(mark)}));
    get('drawing').innerHTML = `<svg viewBox="0 0 640 400" ${font} role="group" aria-label="点选测量的第一角三视图"><g font-size="13">${viewsMarkup(data,layout,{active:view(),editMode:directLine()?'line':'point',labelOffset:18})}</g>${target}<g font-size="13" pointer-events="none">${draft ? marksMarkup([draft],layout,millimeters,style) : ''}${markers}</g><g font-size="13" pointer-events="none">${marksMarkup(previewMarks,layout,millimeters,{...style,draggable:true})}</g></svg>`;
    const guidance = mode()==='angle'?'依次选择端点、角的顶点和另一端点。'
      : mode()==='distance'?'选择要测量的两个端点。'
      : mode().endsWith('Points')?'选择同一个圆上的三个点。'
      : mode()==='line'?'点选一条图线。'
      : mode()==='hole'?'从能直视圆口的视图选取工作台加工的孔。'
      : mode()==='datum'?'选取基准表面对应的一条投影实线。'
      : mode()==='tolerance'?'选取受公差约束的表面在图中的一条实线。'
      :'点选圆或圆弧。如果弧线太短，可以切换到三点测量。';
    get('status').textContent = message || (draft ? `标注预览 ${measurementLabel(draft)}。` : (reviewing!==null?'正在重新测量待复核尺寸。':'')+guidance);
    get('add').disabled = !draft || (reviewing===null && marks.length >= 40);
    get('add').textContent = reviewing===null?'添加标注':'替换复核标注';
    get('flip').hidden = !(draft && ['distance','line'].includes(draft.kind));
    get('marks').innerHTML = marks.length ? marks.map((mark,index) => {
      const reason=reviewReason(mark);
      return `<li data-sheet-mark-row="${index}" ${locatedMark===index?'data-sheet-located tabindex="-1"':''}><div><span>${viewNames[mark.view]} · ${measurementLabel(mark)}</span>${mark.featureId?'<small>跟随加工特征</small>':''}${reason?`<strong class="wk-sheet-review">待复核</strong><small class="wk-sheet-review-note">${escape(reason)}</small>`:''}</div><div class="wk-toolbar">${reason?`<button type="button" data-review-mark="${index}">重新选取</button>${mark.featureId||mark.reference?'':`<button type="button" data-keep-mark="${index}">确认保留</button>`}`:''}<button type="button" data-remove-mark="${index}" aria-label="删除第 ${index+1} 条标注">删除</button></div></li>`;
    }).join('') : '<li>选好点或线后，把测量结果加到图上。</li>';
    if (reportCourse && panel==='measure') {
      reportCourse([
        ['测量视图', viewNames[view()]],
        [modes[mode()], draft ? measurementLabel(draft) : '等待选取图线或点'],
        ...courseDimensionRows(),
      ]);
    }
  }

  function takeLine(index) {
    const line = currentLines()[index];
    if (!line) return;
    points = [];
    draft = null;
    if (mode() === 'line') draft = {kind:'line',view:view(),points:[line.a,line.b],value:pointDistance(line.a,line.b)};
    else if (mode()==='datum'||mode()==='tolerance') {
      if (!line.visible) { draw('请选择可见实线来定位标注。'); return; }
      const point=line.a.map((value,i)=>(value+line.b[i])/2);
      if (mode()==='datum') {
        const datum=get('datum-letter').value;
        if (marks.some((mark,i)=>i!==reviewing&&mark.datum===datum)) { draw(`基准 ${datum} 已经存在，请选另一字母或替换原标注。`); return; }
        draft={kind:'datum',view:view(),points:[point],value:0,datum};
      } else {
        const toleranceType=get('tolerance-type').value;
        const value=Number(get('tolerance-value').value);
        const reference=toleranceType==='flatness'?undefined:get('tolerance-reference').value;
        if (!get('tolerance-value').value||!get('tolerance-value').checkValidity()) { draw('请填写 0.001 至 100 mm 的公差值。'); return; }
        if (reference&&!hasDatum(reference)) { draw(`请先在图上标出基准 ${reference}。`); return; }
        draft={kind:'tolerance',view:view(),points:[point],value,toleranceType,reference};
      }
    }
    else {
      const arc = matchingArc(currentLines(),line);
      if (!arc) { draw('这里未识别到连续圆弧，请选择圆弧上的线或用三点测量。'); return; }
      const mark = {kind:mode(),view:view(),points:[line.a],center:arc.center,value:arc.radius*(mode()==='radius'?1:2)};
      const bound = bindWorkshopHole(model,mark);
      if (mode()==='hole'&&!bound) { draw('这里没有可关联的完整加工孔。可以切换到孔径测量。'); return; }
      draft = bound ?? mark;
    }
    draw();
  }

  function takePoint(value) {
    const point = value.split(',').map(Number);
    if (point.length!==2 || !point.every(Number.isFinite)) return;
    if (draft) { points = []; draft = null; }
    if (points.some(p=>pointDistance(p,point)<.0001)) { draw('请选择另一个点。'); return; }
    points.push(point);
    if (mode()==='distance' && points.length===2) draft = {kind:'distance',view:view(),points:[...points],value:pointDistance(...points)};
    else if (points.length===3) {
      if (mode()==='angle') {
        const value = pointAngle(...points);
        if (value!==null) draft = {kind:'angle',view:view(),points:[...points],value};
      } else {
        const circle = circleThrough(...points);
        if (!circle) { points=[]; draw('三个点在同一直线上，请重新选择圆上的三点。'); return; }
        const kind = mode().startsWith('radius') ? 'radius' : 'diameter';
        const mark = {kind,view:view(),points:[...points],center:circle.center,value:circle.radius*(kind==='diameter'?2:1)};
        draft = bindWorkshopHole(model,mark) ?? mark;
      }
    }
    draw();
  }

  function clear() {
    points = [];
    draft = null;
    fillPickList();
    draw();
  }

  const cropInputs = ['left','top','width','height'];
  function readDetail() {
    return normalizeDetail({id:editingDetail===null?'draft':details[editingDetail]?.id,
      name:get('detail-title').value,view:get('detail-view').value,zoom:Number(get('detail-zoom').value),
      crop:cropInputs.map(name=>Number(get(`detail-${name}`).value)/100)});
  }

  function detailMap() {
    const key = get('detail-view').value;
    const extent = viewExtent(data,key);
    const scale = Math.min(228/extent.width,134/extent.height);
    const size = [extent.width*scale,extent.height*scale];
    return {key,extent,size,left:(250-size[0])/2,top:(156-size[1])/2,scale};
  }

  function drawDetailPicker() {
    const {key,extent,size,left,top,scale} = detailMap();
    const detail = readDetail();
    const side = 'stroke="#a35931" stroke-width="1.6" stroke-dasharray="5 3"';
    const region = detail ? `<rect x="${left+size[0]*detail.crop[0]}" y="${top+size[1]*detail.crop[1]}" width="${size[0]*detail.crop[2]}" height="${size[1]*detail.crop[3]}" fill="#f4d5ba" fill-opacity=".55" ${side}/>` : '';
    const map = ([x,y])=>[left+(x-extent.x)*scale,top+(y-extent.y)*scale];
    get('detail-drawing').innerHTML = `<svg viewBox="0 0 250 156" aria-label="从${viewNames[key]}框选局部"><rect x="${left}" y="${top}" width="${size[0]}" height="${size[1]}" fill="#fff" stroke="#b1c0b7"/>${region}${detailLinework(data.views[key],extent,map,false)}</svg>`;
    get('detail-add').disabled = !detail || (editingDetail===null && details.length>=MAX_SHEET_DETAILS);
    get('detail-note').textContent = !detail
      ? '选区需要完全位于视图内，宽度和高度至少为 3%。'
      : details.length>=MAX_SHEET_DETAILS && editingDetail===null ? '此工程已保存八张局部详图。可以编辑或移除。' : '在小图上拖出选区，或输入大小与位置。';
  }

  function drawDetailList() {
    get('detail-list').innerHTML = details.map((detail,index)=>`<li><label><input type="checkbox" data-sheet-include-detail="${index}" ${excludedDetails.has(detail.id)?'':'checked'}> D${index+1} ${escape(detail.name)}<small class="wk-sheet-review-note">${viewNames[detail.view]}</small></label><div class="wk-toolbar"><button type="button" data-edit-detail="${index}">编辑</button><button type="button" data-remove-detail="${index}">移除</button></div></li>`).join('');
    get('detail-add').textContent = editingDetail===null?'加入局部详图':'保存详图修改';
    get('detail-cancel').hidden = editingDetail===null;
  }

  function showDetail(index) {
    editingDetail = index;
    const detail = index===null ? null : details[index];
    if (detail) {
      get('detail-view').value=detail.view;
      get('detail-title').value=detail.name;
      get('detail-zoom').value=String(detail.zoom);
      detail.crop.forEach((value,i)=>{get(`detail-${cropInputs[i]}`).value=String(Number((value*100).toFixed(3)));});
    }
    drawDetailPicker();
    drawDetailList();
  }

  const detailDrawing = get('detail-drawing');
  function detailPoint(event) {
    const matrix = detailDrawing.querySelector('svg')?.getScreenCTM();
    if (!matrix) return null;
    const point = new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
    const {left,top,size} = detailMap();
    const xn = (point.x-left)/size[0], yn = (point.y-top)/size[1];
    return [xn,yn].map(value=>Math.min(1,Math.max(0,value)));
  }

  const writeCrop = crop => crop.forEach((value,i)=>{get(`detail-${cropInputs[i]}`).value=String(Number((value*100).toFixed(3)));});
  listen('detail-drawing','pointerdown',event=>{
    if (event.button!==0) return;
    const first = detailPoint(event);
    if (!first) return;
    detailDrag = {first,pointer:event.pointerId};
    detailDrawing.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  listen('detail-drawing','pointermove',event=>{
    if (!detailDrag || event.pointerId!==detailDrag.pointer) return;
    const end = detailPoint(event);
    if (!end) return;
    const first = detailDrag.first;
    const crop = [Math.min(first[0],end[0]),Math.min(first[1],end[1]),Math.abs(first[0]-end[0]),Math.abs(first[1]-end[1])];
    if (crop[2]<.03 || crop[3]<.03) return;
    writeCrop(crop);
    drawDetailPicker();
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) listen('detail-drawing',type,()=>{detailDrag=null;});

  function savedSections() {
    const sections = context.getSections?.();
    if (Array.isArray(sections)&&sections.length) return sections.filter(Boolean);
    const legacy = getSection?.();
    return legacy?[legacy]:[];
  }

  const sectionId = (entry,index) => String(entry.id ?? `section-${index+1}`);
  const savedProfiles=()=>context.getContourProfiles?.()??[];
  function orderedCuts(entries) {
    const rank = new Map(sectionOrder.map((id,index)=>[id,index]));
    return entries.map((entry,index)=>({entry,id:sectionId(entry,index)}))
      .sort((a,b)=>(rank.get(a.id)??Infinity)-(rank.get(b.id)??Infinity));
  }
  const orderedSections=()=>orderedCuts(savedSections());
  const orderedProfiles=()=>orderedCuts(savedProfiles());

  function drawCutList(list,stored,profile) {
    list.hidden = !get(profile?'profiles':'section').checked || (!profile&&!stored.length);
    if (profile&&!stored.length) {
      list.innerHTML='<p class="wk-note">可在「截交线」中选定切面并保存移出断面。</p>';
      return;
    }
    list.innerHTML = stored.map(({entry,id},index)=>{
      const disabled = Boolean(entry.review || !entry.svg);
      const name = escape(entry.name || `${profile?'移出断面':'剖视图'} ${index+1}`);
      const move = stored.length>1 ? `<span class="wk-sheet-section-actions"><button type="button" data-move-section="${index}" data-offset="-1" aria-label="上移 ${name}" ${index===0?'disabled':''}>上移</button><button type="button" data-move-section="${index}" data-offset="1" aria-label="下移 ${name}" ${index===stored.length-1?'disabled':''}>下移</button></span>` : '';
      const expression=entry.spec?.controls?.['expression-kind'];
      const edit=profile?`<button type="button" data-open-sheet-profile="${escape(id)}">${expression?'回剖切表达编辑':'回截交线编辑'}</button>`:'';
      const span=formatProfileSpan(entry,millimeters);
      const details=profile&&!disabled?`<small>${span?`实形外包约 ${escape(span)}。`:''}${entry.source?'纸面标有截切位置。':'使用辅助观察方向。'}</small>`:'';
      return `<div><div class="wk-sheet-section-row"><label><input type="checkbox" data-sheet-select-section="${escape(id)}" ${disabled?'disabled':excludedSections.has(id)?'':'checked'}> ${name}</label>${move}${edit}</div>${disabled?`<small class="wk-sheet-review-note">${escape(entry.review || '请重新设置剖切位置。')}</small>`:details}</div>`;
    }).join('');
  }

  function drawSections() {
    drawCutList(get('section-list'),orderedSections(),false);
    drawCutList(get('profile-list'),orderedProfiles(),true);
  }

  const selectedCuts=entries=>entries.filter(({entry,id})=>entry.svg&&!entry.review&&!excludedSections.has(id)).map(({entry})=>entry);
  function makeBook() {
    const makeCut=(kind,enabled)=>({entry,id})=>{
      const state=!enabled?'disabled':excludedSections.has(id)?'excluded':
        entry?.review||!entry?.svg?'review':'ready';
      return {key:`${kind}:${id}`,kind,id,entry,state,label:entry?.label,
        name:entry?.name|| (kind==='profile'?'移出断面':'剖视图'),
        reason:entry?.review||'在工作台重新确认剖切位置并保存。'};
    };
    let cuts=orderedSections();
    const sectionsOn=get('section').checked;
    if(!cuts.length&&(sectionsOn||defaultCut))cuts=[{entry:defaultCut,id:'default'}];
    const sections=cuts.map(makeCut('section',sectionsOn));
    if(cutLoading&&sections[0]?.id==='default')sections[0].state='pending';
    const profiles=orderedProfiles().map(makeCut('profile',get('profiles').checked));
    const crops=details.map((detail,index)=>{
      const label=`D${index+1}`;
      return {key:`detail:${detail.id}`,kind:'detail',id:detail.id,
        entry:detail,state:excludedDetails.has(detail.id)?'excluded':'ready',label,name:`${label} ${detail.name}`};
    });
    const items=[...profiles,...sections,...crops];
    const availableKeys=new Set(items.map(({key})=>key));
    for(const key of pageRequests.keys())if(!availableKeys.has(key))pageRequests.delete(key);
    const assembly=get('assembly')?.checked?(assemblyRows??=assemblySheetData(model)):null;
    return createWorkshopSheetBook(data,get('title').value.trim()||model.name,marks,items,paperKind,millimeters,requestedScale,
      {requests:pageRequests,showGuides:get('guides').checked,boreAxes:model.workshopAxes,holes:model.workshopHoles,assembly,metadata:readMetadata()});
  }

  const cardNames={profile:'移出断面',section:'剖视图',detail:'局部详图'};
  const pageStates={disabled:'此类图已关闭',excluded:'未勾选',pending:'正在生成',review:'待复核',
    unavailable:'图形不可用',overflow:'暂未出图'};
  function drawPagePlan(book,page) {
    const nav=get('page-nav'), picker=get('page-picker');
    nav.hidden=book.pages.length<2;
    picker.replaceChildren(...book.pages.map(item=>new Option(`第 ${item.number} 页 / 共 ${book.pages.length} 页${item.assemblyContinuation?' · 装配明细':''}`,String(item.slot))));
    picker.value=String(page.slot);
    for(const button of nav.querySelectorAll('[data-sheet-page-step]')){
      const wanted=page.number+Number(button.dataset.sheetPageStep);
      button.disabled=wanted<1||wanted>book.pages.length;
    }
    const count=book.ledger.filter(item=>item.state==='printed').length;
    const wanted=book.ledger.filter(item=>!['disabled','excluded'].includes(item.state)).length;
    const pending=wanted-count;
    const assemblyPages=book.pages.filter(entry=>entry.assembly.length);
    const assemblyTotal=assemblyPages.reduce((sum,entry)=>sum+entry.assembly.length,0);
    const summary=[wanted?`附图 ${count} / ${wanted} 张`:'三视图与标注',`共 ${book.pages.length} 页`];
    if(pending)summary.push(`${pending} 张附图待处理`);
    if(assemblyTotal)summary.push(`${assemblyTotal} 项装配明细`);
    get('page-summary').textContent=summary.join(' · ');
    const assignablePages=book.pages.filter(entry=>!entry.assemblyContinuation);
    const lastAssignable=assignablePages.at(-1);
    const lastSlot=lastAssignable.slot;
    get('page-plan').innerHTML=book.ledger.map((item,index)=>{
      const state=item.state==='printed'?`第 ${item.page} 页`:pageStates[item.state];
      const assignments=item.state==='printed'?`<label class="wk-sheet-page-assignment">
        <span>安排页次</span><select data-sheet-assign-page="${index}" aria-label="安排 ${escape(item.name)} 的页次">
        <option value="">自动排版</option>
        ${assignablePages.map(entry=>`<option value="${entry.slot}" ${item.requested===entry.slot?'selected':''}>第 ${entry.number} 页</option>`).join('')}
        ${lastSlot<24&&(item.page===1||lastAssignable.items.length>1||page.slot!==lastSlot)?
          `<option value="${lastSlot+1}">另起一页</option>`:''}
        </select></label>
        <button type="button" data-sheet-show-card="${index}">去预览定位</button>`:'';
      const reason=item.deferred
        ?'指定页已满，已顺延到有空位的纸面。'
        :item.state==='printed'?(item.scale?`实际比例 ${item.scale}${item.clamped?' · 放大倍数受图幅限制':''}`: ''):['review','unavailable','overflow'].includes(item.state)?item.reason:'';
      return `<li data-sheet-page-row="${index}" data-page-state="${item.state}">
        <div><strong>${escape(item.name)}</strong><span>${cardNames[item.kind]} · ${state}</span>
          ${reason?`<small>${escape(reason)}</small>`:''}</div>
        <div class="wk-sheet-page-actions">${assignments}</div></li>`;
    }).join('');
    const assemblyPlan=get('assembly-plan');
    assemblyPlan.hidden=assemblyPages.length===0;
    assemblyPlan.innerHTML=assemblyPages.map(entry=>`<li><div><strong>第 ${entry.number} 页 · 装配明细</strong><span>零件 ${entry.assembly.map(row=>row.item).join('、')}</span></div><button type="button" data-sheet-assembly-slot="${entry.slot}">看明细</button></li>`).join('');
  }

  function selectPaperSlot(slot) {
    if(!currentBook?.pages.some(page=>page.slot===slot))return;
    if(paperSlot!==slot)paperLocated=null;
    paperSlot=slot;
    drawPaper();
    persist();
  }

  const checkFieldLabels={title:'去填图名',section:'看剖视设置','section-list':'看已保存剖视',profiles:'看断面设置','profile-list':'看已保存的断面','page-plan':'去出图页码清单','assembly-plan':'看装配明细页码',
    assembly:'看装配设置',scale:'看比例设置',units:'核对单位',guides:'看辅助线设置'};
  const checkActionLabels={cut:'去设置剖切',paper:'看打印预览',measure:'去测量与标注',mesh:'定位网格问题'};
  const checkTones={checked:'已核验',notice:'设置提醒',issue:'需处理'};

  function drawChecks(worksheet,book) {
    const ordered=orderedSections();
    const profiles=orderedProfiles();
    const assemblyCount=new Set((model.workshopAssembly?.components??[]).map(part=>part.item)).size;
    const layoutFindings=book.pages.flatMap(page=>{
      const digest=sheetReviewKey(page.worksheet.svg);
      if(!layoutCache.has(digest)){
        const mounted=page.slot===paperSlot;
        const surface=mounted?get('paper-preview'):document.createElement('div');
        if(!mounted){
          surface.className='wk-sheet-layout-check-surface';
          surface.innerHTML=page.worksheet.svg;
          surface.setAttribute('aria-hidden','true');
          root.append(surface);
        }
        try{layoutCache.set(digest,readSheetLayout(surface.querySelector('svg'))??[]);}
        finally{if(!mounted)surface.remove();}
      }
      return layoutCache.get(digest).map(row=>({...row,page:page.number,slot:page.slot}));
    });
    const groups=sheetCheckGroups({worksheet, marks, data, title:get('title').value, unit:millimeters,
      calibratedUnit:model.mmPerUnit, meshDiagnostics:model.meshDiagnostics, storedCuts:ordered.map(({entry})=>entry), sectionsOn:get('section').checked,
      excludedCuts:ordered.filter(({entry,id})=>!entry.review&&entry.svg&&excludedSections.has(id)).length,
      desiredCuts:get('section').checked?selectedCuts(ordered).length:0,
      storedProfiles:profiles.map(({entry})=>entry), profilesOn:get('profiles').checked,
      excludedProfiles:profiles.filter(({entry,id})=>!entry.review&&entry.svg&&excludedSections.has(id)).length,
      cutLoading, guides:get('guides').checked, holes:model.workshopHoles??[], assemblyOn:get('assembly')?.checked, assemblyCount, layoutFindings,pageLedger:book.ledger,pageCount:book.pages.length});
    if(!cutLoading) {
      const current=book.signature;
      if(checkSignature!==current) confirmed.clear();
      checkSignature=current;
    }
    const rows=groups.flatMap(group=>group.rows);
    const issues=rows.filter(row=>row.tone==='issue').length;
    const manual=rows.filter(row=>row.tone==='manual');
    const completed=manual.filter(row=>confirmed.has(row.key)).length;
    get('check-count').textContent=`${issues} 项需处理 · 人工核对 ${completed} / ${manual.length}`;
    const printedMarks=new Set(effectiveSheetMarks(marks));
    const omissions=[...book.ledger.filter(item=>item.state!=='printed').map(item=>({
      label:item.name,detail:`${pageStates[item.state]}${['review','unavailable','overflow'].includes(item.state)?`。${item.reason}`:''}`,
    })),...marks.flatMap((mark,index)=>printedMarks.has(mark)?[]:[{
      label:`${viewNames[mark.view]}第 ${index+1} 条标注`,detail:reviewReason(mark),
    }])];
    if(assemblyCount&&!get('assembly')?.checked)omissions.push({label:`${assemblyCount} 项装配明细及零件编号`,detail:'已关闭装配明细。'});
    readiness=sheetExportReadiness(rows,confirmed,omissions);
    if(pdfUrl&&pdfIsDraft===readiness.ready)discardPDF();
    const status=get('export-status');
    status.dataset.ready=String(readiness.ready&&!cutLoading);
    status.textContent=cutLoading?'正在生成剖视，完成后可检查并导出。':readiness.ready
      ?`本图已完成出图核对${omissions.length?` · ${omissions.length} 项已排除`:''}。`
      :`${readiness.issues.length} 项需处理 · ${readiness.manual.length} 项待人工核对。可先查看并导出草稿。`;
    checkActions.clear();
    get('check-groups').innerHTML=groups.map(({key,label,rows})=>`<section aria-label="${label}检查"${key==='layout'?' class="wk-sheet-check-layout"':''}>
      <h3>${label}</h3>${key==='layout'?'<p class="wk-note">按当前纸张和比例检查。过近的文字与线条可在打印预览中定位。</p>':''}<ul>${rows.map(row=>{
        const {tone, label, detail, action}=row;
        const index=checkActions.size;
        if(action) checkActions.set(index,action);
        const actionLabel=action && (checkActionLabels[action.kind]??(action.kind==='field'?checkFieldLabels[action.key]:
          action.kind==='view'?`看${viewNames[action.view]}`:action.kind==='source'?`定位 ${action.label} 来源`:
            action.kind==='layout'?(Number.isInteger(action.index)?'定位并调整':'定位纸面位置'):`定位第 ${action.index+1} 条标注`));
        return `<li data-check-tone="${tone}">
          <div>${tone==='manual'
            ?`<label class="wk-sheet-check-manual"><input type="checkbox" data-sheet-check-key="${row.key}" ${confirmed.has(row.key)?'checked':''} ${cutLoading?'disabled':''}> <strong>${escape(label)}</strong></label>`
            :`<span class="wk-sheet-check-status">${checkTones[tone]}</span><strong>${escape(label)}</strong>`}
          </div>
          <p>${escape(detail)}</p>
          ${action?`<button type="button" data-sheet-check-action="${index}">${escape(actionLabel)}</button>`:''}
        </li>`;
      }).join('')}</ul></section>`).join('');
  }

  function wholeBookSheet(book){
    const first=book.pages[0].worksheet;
    const all=book.pages.map(page=>page.worksheet);
    return {...first,printedSections:all.flatMap(page=>page.printedSections),printedProfiles:all.flatMap(page=>page.printedProfiles),
      sectionScales:all.flatMap(page=>page.sectionScales),clampedDetails:all.reduce((n,page)=>n+page.clampedDetails,0),
      printedAssemblyCount:all.reduce((sum,page)=>sum+page.printedAssemblyCount,0)};
  }
  function drawPaper(previewOnly=false) {
    if(disposed||panel!=='paper')return;
    const book=makeBook();
    if(!previewOnly&&pdfSource&&pdfSource!==book.signature)discardPDF();
    currentBook=book;
    const page=book.pages.find(item=>item.slot===paperSlot)??book.pages[0];
    if(paperSlot!==page.slot)paperLocated=null;
    paperSlot=page.slot;
    paperLayout=page.worksheet.layout;
    get('paper-preview').innerHTML=page.worksheet.svg;
    drawPaperLocation();
    if(previewOnly)return;
    if(layoutCache.size>24)layoutCache=new Map();
    drawPagePlan(book,page);
    const worksheet=wholeBookSheet(book);
    const note=(!worksheet.fits?`所选比例超出纸面，实际采用 ${worksheet.sheetScale}。`:`三视图比例 ${worksheet.sheetScale}。`)
      +(book.pages.length>1?` 当前预览第 ${page.number} / ${book.pages.length} 页。`:'');
    const count = worksheet.sectionScales.length;
    const profiles=worksheet.printedProfiles.length;
    const cutNote = (count ? ` 已排入 ${count} 张剖视图。` : '')+
      (profiles ? ` 已排入 ${profiles} 张移出断面。` : '');
    const pendingCuts = get('section').checked ? savedSections().filter(entry=>entry.review || !entry.svg).length : 0;
    const pendingMarks = marks.length-effectiveSheetMarks(marks).length;
    const reviewNote = (pendingCuts ? ` ${pendingCuts} 张剖视图需重新设置。` : '')+(pendingMarks ? ` ${pendingMarks} 条待复核标注暂不进入图纸。` : '');
    const detailNote = worksheet.clampedDetails ? ` ${worksheet.clampedDetails} 张详图的放大倍数受纸面限制，实际比例见图。` : '';
    get('paper-note').textContent = note+cutNote+reviewNote+detailNote+(cutLoading?' 正在生成剖视图。':' 打印时选择实际大小，校准尺应为 50 mm。');
    get('svg').disabled = get('pdf').disabled = get('dxf').disabled = cutLoading;
    drawChecks(worksheet,book);
    if (reportCourse) {
      const rows = [
        ['图幅与实际比例', `${paperKind} · ${worksheet.sheetScale}`],
        ['纸上主视宽 × 高', formatSize(['l','h'],worksheet.paperScale)],
        ...courseDimensionRows(),
        ['标注所示的纸上长度', summarizeMarks(effectiveSheetMarks(marks).filter(mark=>!['angle','datum','hole','tolerance'].includes(mark.kind)),worksheet.paperScale)],
        ['图纸中的剖视图', cutLoading ? '正在生成' : `${count} 张`],
      ];
      if (pendingMarks) rows.push(['待复核尺寸', `${pendingMarks} 条`]);
      if (profiles) rows.push(['移出断面',`${profiles} 张`]);
      reportCourse(rows);
    }
  }

  function discardPDF() {
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    pdfUrl = pdfSource = '';
    get('pdf-file').hidden = true;
    get('pdf-file').removeAttribute('href');
  }

  function exportSheet(format,draft) {
    if(cutLoading||!currentBook)return;
    const book=currentBook;
    const nameSuffix=draft?'-草稿':'';
    const outgoing=page=>draft?draftSheetSVG(page.worksheet.svg,paperKind):page.worksheet.svg;
    if(format==='svg') {
      const page=book.pages.find(item=>item.slot===paperSlot)??book.pages[0];
      workshopDownload(`${paperKind}-工程图-${page.number}${nameSuffix}.svg`,outgoing(page),'image/svg+xml');
      toast(`已导出第 ${page.number} 页${draft?'草稿':''} SVG。`);
      return;
    }
    if(format==='dxf') {
      try{
        const file=drawingDxf(book.pages,...papers[paperKind],{svg:outgoing});
        workshopDownload(`${paperKind}-工程图${nameSuffix}.dxf`,file,'application/dxf');
        toast(`已导出 ${book.pages.length} 页 DXF。图纸按纸面毫米在模型空间横排。`);
      }catch(error){toast(error.message||'DXF 生成失败。');}
      return;
    }
    try {
      const file=svgPagesToVectorPDF(book.pages.map(outgoing),...papers[paperKind]);
      discardPDF();
      pdfUrl=URL.createObjectURL(file);
      pdfSource=book.signature;
      pdfIsDraft=draft;
      const link=get('pdf-file');
      link.href=pdfUrl;
      link.download=`${paperKind}-工程图${nameSuffix}.pdf`;
      link.textContent=draft?'保存草稿 PDF 文件':'保存 PDF 文件';
      link.hidden=false;
      link.focus({preventScroll:true});
      toast(`已生成 ${book.pages.length} 页矢量${draft?'草稿':''} PDF。`);
    } catch(error) {
      console.error(error);
      if(!disposed)toast('PDF 生成失败，请重试或导出 SVG。');
    }
  }

  function beginExport(format) {
    if(cutLoading||!readiness||!currentBook)return;
    if(readiness.ready&&!readiness.omissions.length) {exportSheet(format,false);return;}
    exportFormat=format;
    const page=currentBook.pages.find(item=>item.slot===paperSlot)??currentBook.pages[0];
    get('export-scope').textContent=format==='svg'
      ?`SVG 将导出当前预览的第 ${page.number} 页。全部 ${currentBook.pages.length} 页可通过 PDF 导出。以下是整套工程图的检查结果。`
      :format==='dxf'?`DXF 将导出全部 ${currentBook.pages.length} 页，按纸面毫米在 CAD 模型空间横排。标注值采用模型实际尺寸。`
      :`PDF 将导出全部 ${currentBook.pages.length} 页。`;
    const categories=[['需处理',readiness.issues],['待人工核对',readiness.manual],['本次出图未包含',readiness.omissions]];
    get('export-findings').innerHTML=categories.filter(([,items])=>items.length).map(([label,items])=>
      `<section><h4>${label}（${items.length}）</h4><ul>${items.map(item=>`<li><strong>${escape(item.label)}</strong>${item.detail?`<p>${escape(item.detail)}</p>`:''}</li>`).join('')}</ul></section>`).join('');
    get('export-draft').textContent=readiness.ready?'确认并导出':'导出标记为草稿的文件';
    get('export-review').showModal();
  }

  async function loadSection() {
    drawSections();
    if (!get('section').checked || savedSections().length || defaultCut || cutLoading) { drawPaper(); return; }
    cutLoading = true;
    drawPaper();
    try {
      const tools = await import('./workshop-views.js?v=20261202-v29');
      if (!disposed) defaultCut = tools.defaultSection(model);
    } catch (error) {
      if (!disposed) {
        get('section').checked = false;
        toast(`无法生成这个模型的默认剖视图。${error.message}`);
      }
    } finally {
      cutLoading = false;
      drawPaper();
    }
  }

  function show(next) {
    panel = next;
    for (const button of root.querySelectorAll('[data-sheet-tab]')) button.setAttribute('aria-pressed',String(button.dataset.sheetTab===panel));
    for (const pane of root.querySelectorAll('[data-sheet-pane]')) pane.hidden = pane.dataset.sheetPane!==panel;
    get('open-check').setAttribute('aria-expanded',String(panel==='paper'&&get('check').open));
    if (panel==='paper') { drawDetailPicker(); drawDetailList(); loadSection(); }
    else draw();
  }

  function focusCheckTarget(element) {
    if(!element) return;
    root.querySelector('.wk-sheet-check-focus')?.classList.remove('wk-sheet-check-focus');
    element.classList.add('wk-sheet-check-focus');
    if(!element.matches('button, input, select, a, summary')) element.setAttribute('tabindex','-1');
    element.focus({preventScroll:true});
    element.scrollIntoView({block:'center',inline:'nearest'});
  }

  function focusPaperDiagram(selector) {
    const preview=get('paper-preview');
    const svg=preview.querySelector('svg');
    svg?.querySelector('[data-sheet-preview-indicator]')?.remove();
    const target=svg&&selector?svg.querySelector(selector):null;
    if(target) {
      const box=target.getBBox();
      const marker=document.createElementNS('http://www.w3.org/2000/svg','rect');
      const attrs={'data-sheet-preview-indicator':'true',x:box.x-1.25,y:box.y-1.25,width:box.width+2.5,height:box.height+2.5,
        fill:'none',stroke:'#a8651b','stroke-width':.62,'stroke-dasharray':'3 1.2','pointer-events':'none','aria-hidden':'true'};
      for(const [key,value] of Object.entries(attrs)) marker.setAttribute(key,value);
      svg.append(marker);
    }
    focusCheckTarget(preview);
  }

  function drawPaperLocation() {
    const preview=get('paper-preview');
    const svg=preview.querySelector('svg');
    const editor=get('paper-edit');
    svg.querySelector('[data-sheet-preview-indicator]')?.remove();
    const group=Number.isInteger(paperLocated?.index)?
      svg.querySelector('[data-sheet-print-mark="'+paperLocated.index+'"]'):null;
    editor.hidden=!group;
    const box=group?.getBBox()??paperLocated?.box;
    if(!box)return;
    if(group) {
      group.setAttribute('data-sheet-preview-editable','');
      get('paper-edit-mark').textContent=`第 ${paperLocated.index+1} 条标注`;
      for(const button of editor.querySelectorAll('[data-sheet-paper-part]'))button.setAttribute('aria-pressed',String(button.dataset.sheetPaperPart===paperLocated.part));
    }
    const marker=document.createElementNS('http://www.w3.org/2000/svg','rect');
    for(const [key,value] of Object.entries({'data-sheet-preview-indicator':'true',x:box.x-1,y:box.y-1,width:box.width+2,height:box.height+2,
      fill:'none',stroke:'#a8651b','stroke-width':.6,'stroke-dasharray':'2 1','pointer-events':'none','aria-hidden':'true'}))marker.setAttribute(key,value);
    svg.append(marker);
  }

  function locateCheck(action) {
    const {kind,index,key,view:targetView,label,mode:targetMode}=action;
    if(kind==='mesh') {
      context.focusMeshDiagnostics?.();
    } else if(kind==='mark') {
      if(!marks[index]) return;
      reviewing=null;
      draft=null;
      points=[];
      locatedMark=index;
      get('view').value=marks[index].view;
      fillPickList();
      show('measure');
      focusCheckTarget(get('marks').querySelector(`[data-review-mark="${index}"]`)??get('marks').querySelector(`[data-sheet-mark-row="${index}"]`));
    } else if(kind==='measure') {
      locatedMark=null;
      if(targetMode==='hole') {get('mode').value='hole';clear();}
      show('measure');
      focusCheckTarget(get('mode'));
    } else if(kind==='cut') {
      context.saveState?.('views',{...(context.getState?.('views')??{}),mode:targetMode==='contour'?'contour':'section'});
      context.openTool('views');
      return;
    } else if(kind==='layout') {
      if(action.slot&&action.slot!==paperSlot)selectPaperSlot(action.slot);
      paperLocated={index,box:action.box,part:action.part==='line'?'line':'label'};
      drawPaperLocation();
      focusCheckTarget(Number.isInteger(index)?get('paper-edit-mark'):get('paper-preview'));
    } else if(kind==='field') focusCheckTarget(get(key));
    else if(kind==='view') focusPaperDiagram(`[data-wk-view="${targetView}"]`);
    else if(kind==='source'){
      const found=currentBook?.ledger.find(item=>item.state==='printed'&&item.label===label);
      if(found&&found.slot!==paperSlot)selectPaperSlot(found.slot);
      focusPaperDiagram(`[data-sheet-cut-source="${label}"]`);
    }
    else if(kind==='paper') focusPaperDiagram();
    persist();
  }

  const drawing = get('drawing');
  function sheetPoint(event,layout,key,surface=drawing) {
    const matrix = surface.querySelector('svg')?.getScreenCTM();
    if (!matrix) return null;
    const point = new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
    return [point.x,point.y].map((value,index)=>(value-layout.origins[key][index])/layout.scale);
  }
  function moveMark(mark,original,part,from,to) {
    const delta = to.map((value,index)=>value-from[index]);
    const bound = Math.max(data.d.l,data.d.w,data.d.h);
    const clamp = value=>Math.max(-bound,Math.min(bound,value));
    if (part==='label') mark.labelDelta=delta.map((value,index)=>clamp(value+(original.labelDelta?.[index]||0)));
    else if (mark.center) mark.rotation=Math.atan2(to[1]-mark.center[1],to[0]-mark.center[0]);
    else if (mark.kind==='datum'||mark.kind==='tolerance') mark.rotation=Math.atan2(to[1]-mark.points[0][1],to[0]-mark.points[0][0]);
    else if (mark.kind==='angle') {
      const origin = mark.points[1];
      mark.lineDelta=clamp((original.lineDelta||0)+pointDistance(to,origin)-pointDistance(from,origin));
    } else {
      const [a,b]=mark.points;
      const normal=[a[1]-b[1],b[0]-a[0]];
      const length=Math.hypot(...normal);
      if (length>1e-8) mark.lineDelta=clamp((original.lineDelta||0)+(normal[0]*delta[0]+normal[1]*delta[1])/length);
    }
  }
  const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
  function nudgeMark(mark,part,key,step) {
    const delta=directions[key].map(value=>value*step);
    if(part==='line'&&(mark.center||mark.kind==='datum'||mark.kind==='tolerance')) {
      const old=mark.rotation??(mark.center?Math.atan2(mark.points[0][1]-mark.center[1],mark.points[0][0]-mark.center[0]):-Math.PI/4);
      mark.rotation=old+(delta[0]||delta[1])*Math.PI/72/step;
    }else if(part==='line'&&mark.kind==='angle') {
      const bound=Math.max(data.d.l,data.d.w,data.d.h);
      mark.lineDelta=Math.max(-bound,Math.min(bound,(mark.lineDelta||0)+(delta[0]||delta[1])));
    }else moveMark(mark,structuredClone(mark),part,[0,0],delta);
  }

  const paperPreview=get('paper-preview');
  for(const button of root.querySelectorAll('[data-sheet-focus-view]'))button.addEventListener('click',()=>{
    const key=button.dataset.sheetFocusView, source=paperPreview.querySelector('svg');
    const group=source?.querySelector(`[data-wk-view="${key}"]`);
    if(!group){context.toast('当前页没有该视图。');return;}
    const ext=group.getBBox(), pad=Math.max(3,Math.max(ext.width,ext.height)*.14);
    const copy=source.cloneNode(true);
    copy.setAttribute('viewBox',`${ext.x-pad} ${ext.y-pad} ${ext.width+2*pad} ${ext.height+2*pad}`);
    copy.removeAttribute('width');copy.removeAttribute('height');
    copy.setAttribute('aria-label',viewNames[key]+'放大预览');
    const prefix=`sheet-focus-${key}-`;
    copy.innerHTML=copy.innerHTML.replace(/\bid="([\w.:-]+)"/g,(_,id)=>`id="${prefix}${id}"`).replace(/url\(#([\w.:-]+)\)/g,(_,id)=>`url(#${prefix}${id})`);
    get('focused-view').replaceChildren(copy);
    get('focus-title').textContent=viewNames[key]+' · 图纸局部';
    get('focus-dialog').showModal();
  },{signal:events.signal});
  listen('focus-close','click',()=>get('focus-dialog').close());
  listen('focus-dialog','close',()=>get('focused-view').replaceChildren());

  listen('paper-edit','click',event=>{
    const button=event.target.closest('button');
    if(!button||!paperLocated)return;
    if(button.dataset.sheet==='paper-edit-close'){
      paperLocated=null;
      drawPaperLocation();
      focusCheckTarget(paperPreview);
    }else if(button.dataset.sheetPaperPart){
      paperLocated.part=button.dataset.sheetPaperPart;
      drawPaperLocation();
    }else if(button.dataset.sheetNudge&&paperLayout){
      const mark=marks[paperLocated.index];
      if(!mark)return;
      nudgeMark(mark,paperLocated.part,button.dataset.sheetNudge,.8/paperLayout.scale);
      persist();drawPaper();
    }
  });
  listen('paper-preview','pointerdown',event=>{
    const group=event.target.closest('[data-sheet-preview-editable]');
    const target=event.target.closest('[data-sheet-mark-label],[data-sheet-mark-line]');
    const mark=group&&marks[paperLocated?.index];
    if(!target||!mark||event.button!==0)return;
    const origin=sheetPoint(event,paperLayout,mark.view,paperPreview);
    if(!origin)return;
    const part=target.hasAttribute('data-sheet-mark-label')?'label':'line';
    paperDrag={mark,origin,part,pointer:event.pointerId,original:structuredClone(mark)};
    paperLocated.part=part;
    paperPreview.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  listen('paper-preview','pointermove',event=>{
    if(paperDrag?.pointer!==event.pointerId)return;
    const {mark,origin,part,original}=paperDrag;
    const to=sheetPoint(event,paperLayout,mark.view,paperPreview);
    if(!to)return;
    moveMark(mark,original,part,origin,to);
    drawPaper(true);
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])listen('paper-preview',type,event=>{
    if(paperDrag?.pointer!==event.pointerId)return;
    paperDrag=null;
    persist();drawPaper();
  });

  listen('drawing','pointerdown',event=>{
    const target=event.target.closest('[data-wk-part]');
    if (!target || event.button!==0) return;
    const index=Number(target.dataset.wkMark),mark=marks[index],layout=drawingLayout(data);
    const origin=mark&&sheetPoint(event,layout,mark.view);
    if (!origin) return;
    event.preventDefault();
    drawing.setPointerCapture(event.pointerId);
    drag={index,part:target.dataset.wkPart,layout,origin,original:structuredClone(mark)};
  });
  listen('drawing','pointermove',event=>{
    if (!drag) return;
    const mark=marks[drag.index];
    const to=sheetPoint(event,drag.layout,mark.view);
    if (to) {
      moveMark(mark,drag.original,drag.part,drag.origin,to);
      draw('正在移动标注。');
    }
  });
  for (const action of ['pointerup','pointercancel']) listen('drawing',action,()=>{
    if (!drag) return;
    drag=null;
    persist();
    draw('标注位置已更新。');
  });
  listen('drawing','keydown',event=>{
    const target=event.target.closest('[data-wk-part]');
    if (!Object.hasOwn(directions,event.key)||!target) return;
    event.preventDefault();
    const {wkMark,wkPart}=target.dataset;
    const mark=marks[Number(wkMark)];
    nudgeMark(mark,wkPart,event.key,(event.shiftKey?12:4)/drawingLayout(data).scale);
    persist();
    draw('标注位置已更新。');
    drawing.querySelector(`[data-wk-mark="${wkMark}"][data-wk-part="${wkPart}"]`)?.focus();
  });

  root.addEventListener('click', event => {
    const tab = event.target.closest('[data-sheet-tab]');
    const remove = event.target.closest('[data-remove-mark]');
    const review = event.target.closest('[data-review-mark]');
    const keep = event.target.closest('[data-keep-mark]');
    const editDetail = event.target.closest('[data-edit-detail]');
    const removeDetail = event.target.closest('[data-remove-detail]');
    const p = event.target.closest('[data-wk-point]');
    const line = event.target.closest('[data-wk-line]');
    if (tab) { show(tab.dataset.sheetTab); persist(); }
    if (remove) {
      const index = Number(remove.dataset.removeMark);
      if(locatedMark===index) locatedMark=null;
      else if(locatedMark!==null&&locatedMark>index) locatedMark--;
      if(paperLocated?.index===index)paperLocated=null;
      else if(paperLocated?.index>index)paperLocated.index--;
      marks.splice(index,1);
      if (reviewing===index) { reviewing=null; clear(); }
      else if (reviewing!==null && reviewing>index) reviewing--;
      draw(); persist();
    }
    if (review) {
      reviewing=Number(review.dataset.reviewMark);
      locatedMark=reviewing;
      const mark=marks[reviewing];
      get('view').value=mark.view;
      get('mode').value=mark.center && mark.points.length===3 ? `${mark.kind}Points` : mark.kind;
      if (mark.kind==='datum') get('datum-letter').value=mark.datum;
      if (mark.kind==='tolerance') {
        get('tolerance-type').value=mark.toleranceType;
        get('tolerance-reference').value=mark.reference ?? 'A';
        get('tolerance-value').value=mark.value;
      }
      clear();
      get('view').focus();
    }
    if (keep) {
      const index=Number(keep.dataset.keepMark);
      delete marks[index].review;
      if (reviewing===index) {reviewing=null;clear();}
      draw('已确认保留这条尺寸。'); persist();
    }
    if (editDetail) showDetail(Number(editDetail.dataset.editDetail));
    if (removeDetail) {
      const index=Number(removeDetail.dataset.removeDetail);
      details.splice(index,1);
      if (editingDetail!==null && editingDetail>=index) showDetail(editingDetail===index?null:editingDetail-1);
      else {drawDetailList();drawDetailPicker();}
      drawPaper();persist();
    }
    if (p && !directLine()) takePoint(p.dataset.wkPoint);
    if (line && directLine()) takeLine(Number(line.dataset.wkLine));
  }, { signal: events.signal });
  listen('open-check','click',()=>{
    const detail=get('check');
    if(panel==='paper'&&detail.open) {detail.open=false;return;}
    show('paper');
    detail.open=true;
    focusCheckTarget(detail.querySelector('summary'));
    persist();
  });
  listen('check','toggle',()=>get('open-check').setAttribute('aria-expanded',String(panel==='paper'&&get('check').open)));
  listen('check-groups','click',event=>{
    const target=event.target.closest('[data-sheet-check-action]');
    const action=target&&checkActions.get(Number(target.dataset.sheetCheckAction));
    if(action)locateCheck(action);
  });
  listen('check-groups','change',event=>{
    const key=event.target.dataset.sheetCheckKey;
    if(!sheetManualKeys.includes(key))return;
    if(event.target.checked)confirmed.add(key);
    else confirmed.delete(key);
    if(currentBook)drawChecks(wholeBookSheet(currentBook),currentBook);
    get('check-groups').querySelector(`[data-sheet-check-key="${key}"]`)?.focus({preventScroll:true});
    persist();
  });
  function changeCutSelection(event) {
    const id=event.target.dataset.sheetSelectSection;
    if (id===undefined) return;
    if (event.target.checked) excludedSections.delete(id);
    else excludedSections.add(id);
    drawPaper();persist();
  }
  for (const [key,entries] of [['section-list',orderedSections],['profile-list',orderedProfiles]]) {
    listen(key,'change',changeCutSelection);
    listen(key,'click',event=>{
      const profile=event.target.closest('[data-open-sheet-profile]');
      if (profile) {
        const current=context.getState?.('views')??{};
        const controls=current.controls??{};
        const id=profile.dataset.openSheetProfile;
        const savedProfile=savedProfiles().find(entry=>entry.id===id),settings=savedProfile?.spec?.controls;
        const kind=settings?.['expression-kind'];
        if(kind){
          const positions=['depth','position','x','y','width','height'];
          const ranges=Object.fromEntries(positions.map(key=>['expression-'+key,String(settings['expression-'+key]*100)]));
          context.saveState?.('views',{...current,mode:'expression',controls:{...controls,expression:{...controls.expression,...ranges,
            'expression-model':'current','expression-view':settings['expression-view'],'expression-a':kind,
            'expression-source':settings['expression-source']===true,'expression-id':id}}});
        }else context.saveState?.('views',{...current,mode:'contour',controls:{...controls,contour:{...controls.contour,'saved-contour':id,'defined-cut':'','teaching-point':'','teaching-segment':''}}});
        context.openTool('views');
        return;
      }
      const button = event.target.closest('[data-move-section]');
      if (!button) return;
      const index=Number(button.dataset.moveSection), offset=Number(button.dataset.offset);
      const wanted=index+offset;
      const ordered=entries().map(({id})=>id);
      if (wanted<0||wanted>=ordered.length) return;
      [ordered[index],ordered[wanted]]=[ordered[wanted],ordered[index]];
      sectionOrder=[...new Set([...ordered,...sectionOrder])];
      drawSections();drawPaper();persist();
      get(key).querySelector(`[data-move-section="${wanted}"][data-offset="${offset}"]:not(:disabled)`)?.focus();
    });
  }
  for (const key of ['view','title','zoom',...cropInputs]) listen(`detail-${key}`,'input',drawDetailPicker);
  listen('detail-add','click',()=>{
    const value=readDetail();
    if (!value || (editingDetail===null && details.length>=MAX_SHEET_DETAILS)) return;
    if (editingDetail===null) details.push({...value,id:crypto.randomUUID()});
    else details[editingDetail]=value;
    showDetail(null);drawPaper();persist();
  });
  listen('detail-cancel','click',()=>showDetail(null));
  listen('mode','change',()=>{clear();persist();});
  for (const field of ['datum-letter','tolerance-type','tolerance-value','tolerance-reference']) listen(field,'change',clear);
  listen('view','change',()=>{clear();persist();});
  if (get('assembly')) listen('assembly','change',()=>{drawPaper();persist();});
  listen('units','change',() => {
    const value = Number(get('units').value);
    if (Number.isFinite(value) && value>=.001 && value<=10000) {
      millimeters=value;
      context.setUnitScale?.(value);
    }
    get('units').value = millimeters;
    draw();
    persist();
  });
  listen('keyboard','click',() => directLine()?takeLine(Number(get('pick').value)):takePoint(get('pick').value));
  listen('clear','click',()=>{reviewing=null;locatedMark=null;clear();});
  listen('flip','click',() => { if (draft) { draft.side = -(draft.side ?? 1); draw(); } });
  listen('add','click',() => {
    if (!draft || (reviewing===null && marks.length>=40)) return;
    if (reviewing===null) marks.push({...draft,id:crypto.randomUUID()});
    else {
      const {id,labelDelta,lineDelta,rotation,side} = marks[reviewing];
      marks[reviewing] = {...draft,id:id??crypto.randomUUID(),labelDelta,lineDelta,rotation,side:draft.side ?? side};
      reviewing=null;
    }
    clear();
    persist();
  });
  for(const field of ['title',...Object.keys(drawingMetadataLimits)]) {
    listen(field,'input',()=>{drawPaper();persist();});
  }
  listen('paper','change',() => { paperKind=get('paper').value; drawPaper();persist(); });
  listen('scale','change',() => { requestedScale=get('scale').value; drawPaper();persist(); });
  listen('guides','change',() => { drawPaper();persist(); });
  listen('section','change',()=>{loadSection();persist();});
  listen('profiles','change',()=>{drawSections();drawPaper();persist();});
  listen('choose-section','click',() => context.openTool('views'));
  listen('page-picker','change',event=>selectPaperSlot(Number(event.target.value)));
  listen('page-nav','click',event=>{
    const step=event.target.closest('[data-sheet-page-step]');
    if(!step||!currentBook)return;
    const index=currentBook.pages.findIndex(page=>page.slot===paperSlot);
    const next=currentBook.pages[index+Number(step.dataset.sheetPageStep)];
    if(next)selectPaperSlot(next.slot);
  });
  listen('page-plan','change',event=>{
    const control=event.target.closest('[data-sheet-assign-page]');
    const item=control&&currentBook?.ledger[Number(control.dataset.sheetAssignPage)];
    if(!item)return;
    const slot=Number(control.value);
    if(slot>0&&slot<=24)pageRequests.set(item.key,slot);
    else pageRequests.delete(item.key);
    drawPaper();
    const where=currentBook.ledger.find(value=>value.key===item.key);
    if(where?.slot)selectPaperSlot(where.slot);
    persist();
  });
  listen('page-plan','click',event=>{
    const button=event.target.closest('[data-sheet-show-card]');
    const item=button&&currentBook?.ledger[Number(button.dataset.sheetShowCard)];
    if(!item?.slot)return;
    selectPaperSlot(item.slot);
    focusPaperDiagram(`[data-sheet-card="${CSS.escape(item.key)}"]`);
  });
  listen('assembly-plan','click',event=>{
    const button=event.target.closest('[data-sheet-assembly-slot]');
    if(!button)return;
    selectPaperSlot(Number(button.dataset.sheetAssemblySlot));
    focusPaperDiagram('[data-sheet-assembly-table]');
  });
  listen('detail-list','change',event=>{
    const control=event.target.closest('[data-sheet-include-detail]');
    const item=control&&details[Number(control.dataset.sheetIncludeDetail)];
    if(!item)return;
    if(control.checked)excludedDetails.delete(item.id);
    else excludedDetails.add(item.id);
    drawPaper();persist();
  });
  listen('svg','click',()=>beginExport('svg'));
  listen('pdf','click',()=>beginExport('pdf'));
  listen('dxf','click',()=>beginExport('dxf'));
  listen('export-cancel','click',()=>get('export-review').close());
  listen('export-check','click',()=>{
    get('export-review').close();
    const detail=get('check');
    detail.open=true;
    focusCheckTarget(detail.querySelector('summary'));
  });
  listen('export-draft','click',()=>{
    get('export-review').close();
    exportSheet(exportFormat,!readiness.ready);
  });
  fillPickList();
  show(panel);
  return () => {
    disposed=true;
    events.abort();
    if(get('export-review').open)get('export-review').close();
    discardPDF();
  };
}
