import {inferIntersectionInput} from './intersection-input-core.js?v=20261130-site-flow-v25';
self.onmessage=e=>{const {id,input}=e.data;try{self.postMessage({id,result:inferIntersectionInput(input)});}catch(error){self.postMessage({id,error:error.message});}};
