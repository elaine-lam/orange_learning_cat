// Searchable, paged list of the questions in the selected bank.
import { PAGE_SIZES } from '../config.js';
import { paginate } from '../domain/paging.js';
import { categoryOf, categoryText, explanationOf, presentCategories } from '../domain/questions.js';
import { app, currentBank, currentQuestions, recordsFor, saveCache } from '../core/store.js';
import { dropdownOptions, pageHead, questionEntry, section } from '../ui/components.js';
import { $, html, onClick } from '../ui/dom.js';
import { bindQuestionEditor, discardEdits, editButton } from './question-editor.js';
import { bankSelector, bindBankSelector } from './widgets.js';

function matchingQuestions() {
  const needle = app.librarySearch.trim().toLowerCase();
  return currentQuestions().filter(question =>
    (app.libraryFilter === 'all' || categoryOf(question) === app.libraryFilter)
    && (!needle || `${question.prompt}\n${question.answer}\n${explanationOf(question)}`.toLowerCase().includes(needle)));
}

function pager({ page, pages }) {
  if (pages === 1) return '';
  const choices = Array.from({ length: pages }, (_, i) => [String(i + 1), `第 ${i + 1} / ${pages} 頁`]);
  return `<nav class="pager" aria-label="題庫分頁">
    <button type="button" class="secondary" id="page-previous" ${page === 1 ? 'disabled' : ''}>‹ 上一頁</button>
    <select id="page-select" aria-label="跳到頁數">${dropdownOptions(choices, String(page))}</select>
    <button type="button" class="secondary" id="page-next" ${page === pages ? 'disabled' : ''}>下一頁 ›</button>
  </nav>`;
}

const entryMarkup = (question, records = recordsFor()) =>
  questionEntry(question, records.get(question.id), currentBank()?.mine ? editButton() : '');

// Only the list is redrawn while typing, so the search box keeps focus.
function renderList() {
  const records = recordsFor();
  const list = matchingQuestions();
  const view = paginate(list, app.libraryPage, app.data.prefs.pageSize);
  app.libraryPage = view.page;
  $('library-count').textContent = list.length ? `第 ${view.from}–${view.to} 題，共 ${list.length} 題` : '共 0 題';
  $('library-list').innerHTML = view.items.length
    ? view.items.map(question => entryMarkup(question, records)).join('')
    : '<p class="muted">找不到符合內容。</p>';
  $('library-pager').innerHTML = pager(view);

  onClick('page-previous', () => goToPage(view.page - 1));
  onClick('page-next', () => goToPage(view.page + 1));
  const select = $('page-select');
  if (select) select.onchange = () => goToPage(Number(select.value));
}

function goToPage(page) {
  if (!discardEdits($('library-list'))) {
    $('page-select').value = String(app.libraryPage);
    return;
  }
  app.libraryPage = page;
  renderList();
  $('library-bar').scrollIntoView({ block: 'start' });
}

function restartList() {
  app.libraryPage = 1;
  renderList();
}

export function renderLibrary(container, switcher) {
  const categories = presentCategories(currentQuestions());
  if (app.libraryFilter !== 'all' && !categories.includes(app.libraryFilter)) app.libraryFilter = 'all';
  container.innerHTML = `
    ${pageHead('我的題庫', `查看答案、解說及個人紀錄。共 ${currentQuestions().length} 題。`)}
    ${switcher}
    ${section(`${bankSelector('題庫')}
      <label for="library-search">搜尋</label>
      <input id="library-search" type="search" placeholder="搜尋日文或中文" value="${html(app.librarySearch)}">
      <label for="library-filter">分類</label>
      <select id="library-filter">${dropdownOptions([
        ['all', '全部分類'], ...categories.map(key => [key, categoryText(key)])
      ], app.libraryFilter)}</select>`)}
    <div class="line library-bar" id="library-bar">
      <span class="muted" id="library-count" role="status"></span>
      <label>每頁 <select id="page-size">${dropdownOptions(PAGE_SIZES, app.data.prefs.pageSize)}</select></label>
    </div>
    ${section('<div id="library-list"></div>')}
    <div id="library-pager"></div>`;

  bindBankSelector();
  $('library-search').oninput = event => { app.librarySearch = event.target.value; restartList(); };
  $('library-filter').onchange = event => { app.libraryFilter = event.target.value; restartList(); };
  $('page-size').onchange = event => { app.data.prefs.pageSize = event.target.value; saveCache(); restartList(); };
  bindQuestionEditor($('library-list'), question => entryMarkup(question));
  renderList();
}
