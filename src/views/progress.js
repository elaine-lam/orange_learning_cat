// 進度 tab: statistics, category mastery, daily log and backup.
import { bankDisplayLabel, categoryOf, categoryText, presentCategories } from '../domain/questions.js';
import { dailyTotals, todayKey } from '../domain/schedule.js';
import { planImport } from '../domain/imports.js';
import { app, currentBank, currentQuestions, recordsFor, todaySummary } from '../core/store.js';
import { queueAttempts } from '../core/sync.js';
import { navigate, render } from '../core/router.js';
import { pageHead, percent, progressBar, section, skillBars, statTiles } from '../ui/components.js';
import { $, html, message, onClick } from '../ui/dom.js';
import { bindSyncButtons, syncPanel } from './widgets.js';

function masteryPanel(questions, records) {
  const rows = presentCategories(questions).map(key => {
    const items = questions.filter(question => categoryOf(question) === key);
    const known = items.filter(question => records.get(question.id)?.last === true).length;
    return `<div class="line"><span>${html(categoryText(key))}</span><span>${known}/${items.length}</span></div>
      ${progressBar(items.length ? known / items.length : 0)}`;
  }).join('');
  return section(`<h2>分類掌握情況</h2>
    <p class="muted">${html(bankDisplayLabel(currentBank(), questions))}</p>
    ${rows || '<p class="muted">呢個題庫暫時冇題目。</p>'}
    <p class="muted">掌握情況以每題最近一次作答為準（包含選擇題、自行輸入及自評），並非能力評級。</p>`);
}

function reviewPanel(reviews) {
  const waiting = reviews.filter(review => !review.verdict);
  const resolved = reviews.filter(review => review.verdict);
  const labels = { natural: '正確且自然', acceptable: '正確，可更自然', grammar: '文法／搭配需改善', meaning: '意思有偏差' };
  const entry = review => `<details class="entry"><summary><span class="tag">${html(labels[review.verdict] || '待評估')}</span> ${html(review.prompt || review.qid)}</summary><p><b>你嘅原句：</b>${html(review.typed)}</p><p><b>參考答案：</b>${html(review.reference || '')}</p>${review.feedback ? `<p class="explain">${html(review.feedback)}</p>` : '<p class="muted">下次請 ChatGPT 分析讀書貓紀錄時批改；唔會即時呼叫 AI。</p>'}</details>`;
  return section(`<h2>AI 句子分析</h2><p class="muted">${waiting.length} 題待評估 · ${resolved.length} 題已批改；未批改唔計入正確率或錯題。</p>${waiting.slice().reverse().map(entry).join('')}${resolved.slice().reverse().map(entry).join('') || (!waiting.length ? '<p class="muted">造句時揀「唔確定，交畀 AI 分析」就可以加入。</p>' : '')}`);
}

function levelPanel(result) {
  return section(`<div class="line"><h2>日文程度</h2>
      <span class="tag">${html(result?.estimated || '待評估')}</span></div>
    ${result ? `<p class="muted">暫定估計 · ${html(result.correct)}/${html(result.total)} 題</p>${skillBars(result.by_skill)}`
      : '<p class="muted">完成 30 題診斷，獲得詞彙、文法同閱讀嘅初步能力分佈。</p>'}
    <button id="go-assessment" class="secondary wide">${result ? '檢視程度報告' : '開始程度診斷'}</button>`);
}

function dailyLogPanel(attempts) {
  const recent = [...dailyTotals(attempts)].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 14);
  return section(`<h2>每日紀錄</h2>
    ${recent.length ? recent.map(([day, entry]) =>
      `<div class="entry line"><span>${html(day)}</span><span>${entry.n} 題 · ${percent(entry.c, entry.n)}</span></div>`).join('')
      : '<p class="muted">完成第一題後會顯示紀錄。</p>'}`);
}

const backupPanel = () => section(`<h2>備份與還原</h2>
  <p class="muted">答題紀錄會自動同步到雲端；亦可匯出 JSON 作備份。匯入支援本版及 v6 原有版本嘅備份。</p>
  <div class="row"><button type="button" class="secondary" id="export-progress">匯出紀錄</button>
    <button type="button" class="secondary" id="import-progress">匯入紀錄</button></div>
  <input id="import-file" type="file" accept="application/json,.json" hidden>`);

export function renderProgress(container) {
  const { attempts } = app.data;
  const correct = attempts.filter(attempt => attempt.ok).length;
  const today = todaySummary();
  const questions = currentQuestions();
  const records = recordsFor();
  const practised = questions.filter(question => records.has(question.id)).length;

  container.innerHTML = `
    ${pageHead('學習進度')}
    ${statTiles([
      [attempts.length, '已評分作答次數'],
      [percent(correct, attempts.length), '累計正確率'],
      [`${practised}/${questions.length}`, '已練習題目']
    ])}
    ${section(`<div class="line"><h2>今日目標</h2><span class="muted">${today.count} / ${today.goal} 題</span></div>
      ${progressBar(today.count / today.goal)}`)}
    ${currentBank() ? masteryPanel(questions, records) : ''}
    ${levelPanel(app.data.levelProfile?.result)}
    ${reviewPanel(app.data.reviews)}
    ${dailyLogPanel(attempts)}
    ${syncPanel()}
    ${backupPanel()}`;

  onClick('go-assessment', () => navigate('assessment'));
  bindSyncButtons(container);
  onClick('export-progress', exportProgress);
  onClick('import-progress', () => $('import-file').click());
  $('import-file').onchange = event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (file) importProgress(file);
  };
}

function exportProgress() {
  const payload = { app: 'reading-cat', version: 7, exported_at: new Date().toISOString(), events: [...app.data.attempts, ...app.data.reviews.filter(review => !review.verdict)], reviews: app.data.reviews };
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `reading-cat-progress-${todayKey()}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function importProgress(file) {
  let backup;
  try { backup = JSON.parse(await file.text()); }
  catch { return message('無法匯入：檔案唔係有效 JSON', true); }
  if (!Array.isArray(backup?.events)) return message('無法匯入：搵唔到答題紀錄', true);

  const { accepted, skipped } = planImport(backup.events, {
    banks: app.data.banks,
    questions: app.data.questions,
    known: [...app.data.attempts, ...app.data.reviews].map(attempt => attempt.id)
  });
  if (!accepted.length) {
    return message(`冇新紀錄可以匯入${skipped ? `（略過 ${skipped} 筆無法對應題目嘅紀錄）` : ''}`, true);
  }
  if (!confirm(`合併匯入 ${accepted.length} 筆答題紀錄？重複紀錄會自動略過。`)) return;
  queueAttempts(accepted);
  render();
  message(`已匯入 ${accepted.length} 筆紀錄${skipped ? `，略過 ${skipped} 筆` : ''}，正在同步…`);
}
