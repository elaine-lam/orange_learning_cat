// 錯題 tab: wrong answers and due reviews for the selected bank.
import { dueQuestions, errorQuestions, todayKey } from '../domain/schedule.js';
import { startSession } from '../core/practice.js';
import { currentBank, currentQuestions, recordsFor, todaySummary } from '../core/store.js';
import { pageHead, questionEntry, section } from '../ui/components.js';
import { onClick } from '../ui/dom.js';
import { bankSelector, bindBankSelector } from './widgets.js';

export function renderReview(container) {
  const intro = pageHead('錯題 & 重溫', '按答題結果安排複習，優先處理未掌握內容。');
  if (!currentBank()) {
    container.innerHTML = intro + section('<p class="muted">請先建立或選擇題庫。</p>');
    return;
  }
  const records = recordsFor();
  const errors = errorQuestions(currentQuestions(), records);
  const due = dueQuestions(currentQuestions(), records, todayKey());
  const goal = todaySummary().goal;
  const group = (title, id, label, list) => section(`<h2>${title} · ${list.length}</h2>
    <button type="button" id="${id}" class="wide" ${list.length ? '' : 'disabled'}>${label}</button>
    ${list.map(question => questionEntry(question, records.get(question.id))).join('')}`);

  container.innerHTML = `${intro}
    ${section(bankSelector('題庫'))}
    ${group('待重做錯題', 'start-errors', '開始錯題練習', errors)}
    ${group('到期重溫', 'start-due', '開始重溫', due)}`;
  bindBankSelector();
  onClick('start-errors', () => startSession('errors', goal));
  onClick('start-due', () => startSession('due', goal));
}
