# Staff Schedule and Notifications - Member 4

FR5 allows staff to manage their own availability and assigned bookings. NFR4 is addressed
through separate controller, validation, service, repository, email adapter and worker modules.

## Staff API

All endpoints require `Authorization: Bearer <token>` with the `STAFF` role. The staff ID
comes exclusively from the verified token. Customers and admins receive `403`; missing,
expired or invalid tokens receive `401` through the existing authentication middleware.

| Method and path | Request | Success |
|---|---|---|
| `GET /api/staff/slots` | None | `200` with `{ slots }`, ordered by start time and ID |
| `POST /api/staff/slots` | `{ serviceId, startTime, endTime }` | `201` with `{ slot }` |
| `DELETE /api/staff/slots/:id` | Positive integer slot ID | `204`, no body |
| `GET /api/staff/bookings` | None | `200` with `{ bookings }`, ordered by appointment time and ID |
| `PATCH /api/staff/bookings/:id/status` | `{ status: "CONFIRMED" }` or `{ status: "COMPLETED" }` | `200` with `{ booking }` |

Empty lists are valid. IDs must be integers from 1 to 2147483647. Unknown body properties
are rejected, including client-supplied staff IDs. Request timestamps must be valid ISO 8601
strings with `Z` or an explicit timezone offset. Responses serialize dates as ISO 8601 UTC.

Example slot creation:

```json
{
  "serviceId": 1,
  "startTime": "2099-01-01T10:00:00Z",
  "endTime": "2099-01-01T10:30:00Z"
}
```

Use the actual active service ID, duration and a future date. Each slot contains `id`,
`serviceId`, `serviceName`, `startTime`, `endTime`, `isReserved` and `hasBookings`.
`isReserved` means a non-cancelled booking exists. `hasBookings` includes cancelled history.

Assigned bookings contain the existing booking fields (`id`, `serviceId`, `slotId`,
`serviceName`, `startTime`, `endTime`, `status`, `createdAt`) plus `customerId` and
`customerName`. No password hashes or authentication tokens are returned.

### Business rules and concurrent access

- Availability must start in the future, use an active service and match its duration.
- A staff member's slots cannot overlap, even across services. Adjacent slots are allowed;
  different staff may work at the same time.
- Slot creation locks the staff row inside a transaction before querying for overlaps.
  A subsequent statement observes committed additions after the lock is acquired.
- Only a slot's owner can delete it. Any booking history prevents deletion, preserving
  foreign keys and customer history. A cancelled slot remains available through the existing
  customer availability API when eligible; it does not need to be recreated.
- Slot deletion locks the slot row, coordinating with the share lock used by booking creation.
- Staff may make only `PENDING -> CONFIRMED -> COMPLETED` changes. Shared
  `canTransitionBooking` rules determine allowed source statuses. Cancelled and completed
  bookings are terminal; staff cancellation is not part of this API.
- Completion uses the agreed status-only rule: an assigned staff member may complete a
  `CONFIRMED` booking before its scheduled start or end time. There is no clock-based
  restriction in this milestone. This behavior was explicitly confirmed during PR #16's
  review; the PostgreSQL test covers completion of a future appointment.
- Status updates lock the booking row inside a transaction, coordinating with customer
  cancellation and competing staff updates. Only the assigned staff member may update it.
- Successful status changes publish the existing booking event after commit. Rejected
  changes publish no event.

### Errors

Errors use the shared `{ error: { code, message, details? } }` response format.

| Status | Error code | Meaning |
|---|---|---|
| 400 | `INVALID_REQUEST` | Invalid ID, body, timestamp or unsupported target status |
| 400 | `INVALID_SLOT_TIME` | Availability starts in the past |
| 400 | `INVALID_SLOT_DURATION` | Duration does not match the service |
| 401 | `UNAUTHENTICATED` / `INVALID_TOKEN` | Authentication required |
| 403 | `FORBIDDEN` | Incorrect role or resource belongs to another staff member |
| 404 | `SERVICE_NOT_FOUND` | Service missing or inactive |
| 404 | `SLOT_NOT_FOUND` / `BOOKING_NOT_FOUND` | Resource does not exist |
| 409 | `SLOT_OVERLAP` | Availability overlaps an existing own slot |
| 409 | `SLOT_HAS_BOOKINGS` | Deleting the slot would lose booking history |
| 409 | `INVALID_BOOKING_STATUS` | Shared transition rules reject the change |
| 500 | `INTERNAL_SERVER_ERROR` | Unexpected server or database failure |

## Asynchronous booking emails

The server starts one `BookingNotificationWorker` after connecting to PostgreSQL. It
subscribes to Member 3's `bookingChanged` event. Staff changes publish the same event.
The worker queues deliveries on `setImmediate` and processes them sequentially outside
the HTTP request. Recipient lookup and Nodemailer delivery are separate dependencies.

Emails cover `PENDING`, `CONFIRMED`, `COMPLETED` and `CANCELLED`. The customer is looked up
by the event's customer ID; the message includes the booking reference, service, new status
and appointment time in Europe/Berlin. It describes the triggering change rather than
re-reading a potentially newer booking status.

### Feature flag and SMTP setup

`BOOKING_EMAIL_NOTIFICATIONS_ENABLED` is OFF by default. Only `true`, `on` and `1`
(case-insensitive, with surrounding whitespace ignored) enable it. Missing, invalid or
unreadable values mean OFF. The flag is checked on enqueue, before processing, and again
after recipient lookup. Turning it OFF suppresses queued messages that have not yet been
sent; an SMTP send already in progress cannot be recalled. It never grants permissions
or changes booking behavior. Environment changes normally require restarting the server.

Copy the settings from `backend/.env.example` into your untracked `.env`. To enable mail:

```env
BOOKING_EMAIL_NOTIFICATIONS_ENABLED=true
SMTP_HOST=your-smtp-host
SMTP_PORT=587
SMTP_SECURE=false
SMTP_FROM=bookings@your-domain.example
SMTP_USER=your-smtp-user
SMTP_PASSWORD=your-smtp-password
```

Use your provider's actual settings. Set `SMTP_SECURE=true` for implicit TLS, commonly on
port 465. Port 587 uses Nodemailer's normal STARTTLS behavior. Local SMTP test servers may
leave both username and password empty; otherwise supply both. Connection, greeting and
socket timeouts are 10 seconds. Configuration is read lazily on the first enabled send,
so SMTP credentials are unnecessary while the flag is OFF. Do not commit credentials.

Delivery errors are logged and the queue continues. They do not roll back bookings or
change API success responses. On SIGINT/SIGTERM, the server stops accepting requests,
finishes pending requests, drains the worker and closes the database pool.

### Milestone 2 delivery limits (historical)

M3 adds [in-process duplicate protection](bonuses.md). The following describes the earlier version.

The event bus and queue are in memory. There is no durable outbox, retry, deduplication,
cross-process queue or delivery guarantee across crashes/restarts. A single worker handles
emails sequentially, so a slow SMTP server delays subsequent deliveries. Persistent,
bounded delivery and operational monitoring can be added later with team agreement.
SMTP acceptance proves handoff to the SMTP server, not arrival in a recipient's inbox.

## Staff interface

Sign in as the demo staff user, then open **My Schedule**. The dashboard shows an overview,
active-service selection, availability and assigned bookings. Selecting a service determines
the end time from its duration. The start input uses the device's displayed timezone;
appointment lists use Europe/Berlin. The interface displays empty/loading/error states,
refreshes after changes, disables removal when booking history exists, and offers only
the next valid staff status action. Backend checks remain authoritative.

## Verification

From `backend`:

```bash
npm ci
npm run typecheck
npm run test:typecheck
npm run build
npm test
```

From `frontend`:

```bash
npm ci
npm run build
npm run lint
```

The staff TypeScript also passes the frontend compiler's `--strict` option. The existing
frontend project compiler settings are preserved.

### Isolated PostgreSQL tests

Create a disposable test database. Set `QUICKBOOK_STAFF_TEST_DATABASE_URL` to its connection
string. The role needs permission to create a schema. The tests generate a unique
`staff_test_<uuid>` schema, load the unchanged project schema, reset only that schema's
fixtures, then drop it and close the pool. Never point tests at a production database.

PowerShell, from `backend`:

```powershell
$env:QUICKBOOK_STAFF_TEST_DATABASE_URL = 'postgresql://test-user:test-password@localhost:5432/quickbook_test'
$env:RUN_DB_TESTS = '1'
node node_modules/jest/bin/jest.js --runInBand --runTestsByPath tests/integration/staff.database.test.ts
```

Unset `RUN_DB_TESTS` before returning to the standard suite:

```powershell
Remove-Item Env:RUN_DB_TESTS
npm test
```

The separate services database suite has its own existing setup; the command above runs
only Member 4's isolated tests. To include Member 3's optional PostgreSQL cases in the
standard suite, set `QUICKBOOK_BOOKINGS_TEST_DATABASE_URL` as documented in the root README.

### Test traceability

| File/check | Coverage |
|---|---|
| `backend/tests/integration/staff.test.ts` | All five endpoint access checks; STAFF ownership via token; body/ID/timestamp validation; successful operations; repository outcomes; shared transition inputs and events |
| `backend/tests/integration/staff.database.test.ts` | Persistence, ownership, active services, duration, concurrent overlapping slots, adjacent/different staff slots, history preservation, transitions, duplicate confirmations, customer cancellation races, reservation/delete races |
| `backend/tests/unit/notifications.test.ts` | Flag ON/OFF/missing/unreadable; asynchronous FIFO delivery; failure isolation; shutdown drain; recipient lookup; every booking status; Nodemailer configuration |
| Browser verification | Demo staff login; dashboard; adding/removing availability; overlap error; confirming/completing a booking; disabled history removal; desktop and 390px mobile layout; console errors |
| Local SMTP smoke check | Actual Nodemailer messages for all four statuses through the integrated API/event/worker path; flag OFF suppression; loopback sink only |

The initial M2 tests were added alongside implementation; that historical contribution
does not claim a recorded test-first RED/GREEN sequence. The M3 follow-up below records one. Unit and mocked HTTP tests complement real database and
browser checks.

Initial implementation checkpoint on December 1, 2026, using a disposable local PostgreSQL 17 instance:

| Check | Result |
|---|---|
| Backend typecheck, test typecheck and build | PASS |
| Standard suite with Member 3's optional PostgreSQL cases enabled | 143/143 tests passed, no skips |
| Separate staff PostgreSQL suite | 16/16 tests passed |
| Frontend production build, strict TypeScript check and lint | PASS, no lint warnings |
| Browser staff workflows and responsive layout | PASS, no console errors or horizontal overflow at 390px |
| Integrated Nodemailer SMTP smoke check | Four messages accepted by a loopback sink, one per status; OFF suppression passed |

The initial checkpoint did not run the seven services-only database tests; the review
revalidation below includes them. At that initial checkpoint, browser checks
used the application's demo accounts and an isolated seeded schema. No external email
was sent, and no existing user database was modified.

### PR #16 review revalidation

Synchronized `feature/staff-notifications` with `develop` at
`cdbabfdce23aec55b50b4079c046126a9e50fa63`, preserving all five upstream commits,
including the customer booking/availability journey test. The merge required no manual
conflict resolution. No production behavior or shared schema was changed during this review.

| Requested check | Result |
|---|---|
| Complete standard suite, with `QUICKBOOK_BOOKINGS_TEST_DATABASE_URL` set | 144/144 tests passed across 11 suites; no skips |
| Services PostgreSQL integration suite | 7/7 tests passed |
| Staff PostgreSQL integration suite | 16/16 tests passed |
| Backend `npm run typecheck` | PASS |
| Backend `npm run test:typecheck` | PASS |
| Backend `npm run build` | PASS |
| Frontend `npm run build` | PASS |
| Frontend `npm run lint` | PASS, no warnings |
| Total automated tests | 167 passed, zero failures or skips |

Database tests used a fresh, loopback-only PostgreSQL 17.12 instance with three separate
databases: `quickbook_bookings_test`, `quickbook_test` (services), and `quickbook_staff_test`.
The services suite used its required `quickbook_test_app` account and original schema;
bookings and staff used generated schemas in their own databases. Cleanup verification
found zero remaining service fixture rows and zero generated booking/staff schemas.
Temporary `.env.test` settings remained untracked and were restored after verification.

The completion policy was explicitly confirmed during review: keep the current
status-only rule. Assigned staff may complete a `CONFIRMED` booking before its scheduled
time. The existing PostgreSQL transition test now names and asserts this future-booking
case. No new time restriction, feature or refactoring was introduced.

Commands run after setting the isolated database connection strings and dedicated
services `.env.test` configuration:

```powershell
# backend - RUN_DB_TESTS is unset for the complete standard suite
npm run typecheck
npm run test:typecheck
npm run build
npm test

# backend - separate services and staff PostgreSQL suites
$env:RUN_DB_TESTS = '1'
node node_modules/jest/bin/jest.js --runInBand --runTestsByPath tests/integration/services.database.test.ts tests/integration/staff.database.test.ts
Remove-Item Env:RUN_DB_TESTS

# frontend
npm run build
npm run lint
```

## M3 final verification

The M3 follow-up retains the staff completion policy and layered module. It adds
a shared fail-closed flag guard, test-first evidence, and real PostgreSQL tests of the
HTTP booking and staff flow with simulated SMTP failure, ON/OFF/default behavior,
and duplicate replay. See [M3 TDD and commands](M3-shady-tdd.md) and
[manual acceptance cases](M3-shady-manual-tests.md).
The earlier M2 evidence above remains historical.

## Architecture and integration

The controller handles HTTP and shared auth/validation. `StaffService` decides business
outcomes and obtains transitions from the shared rule. `StaffRepository` runs parameterized
SQL and owns transactions. It implements `StaffStore` for dependency inversion. The
notification service depends on `RecipientStore` and `EmailSender`; the worker depends on
a delivery callback and a flag reader. Imperative request/transaction/queue handling is
combined with declarative SQL filtering, DTO mapping and React rendering.

The shared schema, existing auth, services and bookings modules are unchanged. Integration
touchpoints are the app router mount, worker startup/shutdown, staff navigation mount,
Nodemailer dependencies, example configuration and a README link. No teammates' feature
branches or `main`/`develop` are modified by this contribution.

## AI assistance

OpenAI Codex assisted Shady with Member 4's staff backend, PostgreSQL queries, notification
worker and email adapter, frontend components, automated tests and documentation. Shady
should review and understand these contributions before approving their pull request.
Reported verification results are from executed checks, not generated measurements.
