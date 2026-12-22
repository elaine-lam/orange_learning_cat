// Japanese text-to-speech, where the device supports it.
import { message } from './dom.js';

export function speak(text) {
  if (!('speechSynthesis' in window)) return message('此瀏覽器不支援語音朗讀。', true);
  if (!text) return message('答題後可以聽讀音。');
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'ja-JP';
  const voice = speechSynthesis.getVoices().find(item => item.lang.startsWith('ja'));
  if (voice) utterance.voice = voice;
  utterance.rate = 0.9;
  speechSynthesis.cancel();
  speechSynthesis.speak(utterance);
}
