# Munim: every shop's AI munim

**Speak the sale. Paytm matches the payment. Every payment now shows what was bought.**

Team Tatyavinchu (Rujal, Hassan, Vaishnavi) · Paytm Build for India AI Hackathon, Bengaluru · Theme: Payments

Munim is a voice feature for the Paytm for Business app and the Paytm Soundbox. It is built for small-town shops that have no billing machine.

- **Speak the sale.** The shopkeeper says "two Maggi, one Parle-G". When the customer's UPI payment for that amount arrives, Munim saves it with those items. Paytm now knows what was sold, not just how much was paid.
- **Cash and credit too.** The shopkeeper can also speak cash sales ("three chai, cash") and credit ("Sharma ji, 340 on credit"). Munim reads each amount back and waits for a "yes" before saving it.
- **Ask out loud.** "Today's sales?" gets a spoken answer that splits the day into Paytm, cash and credit.
- **Credit collects itself.** If credit is unpaid, the customer gets an SMS with a Paytm link on day 7. On day 15 an AI agent calls them, makes at most 2 calls, and stops if they say no.

## Run the demo

Open `index.html` in **Google Chrome**. You need no server, no install and no API key.

1. Press the mic and say *"two Maggi, one Parle-G"*. You can also tap a chip or type it.
2. On the customer's phone, tap **Pay with UPI** (₹40 is already filled in). The Soundbox answers: "Received ₹40 on Paytm. Matched: 2 Maggi, 1 Parle-G."
3. Say *"Sharma ji, 340 on credit"*, then *"yes"*.
4. Ask *"Today's sales?"*.
5. Click **+7 days**. Sharma ji gets an SMS with a pay link. Click **+7 days** again and then **Next day**. On day 15 the AI call rings on the customer's phone.
6. Pick a reply on the call, then pay from the link. The Soundbox says "Sharma ji's credit cleared."

You can switch **I speak** to हिंदी and talk in Hindi, for example "दो मैगी एक पारले जी". You can also switch **Munim answers** to हिंदी.

## What is real and what is simulated

| Working code | Simulated in this demo | Production plan |
|---|---|---|
| Voice input through Chrome speech recognition (en-IN, hi-IN) | The UPI payment, a button on the "customer's phone" | A Paytm Soundbox or payment webhook sends the payment event |
| Spoken replies through the browser's text-to-speech | SMS | DLT-registered SMS or WhatsApp with a Paytm payment link |
| Parsing items, credit, repayments and questions in English, Hinglish and Hindi | The phone call | A voice agent (LiveKit Agents with Indic speech-to-text and text-to-speech) on a telephony line |
| Matching a UPI payment to the order spoken in the last 2 minutes with the same amount | The item catalog and prices | The shop's own catalog, learned from what it sells |
| The book, today's summary, and the reminder schedule (day 7 SMS, day 15 call, max 2 calls, opt-out) | | |

The demo parser uses rules so that it runs offline with no API key. In production, a language model handles free-form speech, new item names and noisy audio. Code still computes every total, and the AI never moves money or asks for a PIN.

## Files

- `index.html`: the demo (Soundbox, book, customer's phone)
- `munim.js`: the core logic (parser, book, UPI matching, reminder schedule)
- `test.js`: checks for the core logic. Run with `node test.js`.

*Prototype built for a hackathon. Not a Paytm product.*
