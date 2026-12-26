// Markup for the three answer styles. Each returns { panel, actions } and binds nothing.
import { recallDirection } from '../domain/answers.js';
import { canHint, isAnswer, isSentence } from '../domain/questions.js';
import { explanationBlock } from '../ui/components.js';
import { html } from '../ui/dom.js';

const NEXT_BUTTON = '<button type="button" id="next-question" class="wide">下一題　→</button>';

export function choiceStep(practice, question) {
  const answered = practice.chosen !== null;
  const correct = isAnswer(question, practice.chosen);
  const options = practice.opts.map((option, index) => {
    const state = !answered ? '' : isAnswer(question, option) ? 'correct' : option === practice.chosen ? 'wrong' : '';
    return `<button type="button" class="option ${state}" data-option="${index}" ${answered ? 'disabled' : ''}>${html(option)}</button>`;
  }).join('');
  const feedback = answered ? `<div class="feedback ${correct ? '' : 'bad'}" role="status">
      <strong>${correct ? '答啱了' : `正確答案：${html(question.answer)}`}</strong>${explanationBlock(question)}</div>` : '';
  return {
    panel: `<div class="q">${html(question.prompt)}</div>${options}${feedback}`,
    actions: answered ? NEXT_BUTTON : ''
  };
}

export function flashStep(practice, question) {
  return {
    panel: `<div class="flash"><div class="q">${html(question.prompt)}</div>
      ${practice.flipped ? `<h2>${html(question.answer)}</h2>${explanationBlock(question)}` : '<p class="muted">先喺心入面諗答案</p>'}</div>`,
    actions: practice.flipped
      ? `<div class="row"><button type="button" class="secondary" id="flash-forgot">未記熟</button>
          <button type="button" id="flash-remember">記得</button></div>`
      : '<button type="button" id="flip-card" class="wide">翻開答案</button>'
  };
}

const ownAnswer = practice => practice.typed.trim() ? html(practice.typed) : '（未輸入）';

function comparison(practice, question) {
  return `<div class="feedback"><b>你嘅答案</b><div class="comparison">${ownAnswer(practice)}</div></div>
    <div class="feedback"><b>參考答案</b><div class="comparison">${html(question.answer)}</div>${explanationBlock(question)}</div>`;
}

const recallStages = {
  entry(practice, question) {
    const sentence = isSentence(question);
    const hint = canHint(question);
    const direction = recallDirection(question);
    const note = sentence ? '唔一定要同參考答案一模一樣。' : hint ? '先自行回想，唔識先睇提示。' : '';
    return {
      panel: `<p class="muted">${html(direction.instruction)} ${note}</p>
        <label for="recall-input">請填寫：${html(direction.label)}</label>
        <textarea id="recall-input" class="recall" rows="${sentence ? 4 : 2}" maxlength="600" autocomplete="off"
          autocorrect="off" spellcheck="false" placeholder="${html(direction.placeholder)}">${html(practice.typed)}</textarea>
        <button type="button" id="submit-recall" class="wide">${sentence ? '比較參考答案' : '檢查答案'}</button>
        <button type="button" id="skip-recall" class="textbtn">${sentence ? '未諗到，睇參考答案' : hint ? '唔識，睇提示' : '唔識，睇參考答案'}</button>`,
      actions: ''
    };
  },

  hint(practice) {
    return {
      panel: `<div class="feedback bad"><b>${practice.typed.trim() ? '未與題庫答案吻合' : '已跳過自行輸入'}</b>
          <p>你嘅答案：${ownAnswer(practice)}</p>
          <p>試揀一次正確答案。呢次選擇只作提示，不會改寫首次回想成績。</p></div>
        ${practice.opts.map((option, index) =>
          `<button type="button" class="option" data-hint="${index}">${html(option)}</button>`).join('')}
        <button type="button" id="reveal-recall" class="textbtn">直接睇答案</button>`,
      actions: ''
    };
  },

  compare(practice, question) {
    const sentence = isSentence(question);
    const picked = practice.hintPick !== null
      ? `<p class="muted">提示選擇：${html(practice.hintPick)} · ${isAnswer(question, practice.hintPick) ? '選啱' : '未選啱'}</p>` : '';
    return {
      panel: `${picked}${comparison(practice, question)}<p class="muted">${sentence
        ? '比較意思、助詞、文法及語氣。參考句唔係唯一正確講法。'
        : '未完全匹配可能係同義詞或其他合理寫法；請按最初輸入自評，而唔係睇提示之後嘅答案。'}</p>`,
      actions: `<div class="row"><button type="button" class="secondary" id="recall-wrong">需要重溫</button>
        <button type="button" id="recall-right" ${practice.typed.trim() ? '' : 'disabled'}>${sentence ? '意思及語法正確' : '原答案亦正確'}</button></div>${sentence ? `<button type="button" id="recall-pending" class="secondary wide" ${practice.typed.trim() ? '' : 'disabled'}>唔確定，交畀 AI 分析</button><p class="muted">先儲存原句，稍後批改；未評估唔計入正確率或錯題。</p>` : ''}`
    };
  },

  done(practice, question) {
    const result = practice.chosen === '__recall_pending' ? '已加入待評估，稍後同步及批改' : practice.chosen === '__recall_ok' ? '已記錄：正確（或自評正確）' : '已記錄：需要重溫';
    return { panel: `<p class="muted">${result}</p>${comparison(practice, question)}`, actions: NEXT_BUTTON };
  }
};

export const inputStep = (practice, question) => recallStages[practice.stage](practice, question);
