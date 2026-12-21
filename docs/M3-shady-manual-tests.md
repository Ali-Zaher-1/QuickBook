# M3 — Member 4 acceptance tests (Shady)

Scope: US04 (staff manage schedule and assigned appointments) / FR5; US02 (reserve),
US03 (cancel) and US04 / NFR4 (separation of concerns and asynchronous notifications).
FR1/NFR1/NFR5 support authenticated staff access and validation.

## Setup

Use a disposable local PostgreSQL database with the project schema, two STAFF accounts
(A and B), one CUSTOMER account, one active 30-minute service and no existing bookings.
Run the backend and frontend using the root README. Choose a future date and create
slots via **My Schedule**. For email tests use a local SMTP test sink with no external
relay. Change the flag in the backend's untracked `.env` and restart between scenarios.
Use fresh booking IDs for independent email scenarios. Never use live customer data.

| ID | Story / requirement | Steps | Expected result |
|---|---|---|---|
| M3-MAN-01 | US04 / FR5 | Login as staff A; open My Schedule; select the service and a future start, add availability; refresh. | The slot persists, shows the correct service and Berlin appointment time, with an Unbooked label. |
| M3-MAN-02 | US04 / FR5, NFR5 | Add another slot starting 15 minutes into the original 30-minute slot; then add a slot starting exactly at the original end. | Overlap rejected (409 SLOT_OVERLAP); adjacent slot accepted. No duplicate/overlap persisted. |
| M3-MAN-03 | US04 / FR5 | Remove an unbooked own slot; refresh. | 204; removed slot no longer listed. |
| M3-MAN-04 | US02, US04 / FR5, NFR1 | Customer books A's slot; login as B and open My Schedule. Use B's token to PATCH A's booking status and DELETE A's slot. | B cannot see A's booking or slot; both attempted mutations return 403; A's data is unchanged. |
| M3-MAN-05 | US04 / FR5 | Login as A; confirm pending booking, then complete it. Refresh after each action. Try repeating confirmation via API. | PENDING → CONFIRMED → COMPLETED; only the next valid action appears; repeat transition returns 409. Completion uses the agreed status-only rule. |
| M3-MAN-06 | US04 / FR5 | Inspect a slot with booking history, then try removing it using the API. | Remove disabled in UI; API returns 409 SLOT_HAS_BOOKINGS and preserves history. |
| M3-MAN-07 | US04 / FR5, NFR1 | Request GET /api/staff/slots with no token, malformed token, then CUSTOMER token. Sign into customer account. | 401, 401, 403 respectively; customer navigation has no staff dashboard. |
| M3-MAN-08 | US02–04 / NFR4 | Set flag true and configure local SMTP sink. Customer books; staff confirms/completes. For a separate booking, customer cancels. | One email for each triggering status; recipient, booking ID, service, status and Berlin time correct. |
| M3-MAN-09 | US02–04 / NFR4 | Repeat fresh bookings with flag false, missing, and invalid. | No SMTP sends, while booking creation and staff status changes work. |
| M3-MAN-10 | US02, US04 / NFR4 | Flag true; configure an unreachable local SMTP endpoint. Book, refresh booking, then inspect staff dashboard and update status. | Booking returns 201, persists, and can be updated. Notification failure is logged and does not roll back or block booking. |
| M3-MAN-11 | US02–04 / NFR4 | Using a test-only event listener, emit a second copy of an already delivered customer/booking/status event in the same process. | Duplicate is suppressed; a different status is independently deliverable. See M3-NOTIFY-03 for repeatable automated replay. |

The manual cases are a reproducible checklist, not a claim that someone manually executed
every step. The automated HTTP/database tests cover the same outcomes. An automated Chromium replay
passed the browser-visible portions of M3-MAN-01–06 and 390px mobile layout, using the
real compiled frontend, API and isolated PostgreSQL. [Browser evidence](evidence/M3-shady-browser.txt). SMTP tests use a stub at the
external transport boundary, not a real inbox.

## Traceability

| Case(s) | Automated evidence |
|---|---|
| M3-MAN-01–07 | `tests/integration/staff.test.ts`; `tests/integration/staff.database.test.ts`; M3-NOTIFY-01 for real HTTP/assigned-staff ownership |
| M3-MAN-08 | `tests/unit/notifications.test.ts` (all statuses); `tests/integration/notificationPatterns.test.ts` (DP-01) |
| M3-MAN-09 | M3-FLAG-01/02 in `tests/unit/notifications.test.ts`; M3-NOTIFY-02 with true absence, OFF and invalid configuration |
| M3-MAN-10 | M3-NOTIFY-01; existing worker FIFO/failure test |
| M3-MAN-11 | M3-NOTIFY-03; unit tests for concurrent duplicates, explicit replay after failure and distinct statuses |

AI disclosure: ChatGPT/Codex assisted in drafting the test cases and implementing and
running the associated M3 automated tests. The observed outputs are recorded separately;
Shady should review and execute the manual checklist before final submission.
