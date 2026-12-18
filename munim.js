// Munim core: parse what the shopkeeper says, keep the book, match UPI payments to spoken items.
// Pure logic, no DOM. Used by index.html and by test.js (node).

const CATALOG = [
  { name: 'Maggi', price: 15, aliases: ['maggi', 'maggie', 'magi', 'मैगी'] },
  { name: 'Parle-G', price: 10, aliases: ['parle-g', 'parle g', 'parleg', 'parle ji', 'parle', 'पारले जी', 'पारले', 'पार्ले'] },
  { name: 'Chai', price: 10, aliases: ['chai', 'tea', 'चाय'] },
  { name: 'Milk', price: 30, aliases: ['milk', 'doodh', 'dudh', 'दूध'] },
  { name: 'Bread', price: 40, aliases: ['bread', 'ब्रेड'] },
  { name: 'Eggs', price: 7, aliases: ['eggs', 'egg', 'anda', 'ande', 'अंडे', 'अंडा'] },
  { name: 'Sugar', price: 45, aliases: ['sugar', 'cheeni', 'chini', 'चीनी'] },
  { name: 'Soap', price: 35, aliases: ['soap', 'sabun', 'साबुन'] },
  { name: 'Bhaji', price: 20, aliases: ['bhaji', 'sabzi', 'sabji', 'भाजी', 'सब्जी', 'सब्ज़ी'] },
];

const NUM_WORDS = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, saat: 7, aath: 8, nau: 9, das: 10,
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10,
};

const MATCH_WINDOW_MS = 2 * 60 * 1000; // a UPI payment is matched to an order spoken in the last 2 minutes

function normalise(text) {
  let t = (text || '').toLowerCase()
    .replace(/[०-९]/g, d => String('०१२३४५६७८९'.indexOf(d)))
    .replace(/₹|\brs\.?|\brupees?\b|रुपये|रुपए/g, ' ')
    .replace(/(\d),(\d)/g, '$1$2')
    .replace(/[.,!?;:"]/g, ' ');
  // item aliases -> one token each, longest first so "parle g" wins over "parle"
  const all = [];
  CATALOG.forEach((it, i) => it.aliases.forEach(a => all.push([a, i])));
  all.sort((x, y) => y[0].length - x[0].length);
  for (const [a, i] of all) t = t.split(a).join(` §${i} `);
  return t.replace(/\s+/g, ' ').trim();
}

const has = (t, re) => re.test(t);
const RE = {
  sales: /today'?s? sales|sales today|how much .*(sold|sell|sale)|kitna bika|कितना बिका|aaj ki bikri|आज की बिक्री|^sales$/,
  owes: /who owes|credit list|kis ?ka udh?aa?r|udh?aa?r list|किसका उधार|उधार किसका|kaun.*(baaki|baki)/,
  yes: /^(yes|yeah|haan|haa|han|ha|ok|okay|sahi|correct|bilkul|हाँ|हां|हा|ठीक|सही|बिल्कुल)(\s+(ji|जी|sahi|सही|hai|है|correct|theek|ठीक|bilkul))*$/,
  no: /^(no|nahi|nahin|nope|नहीं|ना)$/,
  repay: /\b(paid|returned|diye|diya|de diye|de diya|jama)\b|दिए|दिया|जमा|लौटा/,
  credit: /credit|udh?aa?r|baa?ki|khate|khata|उधार|बाकी|खाते|खाता/,
  cash: /\bcash\b|nakad|naqad|कैश|नकद|नगद/,
};

function firstNumber(tokens) {
  for (const w of tokens) {
    if (/^\d+$/.test(w)) return Number(w);
  }
  // "likh do" / "de do": a 'do' right after a verb is the verb ending, not the number 2.
  for (let i = 0; i < tokens.length; i++) if (NUM_WORDS[tokens[i]] !== undefined && !(['do', 'दो'].includes(tokens[i]) && ['likh', 'लिख', 'de', 'दे', 'kar', 'कर'].includes(tokens[i - 1]))) return NUM_WORDS[tokens[i]];
  return null;
}

function nameBefore(tokens) {
  const out = [];
  for (const w of tokens) {
    if (/^\d+$/.test(w) || NUM_WORDS[w] !== undefined || w.startsWith('§')) break;
    if (RE.credit.test(w) || RE.repay.test(w) || ['on', 'ne', 'ने', 'ka', 'का', 'ke', 'के', 'has', 'have', 'mein', 'me', 'में', 'likh', 'लिख', 'do', 'दो', 'diya', 'add', 'bhaiya', 'bhaiyya', 'bhai', 'भैया', 'भाई'].includes(w)) continue;
    out.push(w);
  }
  const ji = out.length > 1 && (out[out.length - 1] === 'ji' || out[out.length - 1] === 'जी');
  const core = ji ? out.slice(0, -1) : out;
  if (!core.length) return null;
  const nm = core.map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
  return ji ? nm + ' ji' : nm;
}

function parseItems(tokens) {
  const items = [];
  let qty = null;
  for (const w of tokens) {
    if (/^\d+$/.test(w)) qty = Number(w);
    else if (NUM_WORDS[w] !== undefined) qty = NUM_WORDS[w];
    else if (w.startsWith('§')) {
      const it = CATALOG[Number(w.slice(1))];
      const q = qty || 1;
      const found = items.find(x => x.name === it.name);
      if (found) found.qty += q; else items.push({ name: it.name, qty: q, price: it.price });
      qty = null;
    }
  }
  return items;
}

// -> { intent, ... }  intents: sales | owes | yes | no | credit | repay | sale | unknown
function parse(text) {
  const t = normalise(text);
  const tokens = t.split(' ').filter(Boolean);
  if (!tokens.length) return { intent: 'unknown' };
  if (has(t, RE.sales)) return { intent: 'sales' };
  if (has(t, RE.owes)) return { intent: 'owes' };
  if (has(t, RE.yes)) return { intent: 'yes' };
  if (has(t, RE.no)) return { intent: 'no' };

  const items = parseItems(tokens);
  if (!items.length && has(t, RE.repay)) {
    const name = nameBefore(tokens), amount = firstNumber(tokens);
    if (name && amount) return { intent: 'repay', name, amount };
  }
  if (!items.length && has(t, RE.credit)) {
    const name = nameBefore(tokens), amount = firstNumber(tokens);
    if (name && amount) return { intent: 'credit', name, amount };
  }
  const cash = has(t, RE.cash);
  if (items.length) {
    const total = items.reduce((s, x) => s + x.qty * x.price, 0);
    return { intent: 'sale', items, total, cash };
  }
  if (cash) {
    const amount = firstNumber(tokens);
    if (amount) return { intent: 'sale', items: [], total: amount, cash: true };
  }
  return { intent: 'unknown' };
}

function itemsText(items) {
  return items.map(x => `${x.qty} ${x.name}`).join(', ');
}

// ---- the book ----
function newBook() {
  return { day: 0, entries: [], pending: [], customers: {}, seq: 1 };
}

function addEntry(book, e) {
  e.id = book.seq++;
  e.day = book.day;
  book.entries.push(e);
  return e;
}

// A UPI payment arrives (from the Paytm QR). Match it to a spoken order of the same amount.
function receiveUpi(book, amount, now, payer) {
  // a credit customer paying through their reminder link
  if (payer && book.customers[payer] && book.customers[payer].owed > 0) {
    return repay(book, payer, amount, 'upi');
  }
  const i = book.pending.findIndex(p => p.total === amount && now - p.ts <= MATCH_WINDOW_MS);
  if (i >= 0) {
    const order = book.pending.splice(i, 1)[0];
    const e = addEntry(book, { type: 'upi', amount, items: order.items, matched: true, ts: now });
    return { kind: 'matched', entry: e };
  }
  const e = addEntry(book, { type: 'upi', amount, items: [], matched: false, ts: now });
  return { kind: 'unmatched', entry: e };
}

function addCredit(book, name, amount, now) {
  const c = book.customers[name] || (book.customers[name] = { name, owed: 0, since: book.day, sms: false, calls: 0, optOut: false, promise: null });
  if (c.owed === 0) { c.since = book.day; c.sms = false; c.calls = 0; c.promise = null; }
  c.owed += amount;
  addEntry(book, { type: 'credit', amount, name, items: [], ts: now });
  return c;
}

function repay(book, name, amount, via, now) {
  const c = book.customers[name];
  if (!c) return { kind: 'unknown-customer' };
  const paid = Math.min(amount, c.owed);
  c.owed -= paid;
  const e = addEntry(book, { type: 'repay', amount: paid, name, via, items: [], ts: now || Date.now() });
  return { kind: c.owed === 0 ? 'cleared' : 'part', entry: e, customer: c };
}

function todaySummary(book) {
  const today = book.entries.filter(e => e.day === book.day);
  const sum = type => today.filter(e => e.type === type).reduce((s, e) => s + e.amount, 0);
  const upi = sum('upi') + today.filter(e => e.type === 'repay' && e.via === 'upi').reduce((s, e) => s + e.amount, 0);
  const cash = sum('cash') + today.filter(e => e.type === 'repay' && e.via !== 'upi').reduce((s, e) => s + e.amount, 0);
  const credit = sum('credit');
  const counts = {};
  today.forEach(e => (e.items || []).forEach(x => { counts[x.name] = (counts[x.name] || 0) + x.qty; }));
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0] || null;
  return { total: upi + cash + credit, upi, cash, credit, top };
}

// Move the clock one day. Returns reminder actions due: [{type:'sms'|'call', customer}]
const SMS_DAY = 7, CALL_DAY = 15, MAX_CALLS = 2;
function advanceDay(book) {
  book.day += 1;
  const due = [];
  for (const c of Object.values(book.customers)) {
    if (c.owed <= 0 || c.optOut) continue;
    const age = book.day - c.since;
    if (age >= SMS_DAY && !c.sms) { c.sms = true; due.push({ type: 'sms', customer: c }); }
    else if (age >= CALL_DAY && c.calls < MAX_CALLS && (c.calls === 0 || age >= CALL_DAY + 7)) {
      c.calls += 1; due.push({ type: 'call', customer: c });
    }
  }
  return due;
}

// ---- helpers used by the AI tools (server.js) ----
function priceOf(book, name) {
  const key = name.toLowerCase();
  if (book.prices && book.prices[key] !== undefined) return { name, price: book.prices[key] };
  const t = normalise(name);
  const m = t.match(/§(\d+)/);
  if (m) {
    const it = CATALOG[Number(m[1])];
    const p = book.prices && book.prices[it.name.toLowerCase()];
    return { name: it.name, price: p !== undefined ? p : it.price };
  }
  return null;
}

function findCustomer(book, name) {
  const k = s => s.toLowerCase().replace(/\s+(ji|जी)$/, '').trim();
  return Object.keys(book.customers).find(n => k(n) === k(name)) || null;
}

function itemSales(book, days) {
  const from = book.day - (days || 1) + 1;
  const counts = {};
  book.entries.filter(e => e.day >= from).forEach(e => (e.items || []).forEach(x => { counts[x.name] = (counts[x.name] || 0) + x.qty; }));
  return counts;
}

const api = { CATALOG, parse, priceOf, findCustomer, itemSales, normalise, itemsText, newBook, addEntry, receiveUpi, addCredit, repay, todaySummary, advanceDay, MATCH_WINDOW_MS, SMS_DAY, CALL_DAY };
if (typeof module !== 'undefined') module.exports = api;
else window.Munim = api;
