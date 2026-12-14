import {parseCourseAddress} from './course-address.js';

export const learningRecentKey='view-lab-learning-recent-v1';
const kinds=['reading','case','experiment','beginner'];
let memory={};

function safeAddress(kind,address){
  if(typeof address!=='string'||address.length>240)return null;
  if(kind==='beginner')return /^start\/(?:directions|alignment|ox|hidden)(?:\?y=(?:1|1\.25|1\.5|1\.75|2|2\.25|2\.5|2\.75|3))?$/.test(address)?address:null;
  const course=parseCourseAddress(address);
  if(!course||(kind==='experiment')!==Boolean(course.labId))return null;
  if(kind==='case'&&(!course.item||course.caseStep===null))return null;
  return course.address;
}

function read(){
  let records;
  try {
    const stored=JSON.parse(localStorage.getItem(learningRecentKey));
    if(stored?.version===1)records=stored.records;
  }catch{}
  return Object.fromEntries(kinds.flatMap(kind=>{
    const stored=records?.[kind];
    const address=safeAddress(kind,stored?.address);
    const value=address&&Number.isSafeInteger(stored.at)&&stored.at>0&&stored.at<=8640000000000000?{at:stored.at,address}:null;
    const latest=(memory[kind]?.at??0)>(value?.at??0)?memory[kind]:value;
    return latest?[[kind,latest]]:[];
  }));
}

export function recentLearningActivity(){
  return Object.entries(read()).map(([kind,entry])=>({kind,...entry}))
    .sort((first,second)=>second.at-first.at);
}

export function rememberLearningActivity(kind,rawAddress){
  if(!kinds.includes(kind))return;
  const address=safeAddress(kind,rawAddress);
  if(!address)return;
  const records=read();
  if(records[kind]?.address===address)return;
  memory={...records,[kind]:{address,at:Date.now()}};
  try{localStorage.setItem(learningRecentKey,JSON.stringify({version:1,records:memory}));}catch{}
}
