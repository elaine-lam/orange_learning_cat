// 題庫 tab: switches between browsing questions and managing banks.
import { app, currentBank } from '../core/store.js';
import { render } from '../core/router.js';
import { renderLibrary } from './bank-library.js';
import { renderBankManage } from './bank-manage.js';

export function renderBanks(container) {
  const browsing = app.bankPanel === 'browse' && currentBank();
  const tab = (panel, label) =>
    `<button type="button" data-bank-panel="${panel}" class="${app.bankPanel === panel ? 'selected' : ''}">${label}</button>`;
  const switcher = `<div class="segmented" role="group" aria-label="題庫功能">
    ${tab('browse', '瀏覽題目')}${tab('manage', '管理題庫')}</div>`;

  (browsing ? renderLibrary : renderBankManage)(container, switcher);
  container.querySelectorAll('[data-bank-panel]').forEach(button => {
    button.onclick = () => { app.bankPanel = button.dataset.bankPanel; render(); };
  });
}
