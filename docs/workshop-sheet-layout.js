const BOX_EPSILON = .12;
const segmentBox = ({a,b}) => ({x:Math.min(a[0],b[0]),y:Math.min(a[1],b[1]),width:Math.abs(b[0]-a[0]),height:Math.abs(b[1]-a[1])});
const outset = (box,n) => ({x:box.x-n,y:box.y-n,width:box.width+2*n,height:box.height+2*n});
const outside = (box,frame) => box.x<frame.x-BOX_EPSILON||box.y<frame.y-BOX_EPSILON||
  box.x+box.width>frame.x+frame.width+BOX_EPSILON||box.y+box.height>frame.y+frame.height+BOX_EPSILON;

function overlap(a,b) {
  const x=Math.max(a.x,b.x),y=Math.max(a.y,b.y);
  const width=Math.min(a.x+a.width,b.x+b.width)-x;
  const height=Math.min(a.y+a.height,b.y+b.height)-y;
  return width>.22&&height>.22?{x,y,width,height}:null;
}

function intersectionInterval({a,b},box) {
  let start=0,end=1;
  for (let axis=0;axis<2;axis++) {
    const low=axis===0?box.x:box.y,high=low+(axis===0?box.width:box.height);
    const delta=b[axis]-a[axis];
    if (Math.abs(delta)<1e-8) {
      if(a[axis]<low||a[axis]>high)return null;
      continue;
    }
    const from=(low-a[axis])/delta,to=(high-a[axis])/delta;
    start=Math.max(start,Math.min(from,to));
    end=Math.min(end,Math.max(from,to));
    if (start>=end) return null;
  }
  return [start,end];
}

function crossesInk(segment,box) {
  const interval=intersectionInterval(segment,box);
  if(!interval)return false;
  const length=Math.hypot(segment.b[0]-segment.a[0],segment.b[1]-segment.a[1]);
  const [low,high]=interval.map(value=>value*length);
  if(high-low<.18)return false;
  if(!segment.dashes.length)return true;
  const cycle=segment.dashes.reduce((sum,dash)=>sum+dash,0);
  let edge=0;
  return segment.dashes.some((dash,index)=>{
    const start=edge;
    edge+=dash;
    if(index%2)return false;
    const restart=start+Math.floor((low-start)/cycle)*cycle;
    return [restart,restart+cycle].some(at=>Math.min(high,at+dash)-Math.max(low,at)>=.18);
  });
}

const labelCore=box=>{
  const dx=Math.min(.24,box.width*.12),dy=Math.min(.38,box.height*.15);
  return {x:box.x+dx,y:box.y+dy,width:box.width-2*dx,height:box.height-2*dy};
};

export function sheetLayoutFindings({frame,areas,views,marks,fixedLabels,lines}) {
  const findings=[];
  function checkBounds(item) {
    const escaped=item.shapes.find(shape=>outside(shape.box,frame));
    if(escaped) findings.push({type:'frame',item,box:escaped.box,part:escaped.part});
    for (const area of areas) {
      const entered=item.shapes.find(shape=>shape.segment
        ? crossesInk(shape.segment,outset(area.box,-.18)) : overlap(shape.box,area.box));
      if(entered) findings.push({type:'area',item,area:area.name,box:entered.box,part:entered.part});
    }
  }
  for(const view of views)checkBounds(view);
  for (const [index,item] of marks.entries()) {
    checkBounds(item);
    for (const label of item.labels) {
      const core=labelCore(label);
      const other=marks.slice(index+1).find(mark=>mark.labels.some(box=>overlap(core,labelCore(box))));
      const fixed=fixedLabels.find(({box})=>overlap(core,labelCore(box)));
      const line=lines.find(segment=>crossesInk(segment,outset(core,segment.stroke/2)));
      if(other) findings.push({type:'labels',item,other,box:label,part:'label'});
      if(fixed) findings.push({type:'fixed-label',item,where:fixed.name,box:label,part:'label'});
      if(line) findings.push({type:'line',item,where:line.name,box:label,part:'label'});
    }
  }
  return findings;
}

const viewNames={front:'主视图',top:'俯视图',left:'左视图'};
const areaNames={section:'剖视图区域',profile:'移出断面区域',detail:'局部详图区域',assembly:'装配明细表',title:'标题栏',requirements:'技术要求栏',ruler:'校准尺区域'};
const num=(node,key)=>Number(node.getAttribute(key));
const boxOf=node=>{
  const {x,y,width,height}=node.getBBox();
  return {x,y,width,height};
};

function lineSegments(node,name) {
  const stroke=num(node,'stroke-width');
  const pattern=(node.getAttribute('stroke-dasharray')??'').trim().split(/[ ,]+/).map(Number).filter(n=>n>0);
  const dashes=pattern.length%2?[...pattern,...pattern]:pattern;
  const ends=node.localName==='line'?[[num(node,'x1'),num(node,'y1')],[num(node,'x2'),num(node,'y2')]]
    : Array.from(node.points,({x,y})=>[x,y]);
  return ends.slice(1).map((b,index)=>({a:ends[index],b,stroke,dashes,name}));
}

function shapesOf(group,part,name) {
  return [...group.querySelectorAll('text, line, polyline, polygon, path, rect')].flatMap(shape=>{
    const role=part(shape);
    if(shape.localName==='line'||shape.localName==='polyline') {
      return lineSegments(shape,name).map(segment=>({segment,box:outset(segmentBox(segment),segment.stroke/2),part:role}));
    }
    const stroked=shape.localName!=='text'&&shape.hasAttribute('stroke');
    return [{box:outset(boxOf(shape),stroked?num(shape,'stroke-width')/2:0),part:role}];
  });
}

export function readSheetLayout(svg) {
  const frameNode=svg?.querySelector('[data-sheet-print-frame]');
  if(!frameNode)return null;
  const frame=outset(boxOf(frameNode),-num(frameNode,'stroke-width')/2);
  const areas=[...svg.querySelectorAll('[data-sheet-print-area]')].map(node=>({name:areaNames[node.dataset.sheetPrintArea],box:boxOf(node)}));
  const views=[...svg.querySelectorAll(':scope > g > [data-wk-view]')].map(group=>{
    const view=group.dataset.wkView;
    const name=viewNames[view];
    return {view,name,shapes:shapesOf(group,()=>null,`${name}的图线`)};
  });
  const marks=[...svg.querySelectorAll('[data-sheet-print-mark]')].map(group=>{
    const part=node=>node.hasAttribute('data-sheet-mark-label')?'label':'line';
    const shapes=shapesOf(group,part);
    return {index:Number(group.dataset.sheetPrintMark),shapes,labels:shapes.filter(shape=>shape.part==='label').map(shape=>shape.box)};
  });
  const fixedLabels=[...svg.querySelectorAll('[data-sheet-print-title], [data-wk-view] > text, [data-sheet-cut-source] text')].map(node=>({
    box:boxOf(node),name:node.closest('[data-wk-view]')?'视图名称':node.closest('[data-sheet-cut-source]')?'剖切编号':'图纸标题',
  }));
  const lines=views.flatMap(view=>view.shapes.flatMap(({segment})=>segment?[segment]:[]));
  for (const node of svg.querySelectorAll('[data-sheet-bore-centerlines] > line, [data-sheet-cut-source] > line, [data-sheet-cut-source] > polyline')) {
    lines.push(...lineSegments(node,node.closest('[data-sheet-cut-source]')?'剖切标记线':'孔中心线'));
  }
  return sheetLayoutFindings({frame,areas,views,marks,fixedLabels,lines});
}
