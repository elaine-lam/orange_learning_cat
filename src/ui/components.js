// Markup builders shared by several views. They take data and return strings.
import { SKILLS } from '../config.js';
import { categoryOf, categoryText, explanationOf } from '../domain/questions.js';
import { html } from './dom.js';

export const percent = (part, total) => total ? `${Math.round(part / total * 100)}%` : '—';

export function section(content, className = '') {
  return `<section class="${['panel', className].filter(Boolean).join(' ')}">${content}</section>`;
}

export function pageHead(title, text = '') {
  return `<div class="page-head"><h1>${html(title)}</h1>${text ? `<p class="muted">${html(text)}</p>` : ''}</div>`;
}

export function statTiles(items) {
  return `<div class="stats">${items.map(([value, label]) =>
    `<div class="stat"><b>${html(value)}</b><small>${html(label)}</small></div>`).join('')}</div>`;
}

export function progressBar(ratio) {
  const width = Math.max(0, Math.min(100, Math.round((Number(ratio) || 0) * 100)));
  return `<div class="progress"><div style="width:${width}%"></div></div>`;
}

export function scoreBar(label, correct, total, extra = '') {
  return `<div class="line"><span>${html(label)}</span>
    <span class="muted">${html(`${correct ?? 0} / ${total ?? 0}`)}${extra ? ` · ${html(extra)}` : ''}</span></div>
    ${progressBar(total ? correct / total : 0)}`;
}

export function skillBars(skills) {
  return Object.entries(SKILLS).map(([key, label]) => {
    const row = skills?.[key];
    return row ? scoreBar(label, row.correct, row.total, `暫定 ${row.estimated}`) : '';
  }).join('');
}

export function dropdownOptions(values, selectedValue) {
  return values.map(([value, text]) =>
    `<option value="${html(value)}" ${selectedValue === value ? 'selected' : ''}>${html(text)}</option>`
  ).join('');
}

export const explanationBlock = question => explanationOf(question)
  ? `<p class="explain">${html(explanationOf(question))}</p>` : '';

// `controls` is extra markup below the answer, e.g. an edit button.
export function questionEntry(question, record, controls = '') {
  return `<details class="entry" data-question="${html(question.id)}"><summary>
      <span class="tag">${html(categoryText(categoryOf(question)))}</span>${question.level ? `<span class="tag">${html(question.level)}</span>` : ''}
      <strong>${html(question.prompt)}</strong>
      <small class="muted">${record ? `重溫 ${html(record.due)} · 答對 ${record.c}/${record.n}` : '未練習'}</small>
    </summary><div class="entry-body"><p><b>${html(question.answer)}</b></p>${explanationBlock(question)}${controls}</div></details>`;
}
