# M2 feedback and live evaluation

## 1. Where the tests are

The evaluator saw 128 passes and 16 skips. These add up to the **144 discovered standard M2 cases**. The 16 skipped cases are already inside the 144. With the booking database configured they ran. In M2, Jest selected two more files in database mode. M3 adds a third in [Shady’s PR](https://github.com/Ali-Zaher-1/QuickBook/pull/24). See [the historical PR 16 results](staff-notifications.md#pr-16-review-revalidation) and [Jest selection](../backend/jest.config.cjs).

| Execution | M2 recorded | M3 release run |
|---|---:|---:|
| Standard without booking database | 128 passed, 16 skipped | 160 passed, 17 skipped |
| Same standard suite with booking database | 144 passed | 177 passed |
| Separate services.database.test.ts | 7 passed | 8 passed |
| Separate staff.database.test.ts | 16 passed | 16 passed |
| Separate staffNotifications.database.test.ts | Added in M3 | 5 passed |
| Unique passes with PostgreSQL | 144 + 7 + 16 = 167 | 177 + 8 + 16 + 5 = 206 |

M2 numbers are historical. The M3 columns are from fresh runs. Do not add the first two rows together. SQL seed checks, browser observations and load requests are separate.

Prepare the local PostgreSQL test database following README Testing section 4, including CREATE on quickbook_test for quickbook_test_app. Fill backend/.env.test from the example. Use a disposable local database only. In PowerShell from the repository root run

```powershell
cd backend
npm ci
Remove-Item Env:RUN_DB_TESTS,Env:QUICKBOOK_BOOKINGS_TEST_DATABASE_URL,Env:QUICKBOOK_STAFF_TEST_DATABASE_URL -ErrorAction SilentlyContinue
npm test
node scripts/live-tests.cjs
```

The helper builds both database URLs from the local test configuration for its child processes. It runs the standard and database modes separately and prints every test name. Verify zero skips in those two summaries. [Executed results](evidence/M3-live-tests.txt)

## 2. Administrator walkthrough

M2 supported login only. M3 adds read-only **Users** and **All bookings** screens. Sign in with the README demo admin, open both tabs and show a customer and a reservation. The API requires ADMIN for both lists. Editing accounts or changing reservations as admin remains outside this view. See [the UI](../frontend/src/admin/AdminOverview.tsx) and [routes](../backend/src/app.ts).

## 3. Deliver a notification on the laptop

Use Node 24, a local development database named quickbook and backend/.env pointing to it. Keep Neon credentials separate. Run both development seeds first and note demo_berlin_date. Stop the regular API before running this demo. From the repository root, install and build before evaluation.

```powershell
npm ci --prefix backend
npm ci --prefix frontend
npm ci --prefix tools/mail-demo
npm run build --prefix backend
npm run build --prefix frontend
npm start --prefix tools/mail-demo
```

Open http://localhost:3000. Log in as the demo customer, select Haircut on the printed date, book 09:00 and show the terminal. Match the PENDING email reference to My Bookings. Cancel that booking and show the CANCELLED email with the same reference. [Observed SMTP output and admin check](evidence/M3-mail.txt)

The helper starts the compiled API and overrides the flag and SMTP settings only for this process. Nodemailer sends via SMTP to a local capture server on 127.0.0.1 port 1025. It prints demo mail and never relays it. This demonstrates actual SMTP handoff. No external inbox delivery is claimed. Stop with Ctrl+C. Normal startup uses the configured flag, OFF by default. In-memory queue contents and duplicate history are lost on restart. A failed send does not roll back a booking.

## 4. Imperative and declarative styles

| Style | Code to show | What to explain |
|---|---|---|
| Imperative | [Booking service](../backend/src/bookings/bookingService.ts), create | Await the reservation, branch on conflict, publish the change only after success, then return the booking. Order prevents a notification for a failed booking. |
| Imperative | [Notification worker](../backend/src/notifications/notificationWorker.ts), processQueue | Take the next event, recheck the flag, await delivery and catch failures before continuing. |
| Declarative | [Availability SQL](../backend/src/services/serviceRepository.ts), findAvailableSlots | WHERE, NOT EXISTS and ORDER BY specify eligible slots and ordering. PostgreSQL chooses how to execute the query. |
| Declarative | [Zod schema](../backend/src/services/serviceSchemas.ts) and [React view](../frontend/src/services/ServicesPage.tsx) | The schema states valid ID and date constraints. JSX describes the screen for the selected state. React updates the DOM. |

ChatGPT assisted with these instructions, the two local helpers and verification. Each contributor should rehearse their part on the evaluation laptop.
