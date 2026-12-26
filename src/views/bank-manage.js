// Create, share and fill private question banks.
import { bankDisplayName, bankCountLabel } from '../domain/questions.js';
import { LEVELS } from '../config.js';
import { parseQuestionLines } from '../domain/imports.js';
import { app, emptyBulkDraft, selectBank } from '../core/store.js';
import { api } from '../core/supabase.js';
import { refresh, saveQuestions } from '../core/sync.js';
import { navigate, render } from '../core/router.js';
import { dropdownOptions, pageHead, section } from '../ui/components.js';
import { $, action, html, message } from '../ui/dom.js';

export function renderBankManage(container, switcher) {
  const draft = app.bulkDraft;
  const base = pageHead('管理題庫', '建立新題庫時預設為私人，只有你可以修改內容。手動分享後先會畀其他會員閱讀。')
    + switcher + section(`
    <h2>建立新題庫</h2>
    <form id="create-bank">
      <label for="new-bank-title">題庫名稱</label>
      <input id="new-bank-title" name="title" maxlength="100" placeholder="例如 N2 生活會話" required>
      <button type="submit" class="wide">＋ 建立私人題庫</button>
    </form>
  `);
  const cards = app.data.banks.map(bank => {
    const mine = bank.mine;
    const count = bankCountLabel(app.data.questions[bank.id]);
    const isSelected = bank.id === app.data.selected;
    return section(`
      <div class="line"><h2>${html(bankDisplayName(bank))}</h2>
        <span class="tag">${bank.visibility === 'shared' ? '共用題庫' : '私人題庫'}</span></div>
      <p class="muted">${mine ? '由你管理' : '其他會員分享'} · ${html(count)}</p>
      <div class="btn-row">
        <button type="button" class="secondary small" data-open="${html(bank.id)}">選擇練習</button>
        ${mine ? `<button type="button" class="outline small" data-share="${html(bank.id)}">
          ${bank.visibility === 'shared' ? '停止分享' : '分享畀會員'}</button>` : ''}
      </div>
      ${mine && isSelected ? `
        <form id="add-questions">
          <h3 class="form-title">批量加入題目</h3>
          <p class="muted">每行一題：問題<code>Tab</code>參考答案。可選擇再加<code>Tab</code>解說<code>Tab</code>錯誤選項 1–3，
            有錯誤選項嘅題目會變成選擇題。最多 300 題。</p>
          <div class="form-inline">
            <div><label for="new-level">題目 JLPT 程度</label>
              <select id="new-level" name="level">${dropdownOptions([
                ['unrated', '待分級'], ...LEVELS.map(level => [level, level])
              ], draft.level)}</select></div>
            <div><label for="new-skill">學習範疇</label>
              <select id="new-skill" name="skill">${dropdownOptions([
                ['vocabulary', '詞彙'], ['grammar', '文法'], ['reading', '閱讀']
              ], draft.skill)}</select></div>
          </div>
          <label for="bulk">題目及答案</label>
          <textarea id="bulk" name="text" required placeholder="おはよう\t早晨&#10;ありがとうございます\t多謝\t較有禮貌\t再見\t對不起\t晚安">${html(draft.text)}</textarea>
          <button type="submit" class="wide">加入題目</button>
        </form>` : ''}
    `);
  }).join('');

  container.innerHTML = base + cards;
  $('create-bank').onsubmit = event => {
    event.preventDefault();
    if (!navigator.onLine) return message('建立題庫需要連線', true);
    const title = new FormData(event.target).get('title');
    action(async () => {
      const created = await api('create_bank', { title });
      await refresh();
      selectBank(created.id);
      render();
    }, '題庫已建立');
  };
  container.querySelectorAll('[data-open]').forEach(button => {
    button.onclick = () => {
      selectBank(button.dataset.open);
      navigate('practice');
    };
  });
  container.querySelectorAll('[data-share]').forEach(button => {
    button.onclick = () => {
      const bank = app.data.banks.find(item => item.id === button.dataset.share);
      if (!bank) return;
      const shared = bank.visibility === 'shared';
      const confirmText = shared
        ? '改為私人後，其他會員無法再從伺服器取得題目。確定？'
        : '分享後，所有受邀請會員都可以閱讀呢個題庫。確定？';
      if (!confirm(confirmText)) return;
      action(async () => {
        await api('visibility', { bank: bank.id, visibility: shared ? 'private' : 'shared' });
        await refresh();
        render();
      }, '分享設定已更新');
    };
  });

  const form = $('add-questions');
  // Kept outside the page, so a redraw or another tab never loses a long pasted list.
  if (form) form.oninput = () => { app.bulkDraft = Object.fromEntries(new FormData(form)); };
  if (form) form.onsubmit = event => {
    event.preventDefault();
    if (!navigator.onLine) return message('新增題目需要連線', true);
    const lines = parseQuestionLines($('bulk').value);
    if (lines.length > 300) return message('每次最多加入 300 題', true);
    const level = $('new-level').value;
    const skill = $('new-skill').value;
    const questions = lines.map(line => ({
      ...line,
      id: `q_${crypto.randomUUID().replace(/-/g, '')}`,
      level: level === 'unrated' ? null : level,
      skill
    }));
    if (questions.some(question => !question.prompt || !question.answer)) {
      return message('每行必須以 Tab 分隔問題同參考答案', true);
    }
    action(async () => {
      await saveQuestions(app.data.selected, questions);
      app.bulkDraft = emptyBulkDraft();
      render();
    }, '題目已加入');
  };
}
