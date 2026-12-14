import assert from 'node:assert/strict';
import {inferCandidates,newCompletion} from '../docs/completion-core.js';
import {analyzeCandidatePair,renderCandidateComparison} from '../docs/completion-candidate-analysis.js';
import {diagnoseKnownViews} from '../docs/completion-diagnostics.js';
import {createBracketExample} from '../docs/bracket-example.js';
import {BRACKET_TRANSFER_STAGES,pickBracketFeature} from '../docs/bracket-transfer.js';
import {createProjectionInspection} from '../docs/projection-inspector.js';
import {completionReview,finishCompletionReview,readCompletionReviewAddress,saveCompletionReview} from '../docs/completion-review.js';
import {sheetLayoutFindings} from '../docs/workshop-sheet-layout.js';

const rectangle=(id,w,h)=>({id,type:'rect',role:'outline',style:'solid',points:[[0,0],[w,h]]});
const drawing=newCompletion();
drawing.size={x:4,y:3,z:5};
drawing.views.front.entities=[rectangle('front',4,5)];
drawing.views.left.entities=[rectangle('left',3,3)];
const mismatch=diagnoseKnownViews(drawing,20);
assert.equal(mismatch.axis,'z');
assert.equal(mismatch.bands.length,1);
assert.deepEqual(mismatch.views.map(view=>view.range),[[0,5],[0,3]]);
const reviewAddress=saveCompletionReview({doc:drawing,editor:{resolution:20},index:0,undo:[]},'completion');
const route=readCompletionReviewAddress(reviewAddress);
assert.equal(route.mode,'review');
const frozen=completionReview(route.id);
assert.equal(frozen.doc.title,drawing.title);
finishCompletionReview(frozen);
assert.equal(frozen.resumed,true);
assert.equal(readCompletionReviewAddress('completion/review/anything'),null);

drawing.size.z=3;
drawing.views.front.entities=[rectangle('front',4,3)];
const inferred=inferCandidates(drawing,12);
assert.ok(inferred.candidates.length>1);
const comparison=analyzeCandidatePair(drawing,inferred);
assert.ok(comparison.verified);
assert.ok(comparison.target.changed>0);
assert.ok(comparison.section.changed>0);
assert.equal(comparison.known.every(view=>view.checks.every(check=>check.missed===0&&check.extra===0)),true);
assert.match(renderCandidateComparison(drawing,inferred),/模型单位/);
assert.match(renderCandidateComparison(drawing,inferred,0,1,{metric:true}),/mm³/);

const bracket=createBracketExample().model;
const inspection=createProjectionInspection(bracket);
const bracketPicks=BRACKET_TRANSFER_STAGES.map(stage=>pickBracketFeature(bracket,stage,()=>inspection));
assert.ok(bracketPicks.every(Boolean));
assert.equal(bracketPicks[0].kind,'face');
assert.equal(inspection.entities.face[bracketPicks[0].index].curved,false);
assert.equal(inspection.entities.edge[bracketPicks[1].index].source,'hole-boundary');
assert.match(inspection.entities.edge[bracketPicks[2].index].type,/盲孔孔底/);
bracket.geometry.dispose();

const box=(x,y,width,height)=>({x,y,width,height});
const frame=box(7,7,100,80);
const labelA=box(13,11,6,4);
const labelB=box(15,12,6,4);
const crossing={a:[8,13],b:[35,13],stroke:.3,dashes:[],name:'主视图线'};
const findings=sheetLayoutFindings({frame,areas:[],fixedLabels:[],lines:[crossing],
  views:[{name:'左视图',shapes:[{box:box(105,15,8,8)}]}],
  marks:[{index:0,shapes:[{box:labelA}],labels:[labelA]},{index:1,shapes:[{box:labelB}],labels:[labelB]}]});
assert.ok(findings.some(finding=>finding.type==='frame'&&finding.item.name==='左视图'));
assert.ok(findings.some(finding=>finding.type==='labels'&&finding.other.index===1));
assert.ok(findings.some(finding=>finding.type==='line'&&finding.where===crossing.name));
assert.equal(sheetLayoutFindings({frame,areas:[],fixedLabels:[],lines:[],
  views:[],marks:[{index:0,shapes:[{box:labelA}],labels:[labelA]}]}).length,0);
console.log('Candidate evidence, conflict snapshot, bracket picks and sheet collision geometry passed.');
