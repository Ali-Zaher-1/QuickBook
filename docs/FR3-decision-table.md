# QuickBook M3 • Availability decision table

Ali Zaher · Member 2 · FR3 · US01 · Priority 1

As a customer, I want to browse services and available slots so that I can choose a suitable appointment.

## Acceptance criteria

For an active service and the requested Berlin date, show only future slots with no non-cancelled booking. Return each available slot once in chronological order. One cancelled booking does not override a newer reservation.

## Decision table

Each row is one test case. D is tomorrow and Y is yesterday according to PostgreSQL in Europe/Berlin. All times are Berlin local time. Each case uses the test haircut service. The completed booking on D is synthetic data for testing the filter.

| Case | Date and time | Future | Booking records | Expected slot visibility | Automated assertion |
|---|---|---|---|---|---|
| DT-FR3-01 | D 09:00 | Yes | None | Visible | DB-FR3-03 |
| DT-FR3-02 | D 09:30 | Yes | PENDING | Hidden | DB-FR3-03 |
| DT-FR3-03 | D 10:00 | Yes | CONFIRMED | Hidden | DB-FR3-03 |
| DT-FR3-04 | D 10:30 | Yes | COMPLETED | Hidden | DB-FR3-03 |
| DT-FR3-05 | D 11:00 | Yes | CANCELLED only | Visible | DB-FR3-04 |
| DT-FR3-06 | Y 09:00 | No | None | Hidden | DB-FR3-05 |
| DT-FR3-07 | D 12:30 | Yes | CANCELLED then PENDING | Hidden | DB-FR3-07 |

DB-FR3-06 separately checks the exact order on D, including a second free slot at 11:30. DB-FR3-01 and DB-FR3-02 check service and date isolation.

## Execution

Use backend/tests/integration/services.database.test.ts with the schema installed in an isolated quickbook_test database. The test role quickbook_test_app must have permission to create and remove fixture rows. Configure TEST_DB_HOST, TEST_DB_PORT, TEST_DB_NAME, TEST_DB_USER and TEST_DB_PASSWORD in backend/.env.test. Keep this file private. Never target the team's shared development database.

From backend in PowerShell, run

~~~powershell
$env:RUN_DB_TESTS = '1'
try {
    npm test -- --runTestsByPath tests/integration/services.database.test.ts
} finally {
    Remove-Item Env:RUN_DB_TESTS -ErrorAction SilentlyContinue
}
~~~

The suite creates its own fixtures and removes their IDs during teardown. It exercises the service and repository directly. It does not test the browser, the booking creation API or concurrent reservations.

## Manual check for DT-FR3-07

Precondition: use a separate disposable development environment with a test customer and two free haircut slots on D at 11:00 and 12:30. Create these separately because the automated suite cleans up its own data.

| Step | Action | Expected result |
|---|---|---|
| 1 | Open the haircut availability page for D as the test customer. | Both slots are listed. |
| 2 | Book 11:00 and cancel the pending booking. Refresh availability. | 11:00 is available again. |
| 3 | Book 12:30 and cancel the pending booking. Refresh availability. | 12:30 is available again. |
| 4 | Book 12:30 again and leave the new booking pending. | The new booking has status PENDING. |
| 5 | Reopen haircut availability for D. | Of the two slots, only 11:00 is listed. |

## Results

On 17 December 2026, all 8 PostgreSQL tests passed on local quickbook_test (1.501 s). All seven decision rules passed, including DB-FR3-07. A repeat run passed the same 8 tests (0.732 s). The database flag restricts Jest to database suites.

The earlier separate unit and mocked HTTP run passed 32 of 32 tests (1.387 s). To repeat it from backend with RUN_DB_TESTS unset, run

~~~powershell
npm test -- --runTestsByPath tests/unit/serviceService.test.ts tests/integration/services.test.ts tests/integration/availability.test.ts
~~~

See [recorded observations and the separate browser replay](FR2-FR3-manual-tests.md), especially TC-05 for cancellation and rebooking.

ChatGPT assisted with decision table preparation and the additional regression case.

