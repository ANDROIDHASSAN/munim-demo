// node test.js  — checks the parser, the UPI matching and the reminder schedule
const assert = require('assert');
const M = require('./munim.js');

let p = M.parse('Two Maggi, one Parle-G, cash');
assert.deepStrictEqual([p.intent, p.total, p.cash], ['sale', 40, true]);
p = M.parse('do maggi ek parle g');
assert.deepStrictEqual([p.intent, p.total, p.cash, M.itemsText(p.items)], ['sale', 40, false, '2 Maggi, 1 Parle-G']);
p = M.parse('दो मैगी एक पारले जी कैश');
assert.deepStrictEqual([p.intent, p.total, p.cash], ['sale', 40, true]);
p = M.parse('Sharma ji, 340 on credit');
assert.deepStrictEqual([p.intent, p.name, p.amount], ['credit', 'Sharma ji', 340]);
p = M.parse('Sharma ji 340 udhaar');
assert.deepStrictEqual([p.intent, p.name, p.amount], ['credit', 'Sharma ji', 340]);
p = M.parse('Sharma ji ne 200 diye');
assert.deepStrictEqual([p.intent, p.name, p.amount], ['repay', 'Sharma ji', 200]);
assert.strictEqual(M.parse("Today's sales?").intent, 'sales');
assert.strictEqual(M.parse('aaj kitna bika').intent, 'sales');
assert.strictEqual(M.parse('आज कितना बिका').intent, 'sales');
assert.strictEqual(M.parse('haan').intent, 'yes');
assert.strictEqual(M.parse('Haan, sahi hai').intent, 'yes');
p = M.parse('Sharma ji ke khate mein 340 likh do');
assert.deepStrictEqual([p.intent, p.name, p.amount], ['credit', 'Sharma ji', 340]);
assert.strictEqual(M.parse('Do Maggi aur ek Parle-G').total, 40);
assert.strictEqual(M.parse('50 cash').total, 50);
assert.strictEqual(M.parse('hello there').intent, 'unknown');

// UPI matching
const b = M.newBook();
const t0 = 1_000_000;
b.pending.push({ total: 40, items: [{ name: 'Maggi', qty: 2, price: 15 }, { name: 'Parle-G', qty: 1, price: 10 }], ts: t0 });
assert.strictEqual(M.receiveUpi(b, 30, t0 + 5000).kind, 'unmatched');     // wrong amount
assert.strictEqual(M.receiveUpi(b, 40, t0 + 10000).kind, 'matched');
assert.strictEqual(b.pending.length, 0);
b.pending.push({ total: 15, items: [], ts: t0 });
assert.strictEqual(M.receiveUpi(b, 15, t0 + M.MATCH_WINDOW_MS + 1).kind, 'unmatched'); // too late

// credit + reminders: SMS on day 7, call on day 15, cleared by UPI link
M.addCredit(b, 'Sharma ji', 340, t0);
const log = [];
for (let d = 1; d <= 15; d++) M.advanceDay(b).forEach(a => log.push(`${b.day}:${a.type}`));
assert.deepStrictEqual(log, ['7:sms', '15:call']);
assert.strictEqual(M.receiveUpi(b, 340, t0, 'Sharma ji').kind, 'cleared');
assert.strictEqual(b.customers['Sharma ji'].owed, 0);
assert.strictEqual(M.todaySummary(b).upi, 340); // paid today, via UPI
for (let d = 1; d <= 30; d++) assert.deepStrictEqual(M.advanceDay(b), []); // no reminders once paid
// customer speaks at the counter
assert.strictEqual(M.parse('Bhaiya do Maggi aur ek Parle-G dena').total, 40);
assert.deepStrictEqual(M.parse('Bhaiya Sharma ji ke khate mein 340 likh do'), { intent: 'credit', name: 'Sharma ji', amount: 340 });
assert.strictEqual(M.parse('Sharma ji ke khate mein likh do').intent, 'unknown'); // "likh do" is not ₹2
console.log('all checks passed');
