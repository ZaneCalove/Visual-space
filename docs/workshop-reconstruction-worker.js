import {reconstructThreeViews} from './workshop-reconstruction-core.js?v=20261202-v29';

self.addEventListener('message', ({data}) => {
  try {
    self.postMessage({...reconstructThreeViews(data.doc, data.precision, data.generate, data.hole), id: data.id, precision: data.precision});
  } catch (error) {
    self.postMessage({id: data.id, error: error.message});
  }
});
