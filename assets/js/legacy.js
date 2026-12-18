/**
 * 讀書貓 · v6 私人版練習邏輯
 * 原有 599 題、答題流程、IndexedDB 儲存及 Supabase 同步維持不變。
 * 多用戶版喺 assets/js/app.js，請勿將此檔的私人同步 API 改成公共讀取。
 */
'use strict';

const cats = { v: '詞彙', g: '文法・敬語', e: '個人錯題', l: '情境會話' };
const bank = [];
let dailyGoal = 10, bankReady = false;
const key = 'nihongo-commute-v5-fallback';
let storeOK = true;
let data = { records: {}, days: {}, events: [], cloudRows: null, cursor: 0, revision: '' };
try {
    const x = localStorage.getItem(key);
    if (x) {
        let y = JSON.parse(x);
        if (Array.isArray(y.events))
            data = { ...data, ...y };
    }
}
catch (e) {
    storeOK = false;
}
let db = null, dirty = new Map(), saveQueue = Promise.resolve();
function mark(e) { dirty.set(e.id, e); }
function openStore() { return new Promise((resolve, reject) => { const r = indexedDB.open('nihongo-v5', 1); r.onupgradeneeded = () => { r.result.createObjectStore('events', { keyPath: 'id' }); r.result.createObjectStore('meta'); }; r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); r.onblocked = () => reject(Error('database blocked')); }); }
function readStore() { return new Promise((resolve, reject) => { const t = db.transaction(['events', 'meta'], 'readonly'), a = t.objectStore('events').getAll(), m = t.objectStore('meta').get('state'); t.oncomplete = () => resolve({ events: a.result, meta: m.result }); t.onerror = () => reject(t.error); t.onabort = () => reject(t.error); }); }
function save() { const list = [...dirty.values()].map(e => ({ ...e })); dirty.clear(); const meta = { cursor: data.cursor || 0, revision: data.revision || '', cloudRows: data.cloudRows }; saveQueue = saveQueue.then(() => { if (!db) {
    localStorage.setItem(key, JSON.stringify(data));
    return;
} return new Promise((resolve, reject) => { const t = db.transaction(['events', 'meta'], 'readwrite'); list.forEach(e => t.objectStore('events').put(e)); t.objectStore('meta').put(meta, 'state'); t.oncomplete = resolve; t.onerror = () => reject(t.error); t.onabort = () => reject(t.error); }); }).catch(() => { storeOK = false; try {
    localStorage.setItem(key, JSON.stringify(data));
}
catch (e) { } ; if (db) {
    db.close();
    db = null;
} }); return saveQueue; }
async function initStore() { try {
    db = await openStore();
    const x = await readStore();
    if (x.meta) {
        const fallback = localStorage.getItem(key);
        data = { ...data, ...x.meta, events: x.events };
        if (fallback) {
            const old = JSON.parse(fallback);
            mergeEvents((old.events || []).filter(e => !data.events.some(a => a.id === e.id)));
        }
    }
    else {
        data.cursor = 0;
        data.revision = '';
        data.events = data.events.filter(validEvent).map(e => ({ ...e, cloud: false }));
        data.events.forEach(mark);
    }
    await save();
    if (db)
        localStorage.removeItem(key);
}
catch (e) {
    storeOK = false;
    db = null;
    data.cursor = 0;
    data.revision = '';
    data.events = data.events.filter(validEvent).map(e => ({ ...e, cloud: false }));
} }
;
const dateKey = () => { let d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const today = () => data.days[dateKey()] || { n: 0, c: 0 };
const due = () => bank.filter(q => { let r = data.records[q.id]; return r ? r.due <= dateKey() : q.log && (!q.due || q.due <= dateKey()); });
const errors = () => bank.filter(q => { let r = data.records[q.id]; return r && r.wrong > 0 && r.last === false; });
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) {
    let j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
} return a; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = id => document.getElementById(id);
let tab = 'home', session = null, filter = 'all', search = '', countChoice = '10', modeChoice = 'daily', wordMode = 'type';
try {
    if (localStorage.getItem('nihongo-word-mode') === 'choice')
        wordMode = 'choice';
}
catch (e) { }
;
const SESSION_KEY = 'nihongo-session-v3';
try {
    const r = JSON.parse(localStorage.getItem(SESSION_KEY));
    if (r && Array.isArray(r.qs) && r.qs.length && Number.isInteger(r.i) && r.i >= 0 && r.i < r.qs.length && r.qs.every(q => q && q.id && Array.isArray(q.opts)))
        session = r;
}
catch (e) { }
function saveSession() { try {
    if (session && !session.finished)
        localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else
        localStorage.removeItem(SESSION_KEY);
}
catch (e) {
    storeOK = false;
} }
function show(t) { saveSession(); tab = t; document.querySelectorAll('.nav button').forEach(b => b.classList.toggle('active', b.dataset.tab === t)); if (t === 'home')
    home(); if (t === 'bank')
    library(); if (t === 'review')
    review(); if (t === 'stats')
    stats(); if (t === 'quiz')
    quiz(); window.scrollTo(0, 0); }
function home() { let d = today(); $('view').innerHTML = `<div class="hero"><div class="eyebrow">DAILY PRACTICE · 自由練習</div><h1>今日も、<br>少しずつ。</h1><p class="muted">今日有幾多時間，就做幾多題。</p><button class="btn wide" onclick="start('daily',${dailyGoal})">開始 ${dailyGoal} 題　→</button>${session && !session.finished ? `<button class="btn wide" onclick="show('quiz')">繼續未完成練習 · 已做 ${session.done} 題</button>` : ''}</div><div class="stats"><div class="stat"><b>${d.n}</b><small>今日作答 · 目標 ${dailyGoal}</small></div><div class="stat"><b>${due().length}</b><small>到期重溫</small></div><div class="stat"><b>${d.n ? Math.round(d.c / d.n * 100) + '%' : '—'}</b><small>今日正確率</small></div></div><div class="panel"><h2>設定練習</h2><label for="mode">練習範圍</label><select class="field" id="mode" onchange="modeChoice=this.value">${Object.entries({ daily: '混合練習（智能排序）', ...cats, flash: '詞彙字卡', due: '到期重溫', errors: '答錯重做' }).map(([k, v]) => `<option value="${k}" ${modeChoice === k ? 'selected' : ''}>${v}</option>`).join('')}</select><label for="wordMode">詞彙答題方式</label><select class="field" id="wordMode" onchange="setWordMode(this.value)"><option value="type" ${wordMode === 'type' ? 'selected' : ''}>先自行輸入，唔識先出選項</option><option value="choice" ${wordMode === 'choice' ? 'selected' : ''}>直接選擇題</option></select><label for="count">題數</label><select class="field" id="count" onchange="countChoice=this.value;document.getElementById('custom').hidden=this.value!=='custom'">${[['5', '5 題 · 快速'], ['10', '10 題 · 每日'], ['20', '20 題 · 深度'], ['50', '50 題 · 長練習'], ['unlimited', '無限練習'], ['custom', '自訂題數']].map(([k, v]) => `<option value="${k}" ${countChoice === k ? 'selected' : ''}>${v}</option>`).join('')}</select><div id="custom" ${countChoice === 'custom' ? '' : 'hidden'}><label for="customCount">自訂 1–1000 題（單輪最多可用題庫數）</label><input class="field" type="number" id="customCount" min="1" max="1000" value="30"></div><button class="btn wide" onclick="startSelected()">開始練習</button></div><h2>題庫概覽</h2><div class="grid">${Object.entries(cats).map(([k, v]) => `<button class="tile" onclick="modeChoice='${k}';home()"><div class="num">${bank.filter(q => q.cat === k).length} 題</div><strong>${v}</strong><small>選擇專項範圍</small></button>`).join('')}</div>${syncPanel()}<p class="notice" id="bankCount">${bankReady ? `目前題庫 ${bank.length} 題 · ${bank.filter(q => q.log).length} 題源自個人學習紀錄。新題含詞彙不同測試方向。` : '題庫載入中；首次使用需要 Supabase 連線。'}</p>${storeOK ? '' : '<p class="notice">本瀏覽環境未能儲存紀錄；離開前請匯出備份。</p>'}`; }
function setWordMode(v) { wordMode = v === 'choice' ? 'choice' : 'type'; try {
    localStorage.setItem('nihongo-word-mode', wordMode);
}
catch (e) { } }
function startSelected() { let n = countChoice === 'unlimited' ? 0 : countChoice === 'custom' ? Number($('customCount').value) : Number(countChoice); if (countChoice === 'custom' && (!Number.isInteger(n) || n < 1 || n > 1000)) {
    alert('請輸入 1–1000 的整數');
    return;
} start(modeChoice, n); }
function eligible(mode) { return mode === 'daily' ? bank : mode === 'due' ? due() : mode === 'errors' ? errors() : mode === 'flash' ? bank.filter(q => q.cat === 'v' && (!q.group || q.id.endsWith('_m'))) : bank.filter(q => q.cat === mode); }
function ordered(mode, exclude = []) {
    let blocked = new Set(exclude), pool = eligible(mode).filter(q => !blocked.has(q.id));
    let wrong = shuffle(pool.filter(q => data.records[q.id]?.last === false)), wrongSet = new Set(wrong.map(q => q.id));
    let dueSet = new Set(due().map(q => q.id));
    let review = shuffle(pool.filter(q => !wrongSet.has(q.id) && dueSet.has(q.id)));
    let used = new Set([...wrong, ...review].map(q => q.id));
    let fresh = shuffle(pool.filter(q => !used.has(q.id) && !data.records[q.id]));
    let old = shuffle(pool.filter(q => !used.has(q.id) && data.records[q.id])).sort((a, b) => (data.records[a.id].lastAt || '').localeCompare(data.records[b.id].lastAt || ''));
    // Mix categories in new-question stream, avoid consecutive variants of a single word where possible.
    if (mode === 'daily') {
        let buckets = ['v', 'g', 'l', 'e'].map(c => fresh.filter(q => q.cat === c));
        fresh = [];
        while (buckets.some(a => a.length)) {
            for (let i of [1, 0, 2, 0, 3])
                if (buckets[i].length)
                    fresh.push(buckets[i].shift());
        }
    }
    let all = [], priority = [...wrong, ...review];
    while (priority.length || fresh.length) {
        if (priority.length)
            all.push(priority.shift());
        for (let i = 0; i < 2 && fresh.length; i++)
            all.push(fresh.shift());
    }
    return [...all, ...old];
}
function start(mode, n, continuing = false) { if (!bankReady) {
    alert('題庫未載入，請先完成 Supabase 同步。');
    return;
} if (session && !session.finished && !continuing && !confirm('開始新一輪？未完成題目將被取代，已答紀錄會保留。'))
    return; let pool = ordered(mode); if (!pool.length) {
    $('view').innerHTML = '<div class="panel"><h2>暫時沒有需要重溫的題目</h2><button class="btn" onclick="show(\'home\')">返回首頁</button></div>';
    return;
} session = { mode, limit: n, unlimited: n === 0, qs: n === 0 ? pool : pool.slice(0, n), i: 0, done: 0, correct: 0, chosen: null, flipped: false, opts: null, finished: false, cycle: 1, wordMode, typed: '', inputStage: 'entry', hintPick: null, graded: false }; saveSession(); show('quiz'); }
function advancePool() { let s = session; if (!s.unlimited)
    return false; let pool = ordered(s.mode, s.qs.map(q => q.id)); if (!pool.length) {
    pool = ordered(s.mode);
    if (!pool.length)
        return false;
    s.cycle++;
    let last = s.qs[s.qs.length - 1];
    if (pool.length > 1 && pool[0].id === last.id)
        pool.push(pool.shift());
} s.qs = pool; s.i = 0; return true; }
function stopSession() { if (!confirm('結束今次練習？已答紀錄會保留。'))
    return; finish(); }
function record(q, correct) { const s = session, recall = ['__recall_ok', '__recall_wrong'].includes(s.chosen), mode = recall ? (q.cat === 'e' || q.cat === 'l' ? 'sentence' : 'recall') : (s.mode === 'flash' || q.opts.length < 2 ? 'flash' : 'choice'); const event = { id: uid(), qid: q.id, at: new Date().toISOString(), day: dateKey(), ok: correct, mode, assessment: recall ? (s.automatic ? 'automatic' : 'self') : mode === 'flash' ? 'self' : 'automatic', cloud: false }; if (recall) {
    event.typed = (s.typed || '').slice(0, 600);
    event.hintUsed = !!s.hintUsed;
    if (s.hintPick != null)
        event.hintChoice = String(s.hintPick).slice(0, 1000);
} data.events.push(event); mark(event); rebuild(); session.done++; session.correct += correct ? 1 : 0; save(); saveSession(); if (connected())
    queueSync(); }
function quiz() { let s = session; if (!s) {
    show('home');
    return;
} if (s.i >= s.qs.length && !advancePool()) {
    finish();
    return;
} let q = s.qs[s.i]; if (useInput(s, q)) {
    inputQuiz(s, q);
    return;
} if ((s.mode === 'flash' || q.opts.length < 2) && ['__remembered', '__forgot'].includes(s.chosen)) {
    next();
    return;
} if (!s.opts)
    s.opts = shuffle(q.opts); saveSession(); let flash = s.mode === 'flash' || q.opts.length < 2; $('view').innerHTML = `<div class="line"><button class="textbtn" onclick="show('home')">‹ 暫停並返回</button><span class="muted">${s.unlimited ? `已做 ${s.done} · 第 ${s.cycle} 輪` : `${s.i + 1} / ${s.qs.length}`}</span></div><div class="progress"><div style="width:${s.unlimited ? 100 : s.i / s.qs.length * 100}%"></div></div><div class="panel"><div><span class="tag">${cats[q.cat]}</span>${q.log ? '<span class="tag">個人紀錄</span>' : ''}</div>${flash ? `<div class="flash"><div class="q">${esc(q.q)}</div>${s.flipped ? `<h2>${esc(q.a)}</h2><p>${esc(q.exp)}</p>` : '<p class="muted">先喺心入面諗答案</p>'}</div>` : `<div class="q">${esc(q.q)}</div>${s.opts.map((o, i) => `<button class="option ${s.chosen !== null ? (o === q.a ? 'correct' : o === s.chosen ? 'wrong' : '') : ''}" ${s.chosen !== null ? 'disabled' : ''} onclick="choose(${i})">${esc(o)}</button>`).join('')}`}${!flash && s.chosen !== null ? `<div class="feedback ${s.chosen !== q.a ? 'bad' : ''}" role="status"><strong>${s.chosen === q.a ? '答啱了' : '正確答案：' + esc(q.a)}</strong><br>${esc(q.exp)}</div>` : ''}</div>${flash ? (s.flipped ? '<div class="row"><button class="btn secondary" onclick="grade(false)">未記熟</button><button class="btn" onclick="grade(true)">記得</button></div>' : '<button class="btn wide" onclick="flip()">翻開答案</button>') : (s.chosen !== null ? '<button class="btn wide" onclick="next()">下一題　→</button>' : '')}<button class="textbtn" onclick="speak()">♪ 播放日語（裝置支援時）</button><button class="textbtn" style="float:right" onclick="stopSession()">結束練習</button>`; }
// Active recall: original input survives pause and answer comparison; no new cloud columns.
function useInput(s, q) { return s.chosen === null || s.inputStage && s.inputStage !== 'entry' ? s.mode !== 'flash' && (q.cat === 'e' || q.cat === 'l' || q.cat === 'v' && (s.wordMode || wordMode) === 'type') : false; }
function normalizeAnswer(t) { return String(t ?? '').normalize('NFKC').trim().toLowerCase().replace(/[\s、，。．！？!?・]/g, ''); }
function recallMatch(q, t) { const a = normalizeAnswer(t); if (!a)
    return false; const candidates = [q.a]; if (q.cat === 'v' && !/_r$/.test(q.id) && !/_j$/.test(q.id)) {
    const answer = String(q.a);
    if (!/[\u3040-\u30ff]/.test(answer)) {
        const clean = answer.replace(/[（(][^）)]*[）)]/g, '');
        candidates.push(clean, ...clean.split(/[、，,；;／/]/));
    }
} return candidates.some(c => normalizeAnswer(c) === a); }
function recallDirection(q) {
    const prompt = String(q.q || '');
    if (q.cat === 'e')
        return { label: '自然日文句子', instruction: '請將題目改寫成自然、意思相同嘅日文句子。', placeholder: '輸入改寫後嘅完整日文句子' };
    if (q.cat === 'l')
        return { label: '日文情境回答', instruction: '請根據情境，用日文寫出合適嘅完整回答。', placeholder: '輸入符合情境嘅日文句子' };
    if (/_r$/.test(q.id) || /讀音|読み方|読みを|讀法|振り仮名|ふりがな/.test(prompt))
        return { label: '日文讀音（假名）', instruction: '請輸入呢個詞語嘅日文讀音，用假名作答。', placeholder: '輸入假名（ひらがな／カタカナ）' };
    if (/_j$/.test(q.id) || /對應的日文詞彙|日文詞語|日本語で何/.test(prompt))
        return { label: '日文詞語', instruction: '請按中文意思，輸入對應嘅日文詞語。', placeholder: '輸入日文詞語（漢字／假名）' };
    return { label: '中文意思', instruction: '請用中文寫出呢個日文詞語嘅意思。', placeholder: '輸入中文意思（寫出一個主要意思即可）' };
}
function recallPrompt(q) { return String(q.q || '').replace(/(?:\r?\n|\\n)\s*選擇(?:對應的日文詞彙|最貼切的中文意思|正確讀音)[。.]?\s*$/, ''); }
function inputQuiz(s, q) {
    const isSentence = q.cat === 'e' || q.cat === 'l';
    const direction = recallDirection(q);
    const stage = s.inputStage || 'entry';
    const own = s.typed || '';
    const opts = s.opts || (s.opts = shuffle(q.opts));
    const compare = `<div class="feedback"><b>你嘅答案</b><div class="comparison">${own ? esc(own) : '（未輸入）'}</div></div><div class="feedback"><b>參考答案</b><div class="comparison">${esc(q.a)}</div><p>${esc(q.exp)}</p></div>`;
    let content = '';
    if (stage === 'entry')
        content = `<p class="muted">${esc(direction.instruction)} ${isSentence ? '唔一定要同參考答案一模一樣。' : '先自行回想，唔識先睇提示。'}</p><label for="recallInput"><strong>請填寫：${esc(direction.label)}</strong></label><textarea id="recallInput" class="field recall" rows="${isSentence ? 4 : 2}" maxlength="600" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="${esc(direction.placeholder)}" oninput="setTyped(this.value)">${esc(own)}</textarea><button class="btn wide" onclick="submitRecall()">${isSentence ? '比較參考答案' : '檢查答案'}</button><button class="textbtn" onclick="skipRecall()">${isSentence ? '未諗到，睇參考答案' : '唔識，睇提示'}</button>`;
    if (stage === 'hint')
        content = `<div class="feedback bad"><b>${own ? '未與題庫答案吻合' : '已跳過自行輸入'}</b><p>你嘅答案：${own ? esc(own) : '（未輸入）'}</p><p>試揀一次正確答案。呢次選擇只作提示，不會改寫首次回想成績。</p></div>${opts.map((o, i) => `<button class="option" onclick="pickHint(${i})">${esc(o)}</button>`).join('')}<button class="textbtn" onclick="revealRecall()">直接睇答案</button>`;
    if (stage === 'compare')
        content = `${s.hintPick !== null && s.hintPick !== undefined ? `<p class="muted">提示選擇：${esc(s.hintPick)} · ${s.hintPick === q.a ? '選啱' : '未選啱'}</p>` : ''}${compare}<p class="muted">${isSentence ? '比較意思、助詞、文法及語氣。參考句唔係唯一正確講法。' : '未完全匹配可能係同義詞或其他合理寫法；請按最初輸入自評，而唔係睇提示之後嘅答案。'}</p><div class="row"><button class="btn secondary" onclick="gradeRecall(false)">需要重溫</button><button class="btn" ${own.trim() ? '' : 'disabled style="opacity:.45"'} onclick="gradeRecall(true)">${isSentence ? '意思及語法正確' : '原答案亦正確'}</button></div>`;
    if (stage === 'done')
        content = `<p class="muted">${s.chosen === '__recall_ok' ? '已記錄：正確（或自評正確）' : '已記錄：需要重溫'}</p>${compare}<button class="btn wide" onclick="next()">下一題 →</button>`;
    $('view').innerHTML = `<div class="line"><button class="textbtn" onclick="show('home')">‹ 暫停並返回</button><span class="muted">${s.unlimited ? `已做 ${s.done} · 第 ${s.cycle} 輪` : `${s.i + 1} / ${s.qs.length}`}</span></div><div class="progress"><div style="width:${s.unlimited ? 100 : s.i / s.qs.length * 100}%"></div></div><div class="panel"><span class="tag">${cats[q.cat]}</span><span class="tag">${isSentence ? '主動造句・自評' : '主動回想'}</span><span class="tag">${esc(direction.label)}</span><div class="q">${esc(recallPrompt(q))}</div>${content}</div>${stage === 'compare' || stage === 'done' ? '<button class="textbtn" onclick="speak()">♪ 播放日語</button>' : ''}<button class="textbtn" style="float:right" onclick="stopSession()">結束練習</button>`;
    saveSession();
}
function setTyped(v) { session.typed = String(v).slice(0, 600); saveSession(); }
function submitRecall() { const s = session, q = s.qs[s.i]; if ((s.inputStage || 'entry') !== 'entry')
    return; if (!(s.typed || '').trim()) {
    alert('請先輸入答案，或者選擇睇提示。');
    return;
} if (q.cat === 'v' && recallMatch(q, s.typed)) {
    gradeRecall(true, true);
    return;
} s.inputStage = q.cat === 'v' && q.opts.length > 1 ? 'hint' : 'compare'; s.hintUsed = s.inputStage === 'hint'; quiz(); }
function skipRecall() { const s = session, q = s.qs[s.i]; if ((s.inputStage || 'entry') !== 'entry')
    return; s.inputStage = q.cat === 'v' && q.opts.length > 1 ? 'hint' : 'compare'; s.hintUsed = s.inputStage === 'hint'; quiz(); }
function pickHint(i) { const s = session; if (s.inputStage !== 'hint')
    return; s.hintPick = s.opts[i]; s.inputStage = 'compare'; quiz(); }
function revealRecall() { if (session.inputStage !== 'hint')
    return; session.inputStage = 'compare'; quiz(); }
function gradeRecall(ok, automatic = false) { const s = session; if (s.graded || (!automatic && s.inputStage !== 'compare') || (ok && !(s.typed || '').trim()))
    return; s.graded = true; s.automatic = automatic; s.inputStage = 'done'; s.chosen = ok ? '__recall_ok' : '__recall_wrong'; record(s.qs[s.i], ok); quiz(); }
function choose(i) { if (session.chosen !== null)
    return; let q = session.qs[session.i]; session.chosen = session.opts[i]; record(q, session.chosen === q.a); quiz(); }
function flip() { session.flipped = true; saveSession(); quiz(); }
function grade(v) { if (!session.flipped)
    return; session.flipped = false; session.chosen = v ? '__remembered' : '__forgot'; record(session.qs[session.i], v); next(); }
function next() { session.i++; session.chosen = null; session.flipped = false; session.opts = null; session.typed = ''; session.inputStage = 'entry'; session.hintPick = null; session.hintUsed = false; session.automatic = false; session.graded = false; quiz(); window.scrollTo(0, 0); }
function speak() { if (!('speechSynthesis' in window)) {
    alert('此瀏覽器不支援語音朗讀。');
    return;
} let q = session.qs[session.i]; if (q.spoken && (/_[jr]$/.test(q.id)) && session.chosen === null && !session.flipped) {
    alert('答題後可以聽讀音。');
    return;
} let phrase = (q.cat === 'e' || q.cat === 'l') && ['compare', 'done'].includes(session.inputStage) ? q.a : q.spoken || (q.cat === 'v' ? q.q.split('（')[0] : (session.chosen !== null || session.flipped ? q.a : q.q.split('\n')[0].replace(/（　）/g, '…'))); let u = new SpeechSynthesisUtterance(phrase); u.lang = 'ja-JP'; let v = speechSynthesis.getVoices().find(v => v.lang.startsWith('ja')); if (v)
    u.voice = v; u.rate = .9; speechSynthesis.cancel(); speechSynthesis.speak(u); }
function finish() { let s = session; if (!s) {
    show('home');
    return;
} s.finished = true; saveSession(); sync(false); $('view').innerHTML = `<div class="panel"><div class="eyebrow">SESSION COMPLETE</div><h1>お疲れさま。</h1><div class="big">${s.correct}/${s.done}</div><p class="muted">今次答啱／自評記得嘅題數</p><div class="progress"><div style="width:${s.done ? s.correct / s.done * 100 : 0}%"></div></div><p>答錯嘅內容會留喺錯題及到期重溫；答啱嘅題目會逐步延長重溫間隔。</p><button class="btn wide" onclick="start(session.mode,${dailyGoal},true)">繼續練習 ${dailyGoal} 題 →</button><button class="btn secondary wide" style="margin-top:10px" onclick="start(session.mode,0,true)">繼續無限練習</button><button class="btn secondary wide" style="margin-top:10px" onclick="show('review')">重溫錯題</button><button class="btn secondary wide" style="margin-top:10px" onclick="show('home')">返回首頁</button></div>`; }
function library() { let list = bank.filter(q => (filter === 'all' || q.cat === filter) && (!search || (q.q + q.a + q.exp).toLowerCase().includes(search.toLowerCase()))); $('view').innerHTML = `<h1>我的題庫</h1><p class="muted">查看答案、例句及個人紀錄。共 ${bank.length} 題。</p><input class="field" id="search" placeholder="搜尋日文或中文" value="${esc(search)}" oninput="search=this.value;renderList()"><select class="field" id="filter" onchange="filter=this.value;renderList()"><option value="all">全部分類</option>${Object.entries(cats).map(([k, v]) => `<option value="${k}" ${k === filter ? 'selected' : ''}>${v}</option>`).join('')}</select><div class="panel" id="list"></div>`; renderList(); }
function renderList() { let list = bank.filter(q => (filter === 'all' || q.cat === filter) && (!search || (q.q + q.a + q.exp).toLowerCase().includes(search.toLowerCase()))); $('list').innerHTML = list.length ? list.map(entry).join('') : '<p class="muted">找不到符合內容。</p>'; }
function entry(q) { let r = data.records[q.id]; return `<details class="entry"><summary><span class="tag">${cats[q.cat]}</span>${q.log ? '<span class="tag">個人</span>' : ''}<strong>${esc(q.q)}</strong><small class="muted">${r ? '重溫 ' + r.due : '未練習'}</small></summary><p><b>${esc(q.a)}</b></p><p>${esc(q.exp)}</p></details>`; }
function review() { $('view').innerHTML = `<h1>錯題 & 重溫</h1><p class="muted">按答題結果安排複習，優先處理未掌握內容。</p><div class="panel"><h2>待重做錯題 · ${errors().length}</h2><button class="btn wide" ${errors().length ? '' : 'disabled style="opacity:.45"'} onclick="start('errors',${dailyGoal})">開始錯題練習</button>${errors().map(entry).join('')}</div><div class="panel"><h2>到期重溫 · ${due().length}</h2><button class="btn wide" ${due().length ? '' : 'disabled style="opacity:.45"'} onclick="start('due',${dailyGoal})">開始重溫</button>${due().map(entry).join('')}</div>`; }
function stats() { let all = Object.values(data.records), total = all.reduce((n, r) => n + r.n, 0), correct = all.reduce((n, r) => n + r.c, 0); let days = Object.entries(data.days).sort((a, b) => b[0].localeCompare(a[0])); $('view').innerHTML = `<h1>學習進度</h1><div class="stats"><div class="stat"><b>${total}</b><small>總作答次數</small></div><div class="stat"><b>${total ? Math.round(correct / total * 100) + '%' : '—'}</b><small>累計正確率</small></div><div class="stat"><b>${bank.filter(q => data.records[q.id]).length}/${bank.length}</b><small>已練習題目</small></div></div><div class="panel"><h2>分類掌握情況</h2>${Object.entries(cats).map(([k, v]) => { let items = bank.filter(q => q.cat === k), n = items.filter(q => data.records[q.id]?.last === true).length; return `<div class="line"><span>${v}</span><span>${n}/${items.length}</span></div><div class="progress"><div style="width:${items.length ? n / items.length * 100 : 0}%"></div></div>`; }).join('')}<p class="muted">掌握情況以每題最近一次作答為準（包含選擇題、自行輸入及自評），並非能力評級。</p></div><div class="panel"><h2>每日紀錄</h2>${days.length ? days.slice(0, 14).map(([day, r]) => `<div class="entry line"><span>${day}</span><span>${r.n} 題 · ${Math.round(r.c / r.n * 100)}%</span></div>`).join('') : '<p class="muted">完成第一題後會顯示紀錄。</p>'}</div>${syncPanel()}<div class="panel"><h2>備份與還原</h2><p class="muted">雲端版會自動同步答題紀錄；亦可匯出 JSON 作備份。</p><div class="row"><button class="btn secondary" onclick="exportData()">匯出紀錄</button><button class="btn secondary" onclick="$('import').click()">匯入紀錄</button></div><input id="import" class="hidden" type="file" accept="application/json,.json" onchange="importData(this)"><p class="notice">${storeOK ? '本機儲存已啟用。' : '本機儲存不可用，請保留備份。'}</p></div>`; }
function exportData() { let url = URL.createObjectURL(new Blob([JSON.stringify({ version: 5, events: data.events.map(({ cloud, ...e }) => e) }, null, 2)], { type: 'application/json' })); let a = document.createElement('a'); a.href = url; a.download = 'nihongo-progress-' + dateKey() + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
async function importData(input) { try {
    let v = JSON.parse(await input.files[0].text());
    if (!Array.isArray(v.events) || !v.events.every(validEvent))
        throw Error();
    if (!confirm('合併匯入的答題紀錄？重複紀錄會自動略過。'))
        return;
    mergeEvents(v.events.map(e => ({ ...e, cloud: false })));
    rebuild();
    save();
    stats();
    sync(false);
}
catch (e) {
    alert('無法匯入：請使用 v2 的 JSON 備份。v1 備份格式不相容。');
} }
let syncing = false, syncAgain = false, syncStatus = '尚未同步', lastSync = '';
let syncTimer;
function queueSync() { clearTimeout(syncTimer); syncTimer = setTimeout(() => sync(false), 1500); }
function connected() { return window.readingCatAuth.ready; }
function uid() { return globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) + '-' + Math.random().toString(36).slice(2); }
function validEvent(e) { return e && typeof e.id === 'string' && /^[A-Za-z0-9-]{1,80}$/.test(e.id) && typeof e.qid === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(e.qid) && typeof e.at === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(e.at) && Number.isFinite(Date.parse(e.at)) && /^\d{4}-\d{2}-\d{2}$/.test(e.day) && Number.isFinite(Date.parse(e.day + 'T12:00:00Z')) && typeof e.ok === 'boolean'; }
function mergeEvents(events) { const m = new Map(data.events.filter(validEvent).map(e => [e.id, e])); events.filter(validEvent).forEach(e => { const old = m.get(e.id); const next = { ...old, ...e }; m.set(e.id, next); mark(next); }); data.events = [...m.values()].sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id)); }
function rebuild() { data.records = {}; data.days = {}; for (const e of data.events.filter(validEvent).sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id))) {
    let r = data.records[e.qid] || { n: 0, c: 0, wrong: 0, streak: 0 };
    r.n++;
    r.c += +e.ok;
    r.wrong += +!e.ok;
    r.last = e.ok;
    r.lastAt = e.at;
    r.streak = e.ok ? r.streak + 1 : 0;
    let d = new Date(e.day + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + (e.ok ? [1, 3, 7, 14, 30][Math.min(r.streak - 1, 4)] : 0));
    r.due = d.toISOString().slice(0, 10);
    data.records[e.qid] = r;
    let day = data.days[e.day] || { n: 0, c: 0 };
    day.n++;
    day.c += +e.ok;
    data.days[e.day] = day;
} }
function stableId(cat, word) { let h = 2166136261; for (let c of word.normalize('NFKC').trim()) {
    h ^= c.codePointAt(0);
    h = Math.imul(h, 16777619);
} return 's_' + cat + '_' + (h >>> 0).toString(36); }
function mergeBank(rows) {
    if (!rows || !Array.isArray(rows.b) || !Array.isArray(rows.s))
        return;
    const read = (v) => String(v ?? '').trim();
    const disabled = new Set(), merged = new Map();
    const flag = v => ['true', '1', 'yes'].includes(read(v).toLowerCase());
    for (const r of rows.b) {
        const id = read(r[0]), cat = read(r[1]), q = read(r[2]), a = read(r[3]);
        if (!/^[A-Za-z0-9_-]{1,100}$/.test(id) || !Object.hasOwn(cats, cat))
            continue;
        if (!flag(r[12])) {
            disabled.add(id);
            merged.delete(id);
            continue;
        }
        if (!q || !a || disabled.has(id) || merged.has(id))
            continue;
        merged.set(id, { id, cat, q, a, opts: [...new Set([a, ...r.slice(4, 7).map(read).filter(Boolean)])], exp: read(r[7]), topic: read(r[8]), spoken: read(r[9]), group: read(r[10]), log: flag(r[11]) });
    }
    for (const cat of ['v', 'g', 'e']) {
        for (const r of (rows[cat] || [])) {
            const word = read(r[1]);
            if (!word)
                continue;
            const id = rows.legacy_maps?.[cat]?.[word] || stableId(cat, word);
            if (disabled.has(id))
                continue;
            const old = merged.get(id);
            if (old && !old.log)
                continue;
            let a, q, exp, due;
            if (cat === 'v') {
                a = read(r[3]);
                q = word + (r[2] ? '（' + r[2] + '）' : '');
                exp = [r[4], r[5]].filter(Boolean).join('\n');
                due = read(r[7]);
            }
            else if (cat === 'g') {
                a = read(r[2]);
                q = word + '\n試解釋意思及接續';
                exp = [r[3], r[4]].filter(Boolean).join('\n');
                due = read(r[6]);
            }
            else {
                a = read(r[3] || r[2]);
                q = word + '\n試改成自然日文';
                exp = [r[2], r[4]].filter(Boolean).join('\n');
                due = read(r[7]);
            }
            if (!a)
                continue;
            const item = old && cat === 'v' && old.a === a ? { ...old, q, exp, due } : { id, cat, q, a, opts: [a], exp, log: true, due };
            merged.set(id, item);
        }
    }
    const n = Number(rows.s.find(r => r[0] === 'daily_goal')?.[1]);
    dailyGoal = Number.isInteger(n) && n >= 1 && n <= 1000 ? n : 10;
    bank.splice(0, bank.length, ...merged.values());
    bankReady = true;
}
function syncPanel() { return `<div class="panel"><div class="line"><h2 style="margin:0">Supabase 同步</h2><span class="tag" id="syncState">${esc(syncStatus)}</span></div><p class="muted" id="syncInfo">${connected() ? esc(lastSync ? '上次同步 ' + lastSync : '登入後只同步新答題紀錄；題庫有變先更新。') : '未登入私人帳戶。'}</p><button class="btn secondary wide" onclick="sync(true)" ${connected() ? '' : 'disabled style="opacity:.5"'}>立即同步已發佈題庫</button></div>`; }
function paintSync() { if ($('syncState'))
    $('syncState').textContent = syncStatus; if ($('syncInfo') && connected())
    $('syncInfo').textContent = (lastSync ? '上次同步 ' + lastSync + ' · ' : '') + data.events.filter(e => !e.cloud).length + ' 筆待確認同步'; }
function sync(manual) { if (!connected())
    return; if (syncing) {
    syncAgain = true;
    return;
} syncing = true; syncStatus = '同步中'; paintSync(); const pending = data.events.filter(e => !e.cloud).slice(0, 300); window.readingCatAuth.sync(pending, data.cursor || 0, data.revision || '').then(async (res) => { try {
    if (!res || !Array.isArray(res.events) || !Array.isArray(res.ack) || !Number.isSafeInteger(res.cursor) || res.cursor < (data.cursor || 0) || typeof res.revision !== 'string' || (res.rows && (!Array.isArray(res.rows.b) || !Array.isArray(res.rows.s))) || (!res.rows && !data.cloudRows))
        throw Error('invalid response');
    const ack = new Set(res.ack);
    for (const e of pending)
        if (ack.has(e.id)) {
            e.cloud = true;
            mark(e);
        }
    mergeEvents(res.events.map(e => ({ ...e, cloud: true })));
    data.cursor = res.cursor;
    data.revision = res.revision;
    if (res.rows) {
        data.cloudRows = res.rows;
        mergeBank(res.rows);
    }
    if (res.events.length)
        rebuild();
    await save();
    lastSync = new Date().toLocaleTimeString();
    syncStatus = '已同步';
    if (tab !== 'quiz') {
        if (tab === 'home') {
            let custom = $('customCount')?.value;
            home();
            if (custom && $('customCount'))
                $('customCount').value = custom;
        }
        if (tab === 'bank')
            library();
        if (tab === 'review')
            review();
        if (tab === 'stats')
            stats();
    }
    paintSync();
    syncing = false;
    if (syncAgain || res.more || data.events.some(e => !e.cloud)) {
        syncAgain = false;
        sync(false);
    }
}
catch (err) {
    syncing = false;
    syncAgain = false;
    syncStatus = '同步失敗';
    paintSync();
} }).catch(err => { syncing = false; syncAgain = false; syncStatus = '同步失敗 · 本機保留'; paintSync(); if (manual)
    alert('同步未完成：' + (err.message || err)); }); }
async function bootstrap() { await initStore(); if (data.cloudRows)
    mergeBank(data.cloudRows); mergeEvents([]); rebuild(); if (connected()) {
    window.addEventListener('online', () => sync(false));
    document.addEventListener('visibilitychange', () => { if (!document.hidden)
        sync(false); });
    setInterval(() => { if (!document.hidden)
        sync(false); }, 90000);
    setTimeout(() => sync(false), 0);
}
else
    syncStatus = '本機模式'; document.querySelectorAll('.nav button').forEach(b => b.addEventListener('click', () => show(b.dataset.tab))); show('home'); }
;
window.readingCatAuth.start(bootstrap);
