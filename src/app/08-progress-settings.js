  // 08. Progress, learning-level overview and settings
  function renderProgress(container) {
    const total = data.attempts.length;
    const correct = data.attempts.filter(attempt => attempt.ok).length;
    const today = data.attempts.filter(attempt => attempt.day === startOfToday()).length;
    const goal = data.profile?.daily_goal || 10;
    const result = data.levelProfile?.result;
    container.innerHTML = `
      <div class="grid">
        ${section(`<p class="kicker">TOTAL</p><h3>累計練習</h3><div class="card-num">${total}</div>`, 'compact')}
        ${section(`<p class="kicker">CORRECT</p><h3>答啱題數</h3><div class="card-num">${correct}</div>`, 'compact')}
        ${section(`<p class="kicker">TODAY</p><h3>今日 / 目標</h3><div class="card-num">${today} / ${goal}</div>`, 'compact')}
      </div>
      ${section(`<div class="section-head"><h2>日文程度</h2>
        <span class="pill">${html(result?.estimated || '待評估')}</span></div>
        ${result ? `<p class="note">暫定估計 · ${html(result.correct)}/${html(result.total)} 題</p>
          ${skillBars(result.by_skill)}` : `<p>完成 30 題診斷，獲得詞彙、文法同閱讀嘅初步能力分佈。</p>`}
        <button id="go-assessment" class="secondary">${result ? '檢視程度報告' : '開始程度診斷'}</button>`)}
      ${section(`<h2>同步狀態</h2>
        <p>待同步 ${data.pending.length} 題 · 雲端紀錄游標 ${data.cursor}</p>
        <button id="sync-now">立即同步</button>`)}
    `;
    $('go-assessment').onclick = () => { view = 'assessment'; render(); };
    $('sync-now').onclick = () => action(refresh, '資料已同步');
  }

  function renderSettings(container) {
    container.innerHTML = `
      ${section(`<h2>個人學習設定</h2>
        <form id="goal-form"><label for="daily-goal">每日練習題數</label>
          <input id="daily-goal" type="number" name="goal" min="1" max="200" value="${Number(data.profile?.daily_goal) || 10}">
          <button type="submit">儲存每日目標</button></form>`)}
      ${data.profile?.role === 'owner' ? section(`
        <h2>批准測試會員</h2>
        <p class="note">請先喺 Supabase Authentication 建立並確認電郵，再輸入 Email 批准成員。</p>
        <form id="invite-form"><label for="invite-email">新會員電郵</label>
          <input id="invite-email" type="email" name="email" required>
          <button type="submit">批准會員</button></form>
      `) : ''}
      ${section(`<h2>裝置資料</h2>
        <p class="note">每個帳戶都使用獨立裝置快取。登出唔會刪除未同步答案。</p>
        <button type="button" class="outline danger" id="clear-device">刪除此帳戶本機快取</button>`)}
    `;

    $('goal-form').onsubmit = event => {
      event.preventDefault();
      if (!navigator.onLine) return message('修改每日目標需要連線', true);
      const goal = Number(new FormData(event.target).get('goal'));
      if (!Number.isInteger(goal) || goal < 1 || goal > 200) {
        return message('每日目標必須介乎 1–200', true);
      }
      action(async () => {
        await api('goal', { goal });
        data.profile.daily_goal = goal;
        saveCache();
        render();
      }, '每日目標已更新');
    };

    const inviteForm = $('invite-form');
    if (inviteForm) inviteForm.onsubmit = event => {
      event.preventDefault();
      if (!navigator.onLine) return message('批准新會員需要連線', true);
      const email = new FormData(event.target).get('email');
      action(async () => {
        await api('invite', { email });
        inviteForm.reset();
      }, '新會員已批准');
    };

    $('clear-device').onclick = () => {
      if (data.pending.length) return message('仲有未同步答題，請先完成同步', true);
      if (confirm('確定刪除此帳戶嘅本機快取？雲端資料唔會刪除。')) {
        localStorage.removeItem(cacheKey());
        data = emptyState();
        location.reload();
      }
    };
  }
