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
