// Static configuration and lookup tables.
export const API_ORIGIN = 'https://xvmkzmoicbscwvawrkpw.supabase.co';
// Publishable key only. Never put a secret or service_role key in frontend code.
export const PUBLIC_KEY = 'sb_publishable_2Bvr9cfgKrSHZ11YLyrNAA_WYAESI0c';
export const AUTH_KEY = 'reading-cat-pwa-auth-v2';

export const LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'];
export const SKILLS = { vocabulary: '詞彙', grammar: '文法', reading: '閱讀' };
// Practice categories: v6 categories (v/g/e/l) plus v7 skills; questions without either are 'x'.
export const CATEGORIES = { v: '詞彙', g: '文法', r: '閱讀', l: '情境會話', e: '個人錯題', x: '未分類' };
export const SKILL_CATEGORY = { vocabulary: 'v', grammar: 'g', reading: 'r' };
export const COUNT_CHOICES = [
  ['5', '5 題 · 快速'], ['10', '10 題 · 每日'], ['20', '20 題 · 深度'],
  ['50', '50 題 · 長練習'], ['unlimited', '無限練習'], ['custom', '自訂題數']
];
// Questions shown per page in the library.
export const PAGE_SIZES = [['10', '10 題'], ['20', '20 題'], ['50', '50 題'], ['100', '100 題'], ['all', '全部']];
// How long cached questions are used before a background sync downloads them again.
export const QUESTIONS_MAX_AGE = 60 * 60 * 1000;
export const REQUEST_TIMEOUT = 30 * 1000;
// Days until the next review after 1, 2, 3, 4, 5+ correct answers in a row (same as v6).
export const REVIEW_INTERVALS = [1, 3, 7, 14, 30];
