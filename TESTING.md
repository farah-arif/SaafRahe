# Verification record · 28 December 2026

These results cover the field pilot and the local simulation based on [the original v2 release](https://github.com/farah-arif/SaafRahe/commit/f013df344b9b863d4e089df2b2d0cb9d5517a828).

| Check | Local result |
| --- | --- |
| Field TypeScript strict and Vite | Passed. Vite emitted advisory Lucide module directive warnings. |
| Node rule, API and app restart tests | 21 passed |
| Chromium browser workflow | 1 passed, including a 375 px viewport, initial Urdu direction, English switch, upload, referral, auditor inspection, closure and public visibility |
| Native practice database | Two launches and clean shutdowns with persistent credentials and successful health replies |
| Legacy simulation | 19 unit, 13 integration, 20 regression reruns, 1 smoke and 2 browser executions passed. Counts overlap. |
| Runtime dependency audit of the field app | No known vulnerabilities reported by npm audit after upgrading sharp to 0.35.6. This does not establish security. |

Tested on Linux with Node 24.24.0, MongoDB 7.0.24 and headless Chromium. MongoDB 8.0.12 could not initialize in the local test environment. Actual Windows execution, physical devices, assistive technologies, managed hosting, live TLS termination, and the Docker build were outside this local run. The restart test used the production Node entry point, a local isolated replica set and a synthetic proxy origin.

One local run of npm run bench launched 300 concurrent calls to the write function for one site. It saved all 300 observations under one open case in 2,096 ms, with 1,006 ms median and 2,007 ms p95 completion times. The test starts after database initialization and uses the service function directly. It excludes login, rate limits, file uploads, proxy latency and network overhead. Only compare timing results collected with the same workload and environment. Rehearse realistic traffic, concurrency and upload size in the actual deployment.

The field workflow and demo have separate test suites. The legacy location pair remains fixed in the simulation. The field path uses independent site IDs. Simulation-only receipt matching and budget mechanics are excluded from the field build.
