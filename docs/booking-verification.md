# Booking verification and discussion guide

Use the [README setup](../README.md#running-the-booking-tests) and
[story map](M3-traceability.md). The cases below are manual procedures awaiting
human execution. Record the build, actual result and evidence for each run.
Use a disposable local database, two customers A and B, assigned staff S and
a future free Haircut slot. Start each case with fresh data. Use the logged-in
account's bearer token for API steps. Times shown in the UI are Berlin times.

| Case | Stories and requirements | Steps | Expected result |
|---|---|---|---|
| BK01 | US01–03, FR1–4 | Log in as A, choose Haircut, date and time, book, read My Bookings, revisit the date, cancel from history and revisit the date again. | Same reference is pending then cancelled. The slot disappears then returns. |
| BK02 | US03, FR4, NFR1 | Book as A. As B open My Bookings, GET /api/bookings/{id} and PATCH /api/bookings/{id}/cancel for A's reference. Refresh as A. | B's list excludes it. Both calls return 403 FORBIDDEN. A still sees pending. |
| BK03 | US02, FR4, NFR2 | Select the same slot in two independent sessions A and B. Submit together and inspect both network responses. | One 201 and one 409 SLOT_UNAVAILABLE. Only the winner sees a new reference. |
| BK04 | US02–03, FR3–4, NFR2 | Submit two cancellations for one pending reference together. Rebook as B and cancel immediately. | One 200 and one 409 for A. B gets a fresh reference. Cancellation clears B's creation banner. |
| BK05 | US03–04, FR4–5 | As S confirm a pending booking. As A cancel it. Repeat with a fresh booking and complete after confirmation instead. | Confirmed can be cancelled. Completed has no cancel control and PATCH cancel returns 409. |
| BK06 | US03–04, FR4–5 | Prepare a fresh booking for each cell below. As S PATCH /api/staff/bookings/{id}/status with the target status, or as A PATCH cancel for CANCELLED. Read back the reference. | Each allowed change returns 200. Rejected transitions leave the row unchanged. PENDING as a staff target fails input validation. |
| BK07 | US02–03, FR4, NFR1 | Without signing in request personal history. As A submit a booking with an extra customerId, then try a past slot with a valid body. | 401, 400, 409 respectively. No booking created. |

| From / to | PENDING | CONFIRMED | COMPLETED | CANCELLED |
|---|---|---|---|---|
| PENDING | 400 | 200 | 409 | 200 |
| CONFIRMED | 400 | 409 | 200 | 200 |
| COMPLETED | 400 | 409 | 409 | 409 |
| CANCELLED | 400 | 409 | 409 | 409 |

## What to demonstrate

- [HTTP and database tests](../backend/tests/integration/bookings.test.ts) cover BK01–05 and BK07.
  The controller validates IDs and uses authenticated identity. The service authorizes detail reads.
  The repository filters personal history and locks the cancellation target before checking owner and status.
  A rejected write produces no change event.
- The partial unique index covers each slot while its booking is not cancelled.
  Concurrent requests can both see a free slot. PostgreSQL arbitrates the insert and the service
  maps an empty result to 409. Cancellation retains history and removes the row from the index.
- [State tests](../backend/tests/unit/bookingStatus.test.ts) check all 16 pairs in BK06
  and the reverse lookup used by SQL. State objects cost more code than a table, but isolate
  behavior by current state. Both terminal statuses share the same behavior. The services
  pass allowed sources to the write so a stale application read cannot authorize it.
- [Browser automation](../backend/scripts/booking-ui.cjs) uses real login, React, Express
  and PostgreSQL. The fresh schema starts booking IDs at 1. Its one slot makes an empty
  result meaningful. The second reservation checks immediate cancellation.

## TDD evidence

Use the commit subjects on this branch to replay with `npm test -- bookingStatus` in backend.
This cycle covers the shared source lookup. Booking CRUD and concurrency checks predated it.

| Stage | Commit subject fragment | Observed |
|---|---|---|
| Red | specify allowed database sources | 4 new failures with `allowedSources is not a function`, 4 existing passes |
| Green | derive allowed source statuses | 8 passed using the original table |
| Refactor | delegate staff and customer transitions | 8 status and 28 booking tests passed with PostgreSQL |

Following [M2 feedback](M2-feedback.md), the standard run with PostgreSQL had 177 passes
in 13 suites with zero skips. The focused 36 are included in 177. Browser checks run separately.
The separate database suites add 29 passes, for 206 distinct backend tests.

Codex assisted with the State refactor, UI correction, automated tests, local verification,
manual procedures and documentation. Independent peer review and individual rehearsal remain human tasks.

## Confirmation regression (US02 and US03)

A successful POST establishes the booking reference. A later history error should leave that reference visible alongside the error. A matching CANCELLED record clears the confirmation. The browser test makes a third real reservation, returns HTTP 500 only for the history read and verifies the reference from the actual 201 response.

ChatGPT assisted with this fix and reran the journey using bundled Chromium in place of Edge. The immediate cancellation and failed history checks both passed. Browser checks are separate from Jest.
