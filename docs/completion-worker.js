import {inferCandidates} from './completion-core.js?v=20261130-learning-v22';
self.onmessage=({data})=>{try{const result=inferCandidates(data.doc,data.resolution);const transfer=result.candidates.flatMap(c=>[c.bits.buffer,c.mask.bits.buffer]);self.postMessage({id:data.id,result},transfer);}catch(e){self.postMessage({id:data.id,error:e.message});}};
