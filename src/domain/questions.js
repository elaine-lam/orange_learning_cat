// Pure helpers describing a question.
import { CATEGORIES, LEVELS, SKILLS, SKILL_CATEGORY } from '../config.js';

export const levelRank = level => LEVELS.indexOf(level);
export const levelText = level => LEVELS.includes(level) ? level : '待分級';
export const skillText = skill => SKILLS[skill] || '未分類';
export const hasKana = text => /[\u3040-\u30ff]/.test(String(text ?? ''));

// Fields added by the v7.3 migration (category, options, explanation) are optional.
export function categoryOf(question) {
  return ['v', 'g', 'e', 'l'].includes(question.category)
    ? question.category
    : SKILL_CATEGORY[question.skill] || 'x';
}

export const categoryText = key => CATEGORIES[key] || CATEGORIES.x;
export const explanationOf = question => String(question.explanation ?? '').trim();

// The answer plus any stored wrong options, without blanks or duplicates.
export function choicesFor(question) {
  const wrong = Array.isArray(question.options) ? question.options : [];
  return [...new Set([question.answer, ...wrong].map(text => String(text ?? '').trim()).filter(Boolean))];
}

// Choices are trimmed, so compare them with the trimmed answer.
export const isAnswer = (question, choice) => choice === String(question.answer ?? '').trim();

// Categories that actually occur in a list of questions, in display order.
export function presentCategories(questions) {
  const used = new Set(questions.map(categoryOf));
  return Object.keys(CATEGORIES).filter(key => used.has(key));
}

// Sentence categories are written out and self-graded.
export const isSentence = question => ['e', 'l'].includes(categoryOf(question));
// Only vocabulary offers options as a hint after a missed recall.
export const canHint = question => categoryOf(question) === 'v' && choicesFor(question).length > 1;
