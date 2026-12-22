// Spaced repetition, daily totals and question ordering. Pure: all inputs are arguments.
import { REVIEW_INTERVALS } from '../config.js';
import { categoryOf, levelRank, presentCategories, categoryText } from './questions.js';

export function todayKey(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(now);
}

export function addDays(day, days) {
  const date = new Date(`${String(day).slice(0, 10)}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function shuffle(list, random = Math.random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const time = value => Date.parse(value) || 0;

// Per-question history for one bank. A wrong answer is due again the same day;
// consecutive correct answers push the next review out by REVIEW_INTERVALS (as in v6).
export function buildRecords(attempts, bankId) {
  const records = new Map();
  const events = attempts
    .filter(event => event.bank === bankId && event.qid && event.day)
    .sort((a, b) => time(a.at) - time(b.at) || String(a.id).localeCompare(String(b.id)));
  for (const event of events) {
    const record = records.get(event.qid) || { n: 0, c: 0, wrong: 0, streak: 0 };
    record.n++;
    record.c += event.ok ? 1 : 0;
    record.wrong += event.ok ? 0 : 1;
    record.last = Boolean(event.ok);
    record.lastAt = event.at;
    record.streak = event.ok ? record.streak + 1 : 0;
    record.due = addDays(event.day, event.ok ? REVIEW_INTERVALS[Math.min(record.streak - 1, 4)] : 0);
    records.set(event.qid, record);
  }
  return records;
}

export function dueQuestions(questions, records, today) {
  return questions.filter(question => records.get(question.id)?.due <= today);
}

export function errorQuestions(questions, records) {
  return questions.filter(question => records.get(question.id)?.last === false);
}

// Map of day -> { n, c } for every day with at least one answer.
export function dailyTotals(attempts) {
  const days = new Map();
  for (const attempt of attempts) {
    const day = String(attempt.day || '').slice(0, 10);
    if (!day) continue;
    const entry = days.get(day) || { n: 0, c: 0 };
    entry.n++;
    entry.c += attempt.ok ? 1 : 0;
    days.set(day, entry);
  }
  return days;
}

export function practiceModes(questions) {
  const categories = presentCategories(questions);
  return [
    ['daily', '混合練習（智能排序）'],
    ...categories.map(key => [key, categoryText(key)]),
    ...(categories.includes('v') ? [['flash', '詞彙字卡']] : []),
    ['due', '到期重溫'],
    ['errors', '答錯重做']
  ];
}

function eligible(questions, records, mode, today) {
  if (mode === 'daily') return questions;
  if (mode === 'due') return dueQuestions(questions, records, today);
  if (mode === 'errors') return errorQuestions(questions, records);
  const category = mode === 'flash' ? 'v' : mode;
  return questions.filter(question => categoryOf(question) === category);
}

// v7 recommendation: among new questions, those nearest the learner's level come first.
function byLevel(questions, level) {
  const target = levelRank(level);
  if (target < 0) return questions;
  const distance = question => {
    const rank = levelRank(question.level);
    return rank < 0 ? 2.5 : Math.abs(rank - target);
  };
  return [...questions].sort((a, b) => distance(a) - distance(b));
}

// Interleave categories so a mixed session doesn't run one topic many times in a row.
function mixCategories(questions) {
  const buckets = new Map();
  for (const question of questions) {
    const key = categoryOf(question);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(question);
  }
  const lists = [...buckets.values()];
  const mixed = [];
  while (lists.some(list => list.length)) {
    for (const list of lists) if (list.length) mixed.push(list.shift());
  }
  return mixed;
}

// v6 ordering: wrong answers and due reviews first, each followed by two new questions;
// practised questions that are not due come last, least recently seen first.
export function orderQuestions({ questions, records, mode, today, level, exclude = [], random = Math.random }) {
  const blocked = new Set(exclude);
  const pool = eligible(questions, records, mode, today).filter(question => !blocked.has(question.id));
  const wrong = shuffle(errorQuestions(pool, records), random);
  const wrongIds = new Set(wrong.map(question => question.id));
  const review = shuffle(dueQuestions(pool, records, today).filter(question => !wrongIds.has(question.id)), random);
  const used = new Set([...wrong, ...review].map(question => question.id));
  let fresh = byLevel(shuffle(pool.filter(question => !used.has(question.id) && !records.has(question.id)), random), level);
  if (mode === 'daily') fresh = mixCategories(fresh);
  const old = pool
    .filter(question => !used.has(question.id) && records.has(question.id))
    .sort((a, b) => time(records.get(a.id).lastAt) - time(records.get(b.id).lastAt));

  const ordered = [];
  const priority = [...wrong, ...review];
  while (priority.length || fresh.length) {
    if (priority.length) ordered.push(priority.shift());
    for (let i = 0; i < 2 && fresh.length; i++) ordered.push(fresh.shift());
  }
  return [...ordered, ...old];
}
