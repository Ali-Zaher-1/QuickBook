# QuickBook M3 bonus demonstration

## One origin for the UI and API

Use Node 24 and a disposable PostgreSQL database prepared with the README schema, demo seeds and backend configuration. Keep demo accounts on a private machine. From the repository root run these PowerShell commands.

```powershell
npm ci
npm ci --prefix frontend
npm ci --prefix backend
npm run boundaries
npm run build
$env:NODE_ENV = "production"
$env:QUICKBOOK_SERVE_UI = "true"
npm start --prefix backend
```

Open http://localhost:3000 and check /api/health. No Vite server is needed. Sign in as staff and add two future Haircut slots and one non-overlapping Beard Trim slot on the same Berlin day. The original seed dates expire. Sign in as the customer, select Haircut and that date, then select an appointment. [Local production run in Chromium](production-local.png) shows this flow. The UI flag defaults off for separate development servers.

For Docker, use a private runtime env file outside the repository with DB_HOST reachable from the container, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD and a fresh JWT_SECRET. Use port 3000 and leave email disabled. Run from the repository root with Docker Desktop and a separately initialized database.

```powershell
docker build -t quickbook:m3 .
docker run --rm -p 127.0.0.1:3000:3000 --env-file "$HOME/quickbook-runtime.env" quickbook:m3
```

The screenshot is local evidence only. A hosted deployment needs separate hosting, production credentials, TLS and removal of demo accounts.

## Nx dependency rule and CI

The two applications keep their own package locks. The root lock installs Nx and lint tooling. Root npm run build runs both build targets. The boundaries target applies @nx/enforce-module-boundaries to TypeScript sources. UI and API projects cannot import each other. They communicate over HTTP. To verify the negative case, temporarily add an import of "../../backend/src/app" in frontend/src/probe.ts and run npm run boundaries. It must fail. Remove the probe and rerun. The existing [pipeline](../.github/workflows/quickbook-backend.yml) checks the backend on PostgreSQL. The workspace job checks boundaries and builds the container.

## HTTP contract and acceptance

[OpenAPI 3.0.3](openapi.yaml) describes 16 operations under /api, including role and ownership constraints. Open the file in an OpenAPI viewer. For a local check run the following from the root.

```powershell
npx --yes @apidevtools/swagger-cli validate docs/openapi.yaml
```

[Customer reservation scenario](customer-booking.feature) links US01–03 to E2E-CUSTOMER-01. The executable counterpart is the Jest HTTP/PostgreSQL test, independent of the Gherkin file. Use only a disposable test database configured per the README.

```powershell
cd backend
npm test -- --runTestsByPath tests/integration/bookings.test.ts -t E2E-CUSTOMER-01
npm test -- --runTestsByPath tests/unit/notifications.test.ts
```

## Duplicate email protection

BookingEmailService shares in-flight work and retains the most recent 10,000 successful recipient ID, booking ID and status keys per instance. The lifecycle allows each status once. Another status or booking still sends. A failed or suppressed delivery can be replayed explicitly. There is no automatic retry. Eviction, restart, multiple processes or ambiguous SMTP failures can permit duplicates. The tests use a fake sender.

## NFR3 before and after

The two availability queries repeated PostgreSQL parsing and planning work on pooled connections. Naming each parameterized query allows PostgreSQL to reuse prepared statements on each connection. This preserves current booking visibility because results are never cached. Set QUICKBOOK_PREPARED_QUERIES=true before starting the API for direct PostgreSQL connections. The default remains off for compatibility with transaction poolers. Do not enable on an unverified shared pooler.

On 21 December 2026, the baseline was develop 44450eb and the candidate used the same SQL with statement names enabled. Local Node 24, PostgreSQL 19, 50 concurrent users, 20 requests each, two active services and three free slots on 15 January 2027. Each process had a discarded 1,000-request warm-up, followed by one measured run. Run order was baseline, candidate, candidate, baseline, baseline, candidate. All 6,000 measured requests succeeded within one second.

| Mode | Mean times in ms | P95 times in ms | Median of means |
|---|---|---|---|
| Baseline | 17.03, 16.32, 15.20 | 31.67, 39.56, 23.28 | 16.32 ms |
| Prepared | 14.57, 16.89, 14.19 | 26.80, 38.03, 24.09 | 14.57 ms |

The median of run means fell by 10.7%. Results overlap. This small local experiment cannot establish the same improvement on Neon or isolate planning time. [Raw runs](prepared-runs.txt)

To reproduce, use the three slots in [the performance guide](NFR3-performance.md) or an equivalent future day. Restart the backend for each mode and run the following twice per process from backend, replacing the date when needed. Compare the second runs.

```powershell
node tests/performance/availability-load.mjs 2027-01-15
```

ChatGPT assisted with implementation, tests, documentation and isolated measurements. Review the changes and repeat the demonstration on the submission machine.
