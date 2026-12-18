  // 03. Per-account cache and synchronization
  function showApp() {
    $('login').hidden = true;
    $('app').hidden = false;
    $('logout').hidden = false;
    $('identity').textContent = data.profile?.role === 'owner' ? '管理員' : '學習會員';
    $('legacy-link').hidden = data.profile?.role !== 'owner';
    $('connectivity').textContent = navigator.onLine ? '線上' : '離線';
    updateLevelBadge();
    render();
  }

  function updateLevelBadge() {
    const level = data.levelProfile?.result?.estimated;
    const declared = data.levelProfile?.declared;
    $('header-level').textContent = level
      ? `暫定程度 ${level}`
      : declared && declared !== 'unknown' ? `自評 ${declared}` : '程度待評估';
  }

  async function enterAccount() {
    data = loadCache();
    if (!navigator.onLine) {
      if (!data.verified || !data.profile) throw Error('第一次使用必須連線驗證帳戶');
      showApp();
      message('離線模式：可繼續使用此帳戶已快取嘅題庫。答題會等連線後同步。');
      return;
    }
    data.profile = await api('profile');
    data.verified = true;
    saveCache();
    showApp();
    await refresh();
  }

  async function refresh() {
    if (!navigator.onLine || !session) return;
    try {
      const [banks, levelProfile] = await Promise.all([
        api('banks'), api('level_profile')
      ]);
      if (!Array.isArray(banks)) throw Error('題庫格式唔正確');
      data.banks = banks;
      data.levelProfile = levelProfile;

      if (!banks.some(bank => bank.id === data.selected)) {
        data.selected = banks[0]?.id || null;
      }
      // Only fetch banks the current account is authorized to view.
      for (const bank of banks) {
        data.questions[bank.id] = await api('questions', { bank: bank.id });
      }
      // Don't show a revoked shared bank in cached data after an online refresh.
      const available = new Set(banks.map(bank => bank.id));
      for (const id of Object.keys(data.questions)) {
        if (!available.has(id)) delete data.questions[id];
      }
      await pullAttempts();
      await pushAttempts();
      saveCache();
      render();
      message('資料已同步');
    } catch (error) {
      message(`同步失敗：${error.message}`, true);
    }
  }

  async function pullAttempts() {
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
    if (syncing || !navigator.onLine || !data.pending.length) return;
    syncing = true;
    try {
      for (const event of [...data.pending]) {
        await api('record', event);
        data.pending = data.pending.filter(item => item.id !== event.id);
        saveCache();
      }
      await pullAttempts();
    } finally {
      syncing = false;
      saveCache();
    }
  }
