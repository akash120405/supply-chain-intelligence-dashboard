# Northstar Supply Chain Intelligence

A chat-driven supply-chain analytics dashboard inspired by the dark, scroll-led visual language of [StringTune](https://string-tune.fiddle.digital/). The logistics route and warehouse network replace the reference site's sword artwork.

## Start the app

Requirements: Node.js 20 or later. There are no third-party package dependencies.

1. Copy `.env.example` to `.env` in this folder.
2. Add your own **replacement** Groq and/or Gemini API key to `.env`. Keep `.env` private and never commit it.
3. From this folder, run `npm start`.
4. Open `http://127.0.0.1:4173`.
5. Select **Explore the demo** on the login page. No username or password is required for this prototype.

The sign-in form is presentation-only; it is not account authentication. The local server binds to `127.0.0.1` and does not create user accounts.

## Chat automation

The assistant can navigate dashboard views, change supported filters, summarize visible metrics, and download CSV reports. With a provider configured and the **Share dashboard summary with AI** control enabled, it can also answer open-ended questions and choose among those local dashboard actions using Groq or Gemini function calling.

The AI sharing control is off by default. When enabled, the chat prompt, recent chat context, dashboard aggregates, and a compact top-products/top-suppliers summary are sent to the selected provider. CSV source rows stay in the browser; they are not uploaded to the AI provider. The app does not connect to Power BI, ERP, procurement, or other external systems, and it cannot perform external business transactions.

Without an API key or AI sharing consent, local chat commands can still open views, apply simple filters, summarize key metrics, and export reports. Provider readiness is shown in the chat panel.

## Load your data

Use the chat panel's **Load CSV** button. Files are processed locally in the browser and must be under 5 MB. The importer recognizes common product, category, supplier, revenue, inventory, units, supplier-risk, lead-time, date, delivery, COGS, DSI, and stockout column names. Select whether monetary values are in USD or USD millions before loading. Upload a date column to enable date-range trends.

The supplied dashboard values are illustrative sample data. CSV fields are inferred from column names; review the detected columns and units before relying on the displayed calculations. Missing inputs are shown as unavailable where supported.

## Vercel deployment

Deploy the project folder to Vercel with `index.html`, `api/`, and `lib/` at the project root. Do not upload `.env`. In the Vercel project's **Settings → Environment Variables**, add a replacement provider key as an encrypted variable for Production (`GROQ_API_KEY` or `GEMINI_API_KEY`), then redeploy. The dashboard checks `/api/status` and shows whether a live provider is available. `/api/chat` keeps the provider key on the server.

## Dashboard views

- **Executive summary:** revenue, inventory, turnover, delivery, supplier exposure, and trend
- **Revenue & demand:** category contribution and ABC product classification
- **Inventory health:** inventory allocation, days on hand, stockout and overstock signals
- **Supplier risk:** supplier exposure, risk-versus-revenue plot, and searchable table

## Provider setup

`.env.example` lists supported settings:

```env
AI_DEFAULT_PROVIDER=groq
GROQ_API_KEY=
GROQ_MODEL=openai/gpt-oss-20b
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.8-flash
PORT=4173
```

Keys stay server-side and are never returned by `/api/status`. If an API key was posted in chat or otherwise exposed, revoke it with its provider and configure a replacement in `.env`.
