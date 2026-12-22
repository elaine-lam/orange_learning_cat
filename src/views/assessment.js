// 程度 tab: self-declared level and the 30-question placement diagnostic.
import { LEVELS } from '../config.js';
import { skillText } from '../domain/questions.js';
import { app, saveCache } from '../core/store.js';
import { api } from '../core/supabase.js';
import { render } from '../core/router.js';
import { dropdownOptions, pageHead, progressBar, scoreBar, section, skillBars } from '../ui/components.js';
import { $, action, html, message } from '../ui/dom.js';

function assessmentIntro() {
  const result = app.data.levelProfile?.result;
  const selected = app.data.levelProfile?.declared || 'unknown';
  const choices = [
    ['unknown', '未確定'], ...LEVELS.map(level => [level, level])
  ];
  let content = pageHead('日文程度', '自選目前程度，再做 30 題練習診斷。題目涵蓋 N5～N1 嘅詞彙、文法及閱讀。');
  content += section(`
    <h2>自評程度</h2>
    <form id="self-level"><label for="declared-level">你目前認為自己係咩程度？</label>
      <select id="declared-level" name="level">${dropdownOptions(choices, selected)}</select>
      <button class="secondary wide" type="submit">儲存自評程度</button></form>
    <p class="notice">診斷屬非官方、初步估計；唔評估聽力或口語，唔代表 JLPT 正式成績。</p>
  `);

  if (result) {
    content += section(`<div class="eyebrow">YOUR CURRENT ESTIMATE</div>
      <div class="result-band"><div>
        <h2>暫定學習程度</h2><p class="muted">${html(result.correct)} / ${html(result.total)} 題答對</p>
      </div><div class="big">${html(result.estimated)}</div></div>
      <p class="muted">${html(result.basis)}</p>
      <h3>分項能力</h3>
      ${skillBars(result.by_skill)}
      <h3>各級題目表現</h3>
      ${LEVELS.map(level => {
        const score = result.by_level?.[level];
        return score ? scoreBar(level, score.correct, score.total) : '';
      }).join('')}
      <button id="retake" class="secondary wide">重新做程度診斷</button>`);
  } else {
    content += section(`<h2>開始 30 題診斷</h2>
      <p class="muted">每個程度 6 題：詞彙、文法、閱讀各兩題。建議完成全部題目後一次提交。</p>
      <button id="start-diagnostic" class="wide">開始診斷</button>`);
  }
  return content;
}

async function loadDiagnostic() {
  if (!navigator.onLine && app.data.diagnosticItems.length !== 30) {
    throw Error('第一次開始程度診斷需要網絡');
  }
  if (navigator.onLine) {
    app.data.diagnosticItems = await api('diagnostic_items');
    saveCache();
  }
  if (app.data.diagnosticItems.length !== 30) throw Error('診斷題庫未準備完成');
}

function diagnosticQuestions(container) {
  const questions = app.data.diagnosticItems;
  const index = Math.max(0, Math.min(app.data.diagnosticStep || 0, questions.length - 1));
  app.data.diagnosticStep = index;
  const question = questions[index];
  const value = app.data.diagnosticDraft[question.id];
  const completed = Object.keys(app.data.diagnosticDraft).length;
  const options = question.options.map((option, idx) => `
    <button type="button" data-choice="${idx}"
      class="option ${value === idx ? 'chosen' : ''}">
      <span class="letter">${'ABCD'[idx]}</span>${html(option)}
    </button>`).join('');

  container.innerHTML = `
    <div class="line"><span class="muted">程度診斷 · 已完成 ${completed} / ${questions.length} 題</span>
      <span class="muted">${index + 1} / ${questions.length}</span></div>
    ${progressBar((index + 1) / questions.length)}
    ${section(`<span class="tag">${html(question.level)}</span><span class="tag">${html(skillText(question.skill))}</span>
      <div class="q">${html(question.prompt)}</div>
      <div id="quiz-options">${options}</div>`)}
    <div class="row">
      <button type="button" class="secondary" id="previous-question" ${index === 0 ? 'disabled' : ''}>上一題</button>
      <button type="button" id="next-question" ${value === undefined ? 'disabled' : ''}>
        ${index === questions.length - 1 ? '提交診斷' : '下一題　→'}
      </button>
    </div>
    <p class="notice">答案會保留喺此裝置</p>
  `;

  container.querySelectorAll('[data-choice]').forEach(button => {
    button.onclick = () => {
      app.data.diagnosticDraft[question.id] = Number(button.dataset.choice);
      saveCache();
      diagnosticQuestions(container);
    };
  });
  $('previous-question').onclick = () => {
    app.data.diagnosticStep--;
    saveCache();
    diagnosticQuestions(container);
  };
  $('next-question').onclick = async () => {
    if (app.data.diagnosticDraft[question.id] === undefined) return;
    if (index < questions.length - 1) {
      app.data.diagnosticStep++;
      saveCache();
      diagnosticQuestions(container);
    } else await submitDiagnostic();
  };
}

async function submitDiagnostic() {
  if (!navigator.onLine) return message('提交診斷需要網絡；答案已保存在裝置', true);
  if (app.data.diagnosticItems.some(question => app.data.diagnosticDraft[question.id] === undefined)) {
    return message('請先完成所有 30 題', true);
  }
  const answers = app.data.diagnosticItems.map(question => ({
    id: question.id, choice: app.data.diagnosticDraft[question.id]
  }));
  await action(async () => {
    await api('diagnostic_submit', { answers });
    app.data.levelProfile = await api('level_profile');
    app.data.diagnosticDraft = {};
    app.data.diagnosticStep = 0;
    app.data.diagnosticActive = false;
    saveCache();
    render();
  }, '程度診斷完成，已更新推薦難度');
}

export function renderAssessment(container) {
  if (app.data.diagnosticItems.length === 30 && app.data.diagnosticActive) {
    diagnosticQuestions(container);
    return;
  }

  container.innerHTML = assessmentIntro();
  $('self-level').onsubmit = event => {
    event.preventDefault();
    if (!navigator.onLine) return message('儲存自評程度需要連線', true);
    const level = new FormData(event.target).get('level');
    action(async () => {
      await api('level_set', { level });
      app.data.levelProfile = await api('level_profile');
      saveCache();
      render();
    }, '已儲存自評程度');
  };

  const startButton = $('start-diagnostic');
  const retakeButton = $('retake');
  const beginQuiz = () => action(async () => {
    await loadDiagnostic();
    app.data.diagnosticDraft = {};
    app.data.diagnosticStep = 0;
    app.data.diagnosticActive = true;
    saveCache();
    render();
  }, '診斷已開始');
  if (startButton) startButton.onclick = beginQuiz;
  if (retakeButton) retakeButton.onclick = () => {
    if (confirm('重新診斷？只有新結果提交成功後先會覆蓋原有估計。')) beginQuiz();
  };
}
