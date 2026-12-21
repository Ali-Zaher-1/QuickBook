# M3 — Member 4 TDD and final verification

Baseline: `develop` at `25ec4a8`. PR #16 already delivered FR5 staff schedule and
email notifications; PRs #22 and #23 supplied Observer/Adapter verification and bounded
in-process deduplication. Reuse those changes, not a replacement module.

## Feedback and scope

PR #16's recorded review requested synchronization, regression revalidation, and an
explicit status-only completion policy. The baseline includes the requested changes.
Preserve that policy and re-run ownership, concurrency and transition tests. No separate
TA M2 feedback was available in the repository or supplied with the brief; confirm any
additional evaluator comments before final delivery.

## Test-first change: unreadable feature flag

Existing environment parsing and the worker failed closed, but the injectable flag
reader inside the email service could throw, causing a rejected delivery rather than
clean suppression. Test that service independently and ensure a later explicit replay is
not marked as already sent.

| Phase | Commit | Verification |
|---|---|---|
| Red | `afe79bc` | Add M3-FLAG-01 and M3-FLAG-02 before changing production code. 2 failures and 32 passes; both reject with Unreadable flag. [Actual output](evidence/M3-shady-tdd-red.txt). |
| Green | `37a0873` | Guard both flag reads in the email service. 34/34 passed. [Actual output](evidence/M3-shady-tdd-green.txt). |
| Refactor | `2266baf` | Extract `safelyEnabled` into the feature flag module and reuse it in environment parsing, worker, and delivery service. 36/36 passed across focused unit and pattern integration tests. [Actual output](evidence/M3-shady-tdd-refactor.txt). |

Reproduce from `backend` after installing lockfile dependencies:

```bash
npm test -- --runTestsByPath tests/unit/notifications.test.ts tests/integration/notificationPatterns.test.ts
```

The deliberately failing RED commit is historical TDD evidence; the final branch contains
the GREEN and refactored solution. The flag only affects email, never role permissions.

## Real database integration

The new `staffNotifications.database.test.ts` suite uses a unique
`staff_notification_test_<uuid>` schema, real PostgreSQL repositories, the production
Express app, actual JWT verification and database-backed identity lookup, real Observer,
worker, recipient lookup and adapter. Only Nodemailer's transport is stubbed.
No external email is sent. Tests verify:

- M3-NOTIFY-01: an SMTP rejection is logged; HTTP creation succeeds and the booking remains
  pending in PostgreSQL; unassigned staff cannot view/update it; invalid transitions emit
  no mail; subsequent assigned-staff changes persist and send to the intended customer.
- M3-NOTIFY-02 (3 cases): OFF, missing and invalid config suppress SMTP, but staff can
  still confirm and the database reflects the new status.
- M3-NOTIFY-03: booking HTTP 201 arrives with SMTP deliberately unresolved; replaying
  the event produces one send.

From backend, create a disposable PostgreSQL database and set the existing test URL:

```bash
export QUICKBOOK_STAFF_TEST_DATABASE_URL='postgresql://test-user:test-password@localhost:5432/quickbook_test'
RUN_DB_TESTS=1 npm test -- --runTestsByPath tests/integration/staff.database.test.ts tests/integration/staffNotifications.database.test.ts
```

PowerShell: set `$env:QUICKBOOK_STAFF_TEST_DATABASE_URL` and `$env:RUN_DB_TESTS = '1'`,
run the same npm command without the prefix, then remove RUN_DB_TESTS.
The existing CI database job runs these suites automatically. The schema is generated,
checked before resetting, and dropped on cleanup.

## Verification and limitations

See [actual regression output](evidence/M3-shady-regression.txt). The standard and DB
runs were executed with a fresh loopback-only PostgreSQL 17.12 server;
no production database or inbox was used.

| Check | Result |
|---|---|
| Standard suite (booking database enabled) | 173/173 across 13 suites |
| Database-only suites (services, staff, notification workflow) | 29/29 across 3 suites |
| Total distinct automated backend tests | 202 passed, zero skips or failures |
| Backend source/test typechecks and build | PASS |
| Frontend build and lint | PASS |
| Automated Chromium replay, real API and DB | Browser-visible M3-MAN-01–06 and 390px layout passed; no JS page errors. [Output](evidence/M3-shady-browser.txt). |

The first standalone DB attempt failed because the temporary PostgreSQL process had
exited when its shell ended. Starting it in the same execution session and rerunning
all suites produced the results above. The initial browser run also used an incorrect
status-label locator; it was corrected and the workflow rerun on reset fixtures.

The worker still logs delivery errors and processes subsequent events; there is no
automatic retry. Explicit replay after failure can succeed. Deduplication coalesces
in-flight copies and remembers up to 10,000 successful customer/booking/status keys.
It is not durable, exactly-once delivery: restart, eviction, multiple workers/processes
or an ambiguous SMTP acknowledgement can cause duplicate mail, and a crash can lose
queued events. These limits are deliberate within the existing layered monolith.

The [manual test checklist](M3-shady-manual-tests.md) links US02–04 to FR5/NFR4 and
related controls. No team module, schema, auth flow, shared booking rules or architecture
was replaced.

AI assistance: ChatGPT/Codex inspected the baseline, authored the new TDD tests and
flag guard/refactor, integrated real-database notification test cases, executed validation,
and drafted the M3 documentation. Shady must personally review the code, test claims and
manual checklist for the individual discussion; no human review is claimed here.
