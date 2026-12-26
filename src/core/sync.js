// Account loading, two-way sync and question edits. Answers queue in data.pending until uploaded.
import { QUESTIONS_MAX_AGE } from '../config.js';
import { app, loadCache, questionsOf, saveCache } from './store.js';
import { api } from './supabase.js';
import { render } from './router.js';
import { showShell } from '../ui/shell.js';
import { message } from '../ui/dom.js';

let syncTimer = null;
let queue = Promise.resolve();

// Run server work one task at a time, so a slow download can't overwrite a newer edit.
function inOrder(task) {
  const run = queue.then(task);
  queue = run.catch(() => {});
  return run;
}

export async function enterAccount() {
  app.data = loadCache();
  const cached = Boolean(app.data.verified && app.data.profile);
  // Open from the cache first: a slow or broken connection must not lock the learner out.
  if (cached) {
    showShell();
    render();
  }
  if (!navigator.onLine) {
    if (!cached) throw Error('第一次使用必須連線驗證帳戶');
    message('離線模式：可繼續使用此帳戶已快取嘅題庫。答題會等連線後同步。');
    return;
  }
  try {
    app.data.profile = await api('profile');
  } catch (error) {
    if (!cached || !error.temporary) throw error;
    message('網絡唔穩定：先使用裝置上已下載嘅題庫，答案會稍後同步。', true);
    return;
  }
  app.data.verified = true;
  saveCache();
  showShell();
  render(cached);
  await refresh();
}

// Background sync. Reports its own result and never throws.
export async function refresh() {
  if (!navigator.onLine || !app.session) return;
  try {
    await inOrder(() => syncAll());
    message('資料已同步');
  } catch (error) {
    message(`同步失敗：${error.message}`, true);
  }
}

// Sync requested by the user: download every question again and retry refused answers.
// Throws, so the caller can report the failure.
export async function syncNow() {
  if (!navigator.onLine) throw Error('而家離線，請連線後再試');
  await inOrder(() => {
    app.data.pending.push(...app.data.rejected);
    app.data.rejected = [];
    return syncAll(true);
  });
}

function questionsExpired(bankId) {
  const age = Math.abs(Date.now() - (app.data.questionsAt[bankId] || 0));
  return !Array.isArray(app.data.questions[bankId]) || age > QUESTIONS_MAX_AGE;
}

async function syncAll(reloadQuestions = false) {
  const data = app.data;
  const [banks, levelProfile] = await Promise.all([api('banks'), api('level_profile')]);
  if (!Array.isArray(banks)) throw Error('題庫格式唔正確');
  data.banks = banks;
  data.levelProfile = levelProfile;
  if (!banks.some(bank => bank.id === data.selected)) data.selected = banks[0]?.id || null;
  // Don't show a revoked shared bank in cached data after an online refresh.
  const available = new Set(banks.map(bank => bank.id));
  for (const id of Object.keys(data.questions)) {
    if (available.has(id)) continue;
    delete data.questions[id];
    delete data.questionsAt[id];
  }
  // Only fetch banks the current account is authorized to view.
  for (const { id } of banks) {
    if (!reloadQuestions && !questionsExpired(id)) continue;
    const questions = await api('questions', { bank: id });
    if (!Array.isArray(questions)) throw Error('題目格式唔正確');
    data.questions[id] = questions;
    data.questionsAt[id] = Date.now();
  }
  saveCache();
  await pullAttempts();
  await pushAttempts();
  await pullReviews();
  saveCache();
  render(true);
}

async function pullAttempts() {
  const data = app.data;
  let pages = 0;
  while (pages++ < 30) {
    const results = await api('attempts', { after: data.cursor || 0 });
    if (!Array.isArray(results) || results.length === 0) break;
    const existing = new Set(data.attempts.map(record => record.id));
    for (const entry of results) {
      if (entry.event?.id && !existing.has(entry.event.id)) {
        data.attempts.push(entry.event);
        existing.add(entry.event.id);
      }
      data.cursor = Math.max(data.cursor, Number(entry.cursor) || 0);
    }
    if (results.length < 500) break;
  }
}

// Review results are mutable, unlike scored attempt events. Refresh by id and retain unsent local originals.
async function pullReviews() {
  const data = app.data;
  const results = await api('reviews');
  if (!Array.isArray(results)) throw Error('待評估紀錄格式唔正確');
  const remote = new Map(results.map(item => [item.id, item]));
  const local = new Set([...data.pending, ...data.rejected].filter(item => item.assessment === 'pending').map(item => item.id));
  for (const item of data.reviews) if (local.has(item.id) && !remote.has(item.id)) remote.set(item.id, item);
  data.reviews = [...remote.values()];
  saveCache();
}

// The server refused this one answer (bank no longer shared, question deleted or invalid data).
// Other 401/403 replies concern the whole account, so they stop the upload instead.
const refusesAnswer = error => error.status === 400 || error.status === 409
  || (error.status === 403 && /bank is not available/i.test(error.detail));

async function pushAttempts() {
  const data = app.data;
  if (!navigator.onLine || !data.pending.length) return;
  try {
    for (const event of [...data.pending]) {
      try {
        await api('record', event);
      } catch (error) {
        if (!refusesAnswer(error)) throw error;
        data.rejected.push(event); // set aside, so the answers behind it still upload
      }
      data.pending = data.pending.filter(item => item.id !== event.id);
      saveCache();
    }
    await pullAttempts();
  } finally {
    saveCache();
  }
}

// Batch uploads during a practice session instead of one request per tap (1.5 s, as in v6).
export function syncSoon() {
  clearTimeout(syncTimer);
  if (!navigator.onLine) return;
  syncTimer = setTimeout(() => {
    inOrder(pushAttempts).catch(error => message(`答案已保留在裝置，稍後再同步：${error.message}`, true));
  }, 1500);
}

// Add answers to local history and queue them for upload.
export function queueAttempts(events) {
  for (const event of events) {
    if (event.assessment === 'pending' && event.ok === null) app.data.reviews.push(event);
    else app.data.attempts.push(event);
  }
  app.data.pending.push(...events);
  saveCache();
  syncSoon();
}

// Add or update questions on the server, then in the cache without downloading the bank again.
export const saveQuestions = (bankId, questions) => inOrder(async () => {
  await api('put_questions', { bank: bankId, questions });
  const added = new Map(questions.map(question => [question.id, question]));
  const kept = questionsOf(bankId).map(question => {
    const updated = added.get(question.id);
    added.delete(question.id);
    return updated || question;
  });
  app.data.questions[bankId] = [...kept, ...added.values()];
  saveCache();
});
