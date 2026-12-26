<div align="center">
  <img src="public/assets/logo.svg" width="72" alt="SaafRahe logo" />
  <h1>SaafRahe</h1>
  <p><strong>Making cleanliness last.</strong></p>
  <p>Community waste reporting, independent verification and follow-up in Karachi</p>
  <p><a href="#quick-start">Quick start</a> · <a href="DEMO.md">Demo walkthrough</a> · <a href="#testing">Testing</a> · <a href="CHECKLIST.md">Pilot checklist</a></p>
</div>

## Did the neighborhood stay clean?

A crew clears the entrance to Qalandaria Park. An auditor checks the disposal receipt. A week later, the entrance looks clean. **Would you close the case?**

SaafRahe records what happened between visits and checks the neighboring street. In the included simulation, those extra observations change the answer.

| Inspection | Park entrance | Adjacent street |
|---|---|---|
| After 24 hours | Clear | Clear |
| Day 2, extra visit | Waste returned | Clear |
| Day 7 | Clear | Waste present |

The entrance was clear on **2 of 3 visits**. Both locations were clear together on **1 of 3**. The observations justify investigating the nearby pile. They cannot establish who left it or whether anyone moved the original waste.

This project explores the **Saaf Karachi** challenge from CodeStorm Karachi 2026, using Qalandaria Park in North Nazimabad as its setting.

> **Local simulation only.** All people, service agreements, prices, receipts and outcomes are fictional. No real pickups, payments or identity checks take place. The v2.0 interface and screenshots still use the original project name, **Phir Se Karachi**.

## How it works

1. **Report a public location.** Residents choose a landmark and describe the waste. A coordinator can record phone or in-person observations. Matching reports are grouped to reduce duplicate work.
2. **Check whether collection is possible.** The coordinator reviews funding, partner availability, vehicle eligibility and destination acceptance. Reporting and inspections remain available when collection is paused.
3. **Verify the assignment.** Residents can compare a time-limited reference with the crew alias, vehicle, landmark and pickup window. Workers can decline unsafe jobs. A valid reference alone cannot establish personal identity.
4. **Reconcile the load.** An auditor compares the receipt with a separate demo register. Multiple measured stops can share one receipt. Corrected and shared receipts require a second reviewer, alongside a random sample of other approvals.
5. **Investigate a return.** The coordinator records evidence, an alternative explanation and a proposed action. A reviewer can support the finding or request more evidence.
6. **Evaluate the change.** Record what was implemented and inspect both locations after 24 hours and on days 7, 30 and 90. Extra visits count. Missed checks remain unknown.

## Product preview

| Neighborhood dashboard | Intervention follow-up |
|---|---|
| [![Neighborhood results showing one clear paired visit out of three](evidence/outcomes.png)](evidence/outcomes.png) | [![Reviewed action and inspection results](evidence/intervention.png)](evidence/intervention.png) |

[Mobile reporting](evidence/resident-mobile.png) · [Monitoring mode](evidence/monitoring-mobile.png) · [Funding calculator](evidence/funding.png) · [Receipt review](evidence/receipt-review.png)

## Quick start

Use **Node.js 24**, npm and a writable project directory. The first run downloads dependencies and a MongoDB executable. The app starts a private single-node replica set automatically.

From the repository root in Windows PowerShell, run the following commands.

```powershell
Copy-Item .env.example .env
npm ci --ignore-scripts
npm run story
```

On macOS or Linux, use `cp .env.example .env` for the first command. Keep your existing `.env` if you have already configured the project.

Open [the local workspace](http://127.0.0.1:3000/app), select **omar** and use the prefilled demo password. Open **QP-101** to inspect the original cleanup, then **QP-102** to investigate the return.

The story starts on day seven in a temporary database. Stop it with Ctrl+C. Running it again restores the same starting scenario.

### Demo accounts

All fictional accounts use `ParkDemo26!`. Use separate browser profiles for simultaneous sessions and refresh after another role makes a change.

| Account | Role | What to try |
|---|---|---|
| `sana`, `zara` | Resident | Report waste or raise a private concern |
| `omar` | Coordinator | Test funding, assign work and investigate recurring waste |
| `ali`, `noor` | Worker | Record a pickup, request support or correct a receipt |
| `hina`, `sadia` | Auditor | Verify receipts, inspect sites and review each other’s decisions |
| `bilal` | Unapproved applicant | Confirm that job access is denied |

### Start a persistent demo

Stop the story first. Keep ports 3000 and 27941 available.

```bash
npm run build
npm start
```

The first launch creates a local database under `.data/demo`. To enable simulated pickups, sign in as Omar and save a funded monthly scenario. With the example costs, 150 contributing households at PKR 300 each cover PKR 45,000 per month. At 100 households, the calculator shows a PKR 15,000 shortfall. These are illustrative assumptions.

| Command | Purpose |
|---|---|
| `npm run dev` | Build and launch the development proxy on port 5173 |
| `npm run seed` | Initialize demo fixtures while preserving existing cases |
| `npm run reset` | **Erase and reseed the persistent demo database** |

If the MongoDB download is unavailable, set `MONGOMS_SYSTEM_BINARY` to the path of a compatible local `mongod` executable. Keep `.env`, `.data`, `node_modules` and `test-results` out of version control.

## Engineering overview

| Layer | Implementation |
|---|---|
| Client | React, TypeScript, Vite and Lucide |
| API | Node.js, Express, Zod, session authentication and CSRF checks |
| Persistence | MongoDB, Mongoose transactions, unique receipt reservations and idempotent writes |
| Quality | ESLint, TypeScript, Node.js test runner, Supertest and Playwright |

The main workflow lives in [domain.ts](domain.ts). [outcomes.ts](outcomes.ts) calculates funding and inspection results. [db.ts](db.ts) handles persistence and role-specific views. [story.ts](story.ts) creates the playable scenario using the same validated actions as the application.

### Language access and AI assistance

Residents can type in Urdu or Roman Urdu, choose prepared phrases or use optional on-device Urdu dictation when supported. If a local speech model is unavailable, manual entry remains accessible.

Codex assisted with development, debugging and test generation. The application uses explicit rules for investigation suggestions and compatible pickup stops. It requires no paid AI key. Reviewers remain responsible for decisions.

### Privacy and indexing

Search indexing defaults to disabled. In public indexing test mode, only the home page and guide enter the sitemap. Workspace and verification routes remain excluded. The local demo uses shared credentials and in-memory sessions. Keep it on a trusted machine and use fictional data only.

## Testing

Install Chromium once, then run the complete verification pipeline.

```bash
npx playwright install chromium
npm run verify
```

| Suite | Run individually | Passed |
|---|---|---:|
| Unit | `npm run test:unit` | 17 |
| Integration | `npm run test:integration` | 13 |
| Regression | `npm run test:regression` | 18 |
| Smoke and SEO | `npm run test:smoke` | 1 |
| End-to-end | `npm run test:e2e` | 2 |

The recorded v2.0 run passed **51 executions covering 34 distinct tests**, with no failures or skips. Regression checks deliberately rerun selected cases. Lint, type checking and the production build also passed.

Verification used Debian 13, Node.js 24, MongoDB 7.0.24 and Chromium 158. Windows and live Urdu dictation remain unverified. See the [test report](TEST_RESULTS.md), [verification log](evidence/verify.txt) and [restart check](evidence/restart.txt).

## Before a field pilot

A real pilot needs an authorized collector, an accepting destination, verified costs, independent evidence and agreed worker safeguards. The [field checklist](CHECKLIST.md) explains what to validate before involving residents or handling real waste.

The first question for a pilot is simple. **After a change to collection, how often are both the park entrance and the surrounding street clear, and what does that improvement cost?**
