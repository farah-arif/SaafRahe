<div align="center">
  <img src="public/logo.svg" alt="" width="64" />
  <h1>SaafRahe</h1>
  <p><strong>Did the street stay clean?</strong><br />
  <span lang="ur" dir="rtl">صرف صاف ہو نہیں، صاف رہے۔</span></p>
  <p><a href="#quick-start">Quick start</a> · <a href="#try-one-case">Try one case</a> · <a href="OPERATIONS.md">Field guide</a> · <a href="TESTING.md">Test results</a> · <a href="demo/README.md">Original demo</a></p>
</div>

SaafRahe helps neighbourhood teams in Karachi track recurring waste. Residents report what they see, coordinators follow up with the collection service, and independent auditors check the original spot and the next street. The team can then compare conditions before and after a change in collection.

<p align="center"><img src="public/park.svg" width="430" alt="Illustration of a waste collection truck at the entrance to Qalandaria Park" /></p>

## A clean gate can hide a problem

Imagine a crew clears the entrance to a park. On the next visit, the gate is clear but the nearby lane has a new pile. SaafRahe keeps the case open. The observation tells the team where to investigate. It cannot establish who left the waste or whether it moved from the gate.

| Independent check | Park gate | Nearby lane | Daily result |
| --- | --- | --- | --- |
| Day 1 | Clear | Clear | Both clear |
| Day 7 | Clear | Waste seen | Needs attention |
| Day 30 | Clear | Unchecked | Unknown |
| Day 90 | Clear | Clear | Both clear |

In this example, **both places were clear on 2 of 3 checked days**. With no other visits, 87 days remain unknown. Multiple checks on one date count once. Any waste sighting by an auditor on that date takes priority over a later clean observation.

## How the pilot works

- **Residents** can report waste or confirm a clear spot in Urdu or English. A photo and location are optional. Coordinators can also record phone and in-person reports.
- **Coordinators** group sightings under one active case per site pair, log missed pickups, record complaint references and track follow-up deadlines. Reports are free. A calculator estimates the cost of monitoring.
- **Workers** can check assignments, report unsafe conditions and request private review. A time-limited code lets a resident check the scheduled vehicle and window.
- **Auditors** inspect both locations, review proposed changes and revisit sites on days 1, 7, 30 and 90. A new report of waste after closure opens a linked case.

Results keep community reports separate from independent checks. A coordinator can publish a site's aggregate results with permission. Publication is off by default.

> **Pilot status**<br />
> This is an independent, invitation-only project. Complaints require a human follow-up with the responsible service. The application does not take payments or certify disposal. Complete the [operating checks](OPERATIONS.md) before using real data.

## Quick start

Use **Node.js 24.12 or later in the 24.x series**, npm and MongoDB Community Server. Open a terminal in VS Code and run the following commands.

```powershell
git clone https://github.com/farah-arif/SaafRahe.git
cd SaafRahe
npm ci --ignore-scripts
npm run local
```

Open [the practice workspace](http://127.0.0.1:3050). The interface opens in Urdu. Select **English** to switch languages. The terminal prints four practice accounts with separate generated passwords.

The local command starts a separate MongoDB process on port 27953. Use fictional data on a trusted computer. The database and practice passwords persist in `.data/`. Keep this folder private. Press Ctrl+C to stop, then run `npm run local` to reopen.

<details>
<summary>MongoDB path on Windows</summary>

The launcher checks the standard Windows installation directory and your PATH. If needed, set the location of your installed executable in PowerShell. Replace the example version with yours.

```powershell
$env:MONGOD_PATH = "C:\Program Files\MongoDB\Server\9.0\bin\mongod.exe"
npm run local
```

</details>

## Try one case

Sign out between roles or use separate browser profiles. Use the same site throughout.

1. Sign in as `resident`. Select **Park gate** and report waste at the gate and a clear East lane. Repeat the report and check that the case ID stays the same.
2. As `coordinator`, open **Service**. Log a missed pickup and **No answer**. Then select **Reported cleared** with an invented reference such as `SIM-120`. The case should still need inspection. Do not call a real helpline during practice.
3. As `auditor`, inspect a clear gate and a dirty lane. Record another visit with both spots clear. Open the inspection schedule and check the follow-up dates.
4. As `resident`, report a new pile. The new case should link to the closed one.
5. Under **Prevention**, let the coordinator propose one service change and record an alternative explanation. An auditor reviews it. After implementation, **Results** compares up to 14 completed days on each side, excluding the day of the change.

For the original CodeStorm walkthrough with fictional receipts and simulated time, see the [separate local demo](demo/README.md). Keep its data and shared practice credentials out of field installations.

## Run against a dedicated database

For a new installation, follow the [operating guide](OPERATIONS.md). Each organization needs its own database and application instance. Use a MongoDB replica set or compatible managed cluster. The field server starts without practice data.

```powershell
npm ci --ignore-scripts
Copy-Item .env.example .env
# Set the real URI, database, origin and proxy details before continuing.
npm run build
npm run account -- new locallead coordinator
npm run account -- new inspector01 auditor
npm run account -- new household01 resident
npm run account -- new crew01 worker
npm start
```

Account commands print the new password once. Give each person a separate account through a private channel. Do not paste console output into issue trackers. Revocation and rotation both invalidate existing sessions. Rotation re-enables a disabled account.

```powershell
npm run account -- disable crew01
npm run account -- rotate crew01
```

## Tests

```powershell
npx playwright install chromium
npm run verify
npm run bench
npm audit --omit=dev
```

Automated tests use disposable local MongoDB replica sets. The first run may download MongoDB 7.0.24. With an installed compatible binary, set MONGOMS_SYSTEM_BINARY to the mongod executable and MONGOMS_VERSION to its version. PSK_CHROMIUM may point to a local Chromium executable. The benchmark deliberately measures the transaction path without HTTP, authentication, images or network latency. See [TESTING.md](TESTING.md).

## Code map

| Path | Purpose |
| --- | --- |
| src/model.ts | Strict commands and types shared with the client |
| src/actions.ts | Role checks, transaction dispatch, incident grouping, referral, work and prevention |
| src/store.ts | Collections and indexes, including one active case per site |
| src/outcomes.ts and src/calendar.ts | Daily evidence rules and durable inspection reminders |
| src/http.ts, src/auth.ts and src/views.ts | Origin checks, login, session and role-specific response fields |
| src/evidence.ts | Image normalization and coarse distance categories |
| src/cost.ts | Monthly monitoring cost and two-extra-check sensitivity |
| web/ | React screens, Urdu / English controls and small-screen styles |
| tests/ | Rules, API, restart, browser and concurrency coverage |
| .github/workflows/verify.yml | GitHub Actions checks for the pilot and the simulation |

## Project background

SaafRahe began as a response to the Saaf Karachi challenge at CodeStorm Karachi 2026. The project is maintained by [Farah Arif](https://github.com/farah-arif). Development included AI assistance with implementation, debugging, tests and documentation.
