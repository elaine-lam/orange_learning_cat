  // 09. Event binding and startup
  async function init() {
    restoreSession();
    if (session?.user_id) {
      try { await enterAccount(); }
      catch (error) { message(error.message, true); $('login').hidden = false; }
    } else {
      $('login').hidden = false;
    }

    document.querySelectorAll('[data-view]').forEach(button => {
      button.onclick = () => { view = button.dataset.view; render(); };
    });

    $('login-form').onsubmit = async event => {
      event.preventDefault();
      const button = event.submitter;
      button.disabled = true;
      try {
        const fields = new FormData(event.target);
        const response = await request('/auth/v1/token?grant_type=password', {
          email: String(fields.get('email')),
          password: String(fields.get('password'))
        });
        rememberSession(response);
        await enterAccount();
        event.target.reset();
        message('已登入');
      } catch (error) {
        message(error.message, true);
        localStorage.removeItem(AUTH_KEY);
        session = null;
      } finally {
        button.disabled = false;
      }
    };

    $('logout').onclick = () => {
      if (!confirm('登出？未同步嘅答案仍會留喺呢部裝置。')) return;
      localStorage.removeItem(AUTH_KEY);
      session = null;
      location.reload();
    };

    window.addEventListener('online', async () => {
      if (!session || !data.profile) return;
      $('connectivity').textContent = '線上';
      await refresh();
    });
    window.addEventListener('offline', () => {
      if (!session) return;
      $('connectivity').textContent = '離線';
      message('離線模式：答題先保留喺裝置', false);
      render();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && session && navigator.onLine && data.profile) refresh();
    });
  }

  init();
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
  }
