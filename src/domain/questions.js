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

// The question with edited form fields, in the shape put_questions expects.
// Null when the prompt or answer is blank.
export function editedQuestion(question, fields) {
  const text = value => String(value ?? '').trim();
  const prompt = text(fields.prompt);
  const answer = text(fields.answer);
  if (!prompt || !answer) return null;
  const wrong = new Set((fields.options || []).map(text).filter(option => option && option !== answer));
  return {
    ...question,
    prompt,
    answer,
    explanation: text(fields.explanation) || null,
    options: [...wrong].slice(0, 3),
    level: LEVELS.includes(fields.level) ? fields.level : null,
    skill: fields.skill in SKILLS ? fields.skill : question.skill || null
  };
}

// Categories that actually occur in a list of questions, in display order.
export function presentCategories(questions) {
  const used = new Set(questions.map(categoryOf));
  return Object.keys(CATEGORIES).filter(key => used.has(key));
}

// Sentence categories are written out and self-graded.
export const isSentence = question => ['e', 'l'].includes(categoryOf(question));
// Only vocabulary offers options as a hint after a missed recall.
export const canHint = question => categoryOf(question) === 'v' && choicesFor(question).length > 1;

// Only the historical imported bank has a fixed count embedded in its stored name.
// Keep its database title intact for old migration scripts; display the loaded count instead.
export const bankDisplayName = bank => bank.title === '我的原有題庫 · 599 題' ? '我的原有題庫' : bank.title;
export const bankCountLabel = questions => Array.isArray(questions) ? `${questions.length} 題` : '待同步';
export const bankDisplayLabel = (bank, questions) => `${bankDisplayName(bank)} · ${bankCountLabel(questions)}`;
