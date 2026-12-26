import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession, gradeRecall, buildAttempt } from '../src/domain/session.js';
import { buildRecords } from '../src/domain/schedule.js';
import { inputStep } from '../src/views/quiz-steps.js';
import { planImport } from '../src/domain/imports.js';
const question={id:'q',category:'l',prompt:'測試',answer:'例文です。',skill:'grammar'};
function session(){return {...createSession({bank:'b',mode:'daily',limit:1,ids:['q'],wordMode:'type'}),stage:'compare',typed:'これはテストです。'};}
test('pending sentence is a third outcome with raw text and snapshot',()=>{
 const p=session();assert.equal(gradeRecall(p,null),true);assert.equal(p.chosen,'__recall_pending');assert.equal(gradeRecall(p,true),false);
 const e=buildAttempt({practice:p,question,correct:null,style:'input',id:'e',at:'2026-12-26T00:00:00Z',day:'2026-12-26'});
 assert.equal(e.ok,null);assert.equal(e.assessment,'pending');assert.equal(e.typed,p.typed);assert.equal(e.reference,question.answer);assert.equal(e.mode,'sentence');
});
test('empty answer cannot be submitted for AI review',()=>{const p=session();p.typed=' ';assert.equal(gradeRecall(p,null),false);assert.match(inputStep(p,question).actions,/id="recall-pending" class="secondary wide" disabled/);});
test('only sentence comparison offers third option',()=>{assert.match(inputStep(session(),question).actions,/recall-pending/);assert.doesNotMatch(inputStep(session(),{...question,category:'v'}).actions,/recall-pending/);});
test('pending backup preserves null, raw text and review status',()=>{const p=session();gradeRecall(p,null);const e=buildAttempt({practice:p,question,correct:null,style:'input',id:'e',at:'2026-12-26T00:00:00Z',day:'2026-12-26'});const result=planImport([e],{banks:[{id:'b'}],questions:{b:[question]},known:[]});assert.equal(result.accepted.length,1);assert.equal(result.accepted[0].ok,null);assert.equal(result.accepted[0].assessment,'pending');});
test('ordinary self grading remains unchanged',()=>{const p=session();assert.equal(gradeRecall(p,true),true);const e=buildAttempt({practice:p,question,correct:true,style:'input',id:'e',at:'2026-12-26T00:00:00Z',day:'2026-12-26'});assert.equal(e.assessment,'self');assert.equal(buildRecords([e],'b').get('q').c,1);});
