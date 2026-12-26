// State transitions of one practice session. Pure: the session object is plain data
// so it can be cached and resumed.
import { canHint, choicesFor, isSentence } from './questions.js';

// Per-question step state; reset whenever the session moves to the next question.
export function freshStep() {
  return { stage: 'entry', chosen: null, flipped: false, opts: null, typed: '', hintPick: null, automatic: false, graded: false };
}

// limit 0 = unlimited: keeps cycling through the bank until the learner ends it.
export function createSession({ bank, mode, limit, ids, wordMode }) {
  return {
    bank, mode, wordMode,
    unlimited: limit === 0,
    qs: limit === 0 ? ids : ids.slice(0, limit),
    i: 0, done: 0, correct: 0, pendingReview: 0, cycle: 1, finished: false,
    ...freshStep()
  };
}

// Refill an unlimited session. `order(exclude)` returns the next ordered ids.
export function advancePool(practice, order) {
  if (!practice.unlimited) return false;
  let pool = order(practice.qs);
  if (!pool.length) {
    pool = order([]);
    if (!pool.length) return false;
    practice.cycle++;
    const last = practice.qs[practice.qs.length - 1];
    if (pool.length > 1 && pool[0] === last) pool.push(pool.shift());
  }
  practice.qs = pool;
  practice.i = 0;
  return true;
}

// The question at the current position, skipping any removed from the bank. Null = finished.
export function currentQuestionOf(practice, questions, order) {
  const byId = new Map(questions.map(question => [question.id, question]));
  for (let guard = 0; guard < 5000; guard++) {
    if (practice.i >= practice.qs.length && !advancePool(practice, order)) return null;
    const question = byId.get(practice.qs[practice.i]);
    if (question) return question;
    practice.i++;
    Object.assign(practice, freshStep()); // don't carry the removed question's answer over
  }
  return null;
}

// Options are shuffled once per question, and again if it was edited before being answered.
export function needsOptions(practice, question) {
  if (!practice.opts) return true;
  if (practice.chosen !== null || practice.hintPick !== null) return false;
  const choices = choicesFor(question);
  return choices.length !== practice.opts.length || choices.some(choice => !practice.opts.includes(choice));
}

// A missed or skipped recall goes to the option hint when there is one, else to comparison.
export function leaveEntry(practice, question) {
  practice.stage = canHint(question) ? 'hint' : 'compare';
}

// Returns false when grading is not allowed in the current step.
export function gradeRecall(practice, correct, automatic = false) {
  if (practice.graded || (!automatic && practice.stage !== 'compare') || ((correct === true || correct === null) && !practice.typed.trim())) return false;
  practice.graded = true;
  practice.automatic = automatic;
  practice.stage = 'done';
  practice.chosen = correct === null ? '__recall_pending' : correct ? '__recall_ok' : '__recall_wrong';
  return true;
}

// Attempt event in the shape the `record` RPC expects. style: 'input' | 'choice' | 'flash'.
export function buildAttempt({ practice, question, correct, style, id, at, day }) {
  return {
    id,
    bank: practice.bank,
    qid: question.id,
    at,
    day,
    ok: correct,
    typed: style === 'input' ? practice.typed.slice(0, 600) : style === 'choice' ? String(practice.chosen) : '',
    mode: style === 'input' ? (isSentence(question) ? 'sentence' : 'recall') : style,
    assessment: correct === null ? 'pending' : style === 'choice' || practice.automatic ? 'automatic' : 'self',
    ...(correct === null ? { prompt: question.prompt, reference: question.answer } : {}),
    level: question.level || null,
    skill: question.skill || null
  };
}
