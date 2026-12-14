import {lessonInteractions, observationAddress, readObservation} from './course-links.js?v=20261201-learning-v28';
import {courseExperiments, experimentNames} from './course-labs.js?v=20261202-v29';
import {courseAddress,isExperimentId,parseCourseAddress} from './course-address.js';

export {courseAddress,isExperimentId};
const isChapter = id => Object.hasOwn(lessonInteractions, id);
const timestamp = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)
  && Number.isFinite(Date.parse(value)) ? value : undefined;
const latest = (previous, next) => !previous || next?.at > previous.at ? next : previous;

export function readCourseAddress(address) {
  const parsed = parseCourseAddress(address);
  return parsed && isChapter(parsed.chapterId) ? parsed : null;
}

function embeddedAddress(chapter,id,address) {
  const target=readCourseAddress(address);
  return target?.chapterId===chapter&&target.labId===id&&courseExperiments(chapter).includes(id)?target.address:null;
}

export function recordCourseProgress(progress, chapterId, {opened, read, checkpoint, experiment, engaged = false}) {
  if (!isChapter(chapterId)) return false;
  const record = progress[chapterId] ?? {};
  let changed = false;
  const at = new Date().toISOString();
  if (opened && !record.openedAt) {
    record.openedAt = at;
    changed = true;
  }
  if (typeof read === 'boolean' && read !== Boolean(record.reading?.done)) {
    record.reading = {done:read, at};
    changed = true;
  }
  if (checkpoint && record.checkpoint?.address !== checkpoint) {
    record.checkpoint = {address:checkpoint, at};
    changed = true;
  }
  if (experiment && isExperimentId(experiment.id) && ['guided','embedded'].includes(experiment.scope)) {
    const key = `${experiment.scope}:${experiment.id}`;
    record.experiments ??= {};
    if (!Object.hasOwn(record.experiments,key)) {
      record.experiments[key] = {visitedAt:at};
      changed = true;
    }
    const entry = record.experiments[key];
    if (!entry.engagedAt && engaged) {
      entry.engagedAt = at;
      changed = true;
    }
    if (experiment.scope==='embedded') {
      const address=embeddedAddress(chapterId,experiment.id,experiment.address);
      if(record.latestEmbedded?.id!==experiment.id||address&&record.latestEmbedded.address!==address){
        record.latestEmbedded = {id:experiment.id,at,...(address?{address}:{})};
        changed = true;
      }
    }
  }
  if (changed) progress[chapterId] = record;
  return changed;
}

export function normalizeCourseProgress(data) {
  const result = {};
  for (const id of Object.keys(lessonInteractions)) {
    const source = data?.[id];
    if (!source || typeof source !== 'object') continue;
    const record = {};
    const openedAt = timestamp(source.openedAt);
    if (openedAt) record.openedAt = openedAt;
    const readAt = timestamp(source.reading?.at);
    if (readAt && typeof source.reading.done === 'boolean') record.reading = {done:source.reading.done,at:readAt};
    const checkpointAt = timestamp(source.checkpoint?.at);
    const checkpoint = typeof source.checkpoint?.address === 'string' ? readObservation(source.checkpoint.address) : null;
    if (checkpointAt && checkpoint?.id === id && checkpoint.step !== undefined) {
      record.checkpoint = {address:checkpoint.address,at:checkpointAt};
    }
    const experiments = {};
    for (const [key, entry] of Object.entries(source.experiments ?? {}).slice(0,64)) {
      const [scope, experimentId, extra] = key.split(':');
      if (!['guided','embedded'].includes(scope) || !isExperimentId(experimentId) || extra !== undefined) continue;
      const engagedAt = timestamp(entry?.engagedAt);
      const visitedAt = timestamp(entry?.visitedAt) ?? engagedAt;
      if (visitedAt) experiments[key] = engagedAt ? {visitedAt,engagedAt} : {visitedAt};
    }
    if (Object.keys(experiments).length) record.experiments = experiments;
    const embeddedAt = timestamp(source.latestEmbedded?.at);
    const embeddedId = source.latestEmbedded?.id;
    if (embeddedAt && isExperimentId(embeddedId) && Object.hasOwn(experiments,'embedded:'+embeddedId)) {
      const address=embeddedAddress(id,embeddedId,source.latestEmbedded.address);
      record.latestEmbedded = {id:embeddedId,at:embeddedAt,...(address?{address}:{})};
    }
    if (Object.keys(record).length) result[id] = record;
  }
  return result;
}

function firstSeen(previous, next) {
  return !previous || next && next < previous ? next : previous;
}

export function mergeCourseProgress(progress, data) {
  let merged = 0;
  for (const [id, incoming] of Object.entries(normalizeCourseProgress(data))) {
    const current = progress[id] ?? {};
    const record = {...current};
    if (incoming.openedAt) record.openedAt = firstSeen(current.openedAt,incoming.openedAt);
    if (incoming.reading) record.reading = latest(current.reading,incoming.reading);
    if (incoming.checkpoint) record.checkpoint = latest(current.checkpoint,incoming.checkpoint);
    if (incoming.latestEmbedded) record.latestEmbedded = latest(current.latestEmbedded,incoming.latestEmbedded);
    for (const [key, entry] of Object.entries(incoming.experiments ?? {})) {
      if (record.experiments === current.experiments) record.experiments = {...current.experiments};
      const saved = current.experiments?.[key];
      const visitedAt = firstSeen(saved?.visitedAt,entry.visitedAt);
      const engagedAt = firstSeen(saved?.engagedAt,entry.engagedAt);
      record.experiments[key] = engagedAt ? {visitedAt,engagedAt} : {visitedAt};
    }
    if (JSON.stringify(record) !== JSON.stringify(current)) {
      progress[id] = record;
      merged++;
    }
  }
  return merged;
}

const escape = text => String(text).replace(/[&<>"']/g, character => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
}[character]));

export function courseProgressMarkup(progress, chapterIds, chapterTitle, canResume, exactResume=()=>null) {
  const readingCount = chapterIds.filter(id => progress[id]?.reading?.done).length;
  const enteredCount = chapterIds.filter(id => Object.keys(progress[id]?.experiments ?? {}).length).length;
  const handsOnCount = chapterIds.filter(id => Object.values(progress[id]?.experiments ?? {}).some(entry => entry.engagedAt)).length;
  return `
    <section class="content-card course-progress" aria-labelledby="course-progress-title">
      <div class="section-heading"><div><h2 id="course-progress-title">工程制图课程进度</h2>
        <p>读完后可在讲义里标为已读。切换投影、调整参数或动手修改后，会记录实际操作。</p>
      </div></div>
      <dl class="course-progress-totals">
        <div><dt>已读讲义</dt><dd>${readingCount} <span>/ ${chapterIds.length} 章</span></dd></div>
        <div><dt>进入过实验</dt><dd>${enteredCount} <span>/ ${chapterIds.length} 章</span></dd></div>
        <div><dt>亲手操作过</dt><dd>${handsOnCount} <span>/ ${chapterIds.length} 章</span></dd></div>
      </dl>
      <ul class="course-progress-list">${chapterIds.map(id => {
        const record = progress[id];
        const entries = Object.values(record?.experiments ?? {});
        const engaged = entries.filter(entry => entry.engagedAt).length;
        const outstanding = record?.reading?.done ? '讲义已读' : record?.openedAt ? '讲义已打开' : '讲义未打开';
        const practice = engaged ? '亲手操作过' : entries.length ? '已进入实验' : '尚未进入实验';
        const checkpoint = record?.checkpoint && readObservation(record.checkpoint.address);
        const resumable = checkpoint && canResume(checkpoint);
        const saved=exactResume(id);
        const guideLink=saved?'resume/'+id:resumable?checkpoint.address:observationAddress(id);
        const guideLabel=saved?'继续上次实验':resumable?`继续观察第 ${checkpoint.step+1} 步`:'进入示例工作区';
        const labs=courseExperiments(id);
        const labEntries=labs.map(lab=>[lab,record?.experiments?.['embedded:'+lab]]);
        const completedLabs=labEntries.filter(([,entry])=>entry?.engagedAt).length;
        return `<li>
          <h3><a href="#${courseAddress(id)}">${escape(chapterTitle(id))}</a></h3>
          <div class="course-progress-status">
            <span data-done="${Boolean(record?.reading?.done)}">${outstanding}</span>
            <span data-done="${Boolean(engaged)}">${practice}</span>
            ${checkpoint && !resumable ? `<span>上次打开第 ${checkpoint.step+1} 步</span>` : ''}
          </div>
          <div class="course-progress-links"><a href="#${escape(guideLink)}">${guideLabel}</a>
            ${labs.includes(record?.latestEmbedded?.id) ? `<a href="#${escape(record.latestEmbedded.address??courseAddress(id,record.latestEmbedded.id))}">继续讲义内实验</a>` : ''}
          </div>
          ${labs.length?`<details class="course-progress-labs">
            <summary>讲义内实验 · 已操作 ${completedLabs} / ${labs.length}</summary>
            <ul>${labEntries.map(([lab,entry])=>`<li class="course-progress-lab">
              <a href="#${courseAddress(id,lab)}">${escape(experimentNames[lab])}</a>
              <span>${entry?.engagedAt?'已动手':entry?'已打开':'未打开'}</span></li>`).join('')}</ul>
          </details>`:''}
        </li>`;
      }).join('')}</ul>
    </section>`;
}
