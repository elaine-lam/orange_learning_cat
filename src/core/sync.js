// Account loading and two-way sync. Answers queue in data.pending until uploaded.
import { app, loadCache, saveCache } from './store.js';
import { api } from './supabase.js';
import { render } from './router.js';
import { showShell } from '../ui/shell.js';
import { message } from '../ui/dom.js';

let syncing = false;
let syncTimer = null;

export async function enterAccount() {
  app.data = loadCache();
  if (!navigator.onLine) {
    if (!app.data.verified || !app.data.profile) throw Error('第一次使用必須連線驗證帳戶');
    showShell();
    render();
    message('離線模式：可繼續使用此帳戶已快取嘅題庫。答題會等連線後同步。');
    return;
  }
  app.data.profile = await api('profile');
  app.data.verified = true;
  saveCache();
  showShell();
  render();
  await refresh();
}

export async function refresh() {
  if (!navigator.onLine || !app.session) return;
  try {
    const [banks, levelProfile] = await Promise.all([api('banks'), api('level_profile')]);
    if (!Array.isArray(banks)) throw Error('題庫格式唔正確');
    const data = app.data;
    data.banks = banks;
    data.levelProfile = levelProfile;
    if (!banks.some(bank => bank.id === data.selected)) data.selected = banks[0]?.id || null;
    // Only fetch banks the current account is authorized to view.
    for (const bank of banks) data.questions[bank.id] = await api('questions', { bank: bank.id });
    // Don't show a revoked shared bank in cached data after an online refresh.
    const available = new Set(banks.map(bank => bank.id));
    for (const id of Object.keys(data.questions)) {
      if (!available.has(id)) delete data.questions[id];
    }
    await pullAttempts();
    await pushAttempts();
    saveCache();
    render(true);
    message('資料已同步');
  } catch (error) {
    message(`同步失敗：${error.message}`, true);
  }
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

async function pushAttempts() {
  if (syncing || !navigator.onLine || !app.data.pending.length) return;
  syncing = true;
  try {
    for (const event of [...app.data.pending]) {
      await api('record', event);
      app.data.pending = app.data.pending.filter(item => item.id !== event.id);
      saveCache();
    }
    await pullAttempts();
  } finally {
    syncing = false;
    saveCache();
  }
}

// Batch uploads during a practice session instead of one request per tap (1.5 s, as in v6).
export function syncSoon() {
  clearTimeout(syncTimer);
  if (!navigator.onLine) return;
  syncTimer = setTimeout(() => {
    pushAttempts().catch(error => message(`答案已保留在裝置，稍後再同步：${error.message}`, true));
  }, 1500);
}

// Add answers to local history and queue them for upload.
export function queueAttempts(events) {
  app.data.attempts.push(...events);
  app.data.pending.push(...events);
  saveCache();
  syncSoon();
}
