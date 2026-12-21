  // 01. Constants and local state
  const API_ORIGIN = 'https://xvmkzmoicbscwvawrkpw.supabase.co';
  const PUBLIC_KEY = 'sb_publishable_2Bvr9cfgKrSHZ11YLyrNAA_WYAESI0c';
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
