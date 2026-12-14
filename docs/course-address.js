export const courseSections = Object.freeze([
  ['overview','本章概览'], ['experiments','本章实验'], ['concepts','知识讲解'],
  ['reasoning','作图推导'], ['method','解题方法'], ['example','例题详解'],
  ['pitfalls','常见错误'], ['checkpoints','工具校核'],
]);

const sectionNames = new Set(courseSections.map(([id])=>id));
export const isCourseSection = value => sectionNames.has(value);
export const isCourseItem = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(value);
export const isExperimentId = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value);

export const isCaseStep=value=>Number.isInteger(value)&&value>=0&&value<24;

export function courseAddress(chapterId, labId, {section,item,caseStep}={}) {
  const parameters = new URLSearchParams();
  if (isExperimentId(labId)) parameters.set('lab',labId);
  if (isCourseSection(section)) {
    parameters.set('section',section);
    if (isCourseItem(item)) parameters.set('item',item);
    if (isCourseItem(item)&&isCaseStep(caseStep))parameters.set('caseStep',caseStep);
  }
  const query = parameters.toString();
  return `course/${chapterId}${query?'?'+query:''}`;
}

export function parseCourseAddress(address) {
  if (typeof address !== 'string' || address.length>240) return null;
  const [path,query,extraQuery] = address.split('?');
  const [route,chapterId,extra] = path.split('/');
  if (route!=='course' || extra!==undefined || extraQuery!==undefined || !isExperimentId(chapterId)) return null;
  const parameters = new URLSearchParams(query);
  const lab = parameters.get('lab'), place = parameters.get('section'), anchor = parameters.get('item');
  const labId = isExperimentId(lab) ? lab : null;
  const section = isCourseSection(place) ? place : null;
  const item = section && isCourseItem(anchor) ? anchor : null;
  const raw=parameters.get('caseStep');
  const caseStep=item&&raw!==null&&/^\d{1,2}$/.test(raw)&&isCaseStep(Number(raw))?Number(raw):null;
  return {chapterId,labId,section,item,caseStep,address:courseAddress(chapterId,labId,{section,item,caseStep})};
}
