// How a question is asked, checked and read aloud. Pure.
import { categoryOf, choicesFor, hasKana, isSentence } from './questions.js';

// Sentence categories are written; vocabulary follows the learner's word mode;
// anything else with options is multiple choice (as in v6).
export function answerStyle(practice, question) {
  if (practice.mode === 'flash') return 'flash';
  if (isSentence(question)) return 'input';
  const multiple = choicesFor(question).length > 1;
  if (categoryOf(question) === 'v') return practice.wordMode === 'choice' && multiple ? 'choice' : 'input';
  return multiple ? 'choice' : 'input';
}

export function recallPrompt(question) {
  return String(question.prompt || '')
    .replace(/(?:\r?\n|\\n)\s*選擇(?:對應的日文詞彙|最貼切的中文意思|正確讀音)[。.]?\s*$/, '');
}

export function recallDirection(question) {
  const category = categoryOf(question);
  const prompt = String(question.prompt || '');
  if (category === 'e') {
    return { label: '自然日文句子', instruction: '請將題目改寫成自然、意思相同嘅日文句子。', placeholder: '輸入改寫後嘅完整日文句子' };
  }
  if (category === 'l') {
    return { label: '日文情境回答', instruction: '請根據情境，用日文寫出合適嘅完整回答。', placeholder: '輸入符合情境嘅日文句子' };
  }
  if (category === 'v') {
    if (/_r$/.test(question.id) || /讀音|読み方|読みを|讀法|振り仮名|ふりがな/.test(prompt)) {
      return { label: '日文讀音（假名）', instruction: '請輸入呢個詞語嘅日文讀音，用假名作答。', placeholder: '輸入假名（ひらがな／カタカナ）' };
    }
    if (/_j$/.test(question.id) || /對應的日文詞彙|日文詞語|日本語で何/.test(prompt)
      || (hasKana(question.answer) && !hasKana(prompt))) {
      return { label: '日文詞語', instruction: '請按中文意思，輸入對應嘅日文詞語。', placeholder: '輸入日文詞語（漢字／假名）' };
    }
    return { label: '中文意思', instruction: '請用中文寫出呢個日文詞語嘅意思。', placeholder: '輸入中文意思（寫出一個主要意思即可）' };
  }
  return { label: '答案', instruction: '請先自行作答，再對照參考答案。', placeholder: '輸入你嘅答案' };
}

export function normalizeAnswer(text) {
  return String(text ?? '').normalize('NFKC').trim().toLowerCase().replace(/[\s、，。．！？!?・]/g, '');
}

// Vocabulary answers are checked automatically; a Chinese meaning may match any listed sense.
export function recallMatch(question, typed) {
  const answer = normalizeAnswer(typed);
  if (!answer) return false;
  const candidates = [question.answer];
  if (categoryOf(question) === 'v' && !/_[rj]$/.test(question.id) && !hasKana(question.answer)) {
    const clean = String(question.answer).replace(/[（(][^）)]*[）)]/g, '');
    candidates.push(clean, ...clean.split(/[、，,；;／/]/));
  }
  return candidates.some(candidate => normalizeAnswer(candidate) === answer);
}

// Japanese text to read aloud, or null when listening now would give the answer away.
export function speechText(practice, question) {
  const answered = practice.chosen !== null || practice.flipped || ['compare', 'done'].includes(practice.stage);
  const category = categoryOf(question);
  const line = recallPrompt(question).split('\n')[0];
  const promptText = (category === 'v' ? line.split('（')[0] : line.replace(/（\s*）/g, '…')).trim();
  const answer = String(question.answer || '').trim();
  if (answered) {
    if (isSentence(question) || /_j$/.test(question.id)) return answer;
    if (/（\s*）/.test(line)) return line.replace(/（\s*）/, answer);
    return hasKana(line) || !hasKana(answer) ? promptText : answer;
  }
  return hasKana(line) && !/_r$/.test(question.id) ? promptText : null;
}
