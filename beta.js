/**
 * 讀書貓 · v7.1 member application
 *
 * Sections
 * 01 Constants and local state
 * 02 Authenticated Supabase gateway
 * 03 Private account cache and synchronization
 * 04 Common rendering helpers
 * 05 Adaptive practice
 * 06 Learning-level diagnostic (30 questions)
 * 07 Question bank management
 * 08 Progress and member settings
 * 09 Event binding and startup
 *
 * Security model: Only the publishable API key lives here. Supabase validates
 * member session, bank ownership and quiz answers in private database functions.
 */
'use strict';

(() => {
  // 01. Constants and local state
  const API_ORIGIN = 'https://jakblehhypdsfvwhqblh.supabase.co';
  const PUBLIC_KEY = 'sb_publishable_dG6TIJ1mZXtKpauQeQtctA_BLO14UMG';
  const AUTH_KEY = 'reading-cat-pwa-auth-v1';
  const LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'];
  const SKILLS = { vocabulary: '詞彙', grammar: '文法', reading: '閱讀' };
  const $ = id => document.getElementById(id);
  const html = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));

  const emptyState = () => ({
    profile: null,
    banks: [],
    questions: {},
    attempts: [],
    pending: [],
    cursor: 0,
    verified: false,
    selected: null,
    levelProfile: null,
    diagnosticItems: [],
    diagnosticDraft: {},
    diagnosticStep: 0,
    diagnosticActive: false
  });

  let session = null;
  let data = emptyState();
  let view = 'practice';
  let questionIndex = 0;
  let revealed = false;
  let typed = '';
  let syncing = false;
  let tokenRefresh = null;

  function cacheKey() { return `reading-cat-v7-data-${session.user_id}`; }

  function loadCache() {
    try {
      const saved = JSON.parse(localStorage.getItem(cacheKey()));
      return saved && typeof saved === 'object'
        ? { ...emptyState(), ...saved }
        : emptyState();
    } catch {
      return emptyState();
    }
  }

  function saveCache() {
    if (!session) return;
    try { localStorage.setItem(cacheKey(), JSON.stringify(data)); }
    catch { message('裝置儲存空間不足，請先備份未同步紀錄。', true); }
  }

  function message(text, isError = false) {
    const el = $('message');
    el.hidden = !text;
    el.classList.toggle('warn', isError);
    el.textContent = text || '';
  }

  function startOfToday() {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit'
    }).format(new Date());
  }

  // 02. Authenticated Supabase gateway
  function restoreSession() {
    try { session = JSON.parse(localStorage.getItem(AUTH_KEY)) || null; }
    catch { session = null; }
  }

  function rememberSession(result) {
    const userId = result.user?.id || result.user_id || session?.user_id;
    if (!userId || !result.access_token || !result.refresh_token) {
      throw Error('登入資料不完整');
    }
    session = {
      user_id: userId,
      access_token: result.access_token,
      refresh_token: result.refresh_token,
      expires_at: result.expires_at || Math.floor(Date.now() / 1000) + result.expires_in
    };
    localStorage.setItem(AUTH_KEY, JSON.stringify(session));
  }

  async function request(path, payload, bearerToken) {
    const response = await fetch(API_ORIGIN + path, {
      method: 'POST',
      headers: {
        apikey: PUBLIC_KEY,
        'Content-Type': 'application/json',
        ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {})
      },
      body: JSON.stringify(payload),
      cache: 'no-store'
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const text = response.status === 401 || response.status === 403
        ? '帳戶未獲邀請，或者登入已失效'
        : (body.message || body.error || '連線失敗') + ` (${response.status})`;
      const error = Error(text);
      error.status = response.status;
      throw error;
    }
    return body;
  }

  async function token() {
    if (!session) throw Error('請先登入');
    if (session.expires_at > Date.now() / 1000 + 60) return session.access_token;
    if (!tokenRefresh) {
      const refresh = async () => {
        const latest = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null');
        if (latest?.user_id === session.user_id && latest.expires_at > Date.now() / 1000 + 60) {
          session = latest;
          return latest.access_token;
        }
        if (latest?.user_id === session.user_id) session = latest;
        rememberSession(await request('/auth/v1/token?grant_type=refresh_token', {
          refresh_token: session.refresh_token
        }));
        return session.access_token;
      };
      const task = navigator.locks
        ? navigator.locks.request(AUTH_KEY, refresh)
        : refresh();
      tokenRefresh = task.finally(() => { tokenRefresh = null; });
    }
    return tokenRefresh;
  }

  async function api(action, details = {}) {
    return request('/rest/v1/rpc/nihongo_member_api', {
      p_action: action,
      p_data: details
    }, await token());
  }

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

  // 05. Adaptive practice
  function desiredLevel() {
    const profile = data.levelProfile;
    return profile?.result?.estimated || (profile?.declared !== 'unknown' ? profile?.declared : null);
  }

  function masteryScore(bankId, questionId) {
    const events = data.attempts.filter(a => a.bank === bankId && a.qid === questionId);
    if (!events.length) return { attempts: 0, wrong: 0 };
    return { attempts: events.length, wrong: events.filter(a => !a.ok).length };
  }

  function practiceOrder() {
    const target = levelRank(desiredLevel());
    return currentQuestions().map((question, index) => {
      const rank = levelRank(question.level);
      const history = masteryScore(data.selected, question.id);
      const proximity = target >= 0 && rank >= 0 ? 12 - 4 * Math.abs(target - rank) : 0;
      const priority = proximity + Math.min(history.wrong, 4) * 3 + (history.attempts === 0 ? 2 : 0);
      return { ...question, priority, original: index };
    }).sort((a, b) => b.priority - a.priority || a.original - b.original);
  }

  function renderPractice(container) {
    const bank = currentBank();
    if (!bank) {
      container.innerHTML = section(`<h2>開始你嘅日文旅程</h2>
        <p>暫時冇可使用嘅題庫。你可以建立私人題庫，或者請管理員分享題目。</p>
        <button id="go-banks">前往題庫管理</button>`);
      $('go-banks').onclick = () => { view = 'banks'; render(); };
      return;
    }

    const questions = practiceOrder();
    if (!questions.length) {
      container.innerHTML = section(`${bankSelector()}<p>呢個題庫暫時冇題目。</p>`);
      bindBankSelector();
      return;
    }

    questionIndex = ((questionIndex % questions.length) + questions.length) % questions.length;
    const question = questions[questionIndex];
    const level = desiredLevel();
    container.innerHTML = `
      ${section(`<p class="kicker">TODAY'S PRACTICE</p>
        <div class="section-head"><h2>開始練習</h2>
          <span class="pill">${html(level ? `推薦 ${level}` : '自由練習')}</span></div>
        <p class="note">${level ? '已按你嘅程度、錯題及未練習題目排序' : '完成程度診斷後，會優先推薦合適難度'}</p>
        ${bankSelector()}`)}
      ${section(`<div class="section-head"><span class="pill warm">第 ${questionIndex + 1} / ${questions.length} 題</span>
        <span class="bank-tag">${html(levelText(question.level))} · ${html(skillText(question.skill))}</span></div>
        <div class="question">${html(question.prompt)}</div>
        <div id="answer-work"><label for="typed">你嘅答案</label>
          <textarea id="typed" rows="2" placeholder="先自行作答，然後對照參考答案">${html(typed)}</textarea>
          <button id="reveal">對照答案</button></div>
        <div id="answer-result" ${revealed ? '' : 'hidden'}>
          <div class="answer-panel"><strong>參考答案</strong>${html(question.answer)}</div>
          <p class="note">請按實際表現自評，系統會記錄呢次練習。</p>
          <div class="btn-row"><button id="correct">答啱</button>
            <button id="wrong" class="secondary">答錯／需要複習</button></div>
        </div>`)}
    `;
    bindBankSelector();
    $('typed').addEventListener('input', event => { typed = event.target.value; });
    $('reveal').onclick = () => {
      revealed = true;
      $('answer-result').hidden = false;
      $('typed').disabled = true;
      $('reveal').disabled = true;
    };
    $('correct').onclick = () => recordAnswer(true, question);
    $('wrong').onclick = () => recordAnswer(false, question);
    if (revealed) { $('typed').disabled = true; $('reveal').disabled = true; }
  }

  async function recordAnswer(correct, question) {
    const now = new Date();
    const event = {
      id: `ev-${crypto.randomUUID()}`,
      bank: data.selected,
      qid: question.id,
      at: now.toISOString(),
      day: startOfToday(),
      ok: correct,
      typed,
      mode: 'recall',
      assessment: 'self',
      level: question.level || null,
      skill: question.skill || null
    };
    data.pending.push(event);
    data.attempts.push(event);
    saveCache();

    questionIndex = (questionIndex + 1) % currentQuestions().length;
    revealed = false;
    typed = '';
    render();
    message(navigator.onLine ? '答案已儲存，正在同步…' : '答案已保留在裝置，恢復網絡後會同步');
    if (navigator.onLine) {
      try { await pushAttempts(); message('答案已同步'); }
      catch (error) { message('答案已保留在裝置，稍後再同步：' + error.message, true); }
    }
  }

  // 06. Study level and placement quiz
  function assessmentIntro() {
    const result = data.levelProfile?.result;
    const selected = data.levelProfile?.declared || 'unknown';
    const choices = [
      ['unknown', '未確定'], ...LEVELS.map(level => [level, level])
    ];
    let content = section(`
      <p class="kicker">FIND YOUR LEVEL</p>
      <h2>了解自己嘅日文程度</h2>
      <p>自選目前程度，再做 30 題練習診斷。題目涵蓋 N5～N1 嘅詞彙、文法及閱讀。</p>
      <form id="self-level"><label for="declared-level">你目前認為自己係咩程度？</label>
        <select id="declared-level" name="level">${dropdownOptions(choices, selected)}</select>
        <button class="secondary" type="submit">儲存自評程度</button></form>
      <p class="note">診斷屬非官方、初步估計；唔評估聽力或口語，唔代表 JLPT 正式成績。</p>
    `, 'warm');

    if (result) {
      content += section(`<div class="result-band"><div>
          <p class="kicker">YOUR CURRENT ESTIMATE</p>
          <h2>暫定學習程度</h2><p>${html(result.correct)} / ${html(result.total)} 題答對</p>
        </div><div class="level">${html(result.estimated)}</div></div>
        <p class="note">${html(result.basis)}</p>
        <h3>分項能力</h3>
        ${skillBars(result.by_skill)}
        <h3>各級題目表現</h3>
        ${LEVELS.map(level => {
          const score = result.by_level?.[level];
          return score ? scoreBar(level, score.correct, score.total) : '';
        }).join('')}
        <button id="retake" class="secondary">重新做程度診斷</button>`);
    } else {
      content += section(`<h2>開始 30 題診斷</h2>
        <p>每個程度 6 題：詞彙、文法、閱讀各兩題。建議完成全部題目後一次提交。</p>
        <button id="start-diagnostic">開始診斷</button>`);
    }
    return content;
  }

  function scoreBar(label, correct, total, extra = '') {
    const ratio = total ? Math.round(correct / total * 100) : 0;
    return `<div class="stat-tag"><strong>${html(label)}</strong>
      <span class="note">${html(friendlyCount(correct, total))}${extra ? ` · ${html(extra)}` : ''}</span></div>
      <div class="meter"><span style="width:${ratio}%"></span></div>`;
  }

  function skillBars(skills) {
    return Object.entries(SKILLS).map(([key, label]) => {
      const row = skills?.[key];
      return row ? scoreBar(label, row.correct, row.total, `暫定 ${row.estimated}`) : '';
    }).join('');
  }

  async function loadDiagnostic() {
    if (!navigator.onLine && data.diagnosticItems.length !== 30) {
      throw Error('第一次開始程度診斷需要網絡');
    }
    if (navigator.onLine) {
      data.diagnosticItems = await api('diagnostic_items');
      saveCache();
    }
    if (data.diagnosticItems.length !== 30) throw Error('診斷題庫未準備完成');
  }

  function diagnosticQuestions(container) {
    const questions = data.diagnosticItems;
    const index = Math.max(0, Math.min(data.diagnosticStep || 0, questions.length - 1));
    data.diagnosticStep = index;
    const question = questions[index];
    const value = data.diagnosticDraft[question.id];
    const completed = Object.keys(data.diagnosticDraft).length;
    const options = question.options.map((option, idx) => `
      <button type="button" data-choice="${idx}"
        class="quiz-choice ${value === idx ? 'chosen' : ''}">
        <span class="letter">${'ABCD'[idx]}</span>${html(option)}
      </button>`).join('');

    container.innerHTML = section(`
      <div class="section-head"><span class="quiz-progress">第 ${index + 1} / ${questions.length} 題</span>
        <span class="pill">${html(question.level)} · ${html(skillText(question.skill))}</span></div>
      <div class="meter"><span style="width:${Math.round((index + 1) / questions.length * 100)}%"></span></div>
      <p class="note">已完成 ${completed} / ${questions.length} 題 · 答案會保留喺此裝置</p>
      <div class="question">${html(question.prompt)}</div>
      <div id="quiz-options">${options}</div>
      <div class="btn-row">
        <button type="button" class="secondary" id="previous-question" ${index === 0 ? 'disabled' : ''}>上一題</button>
        <button type="button" id="next-question" ${value === undefined ? 'disabled' : ''}>
          ${index === questions.length - 1 ? '提交診斷' : '下一題'}
        </button>
      </div>
    `);

    container.querySelectorAll('[data-choice]').forEach(button => {
      button.onclick = () => {
        data.diagnosticDraft[question.id] = Number(button.dataset.choice);
        saveCache();
        diagnosticQuestions(container);
      };
    });
    $('previous-question').onclick = () => {
      data.diagnosticStep--;
      saveCache();
      diagnosticQuestions(container);
    };
    $('next-question').onclick = async () => {
      if (data.diagnosticDraft[question.id] === undefined) return;
      if (index < questions.length - 1) {
        data.diagnosticStep++;
        saveCache();
        diagnosticQuestions(container);
      } else await submitDiagnostic();
    };
  }

  async function submitDiagnostic() {
    if (!navigator.onLine) return message('提交診斷需要網絡；答案已保存在裝置', true);
    if (data.diagnosticItems.some(question => data.diagnosticDraft[question.id] === undefined)) {
      return message('請先完成所有 30 題', true);
    }
    const answers = data.diagnosticItems.map(question => ({
      id: question.id, choice: data.diagnosticDraft[question.id]
    }));
    await action(async () => {
      await api('diagnostic_submit', { answers });
      data.levelProfile = await api('level_profile');
      data.diagnosticDraft = {};
      data.diagnosticStep = 0;
      data.diagnosticActive = false;
      saveCache();
      render();
    }, '程度診斷完成，已更新推薦難度');
  }

  function renderAssessment(container) {
    if (data.diagnosticItems.length === 30 && data.diagnosticActive) {
      diagnosticQuestions(container);
      return;
    }

    container.innerHTML = assessmentIntro();
    $('self-level').onsubmit = event => {
      event.preventDefault();
      if (!navigator.onLine) return message('儲存自評程度需要連線', true);
      const level = new FormData(event.target).get('level');
      action(async () => {
        await api('level_set', { level });
        data.levelProfile = await api('level_profile');
        saveCache();
        render();
      }, '已儲存自評程度');
    };

    const startButton = $('start-diagnostic');
    const retakeButton = $('retake');
    const beginQuiz = () => action(async () => {
      await loadDiagnostic();
      data.diagnosticDraft = {};
      data.diagnosticStep = 0;
      data.diagnosticActive = true;
      saveCache();
      render();
    }, '診斷已開始');
    if (startButton) startButton.onclick = beginQuiz;
    if (retakeButton) retakeButton.onclick = () => {
      if (confirm('重新診斷？只有新結果提交成功後先會覆蓋原有估計。')) beginQuiz();
    };
  }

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
})();
