// 設定 tab: daily goal, member approval and local cache.
import { app, cacheKey, emptyData, saveCache } from '../core/store.js';
import { api } from '../core/supabase.js';
import { render } from '../core/router.js';
import { pageHead, section } from '../ui/components.js';
import { $, action, message } from '../ui/dom.js';

export function renderSettings(container) {
  container.innerHTML = `
    ${pageHead('設定')}
    ${section(`<h2>個人學習設定</h2>
      <form id="goal-form"><label for="daily-goal">每日練習題數</label>
        <input id="daily-goal" type="number" name="goal" min="1" max="200" value="${Number(app.data.profile?.daily_goal) || 10}">
        <button type="submit" class="wide">儲存每日目標</button></form>`)}
    ${app.data.profile?.role === 'owner' ? section(`
      <h2>批准測試會員</h2>
      <p class="muted">請先喺 Supabase Authentication 建立並確認電郵，再輸入 Email 批准成員。</p>
      <form id="invite-form"><label for="invite-email">新會員電郵</label>
        <input id="invite-email" type="email" name="email" required>
        <button type="submit" class="wide">批准會員</button></form>
    `) : ''}
    ${section(`<h2>裝置資料</h2>
      <p class="muted">每個帳戶都使用獨立裝置快取。登出唔會刪除未同步答案。</p>
      <button type="button" class="outline danger wide" id="clear-device">刪除此帳戶本機快取</button>`)}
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
      app.data.profile.daily_goal = goal;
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
    if (app.data.pending.length) return message('仲有未同步答題，請先完成同步', true);
    const refused = app.data.rejected.length;
    const warning = refused ? `\n\n有 ${refused} 題未能上傳嘅答案只存在呢部裝置，會一併刪除。` : '';
    if (confirm(`確定刪除此帳戶嘅本機快取？雲端資料唔會刪除。${warning}`)) {
      localStorage.removeItem(cacheKey());
      app.data = emptyData();
      location.reload();
    }
  };
}
