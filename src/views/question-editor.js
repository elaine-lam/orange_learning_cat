// Edit one question inside its library entry (bank owner only).
import { LEVELS, SKILLS } from '../config.js';
import { editedQuestion } from '../domain/questions.js';
import { app, currentQuestions } from '../core/store.js';
import { saveQuestions } from '../core/sync.js';
import { dropdownOptions } from '../ui/components.js';
import { hasUnsavedForm, html } from '../ui/dom.js';

// Feedback is shown inside the entry, because the page message may be scrolled out of view.
const STATUS = '<p class="entry-status" role="status"></p>';

export const editButton = () => `<div class="btn-row">
    <button type="button" class="secondary small" data-edit>修改</button></div>${STATUS}`;

function editForm(question) {
  const id = name => html(`edit-${name}-${question.id}`);
  const area = (name, label, value, extra = '') => `<label for="${id(name)}">${label}</label>
    <textarea id="${id(name)}" name="${name}" rows="2" ${extra}>${html(value)}</textarea>`;
  const wrong = Array.isArray(question.options) ? question.options : [];
  // The v6 category decides how those questions are practised, so changing their skill has no effect.
  const skills = question.category ? '' : `<div><label for="${id('skill')}">學習範疇</label>
    <select id="${id('skill')}" name="skill">${dropdownOptions([
      ...(question.skill ? [] : [['', '未分類']]), ...Object.entries(SKILLS)
    ], question.skill || '')}</select></div>`;
  return `<form class="question-form">
    ${area('prompt', '題目', question.prompt, 'required')}
    ${area('answer', '參考答案', question.answer, 'required')}
    ${area('explanation', '解說（可留空）', question.explanation, 'maxlength="2000"')}
    ${[0, 1, 2].map(index => `<label for="${id(`option-${index}`)}">錯誤選項 ${index + 1}（可留空）</label>
      <input id="${id(`option-${index}`)}" name="options" maxlength="500" value="${html(wrong[index])}">`).join('')}
    <div class="form-inline">
      <div><label for="${id('level')}">題目 JLPT 程度</label>
        <select id="${id('level')}" name="level">${dropdownOptions([
          ['', '待分級'], ...LEVELS.map(level => [level, level])
        ], question.level || '')}</select></div>
      ${skills}
    </div>
    <div class="row"><button type="button" class="secondary" data-cancel>取消</button>
      <button type="submit">儲存</button></div>${STATUS}
  </form>`;
}

function setStatus(entry, text, isError = false) {
  const status = entry.querySelector('.entry-status');
  if (!status) return;
  status.textContent = text;
  status.classList.toggle('danger', isError);
}

// Run a server change with the entry's buttons locked, reporting failure in the entry.
async function change(entry, operation) {
  if (!navigator.onLine) return setStatus(entry, '修改題庫需要連線', true);
  const buttons = entry.querySelectorAll('button');
  buttons.forEach(button => { button.disabled = true; });
  setStatus(entry, '處理中…');
  try {
    await operation();
  } catch (error) {
    setStatus(entry, error.message, true);
  } finally {
    buttons.forEach(button => { button.disabled = false; });
  }
}

export const discardEdits = list => !hasUnsavedForm(list) || confirm('有未儲存嘅修改，確定放棄？');

// entryMarkup(question) returns the markup of one entry.
export function bindQuestionEditor(list, entryMarkup) {
  const questionIn = entry => currentQuestions().find(question => question.id === entry?.dataset.question);

  const redrawEntry = (entry, question, status = '') => {
    const template = document.createElement('template');
    template.innerHTML = entryMarkup(question).trim();
    const updated = template.content.firstElementChild;
    updated.open = true;
    entry.replaceWith(updated);
    setStatus(updated, status);
    updated.querySelector('summary').focus();
  };

  list.onclick = event => {
    const button = event.target.closest('[data-edit], [data-cancel]');
    const entry = button?.closest('[data-question]');
    const question = questionIn(entry);
    if (!question) return;
    if ('edit' in button.dataset) {
      entry.querySelector('.entry-body').innerHTML = editForm(question);
      entry.querySelector('textarea').focus();
    } else {
      redrawEntry(entry, question);
    }
  };

  list.onsubmit = event => {
    event.preventDefault();
    const entry = event.target.closest('[data-question]');
    const question = questionIn(entry);
    if (!question) return;
    const form = new FormData(event.target);
    const updated = editedQuestion(question, { ...Object.fromEntries(form), options: form.getAll('options') });
    if (!updated) return setStatus(entry, '題目同參考答案都要填寫', true);
    change(entry, async () => {
      await saveQuestions(app.data.selected, [updated]);
      if (entry.isConnected) redrawEntry(entry, updated, '已儲存');
    });
  };
}
