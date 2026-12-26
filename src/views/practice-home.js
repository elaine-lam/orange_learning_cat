// 練習 tab: today's summary and session setup.
import { COUNT_CHOICES } from '../config.js';
import { categoryOf, categoryText, presentCategories } from '../domain/questions.js';
import { dueQuestions, practiceModes, todayKey } from '../domain/schedule.js';
import { activePractice, startSession } from '../core/practice.js';
import { app, currentBank, currentQuestions, desiredLevel, recordsFor, saveCache, todaySummary } from '../core/store.js';
import { navigate, render } from '../core/router.js';
import { dropdownOptions, percent, section, statTiles } from '../ui/components.js';
import { $, html, message, onClick } from '../ui/dom.js';
import { bankSelector, bindBankSelector, bindSyncButtons, syncPanel } from './widgets.js';

function hero(questionCount, goal) {
  const level = desiredLevel();
  const unfinished = activePractice();
  return `<div class="hero">
    <div class="eyebrow">DAILY PRACTICE · ${html(level ? `推薦 ${level}` : '自由練習')}</div>
    <h1 lang="ja">今日も、<br>少しずつ。</h1>
    <p class="muted">今日有幾多時間，就做幾多題。${level ? '新題目會優先推薦你嘅程度。' : ''}</p>
    ${questionCount ? `<button type="button" id="quick-start" class="wide">開始 ${goal} 題　→</button>` : ''}
    ${unfinished ? `<button type="button" id="resume" class="wide">繼續未完成練習 · 已做 ${unfinished.done} 題</button>` : ''}
  </div>`;
}

function bindHero(goal) {
  onClick('quick-start', () => startSession('daily', goal));
  onClick('resume', () => navigate('quiz'));
}

function setupPanel(questions, modes) {
  const prefs = app.data.prefs;
  const form = `
    <label for="practice-mode">練習範圍</label>
    <select id="practice-mode">${dropdownOptions(modes, prefs.mode)}</select>
    <label for="word-mode">詞彙答題方式</label>
    <select id="word-mode">${dropdownOptions([
      ['type', '先自行輸入，唔識先出選項'], ['choice', '直接選擇題']
    ], prefs.wordMode)}</select>
    <label for="practice-count">題數</label>
    <select id="practice-count">${dropdownOptions(COUNT_CHOICES, prefs.count)}</select>
    <div id="custom-count-wrap" ${prefs.count === 'custom' ? '' : 'hidden'}>
      <label for="custom-count">自訂 1–1000 題（單輪最多可用題庫數）</label>
      <input type="number" id="custom-count" min="1" max="1000" value="${Number(prefs.custom) || 30}">
    </div>
    <button type="button" id="start-selected" class="wide">開始練習</button>`;
  return section(`<h2>設定練習</h2>${bankSelector()}
    ${questions.length ? form : '<p class="muted">呢個題庫暫時冇題目。可以喺「題庫 → 管理題庫」加入題目。</p>'}`);
}

function overview(questions) {
  const categories = presentCategories(questions);
  if (!categories.length) return '';
  return `<h2 class="section-title">題庫概覽</h2>
    <div class="grid">${categories.map(key => `
      <button type="button" class="tile" data-mode="${key}">
        <div class="num">${questions.filter(question => categoryOf(question) === key).length} 題</div>
        <strong>${html(categoryText(key))}</strong><small>選擇專項範圍</small>
      </button>`).join('')}</div>`;
}

function startSelected() {
  const { mode, count, custom } = app.data.prefs;
  const limit = count === 'unlimited' ? 0 : count === 'custom' ? Number(custom) : Number(count);
  if (count === 'custom' && (!Number.isInteger(limit) || limit < 1 || limit > 1000)) {
    return message('請輸入 1–1000 的整數', true);
  }
  startSession(mode, limit);
}

function bindSetup(container) {
  const prefs = app.data.prefs;
  $('practice-mode').onchange = event => { prefs.mode = event.target.value; saveCache(); };
  $('word-mode').onchange = event => { prefs.wordMode = event.target.value === 'choice' ? 'choice' : 'type'; saveCache(); };
  $('practice-count').onchange = event => {
    prefs.count = event.target.value;
    $('custom-count-wrap').hidden = prefs.count !== 'custom';
    saveCache();
  };
  $('custom-count').onchange = event => { prefs.custom = Number(event.target.value) || 30; saveCache(); };
  onClick('start-selected', startSelected);
  container.querySelectorAll('[data-mode]').forEach(tile => {
    tile.onclick = () => {
      prefs.mode = tile.dataset.mode;
      saveCache();
      render();
      $('practice-mode')?.scrollIntoView({ block: 'center' });
    };
  });
}

export function renderPracticeHome(container) {
  const questions = currentQuestions();
  const today = todaySummary();

  if (!currentBank()) {
    container.innerHTML = hero(0, today.goal) + section(`<h2>開始你嘅日文旅程</h2>
      <p class="muted">暫時冇可使用嘅題庫。你可以建立私人題庫，或者請管理員分享題目。</p>
      <button id="go-banks" class="wide">前往題庫管理</button>`);
    onClick('go-banks', () => { app.bankPanel = 'manage'; navigate('banks'); });
    bindHero(today.goal);
    return;
  }

  const records = recordsFor();
  const modes = practiceModes(questions);
  if (!modes.some(([key]) => key === app.data.prefs.mode)) app.data.prefs.mode = 'daily';

  container.innerHTML = `
    ${hero(questions.length, today.goal)}
    ${statTiles([
      [today.count, `今日作答 · 目標 ${today.goal}`],
      [dueQuestions(questions, records, todayKey()).length, '到期重溫'],
      [percent(today.correct, today.graded), '今日正確率']
    ])}
    ${setupPanel(questions, modes)}
    ${overview(questions)}
    ${syncPanel()}
    <p class="notice">目前題庫 ${questions.length} 題 · 已練習 ${questions.filter(question => records.has(question.id)).length} 題</p>
  `;

  bindBankSelector();
  bindHero(today.goal);
  bindSyncButtons(container);
  if (questions.length) bindSetup(container);
}
