// The single mutable application state, its per-account cache and common lookups.
import { todayKey, buildRecords } from '../domain/schedule.js';
import { message } from '../ui/dom.js';

export const emptyData = () => ({
  profile: null,
  banks: [],
  questions: {},
  questionsAt: {}, // bank id -> time of the last question download
  attempts: [],    // scored attempts only
  reviews: [],     // ungraded or reviewed sentence submissions
  pending: [],     // answers waiting for upload
  rejected: [],    // answers the server refused; kept on this device
  cursor: 0,
  verified: false,
  selected: null,
  levelProfile: null,
  diagnosticItems: [],
  diagnosticDraft: {},
  diagnosticStep: 0,
  diagnosticActive: false,
  practice: null, // active or just-finished session (see domain/session.js)
  prefs: { mode: 'daily', count: '10', custom: 30, wordMode: 'type', pageSize: '20' }
});

export const emptyBulkDraft = () => ({ text: '', level: 'unrated', skill: 'vocabulary' });

export const app = {
  session: null,     // Supabase auth session
  data: emptyData(), // cached per account
  // Screen state, not persisted.
  view: 'practice',
  bankPanel: 'browse',
  librarySearch: '',
  libraryFilter: 'all',
  libraryPage: 1,
  bulkDraft: emptyBulkDraft() // unsent text of the bulk-add form
};

export const cacheKey = () => `reading-cat-v7-data-${app.session.user_id}`;

export function loadCache() {
  try {
    const saved = JSON.parse(localStorage.getItem(cacheKey()));
    if (!saved || typeof saved !== 'object') return emptyData();
    const data = { ...emptyData(), ...saved };
    data.prefs = { ...emptyData().prefs, ...saved.prefs };
    if (!Array.isArray(data.practice?.qs)) data.practice = null;
    return data;
  } catch {
    return emptyData();
  }
}

export function saveCache() {
  if (!app.session) return;
  try { localStorage.setItem(cacheKey(), JSON.stringify(app.data)); }
  catch { message('裝置儲存空間不足，請先備份未同步紀錄。', true); }
}

// Switch bank and start its library from the first unfiltered page.
export function selectBank(bankId) {
  app.data.selected = bankId;
  app.libraryFilter = 'all';
  app.libraryPage = 1;
  saveCache();
}

export const currentBank = () => app.data.banks.find(bank => bank.id === app.data.selected);
export const questionsOf = bankId => app.data.questions[bankId] || [];
export const currentQuestions = () => questionsOf(app.data.selected);
export const recordsFor = (bankId = app.data.selected) => buildRecords(app.data.attempts, bankId);

export function desiredLevel() {
  const profile = app.data.levelProfile;
  return profile?.result?.estimated || (profile?.declared !== 'unknown' ? profile?.declared : null);
}

export function todaySummary() {
  const day = todayKey();
  const attempts = app.data.attempts.filter(attempt => attempt.day === day);
  const scoredIds = new Set(app.data.attempts.map(attempt => attempt.id));
  const waiting = app.data.reviews.filter(review => review.day === day && !review.verdict && !scoredIds.has(review.id)).length;
  return {
    count: attempts.length + waiting,
    graded: attempts.length,
    waiting,
    correct: attempts.filter(attempt => attempt.ok).length,
    goal: Number(app.data.profile?.daily_goal) || 10
  };
}
