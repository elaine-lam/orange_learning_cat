// Stateful widgets used by more than one view: bank selector and sync panel.
import { bankDisplayLabel } from '../domain/questions.js';
import { app, selectBank } from '../core/store.js';
import { render } from '../core/router.js';
import { syncNow } from '../core/sync.js';
import { $, action, html } from '../ui/dom.js';
import { section } from '../ui/components.js';

export function bankSelector(label = '選擇練習題庫') {
  return `<label for="bank-select">${html(label)}</label>
    <select id="bank-select">${app.data.banks.map(bank =>
      `<option value="${html(bank.id)}" ${bank.id === app.data.selected ? 'selected' : ''}>
        ${html(bankDisplayLabel(bank, app.data.questions[bank.id]))} ${bank.visibility === 'shared' ? '· 共用' : '· 私人'}
      </option>`).join('')}</select>`;
}

export function bindBankSelector() {
  const selector = $('bank-select');
  if (!selector) return;
  selector.onchange = () => {
    selectBank(selector.value);
    render();
  };
}

export function syncPanel() {
  const refused = app.data.rejected.length;
  return section(`<div class="line"><h2>同步狀態</h2>
      <span class="tag">${navigator.onLine ? '線上' : '離線'}</span></div>
    <p class="muted">待同步 ${app.data.pending.length} 題 · 雲端紀錄游標 ${app.data.cursor}</p>
    ${refused ? `<p class="feedback bad">有 ${refused} 題答案伺服器唔接受（題庫已停止分享，或者題目已刪除）。
      答案仍保留喺呢部裝置，按「立即同步」會再試一次。</p>` : ''}
    <button type="button" class="secondary wide" data-sync-now>立即同步</button>`);
}

export function bindSyncButtons(container) {
  container.querySelectorAll('[data-sync-now]').forEach(button => {
    button.onclick = () => action(syncNow, '資料已同步');
  });
}
