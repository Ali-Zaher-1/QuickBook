# QuickBook M3 • Manual tests for services and availability

**Ali Zaher · US01 · FR2 and FR3**  
As a customer, I want to browse services and available slots so that I can choose a suitable appointment.

## Execution record

**8/8 passed • 21 December 2026 • automated replay of manual cases**

ChatGPT ran Playwright in headless Chromium for TC-01–05 and Node HTTP requests for TC-06–08. The run used QuickBook develop source files, the repository schema and seeds, and three additional test slots. React was bundled with esbuild and served alongside Express at http://127.0.0.1:3011 with isolated PostgreSQL 19. Dependencies were installed separately. No shared Neon records were accessed. The exact branch SHA was not captured.

Ali’s earlier manual screenshots separately support TC-01–04 and booking #5 at 12:30, its cancellation and slot restoration. The results below describe only the independent replay. Booking references belong to this temporary database. No delivery notifications were tested.

Evidence files are in the accompanying ZIP. For TC-05, groups 0, 1 and 2 correspond to bookings #5, #6 and #7. Suffixes a, b, c and d denote creation, availability while booked, cancellation and restored availability.

**Test data.** The previous services response showed Haircut (ID 3, Standard haircut, 30 minutes, €15.00) and Beard Trim (ID 2, Professional beard trimming, 15 minutes, €8.00). Verify before running. Record any fixture changes. All times below are Europe/Berlin.

- D = 2027-01-15. In an isolated environment, prepare free Haircut slots at 11:00–11:30 and 12:30–13:00, and a free Beard Trim slot at 14:00–14:15 only. Use separate staff if necessary. Verify there are no other slots for those services on D.
- E = 2027-01-16. Prepare no Haircut slots. Confirm the empty date independently with the staff schedule. If D has passed, choose two consecutive future dates and update this record before running.
- TC-01 and TC-06–08 are read-only and can run on shared development after verifying the IDs. Use an isolated environment for the controlled schedule and TC-05. Jest removes its fixtures, so running the database suite will not prepare this schedule.
- For each API case, issue GET and inspect the response status and JSON. API validation cases cover NFR5.

## Coverage and execution log

| Case | Story | Requirement | Acceptance criterion | Priority | Status | Evidence / issue |
|---|---|---|---|---|---|---|
| TC-01 | US01 | FR2 | Active services show accurate details | 1 | Pass | TC-01.png |
| TC-02 | US01 | FR3 | Free slots appear in Berlin time and chronological order | 1 | Pass | TC-02.png |
| TC-03 | US01 | FR3 | Switching services clears stale availability | 1 | Pass | TC-03.png |
| TC-04 | US01 | FR3 | An empty day clears previously displayed slots | 1 | Pass | TC-04.png |
| TC-05 | US01 | FR3 / FR4 | Cancelled slots reopen and rebooked slots disappear | 1 | Pass | TC-05-0a.png through TC-05-2d.png |
| TC-06 | US01 | FR3 / NFR5 | Service ID zero fails validation | 2 | Pass | TC-06.json |
| TC-07 | US01 | FR3 / NFR5 | Invalid leap day fails validation | 2 | Pass | TC-07.json |
| TC-08 | US01 | FR3 / NFR5 | Valid leap day passes validation | 2 | Pass | TC-08.json |

## TC-01 · Active services show accurate details

**Preconditions** — Customer signed in. Both services active.

| # | Action | Expected result | Actual result | Status |
|---|---|---|---|---|
| 1 | Open Services. | Available services lists Haircut and Beard Trim. | Two active services displayed | Pass |
| 2 | Inspect the Haircut card. | Standard haircut · 30 minutes · €15.00. | Standard haircut, 30 min, €15.00 | Pass |
| 3 | Inspect the Beard Trim card. | Professional beard trimming · 15 minutes · €8.00. | Professional beard trimming, 15 min, €8.00 | Pass |

## TC-02 · Free slots appear in Berlin time and chronological order

**Preconditions** — Services open. D fixtures ready. DT-FR3-01.

| # | Action | Expected result | Actual result | Status |
|---|---|---|---|---|
| 1 | Choose Haircut. | Check availability is visible. | Date control available | Pass |
| 2 | Set the appointment date to D. | Available time slots lists 11:00 then 12:30 in Berlin time. | 11:00–11:30 then 12:30–13:00 | Pass |
| 3 | Select 11:00 without booking. | Selected appointment identifies Haircut at 11:00 on D. | Haircut at 11:00 selected | Pass |

## TC-03 · Switching services clears stale availability

**Preconditions** — TC-02 completed with 11:00 selected.

| # | Action | Expected result | Actual result | Status |
|---|---|---|---|---|
| 1 | Select Beard Trim. | The previous Haircut selection is cleared. | Previous summary cleared | Pass |
| 2 | Set or retain D and wait for loading to finish. | Only the 14:00 Beard Trim slot appears. | Only 14:00–14:15 | Pass |

## TC-04 · An empty day clears previously displayed slots

**Preconditions** — Haircut selected on D with free slots visible.

| # | Action | Expected result | Actual result | Status |
|---|---|---|---|---|
| 1 | Change the date to E. | The page displays “No available slots for this date.” | No available slots for this date. | Pass |
| 2 | Inspect the time-slot area. | No slot from D remains selectable. | Zero time buttons | Pass |

## TC-05 · Cancelled slots reopen and rebooked slots disappear

**Preconditions** — US01 with US02 and US03. Isolated demo data only. D fixtures ready. Run after TC-02–04. Covers DT-FR3-05 and DT-FR3-07.

| # | Action | Expected result | Actual result | Status |
|---|---|---|---|---|
| 1 | Select Haircut on D at 11:00. | Selected appointment shows 11:00. | 11:00 selected | Pass |
| 2 | Click Book appointment. | My Bookings shows a new reference. Record its ID. | Booking #5 pending | Pass |
| 3 | Click Cancel booking for that reference. | The booking shows Cancelled. | #5 cancelled | Pass |
| 4 | Return to Services and choose Haircut on D. | 11:00 is available again. | Both slots visible | Pass |
| 5 | Select Haircut on D at 12:30. | Selected appointment shows 12:30. | 12:30 selected | Pass |
| 6 | Click Book appointment. | My Bookings shows a new reference. Record its ID. | Booking #6 pending | Pass |
| 7 | Click Cancel booking for that reference. | The booking shows Cancelled. | #6 cancelled | Pass |
| 8 | Return to Services and choose Haircut on D. | 12:30 is available again. | Both slots visible | Pass |
| 9 | Select 12:30 and click Book appointment again. | A new booking reference appears in My Bookings. | Booking #7 pending at 12:30 | Pass |
| 10 | Return to Services and select Haircut on D. | Only 11:00 remains available. | Only 11:00–11:30 visible | Pass |
| 11 | After recording evidence, cancel the last booking in My Bookings. | The new booking shows Cancelled. | #7 cancelled, both slots visible | Pass |

## TC-06 · Service ID zero fails validation

**Preconditions** — API running. Lower boundary, paired with valid ID 1 in automated FR3-T10.

| # | Action | Expected result | Actual result | Status |
|---|---|---|---|---|
| 1 | Open http://127.0.0.1:3011/api/services/0/slots?date=2027-01-15 | HTTP 400 with error.code INVALID_REQUEST. | 400 INVALID_REQUEST | Pass |

## TC-07 · Invalid leap day fails validation

**Preconditions** — API running. Invalid calendar partition.

| # | Action | Expected result | Actual result | Status |
|---|---|---|---|---|
| 1 | Open http://127.0.0.1:3011/api/services/3/slots?date=2027-02-29 | HTTP 400 with error.code INVALID_REQUEST. | 400 INVALID_REQUEST | Pass |

## TC-08 · Valid leap day passes validation

**Preconditions** — API running. Haircut ID 3 is active.

| # | Action | Expected result | Actual result | Status |
|---|---|---|---|---|
| 1 | Open http://127.0.0.1:3011/api/services/3/slots?date=2028-02-29 | HTTP 200 with a slots array. An empty array is valid. | 200 with empty slots array | Pass |

## Defects

No failed cases in this run. ChatGPT assisted with design, execution and documentation.
