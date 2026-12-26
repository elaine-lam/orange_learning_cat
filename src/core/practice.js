// Practice session lifecycle: connects the pure session rules to state, sync and navigation.
import { orderQuestions, shuffle, todayKey } from '../domain/schedule.js';
import { buildAttempt, createSession, currentQuestionOf, freshStep, needsOptions } from '../domain/session.js';
import { choicesFor } from '../domain/questions.js';
import { message } from '../ui/dom.js';
import { app, currentBank, desiredLevel, questionsOf, recordsFor, saveCache } from './store.js';
import { queueAttempts, syncSoon } from './sync.js';
import { navigate, render } from './router.js';

const orderedIds = (bankId, mode, exclude = []) => orderQuestions({
  questions: questionsOf(bankId),
  records: recordsFor(bankId),
  mode,
  today: todayKey(),
  level: desiredLevel(),
  exclude
}).map(question => question.id);

export const activePractice = () => app.data.practice && !app.data.practice.finished ? app.data.practice : null;

export function startSession(mode, limit, { replace = false } = {}) {
  if (!currentBank()) return message('請先選擇題庫', true);
  if (activePractice() && !replace && !confirm('開始新一輪？未完成題目將被取代，已答紀錄會保留。')) return;
  const ids = orderedIds(app.data.selected, mode);
  if (!ids.length) {
    return message(mode === 'errors' ? '暫時冇需要重做嘅錯題' : mode === 'due' ? '暫時冇到期重溫嘅題目' : '呢個範圍暫時冇題目', true);
  }
  app.data.practice = createSession({
    bank: app.data.selected, mode, limit, ids, wordMode: app.data.prefs.wordMode
  });
  saveCache();
  message('');
  navigate('quiz');
}

// The question to show now, with its options shuffled once; null when the session is over.
export function sessionQuestion() {
  const practice = app.data.practice;
  const question = currentQuestionOf(practice, questionsOf(practice.bank),
    exclude => orderedIds(practice.bank, practice.mode, exclude));
  if (question && needsOptions(practice, question)) practice.opts = shuffle(choicesFor(question));
  return question;
}

export function recordAnswer(question, correct, style) {
  const practice = app.data.practice;
  practice.done++;
  practice.correct += correct ? 1 : 0;
  if (correct === null) practice.pendingReview = (practice.pendingReview || 0) + 1;
  queueAttempts([buildAttempt({
    practice, question, correct, style,
    id: `ev-${crypto.randomUUID()}`, at: new Date().toISOString(), day: todayKey()
  })]);
}

// Save a step change and redraw.
export function updateStep() {
  saveCache();
  render();
}

export function nextQuestion() {
  const practice = app.data.practice;
  practice.i++;
  Object.assign(practice, freshStep());
  saveCache();
  navigate('quiz');
}

export function finishSession() {
  if (!app.data.practice) return;
  app.data.practice.finished = true;
  saveCache();
  syncSoon();
  navigate('quiz');
}
