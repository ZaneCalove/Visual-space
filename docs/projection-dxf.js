import {drawingLinework} from './projection-geometry.js';

const viewNames={front:'FRONT',top:'TOP',left:'LEFT'};

export function projectionDXF(data,{mmPerUnit,hidden=true}={}) {
  const measured=Number.isFinite(mmPerUnit)&&mmPerUnit>0;
  const unit=measured?mmPerUnit:1;
  const {l,w,h}=data.d;
  const gap=Math.max(l,w,h)*.16;
  const offsets={front:[0,0],top:[0,-gap],left:[gap,0]};
  const stream=[];
  const code=(number,value)=>stream.push(String(number),String(value));
  const pairs=values=>values.forEach(([n,v])=>code(n,v));
  const begin=name=>pairs([[0,'SECTION'],[2,name]]);
  const end=()=>code(0,'ENDSEC');
  let next=256;
  const handle=()=>(next++).toString(16).toUpperCase();
  let tableOwner;
  const table=(name,count)=>{
    tableOwner=handle();
    pairs([[0,'TABLE'],[2,name],[5,tableOwner],[330,'0'],[100,'AcDbSymbolTable'],[70,count]]);
  };
  const endTable=()=>code(0,'ENDTAB');
  const entity=(name,layerName)=>pairs([[0,name],[5,handle()],[100,'AcDbEntity'],[8,layerName]]);
  const linetype=(name,description,pattern)=>{
    pairs([[0,'LTYPE'],[5,handle()],[330,tableOwner],[100,'AcDbSymbolTableRecord'],[100,'AcDbLinetypeTableRecord'],[2,name],[70,0],[3,description],[72,65],
      [73,pattern.length],[40,pattern.reduce((total,n)=>total+Math.abs(n),0)]]);
    for(const segment of pattern)pairs([[49,segment],[74,0]]);
  };
  const layer=(name,style,color)=>pairs([[0,'LAYER'],[5,handle()],[330,tableOwner],[100,'AcDbSymbolTableRecord'],[100,'AcDbLayerTableRecord'],[2,name],[70,0],[62,color],[6,style]]);
  begin('HEADER');
  pairs([[9,'$ACADVER'],[1,'AC1015'],[9,'$INSUNITS'],[70,measured?4:0],[9,'$MEASUREMENT'],[70,1],[9,'$LUNITS'],[70,2]]);
  end();
  begin('TABLES');
  table('LTYPE',2);
  linetype('CONTINUOUS','Continuous',[]);
  linetype('HIDDEN','Hidden edges',measured?[2,-1]:[.12,-.07]);
  endTable();
  table('LAYER',7);
  layer('0','CONTINUOUS',7);
  for(const name of Object.values(viewNames)){
    layer(name+'_VISIBLE','CONTINUOUS',7);
    layer(name+'_HIDDEN','HIDDEN',8);
  }
  endTable();
  end();
  begin('ENTITIES');
  const coord=n=>Number(n.toFixed(8));
  for(const [view,name] of Object.entries(viewNames)){
    const [dx,dy]=offsets[view];
    const transform=([x,y])=>[coord((dx+x)*unit),coord((dy-y)*unit)];
    const unique=new Map();
    for(const {a,b,visible} of drawingLinework(data.views[view])){
      const p=transform(a),q=transform(b);
      const ends=[p.join(','),q.join(',')];
      if(ends[0]===ends[1])continue;
      const key=ends.sort().join('|');
      if(!unique.has(key)||visible)unique.set(key,{p,q,visible});
    }
    for(const {p,q,visible} of unique.values()){
      if(!visible&&!hidden)continue;
      entity('LINE',name+(visible?'_VISIBLE':'_HIDDEN'));
      pairs([[100,'AcDbLine'],[10,p[0]],[20,p[1]],[30,0],[11,q[0]],[21,q[1]],[31,0]]);
    }
  }
  end();
  code(0,'EOF');
  return stream.join('\r\n')+'\r\n';
}
