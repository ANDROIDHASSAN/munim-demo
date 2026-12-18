// Munim server: Sarvam speech-to-text and text-to-speech, OpenAI tool-calling brain.
// No npm dependencies. Run: node server.js   (keys in .env)
const http = require('http');
const fs = require('fs');
const path = require('path');
const M = require('./munim.js');

// ---- .env ----
try {
  for (const line of fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch { /* no .env: offline mode */ }
const ENV = process.env;
const PORT = Number(ENV.PORT || 8787);
const MODEL = ENV.OPENAI_MODEL || 'gpt-4.1-mini';
const SPEAKER = ENV.SARVAM_SPEAKER || 'aparna_hi_customer';
const TTS_LANGS = ['hi-IN', 'bn-IN', 'ta-IN', 'te-IN', 'kn-IN', 'ml-IN', 'mr-IN', 'gu-IN', 'pa-IN', 'od-IN', 'en-IN'];

// ---- providers ----
async function stt(wav, lang) {
  const fd = new FormData();
  fd.append('file', new Blob([wav], { type: 'audio/wav' }), 'audio.wav');
  fd.append('model', 'saaras:v4');
  fd.append('mode', 'codemix');
  fd.append('language_code', lang || 'unknown');
  const r = await fetch('https://api.sarvam.ai/speech-to-text', { method: 'POST', headers: { 'api-subscription-key': ENV.SARVAM_API_KEY }, body: fd });
  if (!r.ok) throw new Error(`Sarvam STT ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  return { transcript: j.transcript || '', language: j.language_code || null };
}

async function tts(text, lang) {
  const language_code = TTS_LANGS.includes(lang) ? lang : (/[\u0900-\u097F]/.test(text) ? 'hi-IN' : 'en-IN');
  const r = await fetch('https://api.sarvam.ai/text-to-speech', {
    method: 'POST',
    headers: { 'api-subscription-key': ENV.SARVAM_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: text.slice(0, 1500), language_code, speaker: SPEAKER, model: 'bulbul:v4-flash', pace: 1.05 }),
  });
  if (!r.ok) throw new Error(`Sarvam TTS ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  return (j.audios || []).join('');
}

// LLM: Azure OpenAI if configured, else OpenAI, else Sarvam (all speak the OpenAI chat format with tools)
function llm() {
  if (ENV.AZURE_OPENAI_ENDPOINT && ENV.AZURE_OPENAI_DEPLOYMENT && (ENV.AZURE_OPENAI_KEY || ENV.AZURE_KEY)) return {
    name: `Azure OpenAI ${ENV.AZURE_OPENAI_DEPLOYMENT}`,
    url: `${ENV.AZURE_OPENAI_ENDPOINT.replace(/\/$/, '')}/openai/deployments/${ENV.AZURE_OPENAI_DEPLOYMENT}/chat/completions?api-version=${ENV.AZURE_OPENAI_API_VERSION || '2024-10-21'}`,
    headers: { 'api-key': ENV.AZURE_OPENAI_KEY || ENV.AZURE_KEY }, body: {} };
  if (ENV.OPENAI_API_KEY) return { name: MODEL, url: 'https://api.openai.com/v1/chat/completions', headers: { Authorization: `Bearer ${ENV.OPENAI_API_KEY}` }, body: { model: MODEL } };
  if (ENV.SARVAM_API_KEY) return { name: ENV.SARVAM_LLM || 'sarvam-105b', url: 'https://api.sarvam.ai/v1/chat/completions', headers: { 'api-subscription-key': ENV.SARVAM_API_KEY }, body: { model: ENV.SARVAM_LLM || 'sarvam-105b', reasoning_effort: 'low', max_tokens: 2048 } };
  return null;
}

async function chat(messages, tools, choice) {
  const L = llm();
  const r = await fetch(L.url, {
    method: 'POST',
    headers: { ...L.headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...L.body, messages, tools, tool_choice: choice || 'auto', temperature: 0.2 }),
  });
  if (!r.ok) throw new Error(`${L.name} ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const m = (await r.json()).choices[0].message;
  // keep only what the next request accepts
  const clean = { role: 'assistant', content: m.content || '' };
  if (m.tool_calls && m.tool_calls.length) clean.tool_calls = m.tool_calls.map(tc => ({ id: tc.id, type: 'function', function: { name: tc.function.name, arguments: tc.function.arguments || '{}' } }));
  return clean;
}

const fn = (name, description, properties, required) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required: required || [], additionalProperties: false } } });

// ---- the shop brain ----
const SHOP_TOOLS = [
  fn('record_sale', 'Record a sale the shopkeeper just made. payment "upi" means the customer will pay on the Paytm QR now (the sale waits for that payment); "cash" means paid in cash.', {
    items: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, qty: { type: 'number' }, unit_price: { type: 'number', description: 'Only if the shopkeeper said the price' } }, required: ['name', 'qty'], additionalProperties: false } },
    amount: { type: 'number', description: 'Total, only if no items were named (e.g. "50 cash")' },
    payment: { type: 'string', enum: ['upi', 'cash'] },
  }, ['payment']),
  fn('record_credit', 'Customer took goods on credit (udhaar). Give amount, or items (code prices them). This only stages it: Munim must read it back and get a yes.', { customer: { type: 'string' }, amount: { type: 'number' }, items: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, qty: { type: 'number' } }, required: ['name', 'qty'], additionalProperties: false } } }, ['customer']),
  fn('confirm_credit', 'The shopkeeper answered the read-back of a staged credit.', { confirmed: { type: 'boolean' } }, ['confirmed']),
  fn('record_repayment', 'A credit customer paid back in cash.', { customer: { type: 'string' }, amount: { type: 'number' } }, ['customer', 'amount']),
  fn('set_price', 'ONLY when the shopkeeper explicitly states a new price, e.g. "Maggi ab 14 ka hai". Never use it to guess prices; record_sale already knows catalog prices.', { item: { type: 'string' }, price: { type: 'number' } }, ['item', 'price']),
  fn('query_book', 'Get numbers from the book. Never state a number that did not come from a tool.', {
    kind: { type: 'string', enum: ['today', 'who_owes', 'item_sales', 'customer'] },
    days: { type: 'number', description: 'For item_sales: how many days back, default 1' },
    customer: { type: 'string' },
  }, ['kind']),
];

const pos = v => typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 1e7;
const posInt = v => Number.isInteger(v) && v > 0 && v < 1000;

function shopTool(book, name, a, now) {
  // the model's arguments are untrusted: quantities, prices and amounts must be sane
  if ((a.items || []).some(x => !x || typeof x.name !== 'string' || !posInt(x.qty) || (x.unit_price !== undefined && !pos(x.unit_price)))) return { error: 'bad_item', hint: 'qty must be a whole number above 0, prices above 0' };
  if (a.amount !== undefined && !pos(a.amount)) return { error: 'bad_amount' };
  if (a.price !== undefined && !pos(a.price)) return { error: 'bad_price' };
  switch (name) {
    case 'record_sale': {
      const items = [];
      for (const x of a.items || []) {
        const known = M.priceOf(book, x.name);
        const price = x.unit_price || (known && known.price);
        if (!price) return { error: 'unknown_price', item: x.name, hint: 'Ask the shopkeeper the price of this item.' };
        if (x.unit_price) (book.prices = book.prices || {})[(known ? known.name : x.name).toLowerCase()] = x.unit_price;
        items.push({ name: known ? known.name : x.name, qty: x.qty, price });
      }
      const total = items.length ? items.reduce((s, x) => s + x.qty * x.price, 0) : Number(a.amount || 0);
      if (!total) return { error: 'no_items_or_amount' };
      if (a.payment === 'cash') { M.addEntry(book, { type: 'cash', amount: total, items, ts: now }); return { status: 'saved_cash', total, items: M.itemsText(items) }; }
      book.pending.push({ total, items, ts: now });
      return { status: 'waiting_for_upi_payment', total, items: M.itemsText(items) };
    }
    case 'record_credit': {
      let amount = Number(a.amount || 0);
      if (!amount && a.items) for (const x of a.items) { const k = M.priceOf(book, x.name); if (!k) return { error: 'unknown_price', item: x.name }; amount += k.price * x.qty; }
      if (!amount) return { error: 'no_amount' };
      book.confirm = { name: M.findCustomer(book, a.customer) || a.customer, amount };
      return { status: 'needs_yes', customer: book.confirm.name, amount, say: 'Read back name and amount and ask if it is correct.' };
    }
    case 'confirm_credit': {
      const c = book.confirm; book.confirm = null;
      if (!c) return { error: 'nothing_to_confirm' };
      if (!a.confirmed) return { status: 'cancelled' };
      const cust = M.addCredit(book, c.name, c.amount, now);
      return { status: 'saved', customer: c.name, total_owed: cust.owed };
    }
    case 'record_repayment': {
      const n = M.findCustomer(book, a.customer);
      if (!n) return { error: 'no_such_customer', known: Object.keys(book.customers) };
      const r = M.repay(book, n, a.amount, 'cash', now);
      return { status: r.kind, customer: n, paid: r.entry.amount, still_owed: r.customer.owed };
    }
    case 'set_price':
      (book.prices = book.prices || {})[((M.priceOf(book, a.item) || {}).name || a.item).toLowerCase()] = a.price;
      return { status: 'saved', item: a.item, price: a.price };
    case 'query_book':
      if (a.kind === 'today') { const s = M.todaySummary(book); return { total: s.total, paytm_upi: s.upi, cash: s.cash, udhaar_credit_given: s.credit, top_item: s.top, say: 'Say total, then Paytm, cash and udhaar amounts exactly as given.' }; }
      if (a.kind === 'who_owes') return { owes: Object.values(book.customers).filter(c => c.owed > 0).map(c => ({ name: c.name, owed: c.owed, since_days: book.day - c.since })) };
      if (a.kind === 'item_sales') return { days: a.days || 1, items_sold: M.itemSales(book, a.days || 1) };
      if (a.kind === 'customer') { const n = M.findCustomer(book, a.customer || ''); return n ? book.customers[n] : { error: 'no_such_customer' }; }
      return { error: 'bad_kind' };
  }
  return { error: 'unknown_tool' };
}

function shopSystem(lang) {
  return `You are Munim, the voice bookkeeper inside a Paytm Soundbox at a small Indian kirana shop ("Gupta Kirana").
The shopkeeper talks to you while serving customers. Act on every utterance with tools, then answer.
Rules:
- Catalog (record_sale knows these prices, do not ask): ${M.CATALOG.map(c => c.name + ' ₹' + c.price).join(', ')}.
- Use tools for every sale, credit, repayment, price and question. Never invent or compute numbers yourself; only repeat numbers that tools returned.
- If the shopkeeper does not say cash, a sale is "upi" (the customer will pay on the Paytm QR).
- Credit always needs a read-back: call record_credit, then ask "<name>, ₹<amount> udhaar, sahi hai?". When they answer yes/no, call confirm_credit.
- If a tool says unknown_price, ask for that item's price. If a tool returns any other error, say honestly that it was not saved. Never claim something was saved unless a tool returned status saved.
- Reply in the same language and style the shopkeeper used (detected: ${lang || 'unknown'}). Hindi or Hinglish -> reply in Hindi (Devanagari) with English item names. Marathi -> Marathi. English -> simple Indian English.
- Spoken style: one or two short sentences, under 25 words, use ₹ and digits. No lists, no emojis.`;
}

function fastPath(book, text) {
  const p = M.parse(text);
  if (book.confirm && (p.intent === 'yes' || p.intent === 'no')) return { tool: 'confirm_credit', args: { confirmed: p.intent === 'yes' } };
  if (p.intent === 'sale' && /udh?aa?r|credit|khate|उधार|खाते/i.test(text)) return null; // credit with items: let the LLM name the customer
  if (p.intent === 'sale') return { tool: 'record_sale', args: p.items.length ? { items: p.items.map(x => ({ name: x.name, qty: x.qty })), payment: p.cash ? 'cash' : 'upi' } : { amount: p.total, payment: 'cash' } };
  if (p.intent === 'credit') return { tool: 'record_credit', args: { customer: p.name, amount: p.amount } };
  if (p.intent === 'repay') return { tool: 'record_repayment', args: { customer: p.name, amount: p.amount } };
  if (p.intent === 'sales') return { tool: 'query_book', args: { kind: 'today' } };
  if (p.intent === 'owes') return { tool: 'query_book', args: { kind: 'who_owes' } };
  return null;
}

// Fixed wording for clear results: numbers come straight from code, no LLM needed.
function phrase(tool, r, lang) {
  const en = lang === 'en-IN';
  if (r.error) return null;
  if (tool === 'record_sale') return r.status === 'saved_cash'
    ? (en ? `${r.items || 'Sale'}: ₹${r.total} cash, saved.` : `${r.items || 'बिक्री'}, ₹${r.total} कैश। लिख लिया।`)
    : (en ? `${r.items}: ₹${r.total}. Waiting for Paytm payment.` : `${r.items}, ₹${r.total}। Paytm पेमेंट का इंतज़ार है।`);
  if (tool === 'record_credit') return en ? `${r.customer}, ₹${r.amount} on credit. Correct?` : `${r.customer}, ₹${r.amount} उधार। सही है?`;
  if (tool === 'confirm_credit') return r.status === 'saved'
    ? (en ? `Saved. ${r.customer} owes ₹${r.total_owed}.` : `लिख लिया। ${r.customer} पर कुल ₹${r.total_owed} बाकी।`)
    : (en ? 'Cancelled, nothing saved.' : 'रद्द किया, कुछ नहीं लिखा।');
  if (tool === 'record_repayment') return r.still_owed
    ? (en ? `${r.customer} paid ₹${r.paid}. ₹${r.still_owed} still due.` : `${r.customer} ने ₹${r.paid} दिए। ₹${r.still_owed} अभी बाकी।`)
    : (en ? `${r.customer}'s credit is cleared.` : `${r.customer} का पूरा उधार चुकता।`);
  if (tool === 'query_book' && r.total !== undefined) {
    const top = r.top_item ? (en ? ` Top seller: ${r.top_item[0]}, ${r.top_item[1]}.` : ` सबसे ज़्यादा ${r.top_item[0]}, ${r.top_item[1]}।`) : '';
    return en ? `₹${r.total} today: ₹${r.paytm_upi} on Paytm, ₹${r.cash} cash, ₹${r.udhaar_credit_given} credit.${top}`
      : `आज कुल ₹${r.total}: Paytm पर ₹${r.paytm_upi}, कैश ₹${r.cash}, उधार ₹${r.udhaar_credit_given}।${top}`;
  }
  if (tool === 'query_book' && r.owes) return r.owes.length
    ? (en ? 'Credit due: ' : 'उधार बाकी: ') + r.owes.map(o => `${o.name} ₹${o.owed}`).join(', ') + (en ? '.' : '।')
    : (en ? 'Nobody owes you money.' : 'किसी पर उधार नहीं है।');
  return null;
}

async function brain(body) {
  const book = body.book || M.newBook();
  const now = Date.now();
  const history = (body.history || []).slice(-6);
  const messages = [{ role: 'system', content: shopSystem(body.lang) }, ...history, { role: 'user', content: body.text }];
  if (book.confirm) messages.splice(1, 0, { role: 'system', content: `Staged credit waiting for yes/no: ${book.confirm.name} ₹${book.confirm.amount}.` });
  const actions = [];
  // Fast path: clear utterances run their tool in code first; the LLM only words the answer.
  const fast = fastPath(book, body.text);
  if (fast) {
    const id = 'fast_' + Date.now();
    const result = shopTool(book, fast.tool, fast.args, now);
    actions.push({ tool: fast.tool, args: fast.args, result, path: 'fast' });
    const said = phrase(fast.tool, result, body.lang);
    if (said) return { reply: said, book, actions };
    messages.push({ role: 'assistant', content: '', tool_calls: [{ id, type: 'function', function: { name: fast.tool, arguments: JSON.stringify(fast.args) } }] });
    messages.push({ role: 'tool', tool_call_id: id, content: JSON.stringify(result) });
  }
  for (let round = 0; round < 5; round++) {
    const msg = await chat(messages, SHOP_TOOLS, fast && round === 0 ? 'none' : (!fast && round === 0 ? 'required' : 'auto'));
    messages.push(msg);
    if (!msg.tool_calls || !msg.tool_calls.length) return { reply: (msg.content || '').trim(), book, actions };
    for (const tc of msg.tool_calls) {
      let args = {};
      try { args = JSON.parse(tc.function.arguments || '{}'); } catch { /* model sent bad JSON: tool reports it */ }
      const result = shopTool(book, tc.function.name, args, now);
      actions.push({ tool: tc.function.name, args, result });
      messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(result) });
    }
  }
  return { reply: '', book, actions };
}

// ---- the collection call agent ----
const CALL_TOOLS = [
  fn('send_payment_link', 'Send the customer an SMS with a Paytm payment link for the amount due (or a part of it).', { amount: { type: 'number' } }, ['amount']),
  fn('record_promise', 'Customer promised to pay on a day. Save it for the shopkeeper.', { when: { type: 'string', description: 'e.g. "Friday", "kal", "1 January"' }, amount: { type: 'number' } }, ['when']),
  fn('record_dispute', 'Customer says the amount is wrong or they already paid. The shopkeeper will check.', { reason: { type: 'string' } }, ['reason']),
  fn('opt_out', 'Customer asks not to be called again.', {}, []),
  fn('end_call', 'End the call after a polite goodbye.', {}, []),
];

function callSystem(c) {
  return `You are Munim, an AI assistant phoning a customer on behalf of the shop "${c.shop}". This is a polite reminder call about money owed.
Facts: customer "${c.name}", owes ₹${c.owed} to ${c.shop}, pending for ${c.days} days. This is reminder call number ${c.attempt || 1} (max 2).
Rules:
- First line: greet, say you are Munim, an AI assistant calling for ${c.shop}, and state the amount. Ask if you can send a Paytm link.
- Be warm and respectful like a neighbourhood shop, never threatening, never mention legal action, never shame.
- Never ask for a PIN, OTP, card or bank details. Payment happens only through the Paytm link with their own UPI PIN.
- If they agree: send_payment_link. If they can't pay now: offer a part payment link or record_promise for a date. If they say the amount is wrong or already paid: record_dispute and say the shop will check. If they say don't call: opt_out, apologise.
- After a clear outcome, say goodbye and call end_call.
- Speak in the customer's language (detected: ${c.lang || 'hi-IN'}); Hindi in Devanagari by default. One or two short sentences, under 30 words, digits with ₹.`;
}

async function callTurn(body) {
  const c = body.customer;
  const messages = [{ role: 'system', content: callSystem(c) }, ...(body.history || [])];
  if (!body.history || !body.history.length) messages.push({ role: 'user', content: '(The customer picked up the phone and said: "Hello?")' });
  const actions = [], spoken = [];
  const done = () => {
    const seen = new Set(); const uniq = actions.filter(a => !seen.has(a.tool) && seen.add(a.tool));
    let reply = spoken.join(' ').trim();
    if (reply.length < 25) { // model ended with a bare goodbye: say what was agreed
      const pr = uniq.find(a => a.tool === 'record_promise'), ln = uniq.find(a => a.tool === 'send_payment_link');
      const lead = pr ? `ठीक है ${c.name}, ${pr.args.when} का वादा दुकान को बता दूँगा।` : ln ? `${c.name}, Paytm लिंक भेज दिया है, अपने UPI PIN से ही भरें।` : uniq.some(a => a.tool === 'opt_out') ? 'माफ़ कीजिए, आगे से कॉल नहीं करेंगे।' : '';
      reply = `${lead} ${reply || 'धन्यवाद, नमस्कार।'}`.trim();
    }
    return { reply, actions: uniq, ended: uniq.some(a => a.tool === 'end_call') };
  };
  for (let round = 0; round < 4; round++) {
    const msg = await chat(messages, CALL_TOOLS);
    messages.push(msg);
    if (msg.content && msg.content.trim()) spoken.push(msg.content.trim());
    if (!msg.tool_calls || !msg.tool_calls.length) return done();
    for (const tc of msg.tool_calls) {
      let args = {};
      try { args = JSON.parse(tc.function.arguments || '{}'); } catch { /* ignore */ }
      actions.push({ tool: tc.function.name, args });
      messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify({ ok: true }) });
    }
  }
  return done();
}

// ---- http ----
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.md': 'text/plain; charset=utf-8' };
const MAX_BODY = 5 * 1024 * 1024; // 5 MB: about 2 minutes of 16 kHz audio
const readBody = req => new Promise((res, rej) => {
  const c = []; let n = 0;
  req.on('data', d => { n += d.length; if (n > MAX_BODY) { rej(new Error('body too large')); req.destroy(); } else c.push(d); });
  req.on('end', () => res(Buffer.concat(c))); req.on('error', rej);
});
const PUBLIC = new Set(['/index.html', '/app.js', '/munim.js', '/style.css', '/README.md']);
const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/api/health') { const L = llm(); return send(res, 200, { ai: !!(L && ENV.SARVAM_API_KEY), llm: !!L, voice: !!ENV.SARVAM_API_KEY, model: L ? L.name : null }); }
    if (req.method === 'POST' && url.pathname === '/api/stt') return send(res, 200, await stt(await readBody(req), url.searchParams.get('lang')));
    if (req.method === 'POST' && url.pathname === '/api/tts') { const b = JSON.parse(await readBody(req)); return send(res, 200, { audio: await tts(b.text, b.lang) }); }
    if (req.method === 'POST' && url.pathname === '/api/brain') return send(res, 200, await brain(JSON.parse(await readBody(req))));
    if (req.method === 'POST' && url.pathname === '/api/call') return send(res, 200, await callTurn(JSON.parse(await readBody(req))));
    // static files: only the app's own files, never .env or .git
    const rel = url.pathname === '/' ? '/index.html' : url.pathname;
    if (!PUBLIC.has(rel)) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(rel)] || 'application/octet-stream' });
    fs.createReadStream(path.join(__dirname, rel)).pipe(res);
  } catch (e) {
    console.error(e.message);
    send(res, 500, { error: e.message });
  }
}).listen(PORT, ENV.HOST || '127.0.0.1', () => console.log(`Munim on http://localhost:${PORT}  AI: ${llm() && ENV.SARVAM_API_KEY ? 'on (' + llm().name + ')' : 'off, add keys to .env'}`));
