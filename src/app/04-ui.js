  // 04. Shared UI helpers
  const currentBank = () => data.banks.find(bank => bank.id === data.selected);
  const currentQuestions = () => data.questions[data.selected] || [];
  const levelRank = level => LEVELS.indexOf(level);
  const levelText = level => LEVELS.includes(level) ? level : '待分級';
  const skillText = skill => SKILLS[skill] || '未分類';
  const friendlyCount = (correct, total) => `${correct ?? 0} / ${total ?? 0}`;

  function dropdownOptions(values, selectedValue) {
    return values.map(([value, text]) =>
      `<option value="${html(value)}" ${selectedValue === value ? 'selected' : ''}>${html(text)}</option>`
    ).join('');
  }

  function bankSelector() {
    return `<label for="bank-select">選擇練習題庫</label>
      <select id="bank-select">${data.banks.map(bank =>
        `<option value="${html(bank.id)}" ${bank.id === data.selected ? 'selected' : ''}>
          ${html(bank.title)} ${bank.visibility === 'shared' ? '· 共用' : '· 私人'}
        </option>`).join('')}</select>`;
  }

  function bindBankSelector() {
    const selector = $('bank-select');
    if (!selector) return;
    selector.onchange = () => {
      data.selected = selector.value;
      questionIndex = 0;
      typed = '';
      revealed = false;
      saveCache();
      render();
    };
  }

  function section(content, className = '') {
    return `<section class="card ${className}">${content}</section>`;
  }

  function render() {
    if (!session || $('app').hidden) return;
    document.querySelectorAll('[data-view]').forEach(button => {
      button.classList.toggle('selected', button.dataset.view === view);
    });
    $('connectivity').textContent = navigator.onLine ? '線上' : '離線';
    updateLevelBadge();
    const container = $('content');
    switch (view) {
      case 'practice': return renderPractice(container);
      case 'assessment': return renderAssessment(container);
      case 'banks': return renderBanks(container);
      case 'progress': return renderProgress(container);
      case 'settings': return renderSettings(container);
    }
  }

  async function action(operation, successText = '已完成') {
    try {
      message('處理中…');
      await operation();
      message(successText);
    } catch (error) {
      message(error.message, true);
    }
  }
