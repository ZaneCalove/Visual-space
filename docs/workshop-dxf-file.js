const signature='VIEWLAB';
const layers={
  '0':[7,.25],FRAME:[7,.35],TITLE:[7,.25],TEXT:[7,.18],
  FRONT_VISIBLE:[7,.45],TOP_VISIBLE:[7,.45],LEFT_VISIBLE:[7,.45],
  FRONT_HIDDEN:[8,.25,'HIDDEN'],TOP_HIDDEN:[8,.25,'HIDDEN'],LEFT_HIDDEN:[8,.25,'HIDDEN'],
  AXES:[8,.20,'CENTER'],MARKS:[7,.25],CUT_SOURCE:[7,.35],SECTION:[7,.30],
  SECTION_HATCH:[8,.13],DETAIL:[7,.30],ASSEMBLY:[7,.25],GUIDES:[8,.18,'HIDDEN'],CALIBRATION:[7,.25],
};
const styles={
  BYBLOCK:[],BYLAYER:[],CONTINUOUS:[],HIDDEN:[2.4,-1.4],CENTER:[3.7,-1,.55,-1],
};
const lineWeight=millimeters=>Math.round(millimeters*100);
const round=value=>Number(value.toFixed(7));
const validText=value=>String(value).replace(/[\x00-\x1f\x7f]/gu,' ');
const pos=(code,[x,y],z=true)=>[[code,round(x)],[code+10,round(y)],...(z?[[code+20,0]]:[])];
const origin=[[10,0],[20,0],[30,0]];

function bodyOf(entity) {
  switch(entity.type) {
    case 'LINE': return [[100,'AcDbLine'],...pos(10,entity.a),...pos(11,entity.b)];
    case 'CIRCLE': return [[100,'AcDbCircle'],...pos(10,entity.center),[40,round(entity.radius)]];
    case 'ARC': return [[100,'AcDbCircle'],...pos(10,entity.center),[40,round(entity.radius)],
      [100,'AcDbArc'],[50,round(entity.start)],[51,round(entity.end)]];
    case 'ELLIPSE': return [[100,'AcDbEllipse'],...pos(10,entity.center),...pos(11,entity.major),
      [40,round(entity.ratio)],[41,0],[42,2*Math.PI]];
    case 'LWPOLYLINE': return [[100,'AcDbPolyline'],[90,entity.points.length],[70,(entity.closed?1:0)|128],
      ...entity.points.flatMap(point=>pos(10,point,false))];
    case 'TEXT': return [[100,'AcDbText'],...pos(10,entity.at),[40,round(entity.height)],[1,validText(entity.text)],
      [7,signature],[50,round(entity.rotation??0)],[72,entity.align??0],...pos(11,entity.at),
      [100,'AcDbText'],[73,0]];
    case 'DIMENSION': return [[100,'AcDbDimension'],[2,entity.block],...pos(10,entity.definition),
      ...pos(11,entity.at),[70,entity.style|32|128],[71,5],[1,validText(entity.text)],[3,signature],
      [100,entity.subclass],...Object.entries(entity.points).flatMap(([code,point])=>pos(Number(code),point))];
    case 'HATCH': return hatchBody(entity);
    default:throw new Error('不支持的 DXF 图元。');
  }
}

function hatchBody({loops,angle,spacing,base=[0,0]}) {
  const solid=angle===undefined;
  const radians=(angle??0)*Math.PI/180;
  return [[100,'AcDbHatch'],...origin,[210,0],[220,0],[230,1],[2,solid?'SOLID':'VIEWLAB_SECTION'],
    [70,solid?1:0],[71,0],[91,loops.length],
    ...loops.flatMap(({points,hole})=>[[92,hole?2:3],[72,0],[73,1],[93,points.length],
      ...points.flatMap(point=>pos(10,point,false)),[97,0]]),
    [75,0],[76,solid?1:0],...solid?[]:[[52,0],[41,1],[77,0],[78,1],[53,round(angle)],
      [43,round(base[0])],[44,round(base[1])],[45,round(-Math.sin(radians)*spacing)],
      [46,round(Math.cos(radians)*spacing)],[79,0]],[98,0]];
}

export function engineeringDxf(entities,dimensions,measurementFactor=1) {
  const out=[];
  const push=(...pairs)=>pairs.forEach(([id,value])=>out.push(String(id),String(value)));
  let serial=0x100;
  const handle=()=> (serial++).toString(16).toUpperCase();
  const modelSpace='*Model_Space', paperSpace='*Paper_Space';
  const spaceIds=new Map([modelSpace,paperSpace,...dimensions.map(item=>item.name)].map(name=>[name,handle()]));
  const textStyleId=handle(), dimStyleId=handle();
  const section=(name,write)=>{push([0,'SECTION'],[2,name]);write();push([0,'ENDSEC']);};
  const table=(name,count,write,extra=[])=>{
    const id=handle();
    push([0,'TABLE'],[2,name],[5,id],[330,'0'],[100,'AcDbSymbolTable'],[70,count],...extra);
    write(id);push([0,'ENDTAB']);
  };
  const record=(name,id,subclass,owner,...rest)=>push([0,name],[name==='DIMSTYLE'?105:5,id],[330,owner],
    [100,'AcDbSymbolTableRecord'],[100,subclass],...rest);
  function entity(item,owner) {
    const layer=layers[item.layer]?item.layer:'MARKS';
    push([0,item.type],[5,handle()],[330,owner],[100,'AcDbEntity'],[8,layer],
      ...(item.linetype?[[6,item.linetype]]:[]),...bodyOf(item));
  }
  function block(name,items,anonymous=false) {
    const owner=spaceIds.get(name);
    push([0,'BLOCK'],[5,handle()],[330,owner],[100,'AcDbEntity'],[8,'0'],[100,'AcDbBlockBegin'],
      [2,name],[70,anonymous?1:0],...origin,[3,name],[1,'']);
    items.forEach(item=>entity(item,owner));
    push([0,'ENDBLK'],[5,handle()],[330,owner],[100,'AcDbEntity'],[8,'0'],[100,'AcDbBlockEnd']);
  }
  section('HEADER',()=>push([9,'$ACADVER'],[1,'AC1021'],[9,'$INSUNITS'],[70,4],[9,'$MEASUREMENT'],[70,1],
    [9,'$LUNITS'],[70,2],[9,'$LUPREC'],[70,3],[9,'$LWDISPLAY'],[290,1]));
  section('TABLES',()=>{
    table('LTYPE',Object.keys(styles).length,owner=>{
      for(const [name,pattern] of Object.entries(styles)){
        record('LTYPE',handle(),'AcDbLinetypeTableRecord',owner,[2,name],[70,0],[3,name],[72,65],
          [73,pattern.length],[40,pattern.reduce((sum,value)=>sum+Math.abs(value),0)],
          ...pattern.flatMap(value=>[[49,value],[74,0]]));
      }
    });
    table('LAYER',Object.keys(layers).length,owner=>{
      for(const [name,[aci,weight,lineType='CONTINUOUS']] of Object.entries(layers)){
        record('LAYER',handle(),'AcDbLayerTableRecord',owner,[2,name],[70,0],[62,aci],[6,lineType],[290,1],[370,lineWeight(weight)]);
      }
    });
    table('STYLE',1,owner=>{
      record('STYLE',textStyleId,'AcDbTextStyleTableRecord',owner,[2,signature],[70,0],[40,0],[41,1],[50,0],
        [71,0],[42,2.5],[3,'simsun.ttc'],[4,'']);
    });
    table('DIMSTYLE',1,owner=>{
      record('DIMSTYLE',dimStyleId,'AcDbDimStyleTableRecord',owner,[2,signature],[70,0],[40,1],[41,2.55],[42,.5],
        [44,1],[140,3],[144,measurementFactor],[147,1.2],[271,3],[277,2],[340,textStyleId]);
    },[[100,'AcDbDimStyleTable'],[71,1]]);
    table('BLOCK_RECORD',spaceIds.size,owner=>{
      for(const [name,id] of spaceIds)record('BLOCK_RECORD',id,'AcDbBlockTableRecord',owner,[2,name],[70,0],[280,1],[281,0]);
    });
  });
  section('BLOCKS',()=>{
    block(modelSpace,[]);block(paperSpace,[]);
    dimensions.forEach(({name,items})=>block(name,items,true));
  });
  section('ENTITIES',()=>entities.forEach(item=>entity(item,spaceIds.get(modelSpace))));
  push([0,'EOF']);
  return out.join('\r\n')+'\r\n';
}
