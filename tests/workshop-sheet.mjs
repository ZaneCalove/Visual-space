import assert from 'node:assert/strict';
import { MODELS, getProjectionData } from '../docs/engine.js';
import { netGeometry, paperNetProjectInput, paperNetTiles } from '../docs/workshop-net.js';
import { createWorkshopSheetBook, draftSheetSVG, sheetSVG } from '../docs/workshop-sheet.js';
import { sheetCheckGroups, sheetExportReadiness, sheetManualKeys, sheetReviewKey, validSheetCutSource } from '../docs/workshop-sheet-check.js';
import { circleThrough, clipLineToExtent, matchingArc, normalizeDetail, normalizeDrawingMetadata, pdfFromJPEG, pdfFromJPEGPages, pointAngle, pointDistance, viewsMarkup } from '../docs/workshop-sheet-core.js';
import { packWorkshopModel, unpackWorkshopModel } from '../docs/workshop-projects.js';
import { buildProject, newProject } from '../docs/builder-core.js';
import { vectorPDF } from '../docs/workshop-vector-pdf.js';
import { createBracketExample } from '../docs/bracket-example.js';
import { reconcileWorkshopMarks } from '../docs/workshop-geometry.js';
import { refreshWorkshopSections } from '../docs/workshop-views.js';
import { cutFeature, replayMachining } from '../docs/workshop-modeling-core.js';

const overlapLine=(from,to,visible)=>({a:[from,0],b:[to,0],visible});
const overlap={views:{front:[overlapLine(0,3,true),overlapLine(0,1,false),overlapLine(2,4,false)],top:[],left:[]},d:{w:4}};
const overlapLayout={origins:{front:[0,0],top:[0,0],left:[0,0]},scale:1,point:(_key,point)=>point};
const overlapPrinted=viewsMarkup(overlap,overlapLayout,{print:true});
assert.equal((overlapPrinted.match(/<line /g)??[]).length,2);
assert.match(overlapPrinted,/<line x1="3" y1="0" x2="4" y2="0"[^>]+stroke-dasharray/);
const overlapInteractive=viewsMarkup(overlap,overlapLayout,{active:'front',editMode:'line'});
assert.equal((overlapInteractive.match(/data-wk-line=/g)??[]).length,3);

const bracket = createBracketExample();
const {base,steps} = bracket.model.workshopMachining;
const stock = unpackWorkshopModel(base);
const updated = replayMachining(stock,steps.map((step,index)=>index===0?{...step,diameter:1}:step));
assert.equal(updated.failure,null);
const notes = reconcileWorkshopMarks(bracket.states.sheet.marks,bracket.model,updated.model);
assert.deepEqual(notes.map(note=>[note.holeInfo.type,note.value,note.review]),[['through',1,undefined],['blind',1,undefined]]);
const aCut = refreshWorkshopSections(bracket.sections,updated.model);
const bracketData = getProjectionData(updated.model);
const bracketDrawing = sheetSVG(bracketData,'支架',notes,aCut,'A4',10,'1');
assert.match(bracketDrawing.svg,/data-sheet-cut-source="A–A" data-sheet-source-view="top"/);
assert.match(bracketDrawing.svg,/⌀10 通孔/);
assert.match(bracketDrawing.svg,/⌀10 深 11/);
const checkOptions={worksheet:bracketDrawing,marks:notes,data:bracketData,title:'支架',unit:10,calibratedUnit:10,
  storedCuts:aCut,sectionsOn:true,excludedCuts:0,cutLoading:false,guides:false,holes:updated.model.workshopHoles,
  assemblyOn:false,assemblyCount:0};
const allChecks=options=>sheetCheckGroups({...checkOptions,...options}).flatMap(group=>group.rows);
const cleanChecks=allChecks();
assert.deepEqual(cleanChecks.filter(row=>row.tone==='manual').map(row=>row.key),sheetManualKeys);
assert.equal(cleanChecks.filter(row=>row.tone==='issue').length,0);
assert.ok(cleanChecks.some(row=>row.action?.kind==='source'&&row.action.label==='A–A'));
assert.equal(sheetExportReadiness(cleanChecks,new Set()).manual.length,4);
assert.equal(sheetExportReadiness(cleanChecks,new Set(sheetManualKeys)).ready,true);
assert.equal(sheetReviewKey(bracketDrawing.svg),sheetReviewKey(bracketDrawing.svg));
assert.notEqual(sheetReviewKey(bracketDrawing.svg),sheetReviewKey(bracketDrawing.svg.replace('支架','改名')));
assert.ok(validSheetCutSource(aCut[0]));
assert.ok(!validSheetCutSource({...aCut[0],source:{...aCut[0].source,direction:[0,2]}}));
const faultyChecks=allChecks({worksheet:{...bracketDrawing,fits:false,printedSections:[{...aCut[0],source:null}]},
  marks:[{...notes[0],review:'原孔投影需要重新选取'},{kind:'tolerance',reference:'A',view:'left'}],unit:12,guides:true,
  storedCuts:[...aCut,{name:'B–B 剖视图',review:'剖切位置已超出模型'}]});
assert.deepEqual(faultyChecks.filter(row=>row.action?.kind==='mark').map(row=>row.action.index),[0,1]);
for(const label of ['所选比例在当前图幅放不下','图纸上还没有尺寸标注','1 张剖视需要重新设置','A–A 剖视图缺少可用的来源标记']) {
  assert.ok(faultyChecks.some(row=>row.tone==='issue'&&row.label===label),label);
}
assert.ok(faultyChecks.some(row=>row.tone==='notice'&&row.label==='工程单位与原模型标定不同'));
assert.ok(faultyChecks.some(row=>row.tone==='notice'&&row.label==='教学投影辅助线会一起导出'));
const unresolvedExport=sheetExportReadiness(faultyChecks,new Set(sheetManualKeys),[{label:'待复核标注'}]);
assert.equal(unresolvedExport.ready,false);
assert.equal(unresolvedExport.omissions[0].label,'待复核标注');
assert.ok(!allChecks({sectionsOn:false,holes:[],worksheet:{...bracketDrawing,printedSections:[]}})
  .some(row=>row.tone==='issue'||row.label.includes('已知加工孔')));
stock.geometry.dispose();
updated.model.geometry.dispose();
bracket.model.geometry.dispose();

for(const [normal,point,circleView] of [
  [[0,0,1],[1.5,1,2],'top'],[[0,1,0],[1.5,2,1],'front'],[[-1,0,0],[0,1,1],'left'],
]){
  const bore=cutFeature(MODELS[4],{type:'blind',normal,point,depth:.7,diameter:.6});
  const data=getProjectionData(bore);
  const sheet=sheetSVG(data,'加工孔',[],[],'A4',10,'1',{boreAxes:bore.workshopAxes,holes:bore.workshopHoles});
  const valid=sheet.svg.match(/<g data-sheet-bore-centerlines[^>]*>(.*?)<\/g>/)[1];
  const lines=[...valid.matchAll(/<line x1="([^"]+)" y1="([^"]+)" x2="([^"]+)" y2="([^"]+)" .*?data-sheet-bore-view="([^"]+)"/g)];
  assert.equal(lines.length,4);
  assert.equal(lines.filter(line=>line[5]===circleView).length,2);
  assert.ok(lines.filter(line=>line[5]!==circleView).every(line=>Math.abs(Math.hypot(line[3]-line[1],line[4]-line[2])-10.2)<.01));
  assert.equal(sheet.missingBoreAxes,0);
  assert.equal(sheetSVG(data,'旧工程',[],[],'A4',10,'1',{holes:bore.workshopHoles}).svg.includes(valid),true);
  const unknown=sheetSVG(data,'旧工程',[],[],'A4',10,'1',{holes:[{...bore.workshopHoles[0],depth:0}]});
  assert.equal(unknown.missingBoreAxes,1);
  assert.ok(allChecks({worksheet:unknown}).some(row=>row.label.includes('加工孔轴线待复核')));
  bore.geometry.dispose();
}

const approx = (actual, expected, epsilon=1e-6) => assert.ok(Math.abs(actual-expected)<epsilon, `${actual} != ${expected}`);
const size = { edge:30, width:24, height:40, radius:15 };
for (const [shape,perimeter] of [['box',108],['triangle',90],['hexagon',180],['cylinder',30*Math.PI]]) {
  const closed = netGeometry(shape,size,0);
  const strip = netGeometry(shape,size,1);
  approx(strip.flatSize.perimeter,perimeter);
  assert.ok(strip.panels.every(face => face.points.every(point => Math.abs(point[1])<1e-7)));
  assert.ok(strip.tabs.length>0);
  assert.ok(strip.seams.every(seam=>seam.paths.length===2));
  assert.equal(strip.seams.filter(seam=>seam.fold).length,shape==='cylinder'?0:2);
  const walls = closed.panels.filter(face=>face.surface==='side');
  approx(pointDistance(walls[0].points[0],walls.at(-1).points[1]),0);
  const flatWalls = strip.panels.filter(face=>face.surface==='side');
  approx(pointDistance(flatWalls[0].points[0],flatWalls.at(-1).points[1]),perimeter);
}
const cone = netGeometry('cone',size,1);
approx(cone.flatSize.slant*cone.flatSize.angle,2*Math.PI*size.radius);
assert.ok(cone.panels.every(face=>face.points.every(point=>Math.abs(point[1])<1e-7)));
assert.equal(paperNetTiles('box',size).pages.length,1);
assert.deepEqual(cone.seams.map(({id})=>id),['S','A']);
assert.deepEqual(paperNetProjectInput(MODELS[4],10),{shape:'box',size:{edge:30,width:20,height:20},exact:true,fits:true});
assert.equal(paperNetProjectInput(MODELS[0],10).exact,false);
assert.equal(paperNetProjectInput(MODELS[4],100).fits,false);
const roundStock=buildProject(newProject('cylinder',[4,4,5]));
assert.deepEqual(paperNetProjectInput(roundStock,10),{shape:'cylinder',size:{radius:20,height:50},exact:true,fits:true});
roundStock.geometry.dispose();
const tiled=paperNetTiles('cylinder',{...size,radius:150,height:150});
assert.ok(tiled.cols>1 && tiled.rows>1);
assert.equal(tiled.pages.length,tiled.rows*tiled.cols);
assert.match(tiled.pages[0].svg,/width="297mm" height="210mm"/);
assert.match(tiled.pages[0].svg,/十字拼接/);
assert.equal(tiled.pages[1].originX-tiled.pages[0].originX,277-tiled.overlap);
assert.equal(tiled.pages[tiled.cols].originY-tiled.pages[0].originY,174-tiled.overlap);
const joinPlacements=new Map();
for(const [index,tile] of tiled.pages.entries())for(const join of tile.joins){
  assert.match(tile.svg,new RegExp(`data-net-tile-seam="${join}"`));
  const slots=joinPlacements.get(join)??[];
  slots.push(index);
  joinPlacements.set(join,slots);
}
assert.ok([...joinPlacements.values()].every(slots=>slots.length===2));
assert.match(paperNetTiles('box',size,'S').pages[0].svg,/data-net-seam="S" data-net-seam-selected="true"/);

approx(pointDistance([0,0],[3,4]),5);
approx(pointAngle([4,0],[0,0],[0,3]),Math.PI/2);
assert.equal(circleThrough([0,0],[1,1],[2,2]),null);
const ring = Array.from({length:64},(_,index)=> {
  const angle = index*Math.PI/32;
  return [2+Math.cos(angle)*4,3+Math.sin(angle)*4];
});
const segments = ring.map((a,index)=>({a,b:ring[(index+1)%ring.length]}));
const arc = matchingArc(segments,segments[10]);
approx(arc.radius,4);
approx(pointDistance(arc.center,[2,3]),0);

const projection = getProjectionData(MODELS[0]);
const mark = {kind:'distance',view:'front',points:[[-3,0],[0,0]],value:3};
const section = {name:'A–A 剖视图',svg:'<svg viewBox="0 0 20 20"><path d="M 0 0 H 8"/></svg>',svgUnitsPerModelUnit:4};
const sheet = sheetSVG(projection,'阶梯体 <A>',[mark],section,'A3',10,'1');
assert.ok(sheet.fits);
assert.equal(sheet.sheetScale,'1∶1');
assert.match(sheet.svg,/width="420mm" height="297mm"/);
assert.match(sheet.svg,/阶梯体 &lt;A&gt;/);
assert.match(sheet.svg,/A–A 剖视图/);
assert.match(sheet.svg,/剖视图比例/);
assert.match(sheet.svg,/50 mm/);
assert.match(sheet.svg,/>30<\/text>/);
assert.match(sheet.svg,/stroke-width="0.44"/);
assert.doesNotMatch(sheet.svg,/vector-effect/);
assert.ok(!sheetSVG(projection,'超尺寸',[],null,'A4',1000,'2').fits);

const assembly=Array.from({length:24},(_,index)=>({item:index+1,name:`零件名称 ${index+1} ${'长'.repeat(65)}`,quantity:index%3+1,anchor:{view:'front',point:[-1,-1]}}));
const metadata=normalizeDrawingMetadata({drawingNumber:'  VW-01 ',material:'铝合金',requirements:'去除毛刺 <样件>\n其余锐边倒钝'});
const assemblyBook=createWorkshopSheetBook(projection,'装配',[mark],[],'A4',10,'fit',{assembly,metadata});
assert.deepEqual(assemblyBook.pages.map(page=>page.worksheet.printedAssemblyCount),[6,6,6,6]);
assert.deepEqual(assemblyBook.pages.flatMap(page=>[...page.worksheet.svg.matchAll(/data-sheet-assembly-row="(\d+)"/g)].map(match=>Number(match[1]))),assembly.map(row=>row.item));
assert.deepEqual(assemblyBook.pages.flatMap(page=>[...page.worksheet.svg.matchAll(/data-sheet-balloon="(\d+)"/g)].map(match=>Number(match[1]))),assembly.map(row=>row.item));
assert.match(assemblyBook.pages[0].worksheet.svg,/图号 VW-01/);
assert.match(assemblyBook.pages[0].worksheet.svg,/材料 铝合金/);
assert.match(assemblyBook.pages[0].worksheet.svg,/技术要求/);
assert.match(assemblyBook.pages[0].worksheet.svg,/去除毛刺 &lt;样件&gt; 其余锐边倒钝/);
assert.match(assemblyBook.pages.at(-1).worksheet.svg,/装配明细（续）/);
assert.equal(assemblyBook.pages.every(page=>page.worksheet.paperScale===assemblyBook.pages[0].worksheet.paperScale),true);
assert.doesNotMatch(assemblyBook.pages[1].worksheet.svg,/data-sheet-print-mark/);
assert.match(draftSheetSVG(assemblyBook.pages[0].worksheet.svg,'A4'),/data-sheet-draft="true"/);
assert.doesNotMatch(assemblyBook.pages[0].worksheet.svg,/data-sheet-draft/);

const cutWithClip={...section,svg:'<svg viewBox="0 0 20 20"><defs><clipPath id="edge"><rect width="12" height="12"/></clipPath></defs><path d="M0 0H8" clip-path="url(#edge)"/></svg>'};
const details=[{id:'untrusted"',name:'视图 <A>',view:'top',crop:[0,0,.4,.35],zoom:2}];
const layered=sheetSVG(projection,'多剖视图',[{...mark,value:8192,review:'待复核'}],[cutWithClip,
  {...cutWithClip,name:'B–B 剖视图'}, {...cutWithClip,name:'不可绘制剖面',review:'待更新'},null],
  'A4',10,'fit',{showGuides:true,details});
assert.equal(layered.sectionScales.length,2);
assert.doesNotMatch(layered.svg,/81920|不可绘制剖面|untrusted/);
assert.match(layered.svg,/id="sheet-section-0-edge"/);
assert.match(layered.svg,/url\(#sheet-section-1-edge\)/);
assert.match(layered.svg,/D1 视图 &lt;A&gt;/);
assert.match(layered.svg,/data-sheet-projection-guides/);
assert.equal(normalizeDetail({view:'top',crop:[.8,0,.4,.2]}),null);
assert.deepEqual(clipLineToExtent({a:[-1,2],b:[8,2],visible:true},{x:1,y:0,width:6,height:4}),{a:[1,2],b:[7,2],visible:true});
assert.equal(clipLineToExtent({a:[-1,8],b:[8,8]}, {x:1,y:0,width:6,height:4}),null);

const n=(tag,attributes={},children=[],text='')=>({tag,attributes,children,text});
const vectorPage=n('svg',{viewBox:'0 0 297 210'},[
  n('defs',{},[n('pattern',{id:'cut',width:7,height:7,patternTransform:'rotate(45)'},[
    n('rect',{width:7,height:7,fill:'#f6eddb'}),n('line',{x2:0,y2:7,stroke:'#87603b'}),
  ])]),
  n('svg',{x:120,y:50,width:100,height:100,viewBox:'0 0 200 200'},[
    n('path',{d:'M20,20L160,20L160,160L20,160Z M60,60L80,60L80,80L60,80Z',fill:'url(#cut)','fill-rule':'evenodd',stroke:'#312425'}),
  ]),
  n('path',{d:'M20,40 A15 15 0 0 1 35,55',stroke:'#101010',fill:'none'}),
  n('line',{x1:40,y1:75,x2:60,y2:75,stroke:'#222','stroke-dasharray':'2.4 1.4'}),
  n('text',{x:20,y:20,'font-size':6},[],'视界工坊 50 mm'),
]);
const vector=Buffer.from(await vectorPDF([vectorPage],297,210).arrayBuffer()).toString('latin1');
assert.match(vector,/\/MediaBox \[0 0 841\.88976 595\.27559\]/);
assert.doesNotMatch(vector,/\/Subtype \/Image|DCTDecode/);
assert.match(vector,/W\* n/);
assert.match(vector,/ c\nS/);
assert.match(vector,/\[2\.4 1\.4\] 0 d/);
assert.match(vector,/<89C6> <89C6>/);
const vectorXref=Number(vector.match(/startxref\n(\d+)/)[1]);
assert.equal(vector.slice(vectorXref,vectorXref+4),'xref');

const clippedPage=n('svg',{viewBox:'0 0 297 210'},[
  n('defs',{},[n('clipPath',{id:'outside'},[n('path',{d:'M0 0H100V100H0Z M20 20H60V60H20Z','clip-rule':'evenodd'})])]),
  n('rect',{width:100,height:100,fill:'#ccc','clip-path':'url(#outside)'}),
]);
const clipped=Buffer.from(await vectorPDF([clippedPage],297,210).arrayBuffer()).toString('latin1');
assert.match(clipped,/20 20 m\n60 20 l\n60 60 l\n20 60 l\nh\nW\* n\n/);

const pdf = pdfFromJPEG(new Uint8Array([0xff,0xd8,0xff,0xd9]),420,297,1,1);
const bytes = new Uint8Array(await pdf.arrayBuffer());
const pdfText = Buffer.from(bytes).toString('latin1');
const xref = Number(pdfText.match(/startxref\n(\d+)/)[1]);
assert.equal(pdfText.slice(xref,xref+4),'xref');
assert.match(pdfText,/\/MediaBox \[0 0 1190\.55118 841\.88976\]/);
const offsets = [...pdfText.matchAll(/(\d{10}) 00000 n/g)].map(match=>Number(match[1]));
for (const [index,offset] of offsets.entries()) assert.ok(pdfText.slice(offset).startsWith(`${index+1} 0 obj`));
const payload={jpeg:new Uint8Array([0xff,0xd8,0xff,0xd9]),widthMM:297,heightMM:210,widthPixels:1,heightPixels:1};
assert.match(Buffer.from(await pdfFromJPEGPages([payload,payload]).arrayBuffer()).toString(),/\/Count 2 \/Kids \[3 0 R 6 0 R\]/);

const built=buildProject(newProject('cylinder'));
const model={...built,id:'preserved',name:'圆柱',builderState:built.state,workshopFrameOrigin:[-1,2,3],workshopAxes:[{kind:'shaft',point:[2,2,0],direction:[0,0,1],radius:2,depth:4}]};
const rebuilt=unpackWorkshopModel(structuredClone(packWorkshopModel(model)));
assert.equal(unpackWorkshopModel(packWorkshopModel(MODELS[0])),MODELS[0]);
assert.deepEqual(rebuilt.workshopFrameOrigin,model.workshopFrameOrigin);
assert.deepEqual(rebuilt.workshopAxes,model.workshopAxes);
assert.deepEqual(rebuilt.builderState,model.builderState);
assert.deepEqual(getProjectionData(rebuilt),getProjectionData(model));
built.geometry.dispose();
rebuilt.geometry.dispose();
console.log('PASS: measured geometry, project round-trip, paper stitching, A4/A3 scale, multiple sections, detail crops, stale-mark omission, and vector PDF hatches/arcs/text.');
