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
