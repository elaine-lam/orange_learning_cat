// Parsing for user-supplied data: progress backups and bulk question lines. Pure.
const isValidEvent = raw => raw
  && typeof raw.id === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(raw.id)
  && typeof raw.qid === 'string'
  && Number.isFinite(Date.parse(raw.at))
  && typeof raw.day === 'string' && /^\d{4}-\d{2}-\d{2}/.test(raw.day)
  && (typeof raw.ok === 'boolean' || (raw.ok === null && raw.assessment === 'pending' && raw.mode === 'sentence' && typeof raw.typed === 'string' && raw.typed.trim().length > 0))
  && raw.assessment !== 'ai_review'; // server-generated feedback cannot be forged via import

// Events are only accepted for questions that exist in a bank this account can use; otherwise
// the server would refuse them. v6 backups have no bank id, so each
// event is matched to the bank that contains its question.
export function planImport(events, { banks, questions, known }) {
  const find = (bankId, qid) => (questions[bankId] || []).find(question => question.id === qid);
  const seen = new Set(known);
  const accepted = [];
  let skipped = 0;
  for (const raw of events) {
    if (!isValidEvent(raw)) { skipped++; continue; }
    if (seen.has(raw.id)) continue;
    const bankId = find(raw.bank, raw.qid) ? raw.bank : banks.map(bank => bank.id).find(id => find(id, raw.qid));
    if (!bankId) { skipped++; continue; }
    const question = find(bankId, raw.qid);
    seen.add(raw.id);
    accepted.push({
      id: raw.id,
      bank: bankId,
      qid: raw.qid,
      at: new Date(raw.at).toISOString(),
      day: raw.day.slice(0, 10),
      ok: raw.ok,
      typed: typeof raw.typed === 'string' ? raw.typed.slice(0, 600) : '',
      mode: typeof raw.mode === 'string' ? raw.mode : null,
      assessment: raw.ok === null ? 'pending' : typeof raw.assessment === 'string' && raw.assessment !== 'pending' ? raw.assessment : null,
      ...(raw.ok === null ? { prompt: typeof raw.prompt === 'string' ? raw.prompt.slice(0, 4000) : question.prompt, reference: typeof raw.reference === 'string' ? raw.reference.slice(0, 4000) : question.answer } : {}),
      level: question.level || null,
      skill: question.skill || null
    });
  }
  return { accepted, skipped };
}

// Tab separated: prompt, answer, [explanation], [wrong option 1..3].
export function parseQuestionLines(text) {
  return String(text).split(/\r?\n/).filter(line => line.trim()).map(line => {
    const [prompt = '', answer = '', explanation = '', ...wrong] = line.split('\t').map(part => part.trim());
    return { prompt, answer, explanation: explanation || null, options: wrong.filter(Boolean).slice(0, 3) };
  });
}
