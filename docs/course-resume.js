import {lessonInteractions, observationAddress, readObservation} from './course-links.js?v=20261201-learning-v28';
import {observationCase} from './course-context.js';

const DATABASE='view-lab-course-resume';
const STORE='experiments';
const JOURNAL='view-lab-course-resume-journal-v1';
const PERSONAL='lab/recent';
const MAX_PER_CHAPTER=4;
const JOURNAL_LIMIT=400000;
const supported=new Set(['lab','workshop','completion','builder','intersection','learn']);

export const personalLabResume=PERSONAL;

export function readResumeChapter(address) {
  const [route,id,extra]=String(address).split('/');
  return route==='resume'&&extra===undefined&&Object.hasOwn(lessonInteractions,id)?id:null;
}

export function experimentSlot(observation) {
  return observation?observationAddress(observation.id,{stage:observation.stage,coordinates:observation.coordinates,sleeve:observation.sleeve,
    feature:observation.feature,shaft:observation.shaft,returnAddress:observationCase(observation)?observation.returnAddress:null}):PERSONAL;
}

const encodeJournal=(_key,value) => {
  if (!(value instanceof Float32Array || value instanceof Uint32Array)) return value;
  if(value.byteLength>JOURNAL_LIMIT)throw new RangeError('Journal limit');
  return {bufferType:value instanceof Float32Array?'floats':'indices',values:Array.from(value)};
};

const decodeJournal=(key,value)=>{
  if(['__proto__','constructor','prototype'].includes(key))return undefined;
  if(value?.bufferType==='floats'&&Array.isArray(value.values))return new Float32Array(value.values);
  if(value?.bufferType==='indices'&&Array.isArray(value.values))return new Uint32Array(value.values);
  return value;
};

function normalize(record) {
  if(record?.version!==1||!Number.isFinite(record.at)||record.at<=0||record.at>8640000000000000||typeof record.address!=='string'||record.address.length>500||
     !supported.has(record.kind)||!record.payload||typeof record.payload!=='object')return null;
  if(record.address===PERSONAL&&record.kind==='lab'&&record.key===PERSONAL)return record;
  const target=readObservation(record.address);
  if(!target||target.page!==record.kind||experimentSlot(target)!==record.key)return null;
  return {...record,address:target.address,chapter:target.id};
}

export function createCourseResume() {
  const entries=new Map();
  let database=null;
  let durableAvailable=false;
  try {
    const raw=localStorage.getItem(JOURNAL);
    const entry=raw?.length<=JOURNAL_LIMIT?normalize(JSON.parse(raw,decodeJournal)):null;
    if(entry)entries.set(entry.key,entry);
  }catch{}

  function remember(raw) {
    const entry=normalize(raw);
    if(entry&&(!entries.has(entry.key)||entries.get(entry.key).at<=entry.at))entries.set(entry.key,entry);
  }

  const ready=typeof indexedDB==='undefined'?null:new Promise(resolve=>{
    let opening;
    try{opening=indexedDB.open(DATABASE,1);}
    catch{resolve();return;}
    opening.onupgradeneeded=()=>opening.result.createObjectStore(STORE,{keyPath:'key'});
    opening.onerror=opening.onblocked=()=>resolve();
    opening.onsuccess=()=>{
      database=opening.result;
      database.onversionchange=()=>{database.close();database=null;durableAvailable=false;};
      try{
        const load=database.transaction(STORE,'readonly').objectStore(STORE).getAll();
        load.onsuccess=()=>{
          for(const record of load.result)remember(record);
          const known=new Map(load.result.map(item=>[item.key,item.at]));
          for(const entry of entries.values())if((known.get(entry.key)??0)<entry.at)store(entry,[]);
          durableAvailable=true;
          resolve();
        };
        load.onerror=()=>resolve();
      }catch{resolve();}
    };
  });

  function journal(entry) {
    try{
      const encoded=JSON.stringify(entry,encodeJournal);
      if(encoded.length>JOURNAL_LIMIT)return false;
      localStorage.setItem(JOURNAL,encoded);
      return true;
    }catch{return false;}
  }

  function store(entry,expired) {
    if(!database)return false;
    try{
      const transaction=database.transaction(STORE,'readwrite');
      transaction.onerror=()=>{durableAvailable=false;};
      const records=transaction.objectStore(STORE);
      const previous=records.get(entry.key);
      previous.onsuccess=()=>{
        if((previous.result?.at??0)<=entry.at)records.put(entry);
      };
      for(const old of expired){
        const test=records.get(old.key);
        test.onsuccess=()=>{if((test.result?.at??Infinity)<=old.at)records.delete(old.key);};
      }
      return true;
    }catch{return false;}
  }

  function save(observation,kind,payload,{immediate=false,meaningful=true}={}) {
    const key=experimentSlot(observation);
    const at=Math.max(Date.now(),(entries.get(key)?.at??0)+1);
    const entry=normalize({version:1,key,kind,payload,at,meaningful,address:observation?observationAddress(observation.id,observation):PERSONAL});
    if(!entry)return false;
    remember(entry);
    const expired=entry.chapter?[...entries.values()].filter(item=>item.chapter===entry.chapter)
      .sort((a,b)=>b.at-a.at).slice(MAX_PER_CHAPTER):[];
    for(const item of expired)entries.delete(item.key);
    const queued=store(entry,expired);
    const journaled=(immediate||!queued||!durableAvailable)&&journal(entry);
    return queued||journaled;
  }

  async function records(){
    await ready;
    return structuredClone([...entries.values()]);
  }

  async function restore(input){
    await ready;
    if(!Array.isArray(input))return 0;
    const restored=new Map(entries);
    for(const raw of input.slice(0,125)){
      const entry=normalize(raw);
      if(entry&&entry.at>(restored.get(entry.key)?.at??0))restored.set(entry.key,entry);
    }
    const byChapter=new Map();
    for(const entry of restored.values()){
      if(!entry.chapter)continue;
      const group=byChapter.get(entry.chapter)??[];
      group.push(entry);byChapter.set(entry.chapter,group);
    }
    const expired=[...byChapter.values()].flatMap(group=>group.sort((a,b)=>b.at-a.at).slice(MAX_PER_CHAPTER));
    for(const entry of expired)restored.delete(entry.key);
    const changes=[...restored.values()].filter(entry=>entry.at>(entries.get(entry.key)?.at??0));
    if(database&&(changes.length||expired.length)){
      await new Promise((resolve,reject)=>{
        const writing=database.transaction(STORE,'readwrite'),table=writing.objectStore(STORE);
        for(const entry of changes){
          const previous=table.get(entry.key);
          previous.onsuccess=()=>{if((previous.result?.at??0)<entry.at)table.put(entry);};
        }
        for(const entry of expired){
          const previous=table.get(entry.key);
          previous.onsuccess=()=>{if((previous.result?.at??Infinity)<=entry.at)table.delete(entry.key);};
        }
        writing.oncomplete=resolve;
        writing.onabort=()=>reject(writing.error||new Error('无法将实验状态写入本地储存。'));
      });
    }else if(changes.length>1){
      throw new Error('本浏览器的实验数据库暂不可用，无法一次恢复多个实验位置。');
    }else if(changes.length&&!journal(changes[0])){
      throw new Error('此实验位置超过浏览器可恢复的储存空间。');
    }
    for(const entry of expired)entries.delete(entry.key);
    for(const entry of changes)remember(entry);
    return changes.length;
  }

  return {
    ready,records,restore,
    get:observation=>entries.get(experimentSlot(observation))??null,
    latest:id=>[...entries.values()].filter(entry=>entry.meaningful&&entry.chapter&&(!id||entry.chapter===id))
      .sort((a,b)=>b.at-a.at)[0]??null,
    save,
  };
}
