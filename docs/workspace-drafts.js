export const workspaceDraftIndexKey='view-lab-workspace-draft-index-v1';

const kinds={
  builder:{key:'view-lab-builder-draft-v1',address:'builder/draft',field:'name',label:'模型定制草稿',panels:['blocks','region','library']},
  completion:{key:'view-lab-completion-draft-v1',address:'completion/draft',field:'title',label:'两视图补图草稿',panels:['front','top','left']},
  intersection:{key:'view-lab-intersection-draft-v1',address:'intersection/draft',field:'title',label:'相贯线场景草稿',panels:['model','observe','critical','points','method','special','trace','boolean']},
  intersectionInput:{key:'view-lab-intersection-three-view-input-v1',address:'intersection/draft/input',field:'title',label:'相贯线三视图草稿',panels:['front','top','left']},
};

export const workspaceDraftKeys=Object.fromEntries(Object.entries(kinds).map(([kind,{key}])=>[kind,key]));
export const workspaceDraftKind=address=>Object.keys(kinds).find(kind=>kinds[kind].address===address)??null;

function checksum(text){
  let hash=2166136261;
  for(let i=0;i<text.length;i++)hash=Math.imul(hash^text.charCodeAt(i),16777619);
  return `${text.length}-${(hash>>>0).toString(36)}`;
}

function readIndex(store){
  try{return indexRecords(JSON.parse(store.getItem(workspaceDraftIndexKey)));}
  catch{return {};}
}

function indexRecords(data){
  return data?.version===1&&data.records&&typeof data.records==='object'?data.records:{};
}

function stampMatches(stamp,signature){
  return Boolean(stamp&&stamp.signature===signature&&Number.isSafeInteger(stamp.at)&&stamp.at>0&&stamp.at<=8640000000000000);
}

export function mergeWorkspaceDraftIndex(incoming,store=globalThis.localStorage){
  const existing=readIndex(store), imported=indexRecords(incoming), records={};
  for(const [kind,{key,panels}] of Object.entries(kinds)){
    const raw=store.getItem(key);
    if(!raw)continue;
    const signature=checksum(raw);
    const newest=[existing[kind],imported[kind]].filter(stamp=>stampMatches(stamp,signature)).sort((a,b)=>b.at-a.at)[0];
    if(newest)records[kind]={signature,at:newest.at,panel:panels.includes(newest.panel)?newest.panel:null};
  }
  return {version:1,records};
}

export function workspaceDrafts(store=globalThis.localStorage){
  const index=readIndex(store);
  return Object.entries(kinds).flatMap(([kind,spec])=>{
    try{
      const raw=store.getItem(spec.key);
      if(!raw)return [];
      const title=JSON.parse(raw)?.[spec.field];
      if(typeof title!=='string'||!title.trim())return [];
      const row=index[kind];
      const stamp=row&&stampMatches(row,checksum(raw));
      return [{kind,address:spec.address,label:spec.label,title:title.trim().slice(0,80),
        at:stamp?row.at:0,panel:stamp&&spec.panels.includes(row.panel)?row.panel:null}];
    }catch{return [];}
  });
}

export function createWorkspaceDraftWriter(kind,initial,store=globalThis.localStorage){
  const spec=kinds[kind];
  let saved=JSON.stringify(initial);
  return (value,panel)=>{
    const data=JSON.stringify(value);
    if(data===saved)return;
    store.setItem(spec.key,data);
    saved=data;
    try{
      const records=readIndex(store);
      records[kind]={at:Date.now(),signature:checksum(data),panel:spec.panels.includes(panel)?panel:null};
      store.setItem(workspaceDraftIndexKey,JSON.stringify({version:1,records}));
    }catch{ /* The saved draft remains available even when the date cannot be stored. */ }
  };
}
