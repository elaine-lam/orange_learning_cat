  // 07. Private and shared question banks
  function renderBanks(container) {
    const base = section(`
      <p class="kicker">BUILD YOUR BANK</p><h2>你嘅題庫</h2>
      <p class="note">建立新題庫時預設為私人，只有你可以修改內容。手動分享後先會畀其他會員閱讀。</p>
      <form id="create-bank">
        <label for="new-bank-title">題庫名稱</label>
        <input id="new-bank-title" name="title" maxlength="100" placeholder="例如 N2 生活會話" required>
        <button type="submit">＋ 建立私人題庫</button>
      </form>
    `);
    const cards = data.banks.map(bank => {
      const mine = bank.mine;
      const count = (data.questions[bank.id] || []).length;
      const isSelected = bank.id === data.selected;
      return section(`
        <div class="section-head"><h3>${html(bank.title)}</h3>
          <span class="bank-tag">${bank.visibility === 'shared' ? '共用題庫' : '私人題庫'}</span></div>
        <p class="note">${mine ? '由你管理' : '其他會員分享'} · ${count} 題</p>
        <div class="btn-row">
          <button type="button" class="secondary small" data-open="${html(bank.id)}">選擇練習</button>
          ${mine ? `<button type="button" class="outline small" data-share="${html(bank.id)}">
            ${bank.visibility === 'shared' ? '停止分享' : '分享畀會員'}</button>` : ''}
        </div>
        ${mine && isSelected ? `
          <form id="add-questions">
            <h3 style="margin-top:20px">批量加入題目</h3>
            <p class="note">每行一題，以 Tab 分隔問題與參考答案。最多 300 題。</p>
            <div class="form-inline">
              <div><label for="new-level">題目 JLPT 程度</label>
                <select id="new-level" name="level">${dropdownOptions([
                  ['unrated', '待分級'], ...LEVELS.map(level => [level, level])
                ], 'unrated')}</select></div>
              <div><label for="new-skill">學習範疇</label>
                <select id="new-skill" name="skill">${dropdownOptions([
                  ['vocabulary', '詞彙'], ['grammar', '文法'], ['reading', '閱讀']
                ], 'vocabulary')}</select></div>
            </div>
            <label for="bulk">題目及答案</label>
            <textarea id="bulk" required placeholder="おはよう\t早晨&#10;ありがとうございます\t多謝"></textarea>
            <button type="submit">加入題目</button>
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
        data.selected = created.id;
        saveCache();
        render();
      }, '題庫已建立');
    };
    container.querySelectorAll('[data-open]').forEach(button => {
      button.onclick = () => {
        data.selected = button.dataset.open;
        questionIndex = 0;
        saveCache();
        view = 'practice';
        render();
      };
    });
    container.querySelectorAll('[data-share]').forEach(button => {
      button.onclick = () => {
        const bank = data.banks.find(item => item.id === button.dataset.share);
        if (!bank) return;
        const shared = bank.visibility === 'shared';
        const confirmText = shared
          ? '改為私人後，其他會員無法再從伺服器取得題目。確定？'
          : '分享後，所有受邀請會員都可以閱讀呢個題庫。確定？';
        if (!confirm(confirmText)) return;
        action(async () => {
          await api('visibility', { bank: bank.id, visibility: shared ? 'private' : 'shared' });
          await refresh();
        }, '分享設定已更新');
      };
    });

    const form = $('add-questions');
    if (form) form.onsubmit = event => {
      event.preventDefault();
      if (!navigator.onLine) return message('新增題目需要連線', true);
      const lines = $('bulk').value.trim().split(/\r?\n/).filter(Boolean);
      if (lines.length > 300) return message('每次最多加入 300 題', true);
      const level = $('new-level').value;
      const skill = $('new-skill').value;
      const questions = lines.map(line => line.split('\t')).map(parts => ({
        id: `q_${crypto.randomUUID().replace(/-/g, '')}`,
        prompt: (parts[0] || '').trim(),
        answer: (parts.slice(1).join('\t') || '').trim(),
        level: level === 'unrated' ? null : level,
        skill
      }));
      if (questions.some(question => !question.prompt || !question.answer)) {
        return message('每行必須以 Tab 分隔問題同參考答案', true);
      }
      action(async () => {
        await api('put_questions', { bank: data.selected, questions });
        await refresh();
      }, '題目已加入');
    };
  }
