import {MODELS,ModelViewer,projectionSVG,thumbnailSVG,prepareModelImport,getProjectionData,makeGeometry,dimensions,COLORS} from './engine.js?v=20261130-learning-v21-r2';
import {QUESTIONS,TOPICS} from './questions.js';
import {mountBuilder} from './builder.js?v=20261202-v29';
import {mountCompletion} from './completion.js?v=20261213-v33';
import {completionReview,finishCompletionReview,mountCompletionReview,readCompletionReviewAddress,saveCompletionReview} from './completion-review.js?v=20261130-learning-v22';
import {BRACKET_TRANSFER_STAGES,pickBracketFeature} from './bracket-transfer.js?v=20261130-learning-v22';
import {mountIntersection} from './intersection.js?v=20261202-v29';
import {mountWorkshop} from './workshop.js?v=20261202-v29';
import {courseAddress} from './course-address.js';
import {additionalObservations,attachCourseObservationCases,lessonObservations,observationMarkup} from './course-observations.js?v=20261201-learning-v28';
import {courseLessonIds,courseLessonTitle,getCourseLesson,mountCourse} from './course.js?v=20261202-v29';
import {observationCase} from './course-context.js';
import {recentLearningActivity,rememberLearningActivity} from './course-recent.js';
import {mountStudyPanel} from './course-study.js?v=20261201-learning-v28';
import {observationAddress,readObservation,relatedCourseChapter} from './course-links.js?v=20261201-learning-v28';
import {courseModelDemo} from './course-model-demo.js?v=20261129-course-audit';
import {createCourseResume,experimentSlot,personalLabResume,readResumeChapter} from './course-resume.js?v=20261201-learning-v28';
import {courseProgressMarkup,mergeCourseProgress,normalizeCourseProgress,readCourseAddress,recordCourseProgress} from './course-progress.js?v=20261201-learning-v28';
import {createProjectionInspection,mountProjectionInspector} from './projection-inspector.js?v=20261130-workbench-v24';
import {disposeMeshImport} from './model-import.js?v=20261202-v29';
import {mountModelImportSetup} from './model-import-ui.js?v=20261130-site-flow-v25';
import {projectionDXF} from './projection-dxf.js?v=20261202-v28';
import {mountProjectLibrary,saveLibraryProject} from './project-library.js?v=20261202-v28';
import {isLibraryProjectId,openWorkshopProjects,packWorkshopModel,unpackWorkshopModel} from './workshop-projects.js?v=20261202-v29';
import {bracketName,createBracketExample} from './bracket-example.js?v=20261130-workbench-v24';
import {beginnerModel,beginnerStep,beginnerPoint,beginnerHiddenEdge,beginnerLabAddress,beginnerPathAddress,mountBeginnerPath,readBeginnerPathAddress,readBeginnerLabAddress} from './beginner-path.js?v=20261130-site-flow-v25';
import {mountObservationNoteComposer,mountObservationNotes,observationNotesMarkup,observationNoteMarkup} from './observation-notes.js?v=20261130-workbench-v24';
import {exportEmbeddedCourseLabs,findCourseExperiment,importEmbeddedCourseLabs} from './course-labs.js?v=20261202-v29';
import {createContextualCutHandoff,createGuideSleeveHandoff,createShaftWorkshopHandoff} from './course-workshop-demo.js?v=20261201-learning-v28';
import {courseIntersectionStudy} from './course-scene-demo.js?v=20261201-learning-v28';
import {exportSiteBackup, projectSourceDraftKey, readSiteBackup, restoreSiteDrafts, restoreSiteProjects, siteBackupLimit} from './site-backup.js?v=20261208-v32';
import {workspaceDraftKind,workspaceDrafts} from './workspace-drafts.js';
import {showMeshDiagnostics} from './mesh-diagnostics-panel.js';
import {finalsRecentActivity,mountFinals,readFinalsAddress} from './finals.js?v=20261208-v32';
import {seatIntro,seatModel,seatControls,seatExplanation,seatAddress,bindSeat} from './seat-lab.js';
import {readDemoAddress} from './demo-links.js';
import {mountPlaneFold,openPlaneFold} from './fold-lab.js';
import {mountLineMeasure,openLineMeasure} from './measurement-lab.js';
import {learningDesk,addNavigationArt} from './workspace-links.js';
import {cleanBookmarks,mergeBookmarks,quickLessonAddress,quickLessonIndex,studyTarget} from './study-index.js';
import {mountFinder,bookmarkSection} from './study-finder.js';
import {labPanes,validLabPane,installLabFocus,labButtons,labPointControls,updateLabPointControls,moveLabPoint} from './lab-study.js';
let builderCleanup=null,completionCleanup=null,intersectionCleanup=null,workshopCleanup=null,workshopHandoff=null;
let projectLibraryCleanup=null,importCleanup=null,inspector=null,labState=null;
let beginnerLab=null,beginnerReturn=null,observationNotesCleanup=null;
let courseReadingCleanup=null,labWindowCleanup=null;
const bracketInspections=new WeakMap();
let labPane='scene';
let pendingModelImport=0;
const $=(s,root=document)=>root.querySelector(s), $$=(s,root=document)=>[...root.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const STORAGE='view-lab-progress-v1';
let db={version:1,attempts:[],wrong:{},completedLessons:[],drawings:[],courseProgress:{}};
try{const saved=JSON.parse(localStorage.getItem(STORAGE));if(saved?.version===1&&Array.isArray(saved.attempts)&&saved.wrong&&typeof saved.wrong==='object')db={...db,...saved};}catch{}
db.courseProgress=normalizeCourseProgress(db.courseProgress);
db.bookmarks=cleanBookmarks(db.bookmarks);
if(!Array.isArray(db.completedLessons))db.completedLessons=[];
if(!Array.isArray(db.drawings))db.drawings=[];
let page='lab',model=MODELS[0],viewer=null,lesson=0,animTime=100,animTimer=null,animPlaying=false;
let activeAddress='';
let settings={guides:true,hidden:true,point:false,wire:false},point={x:1,y:1,z:2};
let observation=null, personalView=null, readingPosition=null;
let studyReport=null, openStudyTool=null;
const studySteps=new Map();
const studyDrafts=new Map();
const studyWorkshopDrafts=new Map();
const courseResume=createCourseResume(),engagedExperiments=new Set(),packedLabModels=new WeakMap();
let pendingLabSave=null,restoringAtStart=true;
const names={home:'首页',measure:'实长与倾角',unfold:'三面投影展开',workshop:'工程制图工具',intersection:'相贯线实验室',completion:'两视图补全',builder:'模型定制工坊',lab:'投影实验室',start:'三视图入门',course:'课程讲义',finals:'期末备考',learn:'知识小课堂',progress:'我的进步',projects:'我的工程',models:'模型库'};
const workshopEntrypoints=new Set(['views','contour','expression','reconstruction','modeling','net','sheet']);
const content=$('#main-content');
addNavigationArt($('#site-navigation').closest?.('.sidebar')??document);
const courseReference=$('#course-reference');
const courseBridge=$('#course-bridge');
function today(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
function save(){
  try{localStorage.setItem(STORAGE,JSON.stringify(db));}
  catch{toast('当前浏览器无法保存，请导出学习记录备份。');return false;}
  updateShell();return true;
}
const currentStudyPage=()=>page==='learn'&&!observation?quickLessonAddress(lesson):activeAddress;
const finder=mountFinder({
  current:currentStudyPage,pins:()=>db.bookmarks,navigate,toast,
  toggle:address=>{
    const prev=db.bookmarks;
    db.bookmarks=prev.includes(address)?prev.filter(s=>s!==address):[address,...prev];
    if(save())return true;
    db.bookmarks=prev;
    return false;
  }
});
function replaceLocation(){
  history.replaceState(history.state,'','#'+activeAddress);
  finder.refresh();
}
function updateShell(){ document.title=`${names[page]??'视界工坊'} · 视界工坊`; }
function toast(message){const el=$('#toast');el.textContent=message;el.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('show'),3300);}
function heading(eyebrow,title,desc,actions=''){return `<div class="page-heading"><div>${eyebrow?`<div class="eyebrow">${eyebrow}</div>`:''}<h1>${title}</h1><p>${desc}</p></div>${actions?`<div class="heading-action">${actions}</div>`:''}</div>`;}
let selectedRule=null;
const studyFocus=installLabFocus({getPane:()=>labPane,setPane:showLabPane,resize:()=>viewer?.resize()});
function cleanup(){labWindowCleanup?.();labWindowCleanup=null;studyFocus.clear();selectedRule=null;courseReadingCleanup?.();courseReadingCleanup=null;workshopCleanup?.();workshopCleanup=null;intersectionCleanup?.();intersectionCleanup=null;completionCleanup?.();completionCleanup=null;builderCleanup?.();builderCleanup=null;projectLibraryCleanup?.();projectLibraryCleanup=null;observationNotesCleanup?.();observationNotesCleanup=null;inspector?.dispose();inspector=null;viewer?.dispose();viewer=null;clearInterval(animTimer);animTimer=null;animPlaying=false;}
function workshopStudyKey(observation){
  return experimentSlot(observation);
}
function canOpenObservationStage(example){
  if(!example.stage||example.sleeve||example.shaft)return true;
  if(example.stage==='lab')return observation?.id===example.id;
  const key=workshopStudyKey(example);
  return example.id==='point-line-plane'||
    studyWorkshopDrafts.has(key)||courseResume.get(example)?.kind==='workshop'||
    (observation?.id===example.id&&(
      workshopHandoff?.model||
      (observation.stage==='workshop'&&workshopStudyKey(observation)===key)
    ));
}
function completionExample(address){
  if(address==='completion/example')return 'top';
  return /^completion\/example\/(left|front)$/.exec(address)?.[1]??null;
}
function resolveAddress(address){
  if(!address)return 'home';
  if(completionExample(address)||seatAddress(address)||quickLessonIndex(address)!==null||readDemoAddress(address))return address;
  if(address==='finals'||address.startsWith('finals/'))return readFinalsAddress(address)?.address??'finals';
  if(workspaceDraftKind(address))return address;
  if(address===personalLabResume||readResumeChapter(address))return address;
  if(readCompletionReviewAddress(address))return address;
  const example=readObservation(address);
  if(example)return canOpenObservationStage(example)
    ? example.address
    : observationAddress(example.id,{...example,stage:null});
  const chapter=readCourseAddress(address);
  if(chapter)return chapter.address;
  const beginner=readBeginnerLabAddress(address);
  if(beginner)return beginner.address;
  const beginnerPath=readBeginnerPathAddress(address);
  if(beginnerPath)return beginnerPath.address;
  const [route,detail,...extra]=address.split('/');
  if(!Object.hasOwn(names,route))return 'lab';
  if(['lab','workshop','builder','intersection'].includes(route)&&detail==='project'&&extra.length===1&&isLibraryProjectId(extra[0]))return `${route}/project/${extra[0]}`;
  if(!extra.length&&(route==='lab'||route==='workshop')&&detail==='bracket')return `${route}/bracket`;
  if(!extra.length&&route==='workshop'&&workshopEntrypoints.has(detail))return `${route}/${detail}`;
  return route;
}

function saveChapterProgress(chapterId,update){
  if(recordCourseProgress(db.courseProgress,chapterId,update))save();
}

function recordGuidedExperiment(engaged=false){
  if(!observation)return;
  saveChapterProgress(observation.id,{experiment:{scope:'guided',id:page},engaged});
  if(engaged){engagedExperiments.add(experimentSlot(observation));if(page==='lab')scheduleLabSave();}
}

function recordStudyCheckpoint(step){
  if(!observation||!Number.isInteger(step)||step<0)return;
  observation.step=step;
  saveChapterProgress(observation.id,{checkpoint:observationAddress(observation.id,observation)});
  const saved=courseResume.get(observation);
  if(saved?.meaningful)storeExperiment(observation,saved.kind,saved.payload);
  if(page==='lab')scheduleLabSave();
}

function storeExperiment(scope,kind,payload,{immediate=false}={}){
  const meaningful=!scope||engagedExperiments.has(experimentSlot(scope))||courseResume.get(scope)?.meaningful===true;
  return courseResume.save(scope,kind,payload,{immediate,meaningful});
}
function updateObservation(next){
  const sameExample=observation&&next&&observation.id===next.id&&
    JSON.stringify(observation.coordinates)===JSON.stringify(next.coordinates);
  if(sameExample){
    observation={...next,descriptor:observation.descriptor};
    return;
  }
  if(personalView){
    observation.descriptor?.model?.geometry?.dispose();
    ({model,settings,point,lesson,animTime,teachingPoint,labPane,labState}=personalView);
  }
  personalView=null;
  observation=null;
  if(!next)return;
  personalView={model,settings,point,lesson,animTime,teachingPoint,labPane,labState};
  labPane='scene';
  labState=null;
  const descriptor=courseModelDemo(next.id,next.coordinates);
  observation={...next,descriptor};
  model=descriptor?.model ?? MODELS[0];
  settings={guides:true,hidden:true,point:Boolean(descriptor?.labPoint),wire:false};
  teachingPoint={...teachingPoint};
  lesson=descriptor?.lessonIndex ?? lesson;
  animTime=100;
}

function showRelatedChapter(id){
  courseReference.hidden=!id||Boolean(observation);
  if(!id)return;
  courseReference.href='#course/'+id;
  const title=courseLessonTitle(id);
  courseReference.title=title;
  courseReference.setAttribute('aria-label','查看相关讲义 · '+title);
}

function renderCourseBridge(){
  showRelatedChapter(relatedCourseChapter(page));
  courseBridge.hidden=!observation;
  courseBridge.parentElement.classList.toggle('has-course-study',Boolean(observation));
  studyReport=null;
  openStudyTool=null;
  if(!observation){courseBridge.replaceChildren();return;}
  const {id,interaction,stage,coordinates,descriptor}=observation;
  const linked=observationCase(observation);
  const stepKey=experimentSlot(observation);
  const tools=[];
  if(page==='workshop'){
    if(id==='missing-view'&&stage==='workshop'){
      const project=studyWorkshopDrafts.get(workshopStudyKey(observation))??courseResume.get(observation)?.payload?.project;
      const rawViews=workshopHandoff?.model ? workshopHandoff.completion : project?.states.completion;
      tools.push(['resume-completion','返回补图台']);
      if(rawViews)tools.push(['completion','查看原稿']);
    }
    tools.push(['views','看剖切与投影'],['sheet','看标注与图纸']);
  }else if(page==='lab')tools.push(['send-to-sheet','带当前模型去量图']);
  studyReport=mountStudyPanel(courseBridge,{
    lesson:getCourseLesson(id),interaction,stage,step:observation.step ?? studySteps.get(stepKey),
    stepChanged:value=>{studySteps.set(stepKey,value);observation.step=value;},tools,
    stepOpened:recordStudyCheckpoint,returnAddress:observation.returnAddress,caseContext:observation.sleeve,linkedCase:linked,shaft:observation.shaft,
    coordinates:page==='lab'&&descriptor?.labPoint ? coordinates ?? {x:32,y:18,z:24} : null,
    applyCoordinates:applyCourseCoordinates,
  });
  if(page==='workshop'){
    for(const button of $$('[data-study-tool]:not([data-study-tool="resume-completion"])',courseBridge))button.disabled=true;
  }
}

function navigate(next,{lessonIndex}={}){
  finder.dismiss();
  let requested=resolveAddress(next);
  const resumeChapter=readResumeChapter(requested);
  const savedStep=resumeChapter?courseResume.latest(resumeChapter):null;
  const personalResume=requested===personalLabResume;
  const reloaded=restoringAtStart&&performance.getEntriesByType('navigation')[0]?.type==='reload';
  if(resumeChapter)requested=savedStep?.address??observationAddress(resumeChapter);
  if(personalResume)requested='lab';
  if(reloaded&&!resumeChapter&&!personalResume){
    const exact=readObservation(requested);
    if(exact)requested=courseResume.get(exact)?.address??requested;
  }
  const reviewRoute=readCompletionReviewAddress(requested);
  const snapshot=reviewRoute?.mode==='return'?completionReview(reviewRoute.id):null;
  const resume=snapshot&&!snapshot.resumed?snapshot:null;
  const address=resume?resolveAddress(resume.origin):requested;
  const [addressPage,detail]=address.split('/');
  const nextObservation=readObservation(address);
  const route=nextObservation?.page ?? addressPage;
  const nextChapter=readCourseAddress(address);
  const chapterId=route==='course' ? nextChapter?.chapterId ?? courseLessonIds[0] : null;
  if(page==='course'&&nextObservation){
    readingPosition={id:nextObservation.id,top:window.scrollY};
  }
  const returning=route==='course'&&observation&&chapterId===observation.id;
  const previousCoordinates=returning?observation.coordinates:null;
  const scrollTop=returning&&readingPosition?.id===observation.id?readingPosition.top:0;
  const focusChapter=route==='course'&&activeAddress!==address&&(page==='course'||returning);
  flushLabSave(true);
  if(observation&&page==='learn')storeLearnState(observation,true);
  cleanup();
  leaveBeginnerLab();
  updateObservation(nextObservation);
  const resumedExperiment=nextObservation?courseResume.get(nextObservation):null;
  if(route==='lab'&&(resumedExperiment?.kind==='lab'||personalResume||restoringAtStart&&address==='lab')){
    const copy=resumedExperiment??courseResume.get(null);
    if(copy?.kind==='lab')restoreLabExperiment(copy);
  }
  if(route==='learn'&&resumedExperiment?.kind==='learn'){
    const state=resumedExperiment.payload;
    if(['x','y','z'].every(key=>Number.isFinite(state.point?.[key])&&state.point[key]>=5&&state.point[key]<=40))teachingPoint={...state.point};
  }
  const beginner=readBeginnerLabAddress(address);
  const seat=seatAddress(address);
  if(seat?.page==='lab'){
    beginnerReturn={model,settings,point,labState,animTime,labPane};
    beginnerLab=seat;
    model=seatModel(seat.depth);
    labState=null;
    settings={guides:true,hidden:true,point:false,wire:false};
    labPane='scene';
    animTime=100;
  }else if(beginner){
    beginnerReturn={model,settings,point,labState,animTime,labPane};
    beginnerLab=beginner;
    if(beginner.id==='ox')selectedRule='ox';
    model=beginnerModel;
    labState=null;
    settings={guides:true,hidden:true,point:beginner.id==='alignment'||beginner.id==='ox',wire:false};
    labPane=beginner.id==='directions'?'scene':'views';
    animTime=100;
  }
  if(quickLessonIndex(address)!==null)lesson=quickLessonIndex(address);
  else if(lessonIndex!==undefined)lesson=lessonIndex;
  page=route;
  activeAddress=address;
  finder.refresh();
  if(resume||resumeChapter||personalResume)history.replaceState(history.state,'','#'+address);
  else if(location.hash!=='#'+address)location.hash=address;
  $$('.nav-item').forEach(button=>{
    const isCurrent=button.dataset.page===(page==='workshop'&&address==='workshop/contour'?'workshop/contour':['measure','unfold'].includes(page)?'lab':page);
    button.classList.toggle('active',isCurrent);
    if(isCurrent)button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  });
  $('#breadcrumb').textContent=address==='workshop/contour'?'截交线实验室':names[page];
  setNavigationOpen(false);
  if(chapterId)saveChapterProgress(chapterId,{opened:true});
  renderCourseBridge();
  render(nextObservation ? (nextObservation.stage==='workshop' ? workshopHandoff?.tool ?? 'views' : nextObservation.interaction.tool) : chapterId ?? detail,
    {focus:focusChapter,coordinates:previousCoordinates,labId:nextChapter?.labId,section:nextChapter?.section,item:nextChapter?.item,caseStep:nextChapter?.caseStep,resume,
      restoredExperiment:resumedExperiment,isRead:id=>Boolean(db.courseProgress[id]?.reading?.done)});
  recordGuidedExperiment();
  restoringAtStart=false;
  if(!nextChapter?.labId&&!nextChapter?.section)window.scrollTo({top:scrollTop,behavior:'instant'});
}

function leaveBeginnerLab(){
  if(!beginnerReturn)return;
  ({model,settings,point,labState,animTime,labPane}=beginnerReturn);
  beginnerLab=null;
  beginnerReturn=null;
}

function openModelInWorkshop(next,completion=null,tool='views',origin=null,updateProjectId=null,sourceRevision=null){
  if(next.id==='teaching-bracket'&&!observation){
    workshopHandoff={...createBracketExample()};
    navigate('workshop/bracket');
    return;
  }
  workshopHandoff={model:next,tool,completion,unit:next.mmPerUnit,origin,updateProjectId,sourceRevision};
  if(observation){
    workshopHandoff.unit=10;
    navigate(observationAddress(observation.id,{...observation,stage:'workshop'}));
  }else navigate(updateProjectId?`workshop/project/${updateProjectId}`:'workshop');
}

function applyCourseCoordinates(coordinates){
  if(page!=='lab'||observation?.id!=='first-angle')return;
  const next=readObservation(observationAddress(observation.id,{...observation,coordinates}));
  if(!next?.coordinates)return;
  const previousModel=observation.descriptor?.model;
  const previousCoordinates=observation.coordinates ?? {x:32,y:18,z:24};
  const changed=['x','y','z'].some(axis=>next.coordinates[axis]!==previousCoordinates[axis]);
  const descriptor=courseModelDemo(next.id,next.coordinates);
  observation={...next,descriptor};
  activeAddress=next.address;
  replaceLocation();
  model=descriptor.model;
  settings.point=true;
  clearInterval(animTimer);
  animPlaying=false;
  animTime=100;
  viewer?.setModel(model);
  inspector?.setModel(model,viewer);
  viewer?.wire(settings.wire);
  previousModel?.geometry?.dispose();
  const title=$('.workspace-bar .bar-title');
  if(title)title.innerHTML=esc(model.name)+'<span class="tag">讲义模型</span>';
  setCameraSelection('iso');
  const play=$('[data-action="play"]');
  if(play)play.textContent='▷ 播放投影动画';
  $('[data-setting="point"]').checked=true;
  syncPoint();
  updateProjection();
  reportLab();
  if(changed)recordGuidedExperiment(true);
  recordStudyCheckpoint(observation.step);
}

courseBridge.addEventListener('click',event=>{
  const tool=event.target.closest('[data-study-tool]')?.dataset.studyTool;
  if(!tool||!observation)return;
  if(tool==='resume-completion')navigate(observationAddress(observation.id,{...observation,stage:null}));
  else if(tool==='send-to-sheet')openModelInWorkshop(model,null,'sheet');
  else openStudyTool?.(tool);
});

function useLabModel(next){
  leaveBeginnerLab();
  model=next;
  animTime=100;
  labState=null;
  labPane='scene';
  if(observation&&page==='lab'){
    cleanup();
    renderCourseBridge();
    renderLab();
  }else if(observation?.id==='solids')navigate(observationAddress('solids',{stage:'lab'}));
  else navigate('lab');
}

function snapshotCamera() {
  return viewer?{
    position:viewer.camera.position.toArray(),target:viewer.controls.target.toArray(),
    up:viewer.camera.up.toArray(),zoom:viewer.camera.zoom,
  }:null;
}

function restoreCamera(camera) {
  const vector=value=>Array.isArray(value)&&value.length===3&&value.every(n=>Number.isFinite(n)&&Math.abs(n)<1e6);
  if(!viewer||!vector(camera?.position)||!vector(camera.target)||!vector(camera.up)||
    !camera.up.some(Boolean)||!camera.position.some((n,i)=>n!==camera.target[i])||!Number.isFinite(camera.zoom))return;
  viewer.camera.up.fromArray(camera.up).normalize();
  viewer.camera.position.fromArray(camera.position);
  viewer.controls.target.fromArray(camera.target);
  viewer.camera.zoom=Math.max(viewer.controls.minZoom,Math.min(viewer.controls.maxZoom,camera.zoom));
  viewer.camera.updateProjectionMatrix();
  viewer.camera.lookAt(viewer.controls.target);
  viewer.controls.update();
  for(const control of $$('[data-camera]'))control.classList.remove('active');
}

async function openLabProject(id) {
  const target=activeAddress;
  content.innerHTML='<p class="content-card" role="status">正在恢复投影观察…</p>';
  try {
    const store=await openWorkshopProjects();
    let record;
    try { record=await store.load(id); }
    finally { store.close(); }
    if(activeAddress!==target)return;
    const next=unpackWorkshopModel(record?.model);
    if(!next)throw new Error('此浏览器中找不到可观察的工程模型。可在「我的工程」导入备份。');
    model=next;
    labState=record.origin?.page==='lab'?record.origin.state:null;
    if((labState?.calibrated||Number.isFinite(model.mmPerUnit))&&record.unit&&model.geometry)model.mmPerUnit=record.unit;
    if(validLabPane(labState?.pane))labPane=labState.pane;
    else labPane='scene';
    const reference=labState?.referenceFrame;
    if(reference&&['l','w','h'].every(key=>Number.isFinite(reference[key])&&reference[key]>=.001&&reference[key]<=1000)){
      model={...model,projectionFrame:reference};
    }
    settings=Object.fromEntries(Object.keys(settings).map(key=>[key,
      typeof labState?.settings?.[key]==='boolean'?labState.settings[key]:({guides:true,hidden:true,point:false,wire:false})[key]]));
    animTime=typeof labState?.animTime==='number'?Math.max(0,Math.min(100,labState.animTime)):100;
    renderLab();
    restoreCamera(labState?.camera);
    const note=observationNoteMarkup(record);
    if(note)$('.projection-studio')?.insertAdjacentHTML('beforebegin',note);
  } catch(error) {
    if(activeAddress===target)content.innerHTML=`<section class="content-card"><h1>未能打开工程</h1><p>${esc(error.message)}</p><button data-page="projects">打开我的工程</button></section>`;
  }
}

function openLibraryProject(record) {
  if(record.origin?.page==='lab'&&record.model)navigate(`lab/project/${record.id}`);
  else if(record.model)navigate(`workshop/project/${record.id}`);
  else if(['builder','intersection'].includes(record.origin?.page)&&record.origin.state)navigate(`${record.origin.page}/project/${record.id}`);
  else if(Object.hasOwn(names,record.origin?.page))navigate(record.origin.page);
}

function pickLibraryModel(next,{unit,record}={}) {
  if(observation)navigate('lab');
  if(unit&&next.geometry&&(record?.origin?.page==='workshop'||Number.isFinite(next.mmPerUnit)))next.mmPerUnit=unit;
  useLabModel(next);
}

function useBuilderModel(next){
  useLabModel(next);
  toast('已载入模型，三视图与投影动画可以直接使用。');
}

function getSourceDrafts(){
 try{const drafts=JSON.parse(localStorage.getItem(projectSourceDraftKey));return drafts&&typeof drafts==='object'&&!Array.isArray(drafts)?drafts:{};}catch{return {};}
}
function keepSourceDraft(id,revision,state){
 try{
  const drafts=getSourceDrafts();
  drafts[id]={revision,state,updated:Date.now()};
  const recent=Object.fromEntries(Object.entries(drafts).sort((a,b)=>b[1].updated-a[1].updated).slice(0,8));
  localStorage.setItem(projectSourceDraftKey,JSON.stringify(recent));
 }catch{toast('来源草稿存储空间不足，可在实验室中导出。');}
}
async function openProjectSource(source,id){
 const address=activeAddress;
 content.textContent='正在打开原工程的可编辑来源…';
 try{
  const connection=await openWorkshopProjects();
  let record;
  try{record=await connection.load(id);}finally{connection.close();}
  if(activeAddress!==address)return;
  if(!record)throw new Error('当前浏览器找不到原工程。');
  const draft=getSourceDrafts()[id];
  const restored=draft?.revision===record.revision?draft.state:null;
  const recovery=record.origin?.state?.recovery;
  const continueProject=record.model?()=>navigate(`workshop/project/${id}`):null;
  const preserveRecovery=origin=>recovery&&origin?{...origin,state:{...origin.state,recovery}}:origin;
  if(source==='intersection'){
   const state=restored??record.origin?.state;
   if(record.origin?.page!=='intersection'||!state?.scene)throw new Error('该工程没有可编辑的相贯线场景。');
   intersectionCleanup=mountIntersection(content,{toast,initialStudy:state,onReturnProject:continueProject,onProjectDraft:state=>keepSourceDraft(id,record.revision,state),
     onUseModel:(next,completion,tool,origin)=>openModelInWorkshop(next,completion,tool,preserveRecovery(origin),id,record.revision)});
  }else{
   const initial=restored?.builder??record.model?.builderState??record.origin?.state?.builder;
   if(!initial)throw new Error('该工程没有可编辑的定制方块或曲面原型记录。');
   builderCleanup=mountBuilder(content,{initial,draftKey:null,toast,onUse:useBuilderModel,onReturnProject:continueProject,
     onStateChange:builder=>keepSourceDraft(id,record.revision,{builder}),
     onOpenWorkshop:next=>openModelInWorkshop(next,null,'modeling',preserveRecovery({page:'builder',address:'builder',state:{builder:next.builderState}}),id,record.revision)});
  }
  if(recovery||!continueProject){
   const version=Number.isSafeInteger(recovery?.revision)?`原工程第 ${recovery.revision} 版`:'原版本未知';
   content.insertAdjacentHTML('afterbegin',`<div class="content-card source-recovery-note">${recovery?`<p>恢复草稿副本 · ${esc(recovery.name||'原工程')} · ${version}</p>`:''}<a href="#projects">返回我的工程</a></div>`);
  }
 }catch(error){
  if(activeAddress!==address)return;
  content.innerHTML=`<section class="content-card"><h1>暂时无法打开来源</h1><p>${esc(error.message)}</p><a href="#workshop/project/${id}">返回制图工程</a></section>`;
 }
}
function render(detail,courseOptions){
  const courseDemo=observation?.id;
  const address=activeAddress;
  const draftKind=workspaceDraftKind(address);
  const draftPanel=draftKind?workspaceDrafts().find(draft=>draft.kind===draftKind)?.panel:null;
  const onCourseReport=courseDemo ? rows=>{if(address===activeAddress)studyReport?.(rows);} : null;
  const scope=observation;
  const linked=observationCase(scope);
  const restored=courseOptions?.restoredExperiment;
  const onCourseSnapshot=courseDemo==='missing-view'?draft=>{
    studyDrafts.set(courseDemo,draft);
    if(scope?.page==='completion')storeExperiment(scope,'completion',{doc:draft},{immediate:true});
  }:null;
  if(page==='workshop'){
    const workshopKey=observation ? workshopStudyKey(observation) : null;
    const openTrace=courseDemo==='point-line-plane'&&observation.stage==='workshop';
    const openChapterTool=Boolean(observation&&!observation.sleeve&&!observation.shaft&&!linked&&observation.step!==undefined&&(openTrace||!observation.stage));
    let handoff=workshopHandoff;
    workshopHandoff=null;
    if(detail==='bracket'&&!handoff)handoff=createBracketExample();
    const projectId=detail==='project'?address.split('/')[2]:null;
    const recovered=restored?.kind==='workshop'?restored.payload.project:null;
    const initialCourse=workshopKey?(studyWorkshopDrafts.get(workshopKey)??recovered):null;
    if(!handoff&&observation?.sleeve&&!initialCourse)handoff=createGuideSleeveHandoff(observation.sleeve);
    if(!handoff&&observation?.shaft&&!initialCourse)handoff=createShaftWorkshopHandoff(observation.shaft);
    if(!handoff&&linked?.workbench==='cut'&&!initialCourse)handoff=createContextualCutHandoff(linked.seed);
    workshopCleanup=mountWorkshop(content,{toast,handoff,courseDemo,
      initialTool:handoff?.tool??(projectId||detail==='bracket'?null:['contour','expression'].includes(detail)?'views':detail),
      initialViewMode:['contour','expression'].includes(detail)?detail:null,
      initialProjectId:projectId,getModel:()=>model,onCourseReport,onCourseSnapshot,courseFeature:observation?.feature,
      onEditSource:(source,id)=>navigate(`${source}/project/${id}`),
      onProjectChange:record=>{
        if(!activeAddress.startsWith('workshop/project/'))return;
        activeAddress=`workshop/project/${record.id}`;
        replaceLocation();
      },
      courseStepMode:openChapterTool ? (openTrace?'trace':observation.interaction.mode) : null,
      restoreCourseTool:!openChapterTool||Boolean(initialCourse),
      initialCourseProject:initialCourse,
      onCourseProjectSnapshot:workshopKey?(record,options)=>{
        studyWorkshopDrafts.set(workshopKey,record);
        storeExperiment(scope,'workshop',{project:record},options);
      }:null,
      onCourseToolAccess:open=>{
        if(address!==activeAddress)return;
        openStudyTool=open;
        for(const button of $$('[data-study-tool]:not([data-study-tool="resume-completion"])',courseBridge))button.disabled=!open;
      },
      onToolChange:(tool,mode)=>{
        if(!observation)showRelatedChapter(relatedCourseChapter('workshop',tool,mode));
        else for(const button of $$('[data-study-tool]:not([data-study-tool="resume-completion"])',courseBridge)){
          button.setAttribute('aria-pressed',String(button.dataset.studyTool===tool));
        }
      },
      setModel:(next,unit)=>{model=Number.isFinite(unit)?{...next,mmPerUnit:unit}:next;animTime=100;labState=null;}});
    if(detail==='bracket'){
      const tools=$('.workshop-shell');
      tools?.insertAdjacentHTML('beforebegin',`<section class="lab-bracket-intro"><div><h2>支架制图流程</h2>
        <p>先核对图纸上的 Ø8 通孔和 A–A。可在上方保存「改孔前」快照。到「精细建模」的「开孔开槽」展开加工记录，将第一步通孔的直径从 8 改为 10 mm。回到图纸核对，再保存「改孔后」快照。</p></div>
        <button type="button" data-page="projects">到我的工程对照</button></section>`);
    }
  }else if(page==='intersection'&&detail==='project')openProjectSource('intersection',address.split('/')[2]);
  else if(page==='intersection')intersectionCleanup=mountIntersection(content,{toast,courseDemo,onCourseReport,onUseModel:openModelInWorkshop,
    draftPanel:draftKind==='intersectionInput'?'inverse':draftPanel,inputPanel:draftKind==='intersectionInput'?draftPanel:null,
    initialStudy:restored?.kind==='intersection'?restored.payload:linked?.workbench==='intersection'?courseIntersectionStudy(linked.seed):null,
    onCourseSnapshot:scope?.page==='intersection'?(payload,options)=>storeExperiment(scope,'intersection',payload,options):null});
  else if(page==='completion'){
    const locationReview=readCompletionReviewAddress(address);
    const review=courseOptions?.resume??(locationReview?completionReview(locationReview.id):null);
    if(locationReview?.mode==='review')mountCompletionReview(content,review);
    else if(locationReview?.mode==='return'&&(!review||review.resumed)){
      content.innerHTML='<section class="content-card"><h1>打开当前补图草稿</h1><p>这次对齐实验已经返回，或记录已过期。</p><button data-review-origin>继续编辑当前草稿</button></section>';
      $('[data-review-origin]').addEventListener('click',()=>navigate(review?.origin??'completion'));
    }else{
      const origin=review?.origin??address;
      completionCleanup=mountCompletion(content,{toast,courseDemo,onCourseReport,onUseModel:openModelInWorkshop,showExample:completionExample(address),
        onExampleChange:sample=>{
          if(page!=='completion'||!(activeAddress==='completion'||completionExample(activeAddress)))return;
          activeAddress=sample?'completion/example'+(sample==='top'?'':'/'+sample):'completion';
          replaceLocation();
        },
        initial:review?.doc??(courseDemo?studyDrafts.get(courseDemo)??restored?.payload?.doc:null),
        resume:review,draftPanel,onCourseSnapshot,onReview:snapshot=>navigate(saveCompletionReview(snapshot,origin))});
      if(review)finishCompletionReview(review);
    }
  }
  else if(page==='builder'&&detail==='project')openProjectSource('builder',address.split('/')[2]);
  else if(page==='builder'){
    const demo=scope?{courseDemo:true,draftKey:null,initial:restored?.payload?.state??scope.descriptor.builderState,
      onStateChange:state=>storeExperiment(scope,'builder',{state},{immediate:true})}:{};
    builderCleanup=mountBuilder(content,{...demo,toast,onUse:useBuilderModel,draftPanel,
      onOpenWorkshop:next=>openModelInWorkshop(next,null,'modeling',{page:'builder',address:'builder',state:{builder:next.builderState}}),
      onBuild:courseDemo ? current=>onCourseReport(modelDimensionsReport(current)) : null});
  }
  else if(page==='lab'){
    if(detail==='project')openLabProject(address.split('/')[2]);
    else {
      if(detail==='bracket'){
        model=createBracketExample().model;
        labState=null;
        settings={guides:true,hidden:true,point:false,wire:false};
        labPane='scene';
        animTime=100;
      }
      renderLab();
      if(labState)restoreCamera(labState.camera);
    }
  }
  else if(page==='learn'){
    renderLearn();
    const line=restored?.kind==='learn'?restored.payload.line:null;
    if(['vertical','horizontal','slope','course'].includes(line)&&$('[data-linecase="'+line+'"]'))renderLineCase(line);
  }
  else if(page==='start'){
    const step=readBeginnerPathAddress(address);
    if(step)rememberLearningActivity('beginner',beginnerPathAddress(step.id,step.y));
    mountBeginnerPath(content,step?.id,{initialWidth:step?.y,onWidthChange:width=>{
      activeAddress=beginnerPathAddress('ox',width);
      replaceLocation();
      rememberLearningActivity('beginner',activeAddress);
    }});
  }
  else if(page==='unfold'||page==='measure'){
    const mount=page==='unfold'?mountPlaneFold:mountLineMeasure;
    labWindowCleanup=mount(content,{demo:readDemoAddress(address),onAddress:next=>{
      if(activeAddress===next)return;
      activeAddress=next;replaceLocation();
    }});
  }
  else if(page==='home')renderHome();
  else if(page==='course')courseReadingCleanup=mountCourse(content,detail,courseOptions);
  else if(page==='finals')courseReadingCleanup=mountFinals(content,address);
  else if(page==='projects'||page==='models')projectLibraryCleanup=mountProjectLibrary(content,{
    view:page==='models'?'models':'projects',getCurrentModel:()=>model,onOpenProject:openLibraryProject,
    onPickModel:pickLibraryModel,onUpload:()=>$('#model-upload').click(),toast,
  });
  else renderProgress();
  updateShell();
}
const modelCards=(list=MODELS)=>list.map(m=>`<button class="model-card ${m.id===model.id?'active':''}" data-model="${m.id}"><div class="model-thumb">${thumbnailSVG(m)}</div><div class="model-info"><span>${esc(m.name)}</span><small>${m.level}</small></div></button>`).join('');
const viewChoices=[['front','主视','从前向后看'],['top','俯视','从上向下看'],['left','左视','从左向右看'],['iso','立体','恢复轴测观察']];
const cameraButtons=()=>`<div class="camera-bar" aria-label="标准观察方向">${viewChoices.map(([id,name,title])=>`<button data-camera="${id}" title="${title}" aria-pressed="${id==='iso'}"${id==='iso'?' class="active"':''}>${name}</button>`).join('')}</div>`;
function setCameraSelection(key) {
  for(const button of $$('[data-camera]')){
    const on=button.dataset.camera===key;
    button.classList.toggle('active',on);
    button.setAttribute('aria-pressed',String(on));
  }
}
const labStages=[
  ['定基准',0,'先确认前方、上方和左方。标明 X 长、Y 宽和 Z 高。'],
  ['主视',38.99,'沿 Y 看过去，保留每个点的 X 和 Z。查看新出现的主视轮廓。'],
  ['俯视',65.99,'保留 X 和 Y。沿竖向辅助线核对同名点的 X，理解长对正。'],
  ['左视',98.99,'保留 Y 和 Z。用共高水平线核对 Z，用俯视中的 Y 核对宽度。'],
  ['核对虚实',100,'选一条图线并检查它的空间来源、重影和遮挡。同一段棱在各方向的线型可以不同。'],
];
function startViewer(el,m){try{viewer=new ModelViewer(el,m,{study:true});}catch(e){el.innerHTML='<div class="empty-state"><p>此浏览器未启用 WebGL。其余投影与制图工具仍可使用。</p></div>';console.error(e);}}
function showLabPane(pane){
 labPane=pane;
 $('.projection-studio').dataset.labPane=pane;
 for(const control of $$('[data-lab-pane-button]'))control.setAttribute('aria-pressed',String(control.dataset.labPaneButton===pane));
 if(pane==='scene'||pane==='compare')viewer?.resize();
 if(pane==='views'||pane==='compare')inspector?.refresh();
}
function inspectBracket(current){
 if(!bracketInspections.has(current))bracketInspections.set(current,createProjectionInspection(current));
 return bracketInspections.get(current);
}
function bracketTransferPanel(){
 return `<section class="bracket-transfer" aria-labelledby="bracket-transfer-title">
  <div><h2 id="bracket-transfer-title">换个模型继续观察</h2><p>在同一个支架上找斜面、孔口和孔底。切换每一步会选中实际的面或棱，再展开说明核对。</p></div>
  <div class="bracket-transfer-tabs" role="group" aria-label="支架观察步骤">${BRACKET_TRANSFER_STAGES.map(item=>
    `<button type="button" data-bracket-stage="${item.id}" aria-pressed="false">${item.title}</button>`).join('')}</div>
  <p data-bracket-instruction aria-live="polite">选一步开始观察，也可以直接旋转或点选模型。</p>
  <details data-bracket-explanation hidden><summary>展开观察说明</summary><p></p></details>
  <button type="button" data-bracket-section data-action="workshop-model" hidden>打开图纸中的 A–A 剖视</button>
 </section>`;
}
function applyBracketStage(stage){
 for(const control of $$('[data-bracket-stage]'))control.setAttribute('aria-pressed',String(control.dataset.bracketStage===stage.id));
 $('[data-bracket-instruction]').textContent=stage.instruction;
 const explanation=$('[data-bracket-explanation]');
 explanation.hidden=false;
 explanation.open=false;
 explanation.querySelector('p').textContent=stage.observation;
 $('[data-bracket-section]').hidden=!stage.section;
 clearInterval(animTimer);
 animPlaying=false;
 animTime=100;
 $('[data-action="play"]').textContent='播放投影动画';
 settings.hidden=true;
 $('[data-setting="hidden"]').checked=true;
 showLabPane('views');
 viewer?.view(stage.view);
 setCameraSelection(stage.view);
 updateProjection();
 const selection=pickBracketFeature(model,stage,inspectBracket);
 if(selection)inspector?.setSelection(selection);
}
function measureCurrent(data,span){
 labWindowCleanup?.();
 labWindowCleanup=openLineMeasure({model,data,span});
}
function renderLab(){
 studyFocus.enable();
 const bracket=model.id==='teaching-bracket';
 const scale=Number.isFinite(model.mmPerUnit)?modelDimensionsReport(model)[0][1]:'';
 const guide=beginnerStep(beginnerLab?.id);
 const seatDepth=beginnerLab?.id==='seat'?beginnerLab.depth:null;
 content.innerHTML=heading('','投影实验室','点模型或图线，核对同一位置在各图中的表达。',labButtons())+`
 ${guide?`<section class="beginner-entry"><div><h2>${guide.title}</h2><p>${guide.observation}</p>
   ${guide.id==='ox'?`<label class="beginner-width"><span>前后距离 Y <output data-intro-y-value>${beginnerPoint(beginnerLab.y).y}</output> 格</span>
   <input data-intro-y type="range" min="1" max="3" step=".25" value="${beginnerPoint(beginnerLab.y).y}" aria-label="槽底点前后距离 Y"></label>`:''}</div><a class="beginner-open" data-intro-return href="#${beginnerPathAddress(guide.id,beginnerLab.y)}">返回入门路线</a></section>`:
   activeAddress==='lab'?`<section class="beginner-entry"><div><h2>第一次学三视图</h2><p>用一个开槽体看清三个方向、三等关系、OX 轴和虚实线。</p></div><a class="beginner-open" href="#start">开始入门路线</a></section>`:''}
 ${seatDepth!==null?`<section class="lab-seat">
   <div><h2>台阶座对照</h2><p data-seat-detail aria-live="polite">${seatExplanation(seatDepth)}</p><a data-seat-return href="#home/seat/${seatDepth}">返回首页对照</a></div>
   ${seatControls(seatDepth,{lab:true})}</section>`:''}
 ${bracket?`<section class="lab-bracket-intro">
   <div><h2>支架综合案例</h2><p>长 80、宽 50、高 34 mm。上表面有斜面、Ø8 通孔和 Ø10 深 11 mm 的盲孔。切到「俯视」找两个孔口，再观察主视的虚线。可把同一模型带入制图工具编辑原加工记录并出图。</p></div>
   <button type="button" data-action="workshop-model" class="primary">打开支架制图工程</button></section>${bracketTransferPanel()}`:''}
 <section data-lab-mesh-diagnostics hidden aria-label="网格诊断"></section>
 <section class="workspace projection-studio" data-lab-pane="${labPane}" aria-label="三维与三视图互动工作台">
   <div class="workspace-bar">
     <div><div class="bar-title">${esc(model.name)}<span class="tag">${esc(model.level??'自定义')}模型</span></div>${scale?`<p class="lab-measured-size">${esc(scale)}</p>`:''}</div>
     <div class="toggle-group"><button type="button" class="measure-edge" data-measure-current>量实长与倾角</button><label><input type="checkbox" data-setting="guides" ${settings.guides?'checked':''}>辅助投影线</label>
       <label><input type="checkbox" data-setting="hidden" ${settings.hidden?'checked':''}>隐藏线</label>
       <label title="打开 A 点在三幅图中的对应位置"><input type="checkbox" data-setting="point" ${settings.point?'checked':''}>${guide?'槽底点 A 的对应':seatDepth!==null?'台阶内角 A':observation?.descriptor?.labPoint?'讲义点 A 的对应':'自由点 A 的对应'}</label></div>
   </div>
   <nav class="lab-touch-panes" aria-label="手机工作区">${labPanes.map(([id,name])=>`<button type="button" data-lab-pane-button="${id}" aria-pressed="${id===labPane}">${name}</button>`).join('')}</nav>
   <div class="workspace-grid">
     <div class="scene-side"><div class="panel-title"><span class="dot"></span>三维观察区</div>${cameraButtons()}
       <div class="scene-container" id="scene"><div class="scene-hint">拖动旋转 <span>·</span> 双指或滚轮缩放 <span>·</span> 点击取样</div></div>
       <div class="view-settings"><button data-action="reset-camera">重置视角</button><button data-action="auto-rotate" aria-pressed="false">自动旋转</button>
         <button data-action="wireframe" aria-pressed="${settings.wire}">${settings.wire?'✓ ':''}线框观察</button></div>
     </div>
     <div class="projection-side"><div class="panel-title"><span class="dot"></span>三视图投影区</div>
       <span class="projection-label">第一角投影 · 同比例</span><div class="projection-wrap" id="projection"></div>
       <div class="projection-footer"><span><i class="legend-line"></i>可见轮廓</span><span><i class="legend-line dashed"></i>不可见棱线</span><span><i class="legend-line thin"></i>辅助线</span></div>
     </div>
   </div>
   <div data-projection-inspector></div>
   ${labPointControls()}
   <section class="lab-construction" aria-label="三视图构造步骤">
     <h2>查看每一步怎样构造</h2>
     <div class="lab-construction-buttons" role="group" aria-label="跳到构造步骤">${labStages.map(([name],index)=>`<button type="button" data-lab-stage="${index}" aria-pressed="false">${name}</button>`).join('')}</div>
     <p id="lab-stage-details"></p>
   </section>
   <div class="animation-bar"><button class="orange" data-action="play">播放投影动画</button><button type="button" data-fold-current>展开投影面</button><input class="anim-track" id="anim-range" type="range" min="0" max="100" value="${animTime}" aria-label="投影动画进度">
     <span class="step-caption" id="anim-caption">三视图完成</span><select id="anim-speed" aria-label="动画播放速度"><option value="1">1× 速度</option><option value="0.5">0.5× 速度</option><option value="2">2× 速度</option></select>
     <button data-action="export-svg" title="导出用于查看的三视图">导出 SVG</button><button data-action="export-dxf" title="将三视图线条分层导出到 CAD">导出 DXF 图线</button>
   </div>
 </section>
 <div class="lower-grid">
   <section><div class="section-heading"><div><h2>换一个模型观察</h2><p>从台阶、缺角和开槽体看图线怎样产生。</p></div><button class="text-button" data-page="models">浏览全部模型</button></div><div class="model-row">${modelCards(MODELS.slice(0,4))}</div></section>
   <aside class="quick-tip"><h3>用一个支架走通制图</h3><p>观察斜面和双孔，在同一模型上剖切、标注并保存前后版本。</p><button data-page="lab/bracket">打开支架案例</button></aside>
 </div>
 <div class="subtle-note"><span class="note-icon">ⓘ</span>旋转只改变观察视角。三视图以模型约定的正面为准，X 为向左、Y 为向前、Z 为向上。</div>`;
 $('.projection-studio .workspace-grid').after($('.projection-studio .lab-point-sliders'),$('.projection-studio .animation-bar'),$('.projection-studio .lab-correspondence'));
 showMeshDiagnostics($('[data-lab-mesh-diagnostics]'),model);
 startViewer($('#scene'),model);
 if(viewer&&observation?.descriptor?.labIsometric){
   viewer.defaultPosition.copy(viewer.controls.target).addScalar(viewer.size*2);
   viewer.view('iso');
   viewer.controls.saveState();
 }
 viewer?.wire(settings.wire);
 inspector=mountProjectionInspector($('[data-projection-inspector]'),{
   projection:$('#projection'),model,viewer,initialSelection:beginnerLab?.id==='hidden'?beginnerHiddenEdge(createProjectionInspection):labState?.inspection,
   createInspection:bracket?inspectBracket:createProjectionInspection,onMeasure:measureCurrent,
   onChange:()=>{recordGuidedExperiment(true);scheduleLabSave();},
 });
 $('[data-fold-current]').addEventListener('click',()=>{
   if(animPlaying)stopDemo();
   labWindowCleanup?.();
   labWindowCleanup=openPlaneFold({model,point,hidden:settings.hidden});
 });
 $('[data-measure-current]').addEventListener('click',()=>measureCurrent(inspector?.inspection()));
 viewer?.controls.addEventListener('change',scheduleLabSave);
 viewer?.controls.addEventListener('start',()=>{
   setAutoRotate(false);setCameraSelection(null);
 });
 if(seatDepth!==null)bindSeat($('.lab-seat'),seatDepth,depth=>{
   const camera=snapshotCamera();
   model=seatModel(depth);
   beginnerLab.depth=depth;
   activeAddress='lab/seat/'+depth;
   replaceLocation();
   $('[data-seat-return]').href='#home/seat/'+depth;
   $('.workspace-bar .bar-title').innerHTML=esc(model.name)+'<span class="tag">对照模型</span>';
   viewer?.setModel(model);
   viewer?.resize();
   inspector?.setModel(model,viewer);
   restoreCamera(camera);
   viewer?.wire(settings.wire);
   settings.hidden=true;
   $('[data-setting="hidden"]').checked=true;
   clearInterval(animTimer);
   animPlaying=false;
   animTime=100;
   $('[data-action="play"]').textContent='播放投影动画';
   syncPoint();
   updateProjection();
 });
 syncPoint();
 updateProjection();
 reportLab();
}

function modelDimensionsReport(current){
  const geometry=makeGeometry(current),size=dimensions(geometry);
  geometry.dispose();
  const measure=value=>Number((value*(current.mmPerUnit??10)).toFixed(3))+' mm';
  return [['当前形体外包络','长 '+measure(size.l)+' · 宽 '+measure(size.w)+' · 高 '+measure(size.h)]];
}
function reportLab(){
  if(!observation)return;
  const preset=observation.descriptor;
  if(preset?.labPoint && model===preset.model){
    const {x,y,z}=Object.fromEntries(Object.entries(preset.labPoint).map(([name,value])=>[name,Number((value*10).toFixed(2))]));
    studyReport?.([
      ['主视 a′','向左 '+x+' mm，向上 '+z+' mm'],
      ['俯视 a','向左 '+x+' mm，向下 '+y+' mm'],
      ['左视 a″','向右 '+y+' mm，向上 '+z+' mm'],
    ]);
  }else studyReport?.(modelDimensionsReport(model));
}
function syncPoint(){
  const preset=observation?.descriptor;
  if(preset?.model===model&&preset.labPoint)point=preset.labPoint;
  else if(beginnerLab?.id==='seat')point={x:4,y:4,z:2};
  else if(beginnerLab)point=beginnerPoint(beginnerLab.y);
  else if(['x','y','z'].every(axis=>Number.isFinite(labState?.point?.[axis])&&Math.abs(labState.point[axis])<1000))point=labState.point;
  else{
    const geometry=makeGeometry(model),d=dimensions(geometry);
    geometry.dispose();
    point={x:d.l*.65,y:d.w*.6,z:d.h*.65};
  }
  viewer?.point(settings.point?point:null);
}
function setAutoRotate(value){
  if(!viewer)return;
  viewer.auto=value;
  viewer.controls.autoRotate=value;
  const button=$('[data-action="auto-rotate"]');
  if(button){
    button.textContent=value?'暂停旋转':'自动旋转';
    button.setAttribute('aria-pressed',String(value));
  }
}
function bringLabIntoView(preferCompare=false){
  const small=window.matchMedia('(max-width:760px)').matches;
  if(small&&(labPane==='inspect'||labPane==='scene'))showLabPane(preferCompare?'compare':'views');
  const coordinates=$('.projection-studio .lab-point-sliders:not([hidden])');
  const target=$(small&&labPane!=='views'&&!preferCompare&&(!studyFocus.active()||coordinates)?'.projection-side':'.projection-studio .workspace-grid');
  if(!target)return;
  const rect=target.getBoundingClientRect();
  const bottom=coordinates&&!preferCompare?coordinates.getBoundingClientRect().bottom:rect.bottom;
  if(rect.top<0||bottom>window.innerHeight)target.scrollIntoView({behavior:'instant',block:'start'});
}
function updateProjection({motionOnly=false}={}){
  const stage=animTime>=99?4:animTime<12?0:animTime<39?1:animTime<66?2:3;
  const el=$('#projection');
  if(!el)return;
  // During a stage only the 3D projection rays move. Keep the same SVG, its
  // selection and the keyboard focus until a view or setting really changes.
  if(!motionOnly||el.dataset.stage!==String(stage)){
    el.dataset.stage=String(stage);
    el.innerHTML=projectionSVG(model,{
      guides:settings.guides,hidden:settings.hidden,point:settings.point?point:null,
      stage,study:true,relation:selectedRule
    });
    inspector?.refresh(stage);
    $('#anim-caption').textContent=labStages[stage][0];
    $('#lab-stage-details').textContent=labStages[stage][2];
    for(const button of $$('[data-lab-stage]'))button.setAttribute('aria-pressed',String(Number(button.dataset.labStage)===stage));
    updateLabPointControls($('.projection-studio'),{
      point,dimensions:getProjectionData(model).d,mmPerUnit:model.mmPerUnit,rule:selectedRule,
      locked:Boolean(beginnerLab||observation?.descriptor?.labPoint),shown:settings.point
    });
  }
  scheduleLabSave();
  const track=$('#anim-range');
  track.value=String(animTime);
  track.setAttribute('aria-valuetext',labStages[stage][0]+'，'+Math.round(animTime)+'%');
  if(viewer){
    const starts=[0,12,39,66,99],ends=[12,39,66,99,100];
    viewer.projectionDemo(stage,Math.min(1,(animTime-starts[stage])/(ends[stage]-starts[stage])));
    if(animPlaying&&viewer.animView!==stage){
      viewer.animView=stage;
      if(stage>0&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
        el.animate?.([{opacity:.42},{opacity:1}],{duration:360,easing:'ease-out'});
      }
    }
  }
}
function stopDemo(){
  clearInterval(animTimer);animTimer=null;animPlaying=false;
  const b=$('[data-action="play"]');
  if(b)b.textContent=animTime>=100?'再看一遍':animTime>0?'继续演示':'播放投影动画';
}
function playDemo(){
  if(animPlaying){stopDemo();return;}
  if(animTime>=99)animTime=0;
  setAutoRotate(false);
  if(animTime===0){viewer?.view('iso');setCameraSelection('iso');}
  animPlaying=true;
  $('[data-action="play"]').textContent='暂停演示';
  bringLabIntoView(true);
  updateProjection();
  animTimer=setInterval(()=>{
    const speed=Number($('#anim-speed')?.value||1);
    animTime=Math.min(100,animTime+speed*.65);
    updateProjection({motionOnly:true});
    if(animTime>=100)stopDemo();
  },80);
}
function modelLibrary(){navigate('models');}
function showModal(html){importCleanup?.();importCleanup=null;$('#modal-body').innerHTML=html;if(!$('#modal').open)$('#modal').showModal();}
function closeModal(){$('#modal').close();}

function scheduleLabSave(){
  if(page!=='lab'||beginnerLab||activeAddress.startsWith('lab/project/'))return;
  clearTimeout(pendingLabSave);
  pendingLabSave=setTimeout(()=>flushLabSave(),180);
}
function flushLabSave(immediate=false){
  clearTimeout(pendingLabSave);
  pendingLabSave=null;
  if(page!=='lab'||!activeAddress||beginnerLab||!model||activeAddress.startsWith('lab/project/')||!$('.projection-studio'))return;
  try{
    if(!packedLabModels.has(model))packedLabModels.set(model,packWorkshopModel(model));
    storeExperiment(observation,'lab',{model:packedLabModels.get(model),name:model.name,state:captureLabState()},{immediate});
  }catch{}
}
function restoreLabExperiment(entry){
  const {state,model:packed}=entry.payload;
  if(!state||typeof state!=='object')return;
  if(!observation){
    try{const next=unpackWorkshopModel(packed);if(next)model=next;}
    catch{return;}
  }
  settings=Object.fromEntries(Object.keys(settings).map(key=>[key,typeof state.settings?.[key]==='boolean'?state.settings[key]:settings[key]]));
  labPane=validLabPane(state.pane)?state.pane:'scene';
  animTime=Number.isFinite(state.animTime)?Math.max(0,Math.min(100,state.animTime)):100;
  labState=state;
  if(state.referenceFrame&&['l','w','h'].every(key=>Number.isFinite(state.referenceFrame[key])&&state.referenceFrame[key]>0))
    model={...model,projectionFrame:{...state.referenceFrame}};
}
function storeLearnState(scope,immediate=false){
  if(!scope||scope.page!=='learn')return;
  storeExperiment(scope,'learn',{point:{...teachingPoint},line:$('[data-linecase][aria-pressed="true"]')?.dataset.linecase??null},{immediate});
}
function captureLabState(){
  return {settings:{...settings},animTime,inspection:inspector?.getSelection()??null,camera:snapshotCamera(),
    calibrated:Number.isFinite(model.mmPerUnit),point:{...point},pane:labPane,
    ...(model.projectionFrame?{referenceFrame:{...model.projectionFrame}}:{})};
}

function writeObservationNote(){
  if(page!=='lab')return;
  const state=captureLabState();
  const featureLabel=$('[data-pi-result]:not([hidden]) > p strong')?.textContent;
  const chapterId=observation?.id??(beginnerLab?.id==='hidden'?'point-line-plane':'first-angle');
  showModal('');
  mountObservationNoteComposer($('#modal-body'),{model,unit:model.mmPerUnit,state,chapterId,featureLabel,toast,onSaved:closeModal});
}

function saveLabObservation(){
  if(page!=='lab')return;
  const current=model;
  const state=captureLabState();
  showModal(`<h2 class="modal-title">保存当前观察</h2><p class="modal-copy">保存模型、三视图设置、动画位置和当前查线。可以从「我的工程」继续。</p>
    <form class="lab-save-form"><label>观察名称<input name="name" maxlength="48" value="${esc((current.name+' · 投影观察').slice(0,48))}" required></label>
    <button class="primary" type="submit">保存到我的工程</button><p role="status"></p></form>`);
  const form=$('.lab-save-form');
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const send=form.querySelector('button'), message=form.querySelector('[role=status]');
    const name=new FormData(form).get('name').trim();
    if(!name){message.textContent='请填写观察名称。';return;}
    send.disabled=true;
    try {
      await saveLibraryProject({name,model:current,unit:current.mmPerUnit,
        origin:{page:'lab',address:'lab',state}});
      if(form.isConnected)closeModal();
      toast('当前观察已保存，可在「我的工程」继续。');
    } catch(error) {
      if(form.isConnected){send.disabled=false;message.textContent=error.message??'保存未完成，请重试。';}
    }
  });
}
const sources=`<p class="reference">学习依据：<a href="https://etc.ctbu.edu.cn/info/1034/1213.htm" target="_blank" rel="noreferrer">重庆工商大学 · 熟悉的视图</a>、<a href="https://jwc.zepc.edu.cn/__local/C/45/66/27A47A0D9A4B77020178D87769F_34E30AB6_FDBE40.pdf" target="_blank" rel="noreferrer">三视图间的投影关系教学资料</a>。本网站为基础投影训练，不代替完整的工程图样规范。</p>`;
function renderLearn(){content.innerHTML=heading('','知识小课堂','先观察图形怎样变化，再用详细讲解核对判断依据。')+`<div class="topic-tabs">${TOPICS.map((t,i)=>`<button data-topic="${i}" class="${lesson===i?'active':''}">${t}${db.completedLessons.includes(i)?' ✓':''}</button>`).join('')}</div><div id="lesson-body"></div><div class="toolbar"><button class="primary" data-action="lesson-complete">✓ 我理解了，标记已学</button></div>${sources}`;
 if(lesson===0)$('#lesson-body').innerHTML=`<div class="concept-list"><div class="concept-tile"><h3 style="color:${COLORS.length}">↕ 长对正</h3><p>主视图与俯视图共同反映 X。同一点的两个投影在一条垂直于 OX 的连线上。</p><div class="callout">不是只看外框：<br>每个点、每条棱都要对正。</div></div><div class="concept-tile"><h3 style="color:${COLORS.height}">↔ 高平齐</h3><p>主视图与左视图共同反映 Z。同一点的两个投影在同一条水平线上。</p><div class="callout">取主视图的高度，<br>水平引到左视图。</div></div><div class="concept-tile"><h3 style="color:${COLORS.width}">⌁ 宽相等</h3><p>俯视图与左视图共同反映 Y。宽在俯视图中竖向读取，在左视图中横向读取。</p><div class="callout">用 45° 转向线转移宽度，<br>数值相同、纸面方向不同。</div></div></div><div class="two-col" style="margin-top:20px"><div class="content-card"><h2>每一处局部，都遵守三等关系</h2><p>辅助线的颜色对应物体的长、宽、高。点 A 的三个投影来自同一个空间点，因此这三种对应关系同时成立。</p><button data-action="back-lab">去实验室开关辅助线 →</button></div><div class="content-card">${projectionSVG(MODELS[0],{point:{x:1,y:1,z:2}})}</div></div>`;
 else if(lesson===1)$('#lesson-body').innerHTML=`<div class="content-card"><h2>OX 上下，分别读取两个坐标</h2><p>以下交互图采用第一分角：X 向左，Y 向前，Z 向上。V 面保持不动；H 面向下展开；W 面向右展开。</p><div class="point-layout"><div><h3>试一试：分别拖动 Y 和 Z</h3>${pointSliders()}<div class="callout orange">a′ 到 OX = Z（高度）<br>a 到 OX = Y（前后距离）<br>只有 Y = Z 时才恰好等距。</div></div><div id="point-diagram"></div></div></div><div class="content-card"><h3>最常见的误解：把长对正画成上下对称</h3><p>长对正只要求 a′ 与 a 具有相同的 X，连线垂直于 OX。它没有要求 Y 等于 Z。你可以保持 X、Y 不变，只改变 Z：此时水平投影 a 保持不动，a′ 与 a″ 同时升高。</p></div>`;
 else if(lesson===2)$('#lesson-body').innerHTML=`<div class="content-card"><h2>一点三投影，三组坐标相互补充</h2><div class="point-layout"><div>${pointSliders()}<div class="callout">a′ = (X, Z)<br>a = (X, Y)<br>a″ = (Y, Z)</div><p>两幅投影中互补的坐标，通常足以定位同一点的第三投影。</p></div><div id="point-diagram"></div></div></div><div class="concept-list"><div class="concept-tile"><h3>① 先定位长度</h3><p>在主视与俯视中，用相同的 X 确定左右位置。</p></div><div class="concept-tile"><h3>② 再转移高度</h3><p>从主视向右引水平辅助线，取得左视图的 Z。</p></div><div class="concept-tile"><h3>③ 最后转移宽度</h3><p>从俯视图读取 Y，经转向线转移到左视图的横向。</p></div></div>`;
 else if(lesson===3)$('#lesson-body').innerHTML=`<div class="content-card"><h2>一条线可以变成一点，一个面可以变成一条线</h2><div class="toolbar"><button data-linecase="vertical" class="primary">竖直线 AB</button><button data-linecase="horizontal">水平面 ABCD</button><button data-linecase="slope">倾斜线 AB</button></div><div id="line-diagram"></div><div id="line-explanation" class="callout"></div></div><div class="concept-list"><div class="concept-tile"><h3>平行 → 实形 / 实长</h3><p>线或面平行于投影面时，投影能反映相应实长或实形。</p></div><div class="concept-tile"><h3>垂直 → 积聚</h3><p>直线垂直于投影面时积聚成点；平面垂直于投影面时积聚成线。</p></div><div class="concept-tile"><h3>倾斜 → 缩小</h3><p>一般倾斜直线投影长度缩短；一般倾斜平面投影通常不反映实形。</p></div></div>`;
 else $('#lesson-body').innerHTML=`<div class="two-col"><div class="content-card"><h2>先问：这根线从哪里来？</h2><ol><li>确定当前视图的观察方向。</li><li>找出真实棱线、表面轮廓或转折边。</li><li>沿投射方向检查有无实体遮挡。</li><li>可见画粗实线，不可见轮廓画细虚线。</li><li>共面三角网格的分割线通常不画。</li></ol><div class="callout orange">重影时可见轮廓优先。<br>空间中存在的棱，可能在某方向积聚成一点。</div><button data-action="inspect-slot">观察开槽体的虚实线 →</button></div><div class="content-card"><h2>开槽体 · 分方向判断遮挡</h2>${projectionSVG(MODELS[2])}<p>每个视图单独判断。三维窗口中的“看得见”，不能直接用于所有投影方向。</p></div></div>`;
 if(lesson===1||lesson===2)updatePointDiagram();
 if(lesson===3){
   const courseCase=observation?.descriptor?.lineCase;
   if(courseCase){
     $('#lesson-body .toolbar').insertAdjacentHTML('afterbegin','<button type="button" data-linecase="course">讲义三角形 ABC</button>');
   }
   renderLineCase(courseCase?'course':'vertical');
 }
 appendQuickLessonCases();
}
const quickLessonPoints=[
  [['first-angle','concept',2]],
  [['first-angle','concept',3],['first-angle','extension',0]],
  [['point-line-plane','concept',0]],
  [['point-line-plane','concept',1],['point-line-plane','concept',2]],
  [['point-line-plane','concept',3],['solids','concept',3]],
];
function appendQuickLessonCases(){
 const host=$('#lesson-body');
 const entries=new Map();
 const cases=(quickLessonPoints[lesson]??[]).map(([chapter,kind,index],position)=>{
  const entry=(kind==='extension'?additionalObservations:lessonObservations)[chapter]?.[index];
  if(!entry)return '';
  const anchor=kind+'-'+(index+1),key=chapter+'-'+anchor;
  entries.set(key,entry);
  const href=courseAddress(chapter,null,{section:'concepts',item:anchor});
  return `<article class="course-concept-point"><h4>${esc(entry.title)}</h4>
  ${observationMarkup(entry,{key,open:position===0,labLink:`<a href="#${href}">在课程讲义中查看本知识点</a>`})}</article>`;
 }).join('');
 if(cases){
  host.insertAdjacentHTML('beforeend',`<section class="course-quick-cases" aria-label="知识小课堂观察案例"><h2>详细讲解与观察案例</h2><div class="course-concepts">${cases}</div></section>`);
  attachCourseObservationCases(host,entries);
 }
}
let teachingPoint={x:30,y:15,z:25};
function pointSliders(){return ['x','y','z'].map((key,i)=>`<div class="range-field"><label for="point-${key}"><span style="color:${[COLORS.length,COLORS.width,COLORS.height][i]}">${['X 长度位置','Y 前后距离','Z 高度'][i]}</span><b id="value-${key}">${teachingPoint[key]}</b></label><input id="point-${key}" data-coordinate="${key}" type="range" min="5" max="40" value="${teachingPoint[key]}"></div>`).join('');}
function updatePointDiagram(){const {x,y,z}=teachingPoint,ox=300,oy=200,s=4;const txt=(x,y,t,c='#7e9270')=>`<text x="${x}" y="${y}" fill="${c}" font-size="12">${t}</text>`;const line=(x1,y1,x2,y2,c,dash='4 4')=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-dasharray="${dash}"/>`;let svg=`<svg class="point-svg" viewBox="0 0 510 400" role="img" aria-label="交互点投影图：a′在OX上方，a在OX下方，a″在右上方">${line(20,oy,495,oy,'#becab2','')}${line(ox,15,ox,385,'#becab2','')}${txt(5,oy-8,'X')}${txt(ox+6,oy+16,'O')}${txt(ox+6,15,'Z')}${txt(ox+6,385,'Yh')}${txt(480,oy+17,'Yw')}${line(ox-x*s,oy-z*s,ox-x*s,oy+y*s,COLORS.length)}${line(ox-x*s,oy-z*s,ox+y*s,oy-z*s,COLORS.height)}${line(ox-x*s,oy+y*s,ox+y*s,oy+y*s,COLORS.width)}${line(ox+y*s,oy+y*s,ox+y*s,oy-z*s,COLORS.width)}${line(ox,oy,480,380,'#c3d4db')}`;for(const [px,py,label,c]of [[ox-x*s,oy-z*s,`a′ (${x}, ${z})`,COLORS.height],[ox-x*s,oy+y*s,`a (${x}, ${y})`,COLORS.width],[ox+y*s,oy-z*s,`a″ (${y}, ${z})`,'#c37c4c']])svg+=`<circle cx="${px}" cy="${py}" r="5" fill="${c}"/>${txt(px+9,py-10,label,c)}`;svg+=txt(ox-x*s-70,oy-z*s/2,`Z=${z}`,COLORS.height)+txt(ox-x*s-70,oy+y*s/2,`Y=${y}`,COLORS.width)+txt(24,35,'主视图 / V')+txt(24,370,'俯视图 / H')+txt(365,35,'左视图 / W')+'</svg>';$('#point-diagram').innerHTML=svg;}
const lineCases={
  vertical:{p:[[20,18,8],[20,18,35]],text:'AB 平行于 Z 轴，在主视与左视中反映实长。俯视中 A、B 的 X、Y 相同，因此重合成一点。'},
  horizontal:{p:[[8,8,22],[35,8,22],[35,32,22],[8,32,22]],shape:'polygon',text:'ABCD 平行于 H 面，俯视图反映实形。四个顶点的 Z 相等，在主视与左视中分别积聚成水平线。'},
  slope:{p:[[8,10,8],[35,30,35]],text:'AB 对三个投影面都倾斜，三幅投影均短于空间实长。用对应坐标分别定位 A、B，再连线。'},
};
function renderLineCase(type){
  const item=type==='course'?observation?.descriptor?.lineCase:lineCases[type];
  if(!item)return;
  const orientations=[
    {name:'主视图',origin:[180,170],project:([x,,z])=>[-x,-z],suffix:'′',labelY:30},
    {name:'俯视图',origin:[180,240],project:([x,y])=>[-x,y],suffix:'',labelY:365},
    {name:'左视图',origin:[350,170],project:([,y,z])=>[y,-z],suffix:'″',labelY:30},
  ];
  const shape=item.shape==='polygon'?'polygon':'polyline';
  const panels=orientations.map(({name,origin,project,suffix,labelY})=>{
    const projected=item.p.map(point=>project(point).map((axis,i)=>origin[i]+axis*3));
    const markers=new Map();
    projected.forEach(([x,y],i)=>{
      const key=`${x},${y}`;
      const labels=markers.get(key)??[];
      labels.push(String.fromCharCode(97+i)+suffix);
      markers.set(key,labels);
    });
    return `<text x="${origin[0]-65}" y="${labelY}" fill="#617753" font-size="12">${name}</text>
      <${shape} points="${projected.map(point=>point.join(',')).join(' ')}" fill="${shape==='polygon'?'#dce9d4':'none'}" stroke="#6b8a58" stroke-width="2"/>
      ${[...markers].map(([key,labels])=>{
        const [x,y]=key.split(',').map(Number);
        return `<circle cx="${x}" cy="${y}" r="4" fill="#b26835"/><text x="${x+7}" y="${y-6}" fill="#7f4927" font-size="12">${labels.join('≡')}</text>`;
      }).join('')}`;
  }).join('');
  $('#line-diagram').innerHTML=`<svg class="line-demo" viewBox="0 0 510 370" role="img" aria-label="点线面的三面投影示例">${panels}</svg>`;
  $('#line-explanation').textContent=item.text;
  $$('[data-linecase]').forEach(button=>{
    const selected=button.dataset.linecase===type;
    button.classList.toggle('primary',selected);
    button.setAttribute('aria-pressed',String(selected));
  });
}
function setNavigationOpen(open){
 const toggle=$('[data-action="toggle-navigation"]'),navigation=$('#site-navigation');
 toggle?.setAttribute?.('aria-expanded',String(open));
 if(navigation?.dataset)navigation.dataset.open=String(open);
}
const draftDate=new Intl.DateTimeFormat('zh-CN',{dateStyle:'short',timeStyle:'short'});
function recentWorkMarkup(){
 const entry=courseResume.latest();
 const personal=courseResume.get(null);
 const items=workspaceDrafts().map(draft=>({...draft,label:`${draft.label} · ${draft.at?draftDate.format(draft.at):'已有草稿'}`}));
 const finals=finalsRecentActivity();
 if(finals)items.push(finals);
 if(entry)items.push({at:entry.at,address:'resume/'+entry.chapter,title:courseLessonTitle(entry.chapter),label:names[entry.kind]??'实验'});
 if(personal)items.push({at:personal.at,address:'lab/recent',title:personal.payload.name??'最近的投影观察',label:'恢复视角、投影设置和选中对象'});
 for(const activity of recentLearningActivity()){
  const {kind,address,at}=activity;
  const chapter=readCourseAddress(address),guide=readBeginnerPathAddress(address);
  if(guide){items.push({at,address,title:beginnerStep(guide.id).title,label:guide.y===undefined?'三视图入门':`三视图入门 · Y＝${guide.y} 格`});continue;}
  if(!chapter)continue;
  const course=courseLessonTitle(chapter.chapterId);
  if(kind==='experiment'){
   const experiment=findCourseExperiment(chapter.labId);
   if(experiment)items.push({at,address,title:experiment[0],label:`讲义实验 · ${course}`});
  }else if(kind==='case'){
   const match=/^(concept|extension)-(\d+)$/.exec(chapter.item??'');
   const source=match?.[1]==='extension'?additionalObservations:lessonObservations;
   const point=match&&source[chapter.chapterId]?.[Number(match[2])-1];
   if(point)items.push({at,address,title:point.example.title,label:`观察案例 · 第 ${chapter.caseStep+1} 步`});
  }else if(kind==='reading'){
   const reading=chapter.section&&chapter.section!=='overview'?'继续阅读上次段落':'继续阅读讲义';
   items.push({at,address,title:course,label:reading});
  }
 }
 const links=items.sort((a,b)=>b.at-a.at).map(({at,address,title,label})=>
  `<li data-site-recent-time="${at}"><a href="#${esc(address)}">${esc(title)}</a><span>${esc(label)}</span></li>`);
 return `<ul class="site-recent-list" data-site-recent>${links.join('')}</ul>${links.length?'':'<p data-site-recent-empty>阅读讲义、观察模型或保存工程后，可在这里继续。</p>'}`;
}
async function showLastDrawing(){
 const list=$('[data-site-recent]');
 if(!list)return;
 try{
  const connection=await openWorkshopProjects();
  let record;
  try{const id=await connection.last();if(id)record=await connection.load(id);}finally{connection.close();}
  if(!record?.model||!list.isConnected)return;
  const tools={views:'剖切与投影',reconstruction:'对齐与反建',modeling:'精细建模',net:'展开与纸模',sheet:'标注与图纸',completion:'两视图原稿'};
  const at=Date.parse(record.updated)||Number(record.updated)||0;
  const moreRecent=[...list.querySelectorAll('li')].find(node=>Number(node.dataset.siteRecentTime)<at);
  (moreRecent??list).insertAdjacentHTML(moreRecent?'beforebegin':'beforeend',`<li data-site-recent-time="${at}"><a href="#workshop/project/${record.id}">${esc(record.name)}</a><span>制图工程 · ${tools[record.tool]??'继续上次工具'}</span></li>`);
  $('[data-site-recent-empty]',list.parentElement)?.remove();
 }catch{}
}
function renderHome(){
  const depth=seatAddress(activeAddress)?.depth??2;
  content.innerHTML=seatIntro(depth)+learningDesk(recentWorkMarkup());
  bindSeat($('.seat-intro'),depth,next=>{
    activeAddress='home/seat/'+next;
    replaceLocation();
  });
  showLastDrawing();
}
function renderProgress(){
 observationNotesCleanup?.();
 observationNotesCleanup=null;
 const completed=TOPICS.filter((_,index)=>db.completedLessons.includes(index)).length;
 let html=heading('','我的进步','继续上次观察，查看讲义和实验记录，备份可在另一浏览器恢复的资料。',`<button class="primary" data-action="export-site">导出整站备份</button><button data-action="import-site">恢复整站备份</button>`);
 const recent=recentWorkMarkup();
 html+=`<section class="content-card course-resume-card" aria-label="续学"><h2>最近的观察与实验</h2>${recent}</section>`;
 html+=bookmarkSection(db.bookmarks);
 html+=observationNotesMarkup();
 html+=courseProgressMarkup(db.courseProgress,courseLessonIds,courseLessonTitle,canOpenObservationStage,id=>courseResume.latest(id));
 html+=`<section class="content-card"><div class="section-heading"><div><h2>小课堂学习进度</h2><p>已学 ${completed} / ${TOPICS.length} 个主题</p></div><button data-page="learn">去小课堂</button></div><div class="progress-track" role="progressbar" aria-label="小课堂学习进度" aria-valuenow="${completed}" aria-valuemax="${TOPICS.length}"><span style="width:${completed/TOPICS.length*100}%"></span></div></section>`;
 html+=`<details class="content-card"><summary>学习记录单独备份${db.attempts.length?` · 保存了 ${db.attempts.length} 条历史记录`:''}</summary><p>整站备份包括学习记录、实验续学状态、观察笔记、工程与快照。</p><div class="toolbar"><button data-action="export-records">仅导出学习记录</button><button data-action="import-records">恢复旧版学习记录</button></div></details>`;
 content.innerHTML=html;
 const notes=$('[data-progress-observation-notes]');
 if(notes?.isConnected)observationNotesCleanup=mountObservationNotes(notes,{getChapterLabel:courseLessonTitle,toast});
 showLastDrawing();
}
function download(name,text,type='application/json'){const blob=new Blob([text],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);}
const guidedActions={
 lab:'[data-camera], [data-action="play"], [data-action="demo"], [data-action="wireframe"], [data-action="auto-rotate"]',
 learn:'[data-linecase]',
 builder:'[data-cell-x], [data-remove-operation], [data-build-camera], [data-build="apply"], [data-build="preset"], [data-build="undo"], [data-build="redo"]',
 completion:'[data-complete="infer"], [data-complete="send-candidate"], [data-complete="send-edited-solid"], [data-complete="apply-points"], [data-complete="finish-line"], [data-complete="delete-element"], [data-complete-candidate], [data-preview-view], [data-build="apply"]',
 intersection:'[data-xg-preset], [data-xg-view], [data-curve], [data-section-point], [data-xg="play-method"], [data-xg="step-next"], [data-xg="step-prev"], [data-xg="apply-op"], [data-xg="critical-search"]',
 workshop:'[data-camera], [data-wkv-action], [data-section-teaching-action], [data-section-teaching-point], [data-section-teaching-segment], [data-wkv-diagnostic-point], [data-wkv-diagnostic-move], [data-wkv-nudge], [data-wkv-cut-pick], [data-sheet="add"], [data-sheet="flip"], [data-net="play"], [data-net="reset"], [data-explode-play], [data-assembly-add], [data-machine-apply], [data-compare-view]',
};
const guidedInputs={
 lab:'[data-setting], #anim-range',
 learn:'input[data-coordinate]',
 builder:'#builder-guides, #builder-hidden',
 completion:'#complete-guides, #complete-fill, [data-image-prop]',
 intersection:'[data-body-param], [data-cfg], [data-cfg-range], #xg-mode, #xg-slice-axis, #xg-slice-range, #xg-slice-value',
 workshop:'[data-wkv-content] :is(input,select,textarea), [data-wkv-exact], [data-wkv-snap], [data-net-field], [data-net="shape"], [data-net="range"], [data-sheet="scale"], [data-sheet="view"], [data-sheet="guides"], [data-sheet="section"], [data-explode], [data-explode-axis], [data-machine-fields] :is(input,select)',
};
function recordGuidedControl(event,selectors){
 const selector=observation&&selectors[page];
 if(!selector||!event.isTrusted)return;
 const control=event.target.closest(selector);
 if(control&&!control.matches(':disabled,[aria-disabled="true"],[aria-pressed="true"]'))recordGuidedExperiment(true);
}
content.addEventListener('click',event=>recordGuidedControl(event,guidedActions),true);
content.addEventListener('change',event=>recordGuidedControl(event,guidedInputs),true);

let guideDrag=null;
content.addEventListener('pointerdown',event=>{
 if(!observation||!event.isTrusted||!event.target.matches('canvas')||event.button!==0)return;
 guideDrag={pointer:event.pointerId,address:activeAddress,x:event.clientX,y:event.clientY};
},true);
content.addEventListener('pointermove',event=>{
 if(!guideDrag||!event.isTrusted||guideDrag.pointer!==event.pointerId||guideDrag.address!==activeAddress)return;
 if(Math.hypot(event.clientX-guideDrag.x,event.clientY-guideDrag.y)<6)return;
 guideDrag=null;
 recordGuidedExperiment(true);
},true);
for(const type of ['pointerup','pointercancel'])window.addEventListener(type,()=>{guideDrag=null;},true);
content.addEventListener('wheel',event=>{
 if(observation&&event.isTrusted&&!event.ctrlKey&&event.deltaY&&event.target.matches('canvas'))recordGuidedExperiment(true);
},{capture:true,passive:true});

function eventChapter(){
 return page==='course' ? readCourseAddress(activeAddress)?.chapterId ?? courseLessonIds[0] : observation?.id;
}
document.addEventListener('course-chapter-read',event=>{
 const {chapterId,read}=event.detail ?? {};
 if(chapterId===eventChapter()&&typeof read==='boolean')saveChapterProgress(chapterId,{read});
});
for(const type of ['course-experiment-visited','course-experiment-engaged']){
 document.addEventListener(type,event=>{
  const {chapterId,experimentId,returnAddress}=event.detail ?? {};
  if(chapterId!==eventChapter())return;
  saveChapterProgress(chapterId,{experiment:{scope:'embedded',id:experimentId,address:returnAddress},engaged:type==='course-experiment-engaged'});
  if(type==='course-experiment-engaged')rememberLearningActivity('experiment',returnAddress??courseAddress(chapterId,experimentId));
 });
}
function showSiteInfo(){
  const id=document.querySelector('meta[name="visual-workshop-build"]')?.content;
  const live=/^[0-9a-f]{40}$/.test(id??'');
  const repo='https://github.com/ZaneCalove/Visual-space';
  const pages='https://zanecalove.github.io/Visual-space/';
  const original='https://visual-workshop.supermaple9.chatgpt.site/';
  const onPages=location.hostname==='zanecalove.github.io';
  const target=onPages?original:pages;
  const route=studyTarget(currentStudyPage())?.address??'home';
  const current=onPages?'GitHub Pages':location.hostname==='visual-workshop.supermaple9.chatgpt.site'?'视界工坊原站':'本地或其他部署';
  const link=(href,label)=>`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  showModal(`<section class="vw-about"><h2 class="modal-title">关于视界工坊</h2>
    <p>转动立体看三视图，或从两幅投影推回可能的形体。通过割补和剖切，观察每一条线是怎么形成的。</p>
    <div class="vw-about-details"><span>当前站点　<strong>${current}</strong></span>
    <span>网站版本　${live?link(repo+'/commit/'+id,id.slice(0,8)):'本地预览'}</span></div>
    <p>两个网址使用同一份网站内容。学习记录、模型和草稿保存在各自浏览器里。换站前，请在「我的进步」导出整站备份，再到另一站恢复。</p>
    <div class="vw-about-links">${link(target+'#'+route,onPages?'在原站打开':'在 GitHub Pages 打开')}${link(repo+'/blob/main/handbook/START.md','图解上手指南')}${link(repo+'/tree/main/examples','下载示例材料')}${link(repo,'查看项目')}${link(repo+'/issues/new/choose','反馈问题或建议')}</div>
    <p class="vw-about-note">反馈内容会公开。请遮住姓名、学号和课程资料中的隐私信息。</p></section>`);
}
const actions={
 'site-info':showSiteInfo,
 'workshop-model':()=>openModelInWorkshop(model),
 'contour-model':()=>{
   workshopHandoff={model,unit:model.mmPerUnit,tool:'views',states:{views:{mode:'contour',controls:{contour:{shape:'current'}}}}};
   navigate('workshop/contour');
 },
 'save-lab':saveLabObservation,
 'write-observation':writeObservationNote,
 'upload':()=>$('#model-upload').click(),
 'model-library':modelLibrary,
 'close':closeModal,
 'reset-camera':()=>{setAutoRotate(false);viewer?.reset();setCameraSelection('iso');toast('已恢复默认立体视角');},
 'auto-rotate':()=>{if(viewer){if(animPlaying)stopDemo();setAutoRotate(!viewer.auto);if(viewer.auto)setCameraSelection(null);}},
 'wireframe':()=>{
   settings.wire=!settings.wire;viewer?.wire(settings.wire);
   const toggle=$('[data-action="wireframe"]');
   toggle.setAttribute('aria-pressed',String(settings.wire));
   toggle.textContent=(settings.wire?'✓ ':'')+'线框观察';
 },
 'play':playDemo,'demo':()=>{if(page!=='lab')navigate('lab');animTime=0;playDemo();},
 'export-svg':()=>{download('三视图-'+model.name+'.svg',projectionSVG(model,{guides:settings.guides,hidden:settings.hidden}), 'image/svg+xml');toast('已导出矢量三视图，可打印或放大查看');},
 'export-dxf':()=>{
  const mmPerUnit=model.mmPerUnit;
  download('三视图-'+model.name.replace(/[\\/:*?"<>|]/g,'_')+'.dxf',projectionDXF(getProjectionData(model),{mmPerUnit,hidden:settings.hidden}),'application/dxf');
  toast(mmPerUnit?'已导出毫米制的可编辑三视图图线。':'已按模型单位导出。请在 CAD 中确认实际尺寸。');
 },
 'sample-model':()=>download('阶梯体示例.json',JSON.stringify({name:'阶梯体',heights:[[1,1,1],[2,2,2],[3,3,3]]},null,2)),
 'custom-model':()=>{closeModal();navigate('builder');},
 'build-custom':()=>{const v=['l','w','h'].map(k=>Number($('#custom-'+k).value));if(v.some(n=>!Number.isInteger(n)||n<1||n>8))return toast('请输入 1–8 的整数尺寸');const [l,w,h]=v;const m={id:'custom',name:`长方体 ${l}×${w}×${h}`,level:'自定义',heights:Array.from({length:w},()=>Array(l).fill(h))};model=m;closeModal();cleanup();renderLab();},
 'help':()=>showModal('<h2 class="modal-title">从一个立体开始</h2><div class="modal-copy"><p>在投影实验室选择模型或导入 OBJ、STL、模型 JSON。先核对文件单位和观察方向，再带模型制图。</p><p>点三视图或立体中的同一条棱，可以核对位置、线型和遮挡。也可从「查线读数」用列表选择。</p><p>「保存观察」将模型和当前视角存入「我的工程」。学习进度可以在「我的进步」导出 JSON。</p><div class="callout">第一角投影采用主视在上、俯视在下、左视在右的排列。</div></div>'),
 'back-lab':()=>navigate('lab'),'inspect-slot':()=>{model=MODELS[2];settings.hidden=true;navigate('lab');},
 'lesson-complete':()=>{if(!db.completedLessons.includes(lesson))db.completedLessons.push(lesson);save();renderLearn();toast('已标记这个主题为已学');},
 'export-records':()=>{download('视界工坊-学习记录-'+today()+'.json',JSON.stringify(db,null,2));toast('学习记录已导出，记得妥善保存');},
 'import-records':()=>$('#record-upload').click(),
 'import-site':()=>$('#site-backup-upload').click(),
 'export-site':exportAllSiteData,
 'toggle-navigation':()=>setNavigationOpen($('[data-action="toggle-navigation"]').getAttribute('aria-expanded')!=='true')
};
document.addEventListener('click',event=>{
  const button=event.target.closest('button,[data-lesson],a.brand');
  if(!button||button.disabled)return;
  const {page:target,action,model:modelId,camera,lesson:topic,topic:tab,linecase}=button.dataset;
  if(button.matches('a.brand')){
    event.preventDefault();
    navigate('home');
  }else if(target){
    if(target==='lab'&&observation&&button.closest('.workshop-heading')){
      navigate(observationAddress(observation.id,{...observation,stage:'lab'}));
    }else navigate(target);
  }else if(action)actions[action]?.();
  else if(Object.hasOwn(button.dataset,'labMore')){
    const open=button.getAttribute('aria-expanded')!=='true';
    button.setAttribute('aria-expanded',String(open));
    button.textContent=open?'收起操作':'更多操作';
  }else if(button.dataset.labRule){
    const rule=button.dataset.labRule;
    selectedRule=selectedRule===rule?null:rule;
    if(selectedRule){
      animTime=100;
      stopDemo();
      settings.guides=true;
      settings.point=true;
      $('[data-setting="guides"]').checked=true;
      $('[data-setting="point"]').checked=true;
      viewer?.point(point);
    }
    updateProjection();
    bringLabIntoView();
    recordGuidedExperiment(true);
  }else if(Object.hasOwn(button.dataset,'labStage')){
    const step=labStages[Number(button.dataset.labStage)];
    if(!step)return;
    clearInterval(animTimer);
    animPlaying=false;
    animTime=step[1];
    bringLabIntoView(true);
    const play=$('[data-action="play"]');
    if(play)play.textContent='播放投影动画';
    updateProjection();
    recordGuidedExperiment(true);
  }else if(button.dataset.bracketStage){
    const stage=BRACKET_TRANSFER_STAGES.find(item=>item.id===button.dataset.bracketStage);
    if(stage&&model.id==='teaching-bracket')applyBracketStage(stage);
  }else if(button.dataset.labPaneButton){
    showLabPane(button.dataset.labPaneButton);
  }
  else if(modelId){
    const chosen=MODELS.find(item=>item.id===modelId);
    if(chosen){closeModal();useLabModel(chosen);}
  }else if(camera){
    setAutoRotate(false);
    viewer?.view(camera);
    setCameraSelection(camera);
  }else if(topic!==undefined)navigate(quickLessonAddress(Number(topic)));
  else if(tab!==undefined){
    lesson=Number(tab);
    if(!observation){activeAddress=quickLessonAddress(lesson);replaceLocation();}
    renderLearn();
  }
  else if(linecase){renderLineCase(linecase);storeLearnState(observation);}
});
document.addEventListener('change',event=>{
  const t=event.target;
  if(t.dataset.setting){
    settings[t.dataset.setting]=t.checked;
    if(t.dataset.setting==='point')viewer?.point(settings.point?point:null);
    if(!settings.point||!settings.guides)selectedRule=null;
    updateProjection();
  }
});
document.addEventListener('input',event=>{
  const t=event.target;
  if(t.dataset.coordinate){teachingPoint[t.dataset.coordinate]=Number(t.value);$('#value-'+t.dataset.coordinate).textContent=t.value;updatePointDiagram();storeLearnState(observation);}
  else if(t.id==='anim-range'){
    animTime=Number(t.value);
    stopDemo();
    updateProjection({motionOnly:true});
  }else if(t.dataset.labCoordinate&&page==='lab'&&!beginnerLab&&!observation?.descriptor?.labPoint){
    point=moveLabPoint(point,getProjectionData(model).d,t.dataset.labCoordinate,t.valueAsNumber);
    viewer?.point(point);
    updateProjection();
  }
  else if(t.dataset.introY!==undefined&&beginnerLab?.id==='ox'){
    beginnerLab.y=beginnerPoint(t.valueAsNumber).y;
    $('[data-intro-y-value]').value=String(beginnerLab.y);
    $('[data-intro-return]').href='#'+beginnerPathAddress('ox',beginnerLab.y);
    activeAddress=beginnerLabAddress('ox',beginnerLab.y);
    replaceLocation();
    rememberLearningActivity('beginner',beginnerPathAddress('ox',beginnerLab.y));
    syncPoint();
    updateProjection();
  }
});
$('#model-upload').addEventListener('change',async event=>{
  const file=event.target.files[0];
  if(!file)return;
  event.target.value='';
  const request=++pendingModelImport;
  try {
    const source=await prepareModelImport(file);
    if(request!==pendingModelImport){disposeMeshImport(source);source.builderModel?.geometry?.dispose();return;}
    if(source.builderModel){
      closeModal();
      pickLibraryModel(source.builderModel);
      toast('定制模型已打开，可从模型定制或制图工具继续。');
      return;
    }
    showModal('');
    importCleanup=mountModelImportSetup($('#modal-body'),source,{
      preview:thumbnailSVG,
      diagnosticPreview:(model,diagnosticLocations)=>projectionSVG(model,{guides:false,hidden:true,diagnosticLocations}),
      onAccept:(next,destination)=>{
        closeModal();
        if(destination==='workshop'){
          if(observation)navigate('lab');
          openModelInWorkshop(next);
        } else pickLibraryModel(next);
        toast('已按确认的单位和观察方向导入。');
      },
    });
  } catch(error) { if(request===pendingModelImport)toast(error.message); }
});
function restoreLearningRecord(data){
 if(data?.version!==1||!Array.isArray(data.attempts))throw new Error('这不是视界工坊的学习记录备份');
 const ids=new Set(QUESTIONS.map(question=>question.id));
 const valid=data.attempts.filter(a=>ids.has(a?.qid)&&typeof a.correct==='boolean'&&typeof a.reveal==='boolean'
  &&/^\d{4}-\d{2}-\d{2}$/.test(a.day)&&typeof a.at==='string'&&Number.isFinite(Date.parse(a.at))
  &&Number.isInteger(a.hints)&&a.hints>=0&&a.hints<=3&&Number.isFinite(a.seconds)&&a.seconds>=0
  &&Number.isInteger(a.stars)&&a.stars>=0&&a.stars<=3);
 const existing=new Set(db.attempts.map(a=>a.qid+'|'+a.at));
 let attempts=0;
 for(const {qid,correct,reveal,day,at,hints,seconds,stars,choice} of valid){
  const key=qid+'|'+at;
  if(existing.has(key))continue;
  db.attempts.push({qid,correct,reveal,day,at,hints,seconds,stars,choice:String(choice||'').slice(0,300)});
  existing.add(key);
  attempts++;
 }
 db.attempts.sort((a,b)=>a.at.localeCompare(b.at));
 db.wrong={};
 for(const a of db.attempts){
  if(a.correct){
   if(db.wrong[a.qid])db.wrong[a.qid].mastered=true;
  }else db.wrong[a.qid]={mastered:false,count:(db.wrong[a.qid]?.count||0)+1,lastAt:a.at,choice:a.choice};
 }
 if(Array.isArray(data.completedLessons)){
  db.completedLessons=[...new Set([...db.completedLessons,...data.completedLessons.filter(index=>Number.isInteger(index)&&index>=0&&index<TOPICS.length)])];
 }
 if(Array.isArray(data.drawings)){
  const times=new Set(db.drawings.map(drawing=>drawing.at));
  for(const drawing of data.drawings){
   if(!drawing)continue;
   const {at,model,view,coverage,passed,answerUsed}=drawing;
   if(typeof at!=='string'||!Number.isFinite(Date.parse(at))||times.has(at)||!MODELS.some(item=>item.id===model)
    ||!['front','top','left'].includes(view)||!Number.isFinite(coverage)||coverage<0||coverage>100)continue;
   db.drawings.push({at,model,view,coverage,passed:!!passed,answerUsed:!!answerUsed});
   times.add(at);
  }
 }
 const chapters=mergeCourseProgress(db.courseProgress,data.courseProgress);
 const count=db.bookmarks.length;
 db.bookmarks=mergeBookmarks(db.bookmarks,data.bookmarks);
 finder.refresh();
 return {attempts,chapters,bookmarks:db.bookmarks.length-count};
}
$('#record-upload').addEventListener('change',async e=>{
 const file=e.target.files[0];
 if(!file)return;
 try{
  if(file.size>3*1024*1024)throw new Error('备份文件应小于 3 MB');
  const {attempts,chapters,bookmarks}=restoreLearningRecord(JSON.parse(await file.text()));
  const saved=save();
  if(page==='progress')renderProgress();
  if(saved)toast(`已合并 ${chapters} 章课程、${attempts} 条历史记录，新增 ${bookmarks} 项收藏`);
 }catch(error){toast(error.message);}
 finally{e.target.value='';}
});
async function exportAllSiteData(){
 const button=$('[data-action="export-site"]');
 if(button)button.disabled=true;
 try{
  flushLabSave(true);
  const json=await exportSiteBackup({learning:db,courseResume:await courseResume.records(),embedded:exportEmbeddedCourseLabs()});
  download('视界工坊-整站备份-'+today()+'.viewlab.json',json);
  toast('整站备份已导出');
 }catch(error){toast(error.message||'整站备份未完成');}
 finally{if(button)button.disabled=false;}
}
$('#site-backup-upload').addEventListener('change',async event=>{
 const file=event.target.files[0];
 event.target.value='';
 if(!file)return;
 try{
  if(file.size>siteBackupLimit)throw new Error('整站备份应小于 200 MB');
  const data=readSiteBackup(await file.text());
  const snapshots=data.projects.reduce((total,item)=>total+item.snapshots.length,0);
  showModal(`<h2 class="modal-title">预览整站备份</h2><form class="site-restore-form"><p>${esc(file.name)}</p>
   <fieldset><legend>选择本次恢复的内容</legend>
    <label><input name="learning" type="checkbox" checked> 学习记录（含 ${cleanBookmarks(data.learning.bookmarks).length} 项收藏）</label>
    <label><input name="experiments" type="checkbox" checked> 续学与实验草稿（${data.experiments.length} 个续学位置，${data.drafts.length} 类本地草稿）</label>
    <label><input name="projects" type="checkbox" checked> 我的工程与观察笔记（${data.projects.length} 项，${snapshots} 个快照）</label>
    <label><input name="replace" type="checkbox"> 用备份替换已有的同类本地草稿</label>
   </fieldset><p>学习记录会合并。较旧或无法确认来源版本的草稿会作为独立副本存入「我的工程」。续学状态保留较新的一份。</p><p role="status" data-site-restore-status></p><button type="submit" class="primary">确认恢复所选内容</button></form>`);
  const form=$('.site-restore-form');
  form.addEventListener('submit',async e=>{
   e.preventDefault();
   const options=new FormData(form),button=e.submitter;
   if(!['learning','experiments','projects'].some(key=>options.has(key)))return toast('请选择要恢复的内容');
   if(button)button.disabled=true;
   const status=form.querySelector('[data-site-restore-status]');
   const results=[];
   try{
    if(options.has('learning')){
      const counts=restoreLearningRecord(data.learning);
      if(!save())throw new Error('学习记录仅在当前页面临时合并。请先导出备份并检查浏览器存储空间。');
      results.push(`合并 ${counts.chapters} 章学习记录，新增 ${counts.bookmarks} 项收藏`);
    }
    let sources;
    if(options.has('projects')){
     const counts=await restoreSiteProjects(data.projects,data.active);
     sources=counts.sources;
     results.push(`恢复 ${counts.restored} 项工程、${counts.snapshotCount} 个快照（${counts.duplicated} 项工程为副本）`);
    }
    if(options.has('experiments')){
     const count=await courseResume.restore(data.experiments);
     const embedded=importEmbeddedCourseLabs(data.embedded);
     const drafts=await restoreSiteDrafts(data.drafts,{replace:options.has('replace'),sources,projects:data.projects});
     results.push(`恢复 ${count} 个续学位置、${embedded??0} 个讲义实验和 ${drafts.restored} 类本地草稿`);
     if(drafts.recovered)results.push(`${drafts.recovered} 个来源草稿副本已保存到「我的工程」`);
     if(drafts.invalid)results.push(`跳过 ${drafts.invalid} 个格式无效的来源草稿`);
     if(drafts.kept)results.push(`保留 ${drafts.kept} 类本地草稿`);
     if(drafts.failed)results.push(`${drafts.failed} 类草稿无法写入，请保留备份文件`);
    }
    closeModal();
    if(page==='progress')renderProgress();
    toast(results.join('，'));
   }catch(error){status.textContent=[...results,error.message].join('。');}
   finally{if(button)button.disabled=false;}
  });
 }catch(error){toast(error.message);}
});
$('#modal').addEventListener('click',e=>{if(e.target===$('#modal')){const r=$('#modal').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeModal();}});
$('#modal').addEventListener('close',()=>{if(!$('#modal').open){importCleanup?.();importCleanup=null;}});
function currentRoute(){return resolveAddress(location.hash.slice(1));}
window.addEventListener('hashchange',()=>{const route=currentRoute();if(route!==activeAddress||location.hash!=='#'+route)navigate(route);});
function updateConnectionMessage(){
  const message=$('[data-connection-message]');
  if(message)message.hidden=globalThis.navigator?.onLine!==false;
}
window.addEventListener('online',updateConnectionMessage);
window.addEventListener('offline',updateConnectionMessage);
updateConnectionMessage();
window.addEventListener('pagehide',()=>{flushLabSave(true);storeLearnState(observation,true);});
Promise.resolve(courseResume.ready).finally(()=>{if(!activeAddress)navigate(currentRoute());});
