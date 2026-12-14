import {finalsFoundationGuide} from './finals-guide-foundations.js?v=20261208-v32';
import {finalsSolidGuides} from './finals-guide-solids.js?v=20261208-v32';
import {finalsCombinationGuide} from './finals-guide-combinations.js?v=20261208-v32';

export const finalsGuides=[finalsFoundationGuide,...finalsSolidGuides,finalsCombinationGuide];
export const finalsWalkthroughs=Object.assign({},...finalsGuides.map(guide=>guide.walkthroughs));

export function finalsSourceIncludesPage(pages,page){
  return String(pages).split(/[、,，;；]/).some(part=>{
    const bounds=part.trim().match(/^(\d+)(?:\s*[-–—至~～]\s*(\d+))?$/);
    return bounds&&page>=Number(bounds[1])&&page<=Number(bounds[2]??bounds[1]);
  });
}
