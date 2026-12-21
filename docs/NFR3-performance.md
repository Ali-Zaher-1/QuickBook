# QuickBook • Availability performance

**NFR3-T01 · US01 · FR3 · 21 December 2026 · PASS**

At least 95% of requests must finish successfully within 1,000 ms under 50 concurrent simulated users. The script also requires zero failures. All 3,000 measured requests passed.

| Run | Requests | Failures | Within 1 s | Mean ms | P95 ms | Max ms |
|---|---:|---:|---:|---:|---:|---:|
| [1](evidence/run1.txt) | 1000 | 0 | 100% | 30.18 | 70.57 | 110.94 |
| [2](evidence/run2.txt) | 1000 | 0 | 100% | 20.86 | 36.85 | 47.20 |
| [3](evidence/run3.txt) | 1000 | 0 | 100% | 18.74 | 35.59 | 47.95 |

## Conditions and reproduction

ChatGPT ran the existing develop availability-load.mjs (Git blob 12e9a2fef9fb6d2e3751be5a232ebe1bf50e1ee9) against an isolated copy of the develop Express app bundled with esbuild, with local PostgreSQL 19. The full commit was not pinned. Dependencies were installed separately. No shared Neon data was used.

Use the repository schema and demo seeds on a disposable database. Add free Haircut appointments at 11:00 and 12:30 and Beard Trim at 14:00 on 15 January 2027, Europe/Berlin. Start the API on localhost port 3000. From backend run the following three times.

~~~powershell
node tests/performance/availability-load.mjs 2027-01-15
~~~

For future runs use a future date with openings for every active service. The script's default date has passed. Each run warms the endpoints before measurement. Each of 50 simulated users sends 20 sequential requests across both services. The client measures HTTP response and JSON processing. Success requires HTTP 200 and a slots array.

## Limits

Short, warm runs with small fixtures and a local network path measure availability reads only. These timings do not establish hosted Neon performance, sustained throughput, browser rendering time or cold-start latency.
