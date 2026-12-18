# Munim: every shop's AI munim

**Speak the sale. Paytm matches the payment. Every payment now shows what was bought.**

Team Tatyavinchu (Rujal, Hassan, Vaishnavi) · Paytm Build for India AI Hackathon, Bengaluru · Theme: Payments

Munim is a voice feature for the Paytm for Business app and the Paytm Soundbox. It is built for small-town shops that have no billing machine.

- **Speak the sale.** The shopkeeper says "two Maggi, one Parle-G". When the customer's UPI payment for that amount arrives, Munim saves it with those items. Paytm now knows what was sold, not just how much was paid.
- **Cash and credit too.** The shopkeeper can also speak cash sales ("three chai, cash") and credit ("Sharma ji, 340 on credit"). Munim reads each amount back and waits for a "yes" before saving it.
- **Ask out loud.** "Today's sales?" gets a spoken answer that splits the day into Paytm, cash and credit.
- **Credit collects itself.** If credit is unpaid, the customer gets an SMS with a Paytm link on day 7. On day 15 an AI agent calls them, makes at most 2 calls, and stops if they say no.

## Run it

**Live AI mode** (Sarvam speech + OpenAI tool-calling):

```bash
cp .env.example .env      # add OPENAI_API_KEY and SARVAM_API_KEY
node server.js            # no npm install needed (Node 18+)
open http://localhost:8787
```

**Offline mode:** open the GitHub Pages link, or `index.html`, with no keys. It uses a rule-based parser and the browser's built-in voice, so judges can try it anywhere.

Press **▶ Guided demo** to watch the whole story play out in the shop scene. You can also hold the mic and talk as the shopkeeper in any language.

## How the AI works

1. **Hear:** you hold the mic. The audio goes to Sarvam `saaras:v4` in `codemix` mode, which auto-detects the language and handles Hinglish.
2. **Understand and act:** an OpenAI model gets the words and calls tools: `record_sale`, `record_credit` → `confirm_credit`, `record_repayment`, `set_price`, `query_book`. **The tools run in code (`munim.js`). The model never computes a number.** Every tool call is shown in the "AI trace" panel.
3. **Answer:** the reply comes back in the same language and is spoken by Sarvam `bulbul:v4-flash`.
4. **Match:** when a UPI payment arrives, code matches it to the order spoken in the last 2 minutes with the same amount. The payment becomes an itemised bill.
5. **Collect:** on day 7 the customer gets an SMS with a Paytm link. On day 15 an AI agent calls them. The judge plays the customer by holding the mic and talking. The agent can `send_payment_link`, `record_promise`, `record_dispute`, `opt_out` or `end_call`. It never asks for a PIN or OTP and never threatens.

## What is real and what is simulated

| Real | Simulated | In production |
|---|---|---|
| Speech-to-text (Sarvam), the LLM brain with tools (OpenAI), text-to-speech (Sarvam) | The UPI payment (a button) | Paytm Soundbox / payment webhook |
| The AI collection call conversation | The phone line (it runs in the browser) | LiveKit Agents + telephony (Exotel/Plivo) |
| The book, UPI-to-item matching, the reminder schedule | SMS | DLT-registered SMS / WhatsApp with Paytm link |

## Files

- `index.html`, `style.css`, `app.js`: the animated shop, 3D Soundbox, book and AI call
- `server.js`: zero-dependency Node server for Sarvam STT/TTS and the OpenAI tool-calling brain and call agent
- `munim.js`: the core logic that both the AI tools and offline mode use (book, UPI matching, reminder schedule, rule parser)
- `test.js`: checks for the core logic. Run with `node test.js`.

*Prototype built for a hackathon. Not a Paytm product.*
