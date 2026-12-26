// The running session: question screen, its controls and the completion summary.
import { answerStyle, recallDirection, recallMatch, recallPrompt, speechText } from '../domain/answers.js';
import { categoryOf, categoryText, isAnswer, isSentence } from '../domain/questions.js';
import { gradeRecall, leaveEntry } from '../domain/session.js';
import {
  finishSession, nextQuestion, recordAnswer, sessionQuestion, startSession, updateStep
} from '../core/practice.js';
import { app, saveCache, todaySummary } from '../core/store.js';
import { navigate } from '../core/router.js';
import { progressBar, section } from '../ui/components.js';
import { $, html, message, onClick } from '../ui/dom.js';
import { speak } from '../ui/speech.js';
import { choiceStep, flashStep, inputStep } from './quiz-steps.js';

const STEPS = { choice: choiceStep, flash: flashStep, input: inputStep };

export function renderQuiz(container) {
  const practice = app.data.practice;
  if (!practice) return navigate('practice');
  if (practice.finished) return renderComplete(container, practice);
  const question = sessionQuestion();
  if (!question) return finishSession();

  const style = answerStyle(practice, question);
  const step = STEPS[style](practice, question);
  const tags = [categoryText(categoryOf(question))];
  if (question.level) tags.push(question.level);
  if (style === 'input') tags.push(isSentence(question) ? '主動造句・自評' : '主動回想', recallDirection(question).label);
  const counter = practice.unlimited ? `已做 ${practice.done} · 第 ${practice.cycle} 輪` : `${practice.i + 1} / ${practice.qs.length}`;
  const canSpeak = style !== 'input' || ['compare', 'done'].includes(practice.stage);
  // Choice and flash steps draw their own prompt.
  const prompt = style === 'input' ? `<div class="q">${html(recallPrompt(question))}</div>` : '';

  container.innerHTML = `
    <div class="line"><button type="button" class="textbtn" id="pause-session">‹ 暫停並返回</button>
      <span class="muted">${counter}</span></div>
    ${progressBar(practice.unlimited ? 1 : practice.i / practice.qs.length)}
    ${section(`${tags.map(tag => `<span class="tag">${html(tag)}</span>`).join('')}${prompt}${step.panel}`)}
    ${step.actions}
    <div class="line quiz-footer">
      ${canSpeak ? '<button type="button" class="textbtn" id="speak">♪ 播放日語（裝置支援時）</button>' : '<span></span>'}
      <button type="button" class="textbtn" id="end-session">結束練習</button>
    </div>`;

  bindFrame(practice, question);
  if (style === 'choice') bindChoice(container, practice, question);
  if (style === 'flash') bindFlash(practice, question);
  if (style === 'input') bindRecall(container, practice, question);
}

function bindFrame(practice, question) {
  onClick('pause-session', () => { saveCache(); navigate('practice'); });
  onClick('end-session', () => { if (confirm('結束今次練習？已答紀錄會保留。')) finishSession(); });
  onClick('speak', () => speak(speechText(practice, question)));
  onClick('next-question', nextQuestion);
}

function bindChoice(container, practice, question) {
  container.querySelectorAll('[data-option]').forEach(button => {
    button.onclick = () => {
      if (practice.chosen !== null) return;
      practice.chosen = practice.opts[Number(button.dataset.option)];
      recordAnswer(question, isAnswer(question, practice.chosen), 'choice');
      updateStep();
    };
  });
}

function bindFlash(practice, question) {
  const grade = remembered => {
    recordAnswer(question, remembered, 'flash');
    nextQuestion();
  };
  onClick('flip-card', () => { practice.flipped = true; updateStep(); });
  onClick('flash-remember', () => grade(true));
  onClick('flash-forgot', () => grade(false));
}

function bindRecall(container, practice, question) {
  const grade = (correct, automatic = false) => {
    if (!gradeRecall(practice, correct, automatic)) return;
    recordAnswer(question, correct, 'input');
    updateStep();
  };
  const skip = () => { leaveEntry(practice, question); updateStep(); };

  const input = $('recall-input');
  if (input) {
    input.addEventListener('input', () => { practice.typed = input.value.slice(0, 600); });
    input.addEventListener('change', saveCache);
  }
  onClick('submit-recall', () => {
    if (!practice.typed.trim()) return message('請先輸入答案，或者選擇睇提示。', true);
    if (categoryOf(question) === 'v' && recallMatch(question, practice.typed)) return grade(true, true);
    skip();
  });
  onClick('skip-recall', skip);
  container.querySelectorAll('[data-hint]').forEach(button => {
    button.onclick = () => {
      practice.hintPick = practice.opts[Number(button.dataset.hint)];
      practice.stage = 'compare';
      updateStep();
    };
  });
  onClick('reveal-recall', () => { practice.stage = 'compare'; updateStep(); });
  onClick('recall-right', () => grade(true));
  onClick('recall-wrong', () => grade(false));
  onClick('recall-pending', () => { if (isSentence(question)) grade(null); });
}

function renderComplete(container, practice) {
  const goal = todaySummary().goal;
  const waiting = practice.pendingReview || 0;
  const graded = practice.done - waiting;
  container.innerHTML = section(`<div class="eyebrow">SESSION COMPLETE</div>
    <h1 lang="ja">お疲れさま。</h1>
    <div class="big">${practice.correct}/${graded}</div>
    <p class="muted">今次答啱／已評分題數${waiting ? ` · ${waiting} 題待評估` : ''}</p>
    ${progressBar(graded ? practice.correct / graded : 0)}
    <p>答錯嘅內容會留喺錯題及到期重溫；答啱嘅題目會逐步延長重溫間隔。</p>
    <div class="stack">
      <button type="button" id="again-goal" class="wide">繼續練習 ${goal} 題　→</button>
      <button type="button" id="again-unlimited" class="secondary wide">繼續無限練習</button>
      <button type="button" id="go-review" class="secondary wide">重溫錯題</button>
      <button type="button" id="go-home" class="secondary wide">返回首頁</button>
    </div>`);
  const again = limit => {
    if (app.data.banks.some(bank => bank.id === practice.bank)) app.data.selected = practice.bank;
    startSession(practice.mode, limit, { replace: true });
  };
  onClick('again-goal', () => again(goal));
  onClick('again-unlimited', () => again(0));
  onClick('go-review', () => navigate('review'));
  onClick('go-home', () => navigate('practice'));
}
