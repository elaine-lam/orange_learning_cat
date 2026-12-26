// Application wiring: register views, bind global events and restore the account.
import { app } from './core/store.js';
import { clearSession, restoreSession, signIn } from './core/supabase.js';
import { enterAccount, refresh } from './core/sync.js';
import { navigate, registerViews, render } from './core/router.js';
import { $, message } from './ui/dom.js';
import { showLogin } from './ui/shell.js';
import { renderPracticeHome } from './views/practice-home.js';
import { renderQuiz } from './views/quiz.js';
import { renderReview } from './views/review.js';
import { renderBanks } from './views/banks.js';
import { renderAssessment } from './views/assessment.js';
import { renderProgress } from './views/progress.js';
import { renderSettings } from './views/settings.js';

function bindLogin() {
  $('login-form').onsubmit = async event => {
    event.preventDefault();
    const button = event.submitter;
    button.disabled = true;
    try {
      const fields = new FormData(event.target);
      await signIn(String(fields.get('email')), String(fields.get('password')));
      await enterAccount();
      event.target.reset();
      message('已登入');
    } catch (error) {
      message(error.message, true);
      if (!error.temporary) clearSession();
    } finally {
      button.disabled = false;
    }
  };
  $('login-form').querySelector('[type=submit]').disabled = false;
  $('logout').onclick = () => {
    if (!confirm('登出？未同步嘅答案仍會留喺呢部裝置。')) return;
    clearSession();
    location.reload();
  };
}

function bindConnectivity() {
  window.addEventListener('online', async () => {
    if (!app.session || !app.data.profile) return;
    $('connectivity').textContent = '線上';
    await refresh();
  });
  window.addEventListener('offline', () => {
    if (!app.session) return;
    $('connectivity').textContent = '離線';
    message('離線模式：答題先保留喺裝置');
    render(true);
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && app.session && navigator.onLine && app.data.profile) refresh();
  });
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || location.protocol !== 'https:') return;
  const register = () => navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register);
}

export async function start() {
  registerViews({
    practice: renderPracticeHome,
    quiz: renderQuiz,
    review: renderReview,
    banks: renderBanks,
    assessment: renderAssessment,
    progress: renderProgress,
    settings: renderSettings
  });
  // Bound before the account loads, so a slow first sync never leaves the tabs dead.
  document.querySelectorAll('[data-view]').forEach(button => {
    button.onclick = () => navigate(button.dataset.view);
  });
  bindLogin();
  bindConnectivity();
  registerServiceWorker();

  restoreSession();
  if (!app.session?.user_id) return showLogin();
  try {
    await enterAccount();
  } catch (error) {
    message(error.message, true);
    showLogin();
  }
}
