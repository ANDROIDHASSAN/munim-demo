// Munim demo UI. AI mode: server.js (Sarvam STT/TTS + OpenAI tools). Offline mode: munim.js rules + browser speech.
const M = window.Munim;
const SHOP = 'Gupta Kirana';
const KEY = 'munim-v2';
const $ = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let AI = false, voiceOn = true, busy = false, guidedRun = false;
let S = load();
function fresh() { return { book: M.newBook(), hist: [], inbox: [], lang: 'hi-IN', trace: [] }; }
function load() { try { return JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch { return fresh(); } }
function save() { localStorage.setItem(KEY, JSON.stringify(S)); }

// ---------- local phrases (used for events the AI does not need to think about) ----------
const hi = () => S.lang && S.lang !== 'en-IN';
const P = {
  received: a => hi() ? `Paytm पर ₹${a} प्राप्त हुए।` : `Received ₹${a} on Paytm.`,
  matched: it => hi() ? `${it}, बिल में जुड़ गया।` : `Matched: ${it}.`,
  unmatched: () => hi() ? 'इसके साथ कोई सामान नहीं बोला गया।' : 'No items were spoken for this one.',
  cleared: n => hi() ? `${n} का उधार चुकता।` : `${n}'s credit is cleared.`,
  part: (n, o) => hi() ? `${n} पर अभी ₹${o} बाकी।` : `${n} still owes ₹${o}.`,
  sms: c => `Namaste ${c.name}, ₹${c.owed} is pending at ${SHOP}. Pay safely on Paytm with your own UPI PIN:`,
};

// ---------- voice out ----------
let audioEl = null;
async function speakAudio(text, lang) {
  if (!voiceOn || !text) return;
  if (AI) {
    try {
      const r = await post('/api/tts', { text, lang });
      if (r.audio) {
        audioEl = new Audio('data:audio/wav;base64,' + r.audio);
        await new Promise(res => { audioEl.onended = res; audioEl.onerror = res; audioEl.play().catch(res); });
        return;
      }
    } catch (e) { trace('tts error', e.message); }
  }
  await browserSpeak(text, lang);
}
function browserSpeak(text, lang, opts = {}) {
  if (!voiceOn || !window.speechSynthesis) return Promise.resolve();
  return new Promise(res => {
    const u = new SpeechSynthesisUtterance(text.replace(/₹\s?(\d+)/g, (m, n) => (/[\u0900-\u097F]/.test(text) || (lang || '').startsWith('hi') ? `${n} रुपये` : `${n} rupees`)));
    u.lang = lang || (/[\u0900-\u097F]/.test(text) ? 'hi-IN' : 'en-IN');
    const vs = speechSynthesis.getVoices().filter(v => v.lang.replace('_', '-').startsWith(u.lang.slice(0, 2)));
    if (vs.length) u.voice = vs[opts.voice || 0] || vs[0];
    u.rate = opts.rate || 1.02; u.pitch = opts.pitch || 1;
    u.onend = res; u.onerror = res;
    speechSynthesis.speak(u);
    setTimeout(res, 15000);
  });
}

// ---------- the scene ----------
const showBubble = (id, text, ms) => { const b = $(id); b.textContent = text; b.classList.add('show'); clearTimeout(b._t); if (ms) b._t = setTimeout(() => b.classList.remove('show'), ms); };
const hideBubble = id => $(id).classList.remove('show');
function screen(big, small) { $('screen').innerHTML = `<b>${esc(big)}</b><small>${esc(small || '')}</small>`; }
async function boxSays(text, sc) {
  if (sc) screen(sc[0], sc[1]);
  showBubble('bBox', text);
  $('sb').classList.add('speaking');
  await speakAudio(text, S.lang);
  $('sb').classList.remove('speaking');
  setTimeout(() => hideBubble('bBox'), 2500);
}
async function keeperSays(text, voice) {
  showBubble('bKeeper', `"${text}"`);
  $('keeper').classList.add('talking');
  if (voice) await browserSpeak(text, 'hi-IN', { voice: 0, pitch: 1.1 });
  else await sleep(700);
  $('keeper').classList.remove('talking');
  setTimeout(() => hideBubble('bKeeper'), 2500);
}
async function custSays(text, voice) {
  showBubble('bCust', `"${text}"`, 3500);
  $('cust').classList.add('talking');
  if (voice) await browserSpeak(text, 'hi-IN', { voice: 1, pitch: .85 }); else await sleep(900);
  $('cust').classList.remove('talking');
}
const cust = $('cust');
const custAt = x => { cust.style.transform = `translate(${x}px,190px)`; };
custAt(1100);
async function custWalk(x) { cust.classList.add('walking'); custAt(x); await sleep(1650); cust.classList.remove('walking'); }
function caption(t) { $('caption').textContent = t || ''; $('caption').classList.toggle('show', !!t); }
function burst(t) { const b = $('burst'); b.textContent = t; b.classList.remove('go'); void b.offsetWidth; b.classList.add('go'); }

function drawGoods() {
  const colors = [['#FFD166', '#E5484D', 'Maggi'], ['#F4A261', '#fff', 'Parle-G'], ['#2A9D8F', '#fff', 'Chai'], ['#E9F5FF', '#0B1F4D', 'Milk'], ['#E76F51', '#fff', 'Soap'], ['#8AC926', '#fff', 'Rice'], ['#6A4C93', '#fff', 'Sugar']];
  let g = '';
  [80, 160, 240].forEach((y, row) => {
    for (let x = 52, i = row; x < 840; i++) {
      const [bg, fg, label] = colors[i % colors.length];
      const w = 34 + ((i * 7) % 16), h = 44 + ((i * 5) % 18);
      if (!(row === 2 && x > 250 && x < 650) && !(row === 0 && x > 255 && x < 640)) g += `<rect x="${x}" y="${y - h}" width="${w}" height="${h}" rx="4" fill="${bg}" stroke="rgba(0,0,0,.12)"/><text x="${x + w / 2}" y="${y - h / 2 + 3}" font-size="8" text-anchor="middle" fill="${fg}" font-weight="800" font-family="Helvetica">${label}</text>`;
      x += w + 6;
    }
  });
  $('goods').innerHTML = g;
}

// ---------- network ----------
async function post(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || r.status);
  return j;
}
function trace(kind, data) {
  S.trace.unshift({ kind, data: typeof data === 'string' ? data : JSON.stringify(data) });
  S.trace = S.trace.slice(0, 30);
}

// ---------- what the shopkeeper says ----------
async function handleText(text, { voice = false, from = 'keeper' } = {}) {
  text = (text || '').trim();
  if (!text || busy) return;
  busy = true; setMic('busy');
  try {
    await (from === 'cust' ? custSays(text, voice) : keeperSays(text, voice));
    let reply;
    if (AI) {
      const r = await post('/api/brain', { text, lang: S.lang, book: S.book, history: S.hist });
      S.book = r.book;
      r.actions.forEach(a => trace(a.tool, { args: a.args, result: a.result }));
      reply = r.reply;
      S.hist.push({ role: 'user', content: text }, { role: 'assistant', content: reply });
      S.hist = S.hist.slice(-8);
    } else {
      reply = localBrain(text);
    }
    const p = S.book.pending[S.book.pending.length - 1];
    if (p) { $('payAmt').value = p.total; $('payer').value = ''; }
    render();
    const sc = S.book.confirm ? [`₹${S.book.confirm.amount}`, `${S.book.confirm.name}?`] : p ? [`₹${p.total}`, M.itemsText(p.items)] : null;
    await boxSays(reply || '…', sc);
  } catch (e) {
    trace('error', e.message);
    await boxSays(hi() ? 'माफ़ कीजिए, फिर से बोलिए।' : 'Sorry, please say that again.');
  } finally { busy = false; setMic(''); render(); }
}

// Offline fallback, rule-based (GitHub Pages without keys)
function localBrain(text) {
  const p = M.parse(text), b = S.book, now = Date.now();
  S.lang = /[\u0900-\u097F]/.test(text) || /\b(do|ek|teen|udhaar|udhar|kitna|haan|diye|khate)\b/i.test(text) ? 'hi-IN' : 'en-IN';
  const H = hi();
  trace('rules', p);
  if (b.confirm && (p.intent === 'yes' || p.intent === 'no')) {
    const c = b.confirm; b.confirm = null;
    if (p.intent === 'no') return H ? 'रद्द किया।' : 'Cancelled.';
    const cu = M.addCredit(b, c.name, c.amount, now);
    return H ? `लिख लिया। ${c.name} पर ₹${cu.owed} बाकी।` : `Saved. ${c.name} owes ₹${cu.owed}.`;
  }
  switch (p.intent) {
    case 'sale':
      if (p.cash) { M.addEntry(b, { type: 'cash', amount: p.total, items: p.items, ts: now }); return H ? `₹${p.total} कैश, लिख लिया।` : `₹${p.total} cash, saved.`; }
      b.pending.push({ total: p.total, items: p.items, ts: now });
      return H ? `₹${p.total}। पेमेंट का इंतज़ार है।` : `₹${p.total}. Waiting for payment.`;
    case 'credit': b.confirm = { name: M.findCustomer(b, p.name) || p.name, amount: p.amount }; return H ? `${p.name}, ₹${p.amount} उधार, सही है?` : `${p.name}, ₹${p.amount} on credit. Correct?`;
    case 'repay': { const n = M.findCustomer(b, p.name); if (!n) return H ? 'इनका कोई उधार नहीं है।' : 'No credit for them.'; const r = M.repay(b, n, p.amount, 'cash', now); return r.customer.owed ? P.part(n, r.customer.owed) : P.cleared(n); }
    case 'sales': { const s = M.todaySummary(b); return H ? `आज ₹${s.total}: ₹${s.upi} Paytm, ₹${s.cash} कैश, ₹${s.credit} उधार।` : `₹${s.total} today: ₹${s.upi} Paytm, ₹${s.cash} cash, ₹${s.credit} credit.`; }
    case 'owes': { const l = Object.values(b.customers).filter(c => c.owed > 0); return l.length ? l.map(c => `${c.name} ₹${c.owed}`).join(', ') : (H ? 'किसी पर उधार नहीं।' : 'Nobody owes you.'); }
  }
  return H ? 'समझ नहीं आया, फिर से बोलिए।' : "Sorry, I didn't get that.";
}

// ---------- a UPI payment ----------
async function upiPay(amount, payer) {
  if (busy) return;
  busy = true;
  try {
    cust.querySelector('.phamt').textContent = `₹${amount}`;
    await custWalk(700);
    cust.classList.add('scan');
    await sleep(700);
    const r = M.receiveUpi(S.book, amount, Date.now(), payer || null);
    burst(`✓ UPI ₹${amount}`);
    render();
    let msg = P.received(amount);
    if (r.kind === 'matched') msg += ' ' + P.matched(M.itemsText(r.entry.items));
    else if (r.kind === 'cleared') { msg += ' ' + P.cleared(payer); S.inbox = S.inbox.filter(m => m.payFor !== payer); }
    else if (r.kind === 'part') msg += ' ' + P.part(payer, r.customer.owed);
    else msg += ' ' + P.unmatched();
    trace('upi', { amount, result: r.kind });
    await boxSays(msg, [`₹${amount}`, r.kind === 'matched' ? M.itemsText(r.entry.items) : 'Paytm']);
    cust.classList.remove('scan');
    await custWalk(1100);
  } finally { busy = false; render(); }
}

// ---------- days pass: reminders ----------
async function nextDay(n = 1) {
  for (let i = 0; i < n; i++) {
    const due = M.advanceDay(S.book);
    screen(`Day ${S.book.day}`, 'new day');
    for (const a of due) {
      const c = a.customer;
      if (a.type === 'sms') { S.inbox.unshift({ from: `${SHOP} via Paytm`, text: P.sms(c), payFor: c.name }); trace('reminder', `day ${S.book.day}: SMS to ${c.name}`); }
      if (a.type === 'call') { render(); trace('reminder', `day ${S.book.day}: AI call to ${c.name}`); await openCall(c); }
    }
  }
  render();
}

// ---------- the AI call ----------
let call = null;
async function openCall(c) {
  call = { c, hist: [], lines: [], ended: false, t0: Date.now(), done: null };
  call.done = new Promise(r => { call.finish = r; });
  $('sharmaName').textContent = c.name;
  $('ctx').innerHTML = '';
  $('callov').classList.add('show');
  call.timer = setInterval(() => { const s = Math.floor((Date.now() - call.t0) / 1000); $('ctimer').textContent = `${String(s / 60 | 0).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }, 500);
  await sleep(900);
  await agentTurn();
  return call.done;
}
function cline(kind, text) { const d = document.createElement('div'); d.className = 'cl1 ' + kind; d.textContent = text; $('ctx').appendChild(d); $('ctx').scrollTop = 1e9; }
async function agentTurn() {
  const c = call.c;
  let reply, actions = [];
  if (AI) {
    const r = await post('/api/call', { customer: { name: c.name, owed: c.owed, days: S.book.day - c.since, shop: SHOP, attempt: c.calls, lang: 'hi-IN' }, history: call.hist });
    reply = r.reply; actions = r.actions;
  } else {
    const last = (call.hist.filter(h => h.role === 'user').pop() || {}).content || '';
    if (!call.hist.length) reply = `नमस्ते ${c.name}। मैं मुनीम, ${SHOP} की तरफ़ से AI असिस्टेंट। आपके ₹${c.owed} बाकी हैं। क्या मैं Paytm लिंक भेज दूँ?`;
    else if (/friday|kal|शुक्रवार|कल|baad|बाद/i.test(last)) { reply = 'ठीक है, मैंने दुकान को बता दिया। धन्यवाद!'; actions = [{ tool: 'record_promise', args: { when: /friday|शुक्रवार/i.test(last) ? 'Friday' : 'later' } }, { tool: 'end_call', args: {} }]; }
    else if (/mat|मत|nahi chahiye|stop/i.test(last)) { reply = 'माफ़ कीजिए, आगे से कॉल नहीं करेंगे।'; actions = [{ tool: 'opt_out', args: {} }, { tool: 'end_call', args: {} }]; }
    else { reply = 'लिंक भेज दिया है। अपने UPI PIN से ही भरें। धन्यवाद!'; actions = [{ tool: 'send_payment_link', args: { amount: c.owed } }, { tool: 'end_call', args: {} }]; }
  }
  call.hist.push({ role: 'assistant', content: reply });
  for (const a of actions) applyCallAction(a);
  cline('ai', reply);
  $('orb').classList.add('speak');
  await speakAudio(reply, 'hi-IN');
  $('orb').classList.remove('speak');
  if (actions.some(a => a.tool === 'end_call')) { call.ended = true; cline('ev', 'Call ended by Munim'); await sleep(1200); closeCall(); }
}
function applyCallAction(a) {
  const c = S.book.customers[call.c.name];
  trace('call:' + a.tool, a.args);
  if (a.tool === 'send_payment_link') { S.inbox.unshift({ from: `${SHOP} via Paytm`, text: P.sms(c), payFor: c.name }); cline('ev', `✓ Paytm link sent for ₹${a.args.amount || c.owed}`); }
  if (a.tool === 'record_promise') { c.promise = a.args.when; cline('ev', `✓ Promise saved: ${a.args.when}`); }
  if (a.tool === 'record_dispute') { c.dispute = a.args.reason; cline('ev', '⚑ Dispute flagged for the shopkeeper'); }
  if (a.tool === 'opt_out') { c.optOut = true; cline('ev', '✓ Opted out: no more calls'); }
  render();
}
async function customerSays(text, voice) {
  if (!call || call.ended || !text.trim()) return;
  cline('c', `"${text}"`);
  call.hist.push({ role: 'user', content: text });
  $('sharma').classList.add('talking');
  if (voice) await browserSpeak(text, 'hi-IN', { voice: 1, pitch: .85 }); else await sleep(400);
  $('sharma').classList.remove('talking');
  await agentTurn();
}
function closeCall() {
  if (!call) return;
  clearInterval(call.timer);
  $('callov').classList.remove('show');
  const f = call.finish; call = null; f();
  render();
}

// ---------- mic: hold to talk ----------
let rec = null, chunks = [], stream = null, webRec = null;
function setMic(state) { $('mic').className = 'mic ' + (state || ''); }
async function micDown(target) {
  if (busy && target === 'shop') return;
  if (AI) {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunks = []; rec = new MediaRecorder(stream);
      rec.ondataavailable = e => chunks.push(e.data);
      rec.start();
      (target === 'shop' ? $('mic') : $('cmic')).classList.add('on');
      (target === 'shop' ? $('hint') : $('chint')).textContent = 'Listening… release to send';
    } catch (e) { $('hint').textContent = 'Mic blocked: ' + e.message; }
  } else {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { $('hint').textContent = 'Voice needs Chrome, or type below.'; return; }
    webRec = new SR(); webRec.lang = 'hi-IN'; webRec.interimResults = false;
    webRec.onresult = e => { const t = e.results[0][0].transcript; target === 'shop' ? handleText(t) : customerSays(t); };
    webRec.start();
    (target === 'shop' ? $('mic') : $('cmic')).classList.add('on');
  }
}
async function micUp(target) {
  (target === 'shop' ? $('mic') : $('cmic')).classList.remove('on');
  if (!AI) { if (webRec) webRec.stop(); return; }
  if (!rec) return;
  const r = rec; rec = null;
  await new Promise(res => { r.onstop = res; r.stop(); });
  stream.getTracks().forEach(t => t.stop());
  const hint = target === 'shop' ? $('hint') : $('chint');
  hint.textContent = 'Understanding…';
  try {
    const wav = await toWav(new Blob(chunks));
    const res = await fetch('/api/stt', { method: 'POST', body: wav });
    const j = await res.json();
    if (!res.ok) throw new Error(j.error);
    trace('stt', j);
    hint.textContent = j.transcript ? `Heard (${j.language || '?'}): ${j.transcript}` : 'Did not catch that, try again.';
    if (!j.transcript) return;
    if (target === 'shop') { if (j.language) S.lang = j.language; await handleText(j.transcript); }
    else await customerSays(j.transcript);
  } catch (e) { hint.textContent = 'Error: ' + e.message; }
}
async function toWav(blob) {
  const ctx = new AudioContext();
  const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
  const off = new OfflineAudioContext(1, Math.ceil(buf.duration * 16000), 16000);
  const src = off.createBufferSource(); src.buffer = buf; src.connect(off.destination); src.start();
  const pcm = (await off.startRendering()).getChannelData(0);
  const out = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const w = (o, s) => [...s].forEach((ch, i) => out.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF'); out.setUint32(4, 36 + pcm.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true); out.setUint32(24, 16000, true);
  out.setUint32(28, 32000, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, pcm.length * 2, true);
  pcm.forEach((v, i) => out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 0x7fff, true));
  ctx.close();
  return new Blob([out], { type: 'audio/wav' });
}
function bindHold(btn, target) {
  btn.addEventListener('pointerdown', e => { e.preventDefault(); micDown(target); });
  ['pointerup', 'pointerleave'].forEach(ev => btn.addEventListener(ev, () => { if (rec || webRec) micUp(target); webRec = null; }));
}

// ---------- guided demo ----------
async function guided() {
  if (guidedRun) { guidedRun = false; return; }
  guidedRun = true; $('guided').textContent = '■ Stop demo'; $('guided').classList.add('run');
  S = fresh(); render();
  const step = async (cap, fn) => { if (!guidedRun) throw 0; caption(cap); await fn(); await sleep(700); };
  try {
    const custOrder = async (t) => { await custWalk(700); await handleText(t, { voice: true, from: 'cust' }); };
    await step('1 · A customer asks for what he wants. The shopkeeper types nothing. Munim listens at the counter.', () => custOrder('Bhaiya, do Maggi aur ek Parle-G dena'));
    await step('2 · The customer pays ₹40 on the Paytm QR. Munim matches the payment to the items.', () => upiPay(S.book.pending.length ? S.book.pending[0].total : 40, ''));
    await step('3 · The next customer pays cash. Munim hears that too.', async () => { await handleText('Teen chai, cash', { voice: true, from: 'cust' }); await custWalk(1100); });
    await step('4 · Sharma ji asks for credit. Munim writes it in the book and checks with the shopkeeper.', () => custOrder('Bhaiya, Sharma ji ke khate mein 340 likh do'));
    await step('4 · The shopkeeper only says yes. Sharma ji\'s reminders are now set.', async () => { await handleText('Haan, sahi hai', { voice: true }); await custWalk(1100); });
    await step('5 · Evening. "How much did I sell today?"', () => handleText('Aaj kitna bika?', { voice: true }));
    await step('6 · A week later, Sharma ji gets an SMS with a Paytm link.', () => nextDay(7));
    await step('7 · Day 15, still unpaid. Munim\'s AI agent calls Sharma ji.', async () => {
      const p = nextDay(8);
      while (!call && guidedRun) await sleep(200);
      await sleep(400);
      const lines = ['Haan bolo. Abhi thoda tight hai, Friday ko pakka de dunga.', 'Haan theek hai, link bhej do. Dhanyavaad.'];
      // wait for the agent to finish each turn before the customer answers
      const agentDone = () => call && call.hist.filter(h => h.role === 'assistant').length > call.hist.filter(h => h.role === 'user').length && !$('orb').classList.contains('speak');
      for (const l of lines) {
        while (call && !call.ended && !agentDone() && guidedRun) await sleep(200);
        if (!call || call.ended) break;
        await sleep(500);
        await customerSays(l, true);
      }
      if (call) { await sleep(800); closeCall(); }
      await p;
    });
    await step('8 · Friday. Sharma ji pays from the link. The Soundbox announces it.', () => upiPay(S.book.customers['Sharma ji'] ? S.book.customers['Sharma ji'].owed || 340 : 340, findSharma()));
    caption('Paytm now sees the whole shop: UPI, cash, credit and what was sold.');
  } catch { caption(''); }
  guidedRun = false; $('guided').textContent = '▶ Guided demo'; $('guided').classList.remove('run');
}
const findSharma = () => M.findCustomer(S.book, 'Sharma ji') || 'Sharma ji';

// ---------- render ----------
function render() {
  const b = S.book;
  $('day').textContent = `Day ${b.day}`;
  const s = M.todaySummary(b);
  $('sum').innerHTML = `<div class="s tot"><b>₹${s.total}</b><span>Total</span></div><div class="s upi"><b>₹${s.upi}</b><span>Paytm UPI</span></div><div class="s cash"><b>₹${s.cash}</b><span>Cash</span></div><div class="s cr"><b>₹${s.credit}</b><span>Credit</span></div>`;
  const pc = v => s.total ? (100 * v / s.total) + '%' : '0';
  $('bar').innerHTML = `<div style="width:${pc(s.upi)};background:var(--blue)"></div><div style="width:${pc(s.cash)};background:var(--green)"></div><div style="width:${pc(s.credit)};background:var(--amber)"></div>`;
  $('pending').innerHTML = b.pending.map((p, i) => `<div class="pend"><span>⏳ Waiting for UPI <b>₹${p.total}</b> · ${esc(M.itemsText(p.items))}</span><button onclick="paidCash(${i})">Paid cash</button></div>`).join('');
  const rows = b.entries.filter(e => e.day === b.day).slice().reverse();
  const what = e => e.type === 'upi' ? (e.matched ? `${esc(M.itemsText(e.items))} <span class="ok">✓ matched</span>` : '<span class="warn">items not spoken</span>')
    : e.type === 'cash' ? esc(M.itemsText(e.items) || 'cash sale') : e.type === 'credit' ? `${esc(e.name)} took on credit` : `${esc(e.name)} paid back (${e.via === 'upi' ? 'Paytm' : 'cash'})`;
  $('rows').innerHTML = rows.length ? rows.map(e => `<div class="row1"><span class="pill p-${e.type}">${e.type === 'repay' ? 'PAID BACK' : e.type.toUpperCase()}</span><span>${what(e)}</span><span class="amt">₹${e.amount}</span></div>`).join('')
    : '<div class="empty">Nothing yet today. Press ▶ Guided demo, or hold the mic and say "do Maggi aur ek Parle-G".</div>';
  const cs = Object.values(b.customers);
  $('credit').innerHTML = cs.length ? cs.map(c => {
    const st = c.owed === 0 ? '<span class="ok">✓ cleared</span>' : [c.sms ? 'SMS sent' : `SMS day ${c.since + M.SMS_DAY}`, c.calls ? `${c.calls} AI call` : `call day ${c.since + M.CALL_DAY}`, c.promise && `promised ${esc(c.promise)}`, c.dispute && 'disputed', c.optOut && 'opted out'].filter(Boolean).join(' · ');
    return `<div class="cust1"><span><b>${esc(c.name)}</b> · since day ${c.since}</span><span class="amt">₹${c.owed}</span></div><div class="cust1" style="border:0;padding-top:0"><span></span><span class="st">${st}</span></div>`;
  }).join('') : '<div class="empty">No credit yet.</div>';
  $('inbox').innerHTML = S.inbox.length ? S.inbox.map((m, i) => `<div class="sms"><div class="from">${esc(m.from)} · to ${esc(m.payFor)}</div>${esc(m.text)}<br><button onclick="payLink(${i})">Pay ₹${(b.customers[m.payFor] || {}).owed || 0} on Paytm</button></div>`).join('') : '<div class="empty">No messages yet.</div>';
  $('trace').innerHTML = S.trace.length ? S.trace.map(t => `<div class="t1"><b>${esc(t.kind)}</b> ${esc(t.data).slice(0, 260)}</div>`).join('') : '<div class="empty">Tool calls appear here.</div>';
  const payer = $('payer'), cur = payer.value;
  payer.innerHTML = '<option value="">Walk-in</option>' + cs.filter(c => c.owed > 0).map(c => `<option>${esc(c.name)}</option>`).join('');
  payer.value = [...payer.options].some(o => o.value === cur) ? cur : '';
  save();
}
function paidCash(i) { const p = S.book.pending.splice(i, 1)[0]; M.addEntry(S.book, { type: 'cash', amount: p.total, items: p.items, ts: Date.now() }); render(); }
function payLink(i) { const m = S.inbox[i], c = S.book.customers[m.payFor]; if (!c || !c.owed) { S.inbox.splice(i, 1); return render(); } upiPay(c.owed, c.name); }

// ---------- wire up ----------
const CHIPS = ['Do Maggi aur ek Parle-G', 'Teen chai, cash', 'Sharma ji ke khate mein 340 likh do', 'Haan', 'Aaj kitna bika?', 'Kiska udhaar baaki hai?', 'Two Maggi, one Parle-G'];
$('chips').innerHTML = CHIPS.map(t => `<button class="chip">${esc(t)}</button>`).join('');
$('chips').onclick = e => { if (e.target.classList.contains('chip')) handleText(e.target.textContent); };
$('send').onclick = () => { handleText($('text').value); $('text').value = ''; };
$('text').onkeydown = e => { if (e.key === 'Enter') $('send').onclick(); };
$('csend').onclick = () => { customerSays($('ctext').value); $('ctext').value = ''; };
$('ctext').onkeydown = e => { if (e.key === 'Enter') $('csend').onclick(); };
$('cend').onclick = closeCall;
$('pay').onclick = () => { const a = Number($('payAmt').value); if (a > 0) upiPay(a, $('payer').value); };
$('next').onclick = () => nextDay(1);
$('week').onclick = () => nextDay(7);
$('guided').onclick = guided;
$('reset').onclick = () => { if (confirm('Clear the demo book?')) { S = fresh(); screen('₹0', 'Ready'); render(); } };
$('mute').onclick = () => { voiceOn = !voiceOn; $('mute').textContent = voiceOn ? '🔊' : '🔇'; if (!voiceOn) { speechSynthesis.cancel(); if (audioEl) audioEl.pause(); } };
bindHold($('mic'), 'shop');
bindHold($('cmic'), 'call');
drawGoods();
render();
fetch('/api/health').then(r => r.json()).then(h => {
  AI = !!h.ai;
  $('aiBadge').textContent = AI ? `● Live AI · Sarvam voice + ${h.model}` : 'Offline demo · rules + browser voice';
  $('aiBadge').className = 'badge ' + (AI ? 'on' : 'off');
}).catch(() => { $('aiBadge').textContent = 'Offline demo · rules + browser voice'; });
if (window.speechSynthesis) speechSynthesis.getVoices();
