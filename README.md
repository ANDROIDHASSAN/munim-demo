<div align="center">

# Munim: every shop's AI munim

**Speak the sale. Paytm matches the payment. Every payment now shows what was bought.**

[▶ Watch the 75-second video](media/munim-demo-video.mp4) · [Try the live demo](https://androidhassan.github.io/munim-demo/) · [Run it with real AI](#run-it)

<a href="media/munim-demo-video.mp4"><img src="media/poster.jpg" alt="Munim demo video: a shopkeeper says two Maggi, one Parle-G and the UPI payment becomes an itemised bill" width="760"></a>

Team **Tatyavinchu** (Rujal, Hassan, Vaishnavi) · Paytm Build for India AI Hackathon, Bengaluru · Theme: **Payments**

</div>

---

## The problem

A small-town kirana shop takes payments three ways: UPI, cash and credit (*udhaar*). Paytm sees only the UPI part, and even there it sees only an amount, like "₹40 received". It does not know what was sold.

- The shopkeeper has **no billing machine**, so there is no record of items.
- **Cash and credit are invisible**, so the shop looks smaller than it is when it asks for a loan.
- **Credit is tracked in a notebook** and is collected by awkward follow-ups, or not at all.

## The idea

Munim is a voice feature for the **Paytm for Business app and the Paytm Soundbox**. The Soundbox already sits on the counter, so Munim listens to what is said there, in Hindi, English or a mix. **The shopkeeper does not have to dictate anything.** When a customer says "bhaiya, do Maggi dena", that is enough.

| Said at the counter | Munim does |
|---|---|
| Customer: "Bhaiya, do Maggi, ek Parle-G dena" | Books an order for ₹40 and waits. When a ₹40 UPI payment arrives within 2 minutes, it saves the payment **with the items**. |
| Customer: "Teen chai, cash" | Saves a cash sale of ₹30. |
| Customer: "Bhaiya, Sharma ji ke khate mein 340 likh do" | Writes it in the credit book, asks the shopkeeper "₹340 on Sharma ji, right?" and saves only after a "haan". From then on, reminders run on their own. |
| Shopkeeper: "Aaj kitna becha?" | Answers aloud: Paytm UPI, cash and credit for today, and the top item. |
| *(nothing, the credit is unpaid)* | Day 7: SMS with a Paytm link. Day 15: an **AI agent calls** the customer, at most 2 calls, and stops if they say no. |

**What Paytm gets:** every UPI payment becomes an itemised bill, cash and credit become visible, and credit gets collected through Paytm links. That is better data for loans, and more trust.

## How the AI works

```
 hold mic ──▶ Sarvam saaras:v4 (speech → text, codemix, auto language)
                     │
                     ▼
           fast path in code ──── clear phrase? ──▶ act + fixed reply (3–50 ms)
                     │ no
                     ▼
           LLM with tools (sarvam-105b, or Azure OpenAI / OpenAI)
           record_sale · record_credit → confirm_credit · record_repayment
           set_price · query_book
                     │  tools run in munim.js; the model never computes a number
                     ▼
           reply in the same language ──▶ Sarvam bulbul:v4-flash (text → speech)
```

1. **Hear.** In production the Soundbox listens at the counter. In this demo you hold the mic and speak as the customer or the shopkeeper. Sarvam `saaras:v4` in `codemix` mode turns it into text and handles Hinglish.
2. **Understand.** Clear phrases ("do Maggi ek Parle-G", "haan") are handled by a rule parser in code, which is fast and never wrong about numbers. Anything free-form goes to an LLM that must call a tool.
3. **Act in code.** Every tool runs in [`munim.js`](munim.js). Prices come from the shop's catalog, totals are added in code, and the server rejects bad quantities, prices or amounts from the model. Each tool call shows up in the **AI trace** panel.
4. **Match.** When a UPI payment arrives, code matches it to the spoken order with the same amount from the last 2 minutes.
5. **Collect.** On day 15 an AI call agent talks to the customer. You play the customer by holding the mic. The agent has 5 tools: `send_payment_link`, `record_promise`, `record_dispute`, `opt_out` and `end_call`. It never asks for a PIN or OTP and never threatens.

## What is real and what is simulated

| Real in this demo | Simulated | In production |
|---|---|---|
| Speech-to-text and text-to-speech (Sarvam) | The UPI payment (a button) | Paytm Soundbox / payment webhook |
| The LLM brain with tool calling | The phone line (runs in the browser) | Telephony agent (e.g. LiveKit + Exotel/Plivo) |
| The AI collection call conversation | SMS | DLT-registered SMS / WhatsApp with Paytm link |
| The book, UPI-to-item matching, reminder schedule | Shop catalog (9 items) | Shop's own catalog, learnt from speech |

## Run it

**1. In the browser, no keys** — open **https://androidhassan.github.io/munim-demo/** and press **▶ Guided demo**. Offline mode uses the rule parser and the browser's own voice, so it works anywhere.

**2. With real AI** — Node 18+ and a Sarvam key. No `npm install`.

```bash
git clone https://github.com/ANDROIDHASSAN/munim-demo && cd munim-demo
cp .env.example .env        # add SARVAM_API_KEY (Azure OpenAI / OpenAI optional)
node server.js              # http://localhost:8787
```

Open http://localhost:8787, press **▶ Guided demo**, or hold the mic and talk as the shopkeeper. Things to try:

- "Bhaiya, do Maggi aur ek Parle-G dena" → then press the UPI button for ₹40
- "Verma ji ko do doodh udhaar" → "haan"
- "Aaj kitna becha?" · "Kisne paise dene hain?"
- Press **Next day ›** until day 15, then take the AI call as the customer: "Friday ko de dunga"

**3. Tests**

```bash
node test.js                # → all checks passed
```

## Safety and trust

- **Code does the maths.** Totals, matching and reminders are deterministic. The model picks a tool; it never invents a price or a total.
- **Privacy at the counter.** Only shop talk (items, amounts, credit) is turned into the book. No audio is stored, and a light on the Soundbox shows when Munim is listening.
- **Read-back before credit.** Credit is saved only after the shopkeeper confirms.
- **Respectful collection.** SMS on day 7, a call on day 15, at most 2 calls, opt-out honoured, no PIN/OTP requests, no threats. Disputes are recorded, not argued.
- **Designed for RBI, NPCI and DPDP rules.** Reminders need consent, customers can opt out, and API keys stay on the server, never in the browser.
- **Locked-down server.** It serves only the app's files, binds to localhost and caps request size.

## Files

| File | What it does |
|---|---|
| [`index.html`](index.html), [`style.css`](style.css), [`app.js`](app.js) | Animated shop scene, 3D Soundbox, book, AI call screen, guided demo, offline fallback |
| [`server.js`](server.js) | Zero-dependency Node server: Sarvam STT/TTS, the tool-calling brain and the call agent |
| [`munim.js`](munim.js) | Core logic shared by the AI tools and offline mode: book, UPI matching, reminders, rule parser |
| [`test.js`](test.js) | Checks for the core logic |
| [`media/`](media) | Demo video and poster |

## Team Tatyavinchu

Rujal · Hassan · Vaishnavi

<sub>Hackathon prototype with made-up data. Not a Paytm product and not affiliated with Paytm.</sub>
