# QuickBook - Service Booking Platform

[M2 feedback, live database tests, SMTP demo and programming styles](docs/M2-feedback.md) · [M3 team walkthrough](docs/M3-release.md)
Current release verification covers 202 distinct backend tests with PostgreSQL (173 standard plus 29 dedicated database cases). See [both live commands](docs/M2-feedback.md) and [the run summaries](docs/evidence/M3-live-tests.txt).



## Project Overview

QuickBook is a web-based appointment booking platform for barber shops and salons.

## Course

INCS 510 - Software Construction & Testing  
GIU Berlin - Winter 2026

## Architecture

Layered Monolithic Architecture

## Technology Stack

- TypeScript
- Node.js
- Express
- React
- PostgreSQL
- Zod
- JWT
- bcrypt
- Nodemailer
- Jest

## Team Responsibilities

| Member | Module | Requirements |
|--------|--------|--------------|
| 1 | Authentication and Security | FR1, NFR1, NFR5 |
| 2 | Services and Availability | FR2, FR3, NFR3 |
| 3 | Booking Management | FR4, NFR2 |
| 4 | Staff Schedule and Notifications | FR5, NFR4 |

## Project Structure

- `backend`: REST API and business logic.
- `frontend`: Web user interface.

## Current Milestone

Milestone 3 — Final delivery

[Story and test matrix](docs/M3-traceability.md) · [Browser and API evidence](docs/FR2-FR3-manual-tests.md) · [Performance](docs/NFR3-performance.md)

### Backend regression

See the [release checklist and team walkthrough](docs/M3-release.md) for final checks. Before the bonuses, the isolated backend run passed both TypeScript checks, the build and 192 tests in 15 suites (168 standard and 24 dedicated database cases). [Pre-bonus run](docs/evidence/M3-patterns-regression.txt) · [Earlier 172-test baseline](docs/evidence/M3-regression.txt). This local run used Node 24 and PostgreSQL 19. Browser checks and performance runs are counted separately.

From backend, install with `npm ci`. Follow Testing section 4 to create an isolated quickbook_test database and .env.test. Set both QUICKBOOK_BOOKINGS_TEST_DATABASE_URL and QUICKBOOK_STAFF_TEST_DATABASE_URL to a disposable database where the role can create schemas. Never use shared development data. With RUN_DB_TESTS unset, execute

```bash
npm run typecheck
npm run test:typecheck
npm run build
npm test
npm run test:db
```

The first Jest command includes the booking journey when its URL is set. The second selects only database files. Missing URLs can skip coverage. [GitHub Actions](.github/workflows/quickbook-backend.yml) provides both URLs and a temporary PostgreSQL 17 service for pull requests to develop and main.

## Prerequisites

- Node.js and npm
- PostgreSQL
- Git

## Project Setup

### 1. Clone the repository

Clone the QuickBook repository and open it in VS Code.

```bash
git clone https://github.com/Ali-Zaher-1/QuickBook.git
cd QuickBook
git switch develop
```

### 2. Backend dependencies

From the project root:

```bash
cd backend
npm ci
```

### 3. Database setup

Create a PostgreSQL database named `quickbook`.

From the backend directory, execute:

```bash
psql -U postgres -h localhost -d quickbook -v ON_ERROR_STOP=1 -f database/schema.sql
```

Connect to the `quickbook` database as the administrator.

Create the application database account:

```sql
CREATE ROLE quickbook_app LOGIN;
```

Set its password using:

```sql
\password quickbook_app
```

Grant the application permissions:

```sql
GRANT CONNECT ON DATABASE quickbook TO quickbook_app;

GRANT USAGE ON SCHEMA public TO quickbook_app;

GRANT SELECT, INSERT, UPDATE, DELETE
ON ALL TABLES IN SCHEMA public TO quickbook_app;

GRANT USAGE, SELECT
ON ALL SEQUENCES IN SCHEMA public TO quickbook_app;
```

Database creation, schema initialization and application account creation are required only during the initial setup.

### 4. Environment configuration

Copy `backend/.env.example` to `backend/.env` and configure your local database credentials.

```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=quickbook
DB_USER=quickbook_app
DB_PASSWORD=your_database_password
PORT=3000
JWT_SECRET=your_private_jwt_secret
```

Generate a private random JWT secret using:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Replace the JWT secret placeholder with the generated value.

Never commit the `.env` file or share private credentials.

### 5. Development seed data

Both seed scripts are intended for development databases only.

Execute the scripts from the backend directory in the following order.

#### 5.1. Seed demo users

```bash
psql -U quickbook_app -h localhost -d quickbook -v ON_ERROR_STOP=1 -f database/seed.sql
```

Demo credentials:

| Role | Email | Password |
|------|-------|----------|
| Customer | customer@quickbook.test | customer123 |
| Staff | staff@quickbook.test | staff123 |
| Admin | admin@quickbook.test | admin123 |

#### 5.2. Seed services and availability

```bash
psql -U quickbook_app -h localhost -d quickbook -v ON_ERROR_STOP=1 -f database/seed-services.sql
```

The services seed script requires the demo customer and staff accounts created by `seed.sql`.

The script provides development data for FR2 and FR3:

- Two active services and one inactive service.
- Eight appointment slots across different services and dates.
- Four booking records covering PENDING, CONFIRMED, COMPLETED and CANCELLED statuses.

On a fresh database the script prints **demo_berlin_date**, seven Berlin calendar days from seeding. Select this day for Haircut (09:00, 11:00 and 11:30) or Beard Trim (12:00). The completed example is yesterday. Existing overlapping slots are skipped. Repeating the seed on the same day preserves existing bookings. On a later day it can add a new set of examples. Use a disposable development database only.

### 6. Start the backend

From the backend directory:

```bash
npm run dev
```

Backend: http://localhost:3000

### 7. Start the frontend

Open another terminal from the project root:

```bash
cd frontend
npm ci
npm run dev
```

Frontend: http://localhost:5173

### 8. Verify the installation

Open the frontend and confirm that the backend connection is successful.

Use the demo accounts to verify authentication and role-based navigation.

## Authentication API - Member 1

### Login

`POST /api/auth/login`

Request body:

```json
{
  "email": "customer@quickbook.test",
  "password": "customer123"
}
```

On success, the endpoint returns HTTP `200` with a signed, one-hour bearer token and public user details (`id`, `name`, `email`, and `role`).

| Status Code | Description |
|-------------|-------------|
| 200 | Successful login |
| 400 | Invalid request data |
| 401 | Invalid credentials |

Errors use a consistent response structure:

```json
{
  "error": {
    "code": "INVALID_CREDENTIALS",
    "message": "Invalid email or password"
  }
}
```

### Authenticated user

`GET /api/auth/me`

Required authorization header:

```text
Authorization: Bearer <token>
```

Missing or invalid tokens return HTTP `401`.

The exported `requireRole` middleware protects role-specific endpoints and returns HTTP `403` when an authenticated user lacks the required role.

Supported roles:

- CUSTOMER
- STAFF
- ADMIN

### Access control and administration

FR1, NFR1 and NFR5 support US02–US04. The server verifies each bearer token, then looks up its subject in PostgreSQL. The current account determines the name, email and role. A deleted account or an expired or invalid token returns `401`. A valid account without permission receives `403`. The client may need to sign in again to refresh its navigation after a role change.

| GET route | Who can use it | Response |
|---|---|---|
| `/api/bookings/me` | Customer | Own bookings only |
| `/api/staff/bookings` | Staff | Assigned bookings only |
| `/api/bookings/:id` | Owner, assigned staff or admin | One booking inside `booking` |
| `/api/admin/users` | Admin | User IDs, names, email addresses and roles inside `users` |
| `/api/admin/bookings` | Admin | All bookings inside `bookings` |

For individual booking reads, a non-decimal ID or an ID outside 1–2147483647 returns `400 INVALID_REQUEST`. A missing record returns `404 BOOKING_NOT_FOUND`. Customer creation and cancellation remain customer-only operations. Staff updates continue through the staff routes.

To check the read-only admin view, sign in with the seeded admin, open **Users**, then **All bookings**. Use an isolated development database. The email notification flag does not affect authorization.

From `backend`, run `npm test -- --runTestsByPath tests/unit/authMiddleware.test.ts tests/integration/security.test.ts` for focused checks. Configure the disposable booking database as described in Testing before running `npm test -- --runTestsByPath tests/integration/bookings.test.ts` to include real ownership checks, role changes and account removal. Run both regression commands at the top of this README before merging.

## Services and Availability - Ali Zaher

### Requirements

- FR2 - Services: Customers can view available services and their details.
- FR3 - Availability: Customers can check available slots for a selected service and date.
- NFR3 - Performance: At least 95% of availability requests should finish within 1 second under 50 concurrent users.
- NFR5 - Validation: The API validates requests and returns clear, consistent error messages.

Related user story:

**US01:** As a customer, I want to browse services and available slots so that I can choose a suitable appointment.

### Implemented Functionality

- Retrieve active services and their details.
- Retrieve available appointment slots for a selected service and date.
- Exclude inactive services and past appointment slots.
- Exclude slots reserved by PENDING, CONFIRMED or COMPLETED bookings.
- Include future slots with CANCELLED bookings when no other reservation exists.
- Return available slots in chronological order.
- Validate service IDs and calendar dates before database access.
- Display services, date selection, available slots and the selected appointment summary in the customer interface.

### Architecture and Code Quality

The module follows the layered monolithic architecture defined in Milestone 1.

The implementation separates responsibilities into:

- Controller: Handles HTTP requests and responses.
- Schema: Performs runtime input validation using Zod.
- Service: Applies business rules and converts database records into DTOs.
- Repository: Executes parameterized PostgreSQL queries.
- Frontend: Displays services and available appointments.

The service depends on ServiceRepositoryContract rather than a concrete database implementation, supporting dependency inversion and isolated unit testing.

The module uses imperative programming for request handling and fail-fast business rules, and declarative programming for DTO mapping, SQL filtering and frontend rendering.

### API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/services` | Retrieve active services |
| GET | `/api/services/:id/slots?date=YYYY-MM-DD` | Retrieve available appointment slots |

Both endpoints are currently public read-only endpoints. Booking creation and other protected operations are handled separately.

#### Retrieve active services

`GET /api/services`

No request body or query parameters are required.

Example success response - HTTP 200:

```json
{
  "services": [
    {
      "id": 3,
      "name": "Haircut",
      "description": "Standard haircut",
      "durationMinutes": 30,
      "price": 15
    }
  ]
}
```

| Status | Description |
|--------|-------------|
| 200 | Active services returned successfully |
| 500 | Unexpected server or database error |

When no active services exist, the endpoint returns HTTP 200 with an empty services array.

#### Retrieve available appointment slots

`GET /api/services/3/slots?date=2026-12-10`

Request parameters:

| Parameter | Validation |
|-----------|------------|
| id | Positive integer between 1 and 2147483647 |
| date | Valid calendar date in YYYY-MM-DD format, with year between 0001 and 9999 |

The selected calendar date is interpreted in the Europe/Berlin timezone. Response timestamps use ISO 8601 UTC format.

Example success response - HTTP 200:

```json
{
  "slots": [
    {
      "id": 8,
      "serviceId": 3,
      "startTime": "2026-12-10T08:00:00.000Z",
      "endTime": "2026-12-10T08:30:00.000Z"
    }
  ]
}
```

| Status | Error code | Description |
|--------|------------|-------------|
| 200 | - | Available slots returned successfully |
| 400 | INVALID_REQUEST | Invalid service ID, invalid date or missing date |
| 404 | SERVICE_NOT_FOUND | Service does not exist or is inactive |
| 500 | INTERNAL_SERVER_ERROR | Unexpected server or database error |

When no slots are available, the endpoint returns HTTP 200 with an empty slots array.

Example validation error for year 0000:

```json
{
  "error": {
    "code": "INVALID_REQUEST",
    "message": "Invalid request input",
    "details": {
      "formErrors": [],
      "fieldErrors": {
        "date": [
          "Year must be between 0001 and 9999"
        ]
      }
    }
  }
}
```

The example IDs and appointment dates are illustrative. Actual IDs are generated by PostgreSQL, and availability depends on current database records and time.

### Performance Verification

NFR3 was evaluated using 50 concurrent simulated users against the running availability API and PostgreSQL database.

Four local load test runs were executed on December 1, 2026.

- Total measured requests: 4,000.
- Successful requests: 4,000.
- Failed requests: 0.
- Requests completed within one second: 100%.
- Worst observed per-run P95: 56.93 ms.
- Maximum observed response time: 216.38 ms.

Result: PASS under the tested local conditions.

Full execution instructions, measurements, test conditions and limitations are documented in the [Availability Performance Testing report](backend/tests/performance/README.md).

Post-integration performance verification was completed after integrating customer booking management. All four additional runs passed, with 4,000 successful requests, zero failures and 100% of requests completing within one second.

The post-integration overall average response time was approximately 18.58 ms, the worst observed per-run P95 was 62.77 ms, and the maximum response time was 233.11 ms.

Across both testing stages, all 8,000 measured requests satisfied the NFR3 response time threshold.

The complete baseline comparison and limitations are documented in the [Availability Performance Testing report](backend/tests/performance/README.md).

### Current Progress

The services and availability backend, customer browsing interface, unit tests, HTTP integration tests, real PostgreSQL integration tests and initial performance verification are implemented.

Integration with customer booking creation and cancellation is complete.

The customer journey has been verified through manual browser testing and an automated cross-module HTTP integration test using PostgreSQL.

Availability correctly changes when a customer creates or cancels a booking. Post-integration NFR3 performance verification has also passed.

Staff operations and notification delivery are outside the scope of this customer-side verification.


## Booking Management - Member 3

FR4 lets customers reserve a slot, view their own appointments and cancel an eligible booking.
NFR2 uses the existing PostgreSQL `unique_reserved_slot` partial unique index. Creation checks slot
eligibility and reserves it in one statement. Cancellation locks the booking while checking ownership
and status, then releases the slot by marking the record `CANCELLED`.

### Booking API

Use a bearer token in the `Authorization` header. Creation, personal history and cancellation
require a customer. The API derives the customer ID from the authenticated session.
IDs are positive PostgreSQL integers.

| Method and path | Request | Success |
|---|---|---|
| `POST /api/bookings` | JSON body with `serviceId` and `slotId` | `201` with `{ booking }`. The status starts at `PENDING`. |
| `GET /api/bookings/me` | No body | `200` with `{ bookings }`, newest first. An empty list is valid. |
| `GET /api/bookings/:id` | Owner, assigned staff or admin | `200` with `{ booking }` including customer and staff details |
| `PATCH /api/bookings/:id/cancel` | Booking ID in the path | `200` with `{ booking }` and status `CANCELLED`. |

Example creation body

```json
{ "serviceId": 1, "slotId": 5 }
```

Each booking contains `id`, `serviceId`, `slotId`, `serviceName`, `startTime`, `endTime`, `status`
and `createdAt`. Times use ISO 8601 UTC strings. The customer interface displays them in Europe/Berlin.

| Status | Error code | When it occurs |
|---|---|---|
| `400` | `INVALID_REQUEST` | Invalid body or booking ID |
| `401` | `UNAUTHENTICATED` or `INVALID_TOKEN` | Missing, invalid or expired bearer token |
| `403` | `FORBIDDEN` | Customer role required or another customer owns the booking |
| `404` | `BOOKING_NOT_FOUND` | Booking ID does not exist when viewing or cancelling |
| `409` | `SLOT_UNAVAILABLE` | Slot is reserved, missing, past or belongs to a different or inactive service |
| `409` | `INVALID_BOOKING_STATUS` | Booking is already cancelled or completed |

### Status changes and notification integration

The shared `canTransitionBooking` rule permits `PENDING → CONFIRMED → COMPLETED` and cancellation
from `PENDING` or `CONFIRMED`. `COMPLETED` and `CANCELLED` are terminal.
The [State pattern](backend/src/bookings/bookingStatus.ts) delegates decisions to pending,
confirmed and terminal handlers. This keeps both services consistent while PostgreSQL
checks the actual source status during the write. See the [manual cases, TDD history
and discussion guide](docs/booking-verification.md).

After a successful database change, the booking service schedules an in-process `bookingChanged`
event carrying `{ customerId, booking }`. Member 4's worker can subscribe with
`bookingEvents.on("bookingChanged", handler)` from `backend/src/bookings/bookingEvents.ts` and apply
the email feature flag at delivery. The event is held in memory and has no delivery retry.

### Running the booking tests

Use the standard Jest command from `backend`. To include the PostgreSQL tests, set
`QUICKBOOK_BOOKINGS_TEST_DATABASE_URL` to a disposable database before running it. The database role
needs permission to create a schema. The suite creates and drops its own isolated schema using
`database/schema.sql`.

```bash
QUICKBOOK_BOOKINGS_TEST_DATABASE_URL=postgresql://localhost/quickbook_test npm test
```

In PowerShell, set the connection string with
`$env:QUICKBOOK_BOOKINGS_TEST_DATABASE_URL = 'postgresql://localhost/quickbook_test'` before
running `npm test`.

For a focused run from the project root, use Node 24, Edge and a local test URL with
explicit user, password, port and database. Set the variable above in the same shell.
Leave `RUN_DB_TESTS` unset. Booking PostgreSQL tests belong to the standard suite.

```powershell
npm ci --prefix backend
npm ci --prefix frontend
npm run build --prefix backend
npm run build --prefix frontend
npm test --prefix backend -- bookingStatus bookings --verbose
npm run test:booking-ui --prefix backend
```

Expect 36 Jest passes with PostgreSQL. Without the URL, 17 of those cases skip.
The separate browser check requires the URL and creates its own schema. Set
`$env:BROWSER_CHANNEL = 'chrome'` to use installed Chrome instead of Edge.

## Staff Schedule and Notifications - Member 4

FR5 staff availability and assigned-booking management, the staff dashboard, and the
asynchronous booking email worker are implemented on `feature/staff-notifications`.
See [Member 4's API, configuration and verification guide](docs/staff-notifications.md)
for contracts, ownership and status rules, SMTP setup, test commands and delivery limitations.

The implementation reuses Member 1's authentication and error middleware, Member 2's
existing availability tables and services API, and Member 3's booking status rules and
`bookingChanged` event. It does not change the shared database schema or those modules.

### Member 4 — Milestone 3 final verification

M3 retains the original staff module and adds fail-closed flag handling, real PostgreSQL
HTTP/notification integration tests, and recorded Red → Green → Refactor evidence.
See [TDD, configuration and test results](docs/M3-shady-tdd.md),
[staff manual acceptance cases](docs/M3-shady-manual-tests.md), and
[Observer and Adapter design](docs/notification-patterns.md).
Run from `backend`:

```bash
npm test -- --runTestsByPath tests/unit/notifications.test.ts tests/integration/staff.test.ts tests/integration/notificationPatterns.test.ts
# Set QUICKBOOK_STAFF_TEST_DATABASE_URL to a disposable database first.
RUN_DB_TESTS=1 npm test -- --runTestsByPath tests/integration/staff.database.test.ts tests/integration/staffNotifications.database.test.ts
```

Email defaults OFF if the flag is missing, invalid or unreadable.
Enabled deliveries require SMTP configuration from `backend/.env.example`.
The worker logs failures without rolling back bookings; successful duplicate events
are suppressed within a bounded in-memory cache, not across restarts.

## Design patterns

[Observer and Adapter](docs/notification-patterns.md) connect customer and staff booking changes to email. The guide maps both patterns to code, explains their trade-offs and gives the focused test command.

## Testing

The backend uses Jest and Supertest for automated testing.

### 1. Standard Automated Tests

From the backend directory:

```bash
npm test
```

This command executes unit tests and HTTP integration tests.

When QUICKBOOK_BOOKINGS_TEST_DATABASE_URL is configured, it also executes the booking PostgreSQL integration tests and the automated cross-module customer journey.

Without this environment variable, the PostgreSQL-dependent booking tests are skipped.

The dedicated services and availability PostgreSQL suite is executed separately using `npm run test:db`.

A running PostgreSQL test database is required when QUICKBOOK_BOOKINGS_TEST_DATABASE_URL is configured. Without this environment variable, the PostgreSQL-dependent booking tests are skipped.

### 2. Type Checking and Build Verification

From the backend directory:

```bash
npm run typecheck
npm run test:typecheck
npm run build
```

From the frontend directory:

```bash
npm run build
npm run lint
```

### 3. Code Coverage

From the backend directory:

```bash
npm run test:coverage
```

This generates a coverage report for the standard automated test suite.

The report includes statement, branch, function and line coverage.

The Services and Availability module achieved 100% measured statement, branch, function and line coverage in the baseline report before the additional unit tests and year-zero regression test were introduced.

Code coverage measures executed code and does not replace correctness testing against a real database.

### 4. Real PostgreSQL Integration Tests

The real database integration tests use the actual ServiceService, ServiceRepository and PostgreSQL database without mocking database queries.

#### Initial Test Database Setup

A separate database and restricted account are required:

- Database: quickbook_test
- Account: quickbook_test_app

Connect to PostgreSQL as the administrator:

```bash
psql -U postgres -h localhost -p 5432 -d postgres
```

Create the test account and database:

```sql
CREATE ROLE quickbook_test_app LOGIN;

CREATE DATABASE quickbook_test;

REVOKE CONNECT ON DATABASE quickbook_test FROM PUBLIC;

GRANT CONNECT, CREATE ON DATABASE quickbook_test
TO quickbook_test_app;
```

Set the test account password using the psql command:

```sql
\password quickbook_test_app
```

To isolate the development database from the test account, preserve access for the existing development application account before removing public connection access:

```sql
GRANT CONNECT ON DATABASE quickbook TO quickbook_app;

REVOKE CONNECT ON DATABASE quickbook FROM PUBLIC;
```

If additional development database accounts exist, explicitly preserve their required connection permissions before revoking public access.

Exit psql:

```sql
\q
```

From the backend directory, initialize the test database using the existing project schema:

```bash
psql -U postgres -h localhost -p 5432 -d quickbook_test -v ON_ERROR_STOP=1 -f database/schema.sql
```

Connect to the test database as the administrator:

```bash
psql -U postgres -h localhost -p 5432 -d quickbook_test
```

Grant the restricted test account the required permissions:

```sql
GRANT USAGE ON SCHEMA public
TO quickbook_test_app;

GRANT SELECT, INSERT, UPDATE, DELETE
ON ALL TABLES IN SCHEMA public
TO quickbook_test_app;

GRANT USAGE, SELECT
ON ALL SEQUENCES IN SCHEMA public
TO quickbook_test_app;
```

Exit psql:

```sql
\q
```

Database creation, account creation and schema initialization are required only during initial setup.

Do not execute the development seed scripts against the test database.

#### Test Environment Configuration

Copy `backend/.env.test.example` to `backend/.env.test`.

Configure the test database credentials:

```env
TEST_DB_HOST=localhost
TEST_DB_PORT=5432
TEST_DB_NAME=quickbook_test
TEST_DB_USER=quickbook_test_app
TEST_DB_PASSWORD=your_test_database_password
```

The `.env.test` file contains private credentials and must never be committed.

#### Execute Real Database Tests

From the backend directory:

```bash
npm run test:db
```

The database tests are executed separately from the standard test suite.

The test suite:

- Verifies the configured database and account.
- Verifies the actual connected database and account before inserting records.
- Generates dynamic appointment dates using Europe/Berlin.
- Creates uniquely identified test fixtures.
- Captures generated database IDs.
- Removes only its own records in foreign-key dependency order.
- Closes the database connection pool after execution.

No unrestricted DELETE, TRUNCATE or DROP TABLE operations are used.

The test database should be empty after successful cleanup when it was empty before execution.

An unexpected process termination or database outage may prevent fixture cleanup.

### 5. Services and Availability Test Traceability

All Services and Availability functional tests are related to user story US01.

| Test ID | Requirement | Verified Behavior |
|---------|-------------|-------------------|
| FR2-T01 | FR2 | Successful services response |
| FR2-T02 | FR2 | Correct service details |
| FR2-T03 | FR2 | Empty services response |
| FR2-T04 | FR2, NFR5 | Consistent server error |
| FR3-T01 | FR3 | Successful availability response |
| FR3-T02 | FR3 | Correct appointment details |
| FR3-T03 | FR3 | Empty availability response |
| FR3-T04 | FR3 | Nonexistent service rejected |
| FR3-T05 | FR3 | Inactive service rejected |
| FR3-T06 | FR3, NFR5 | Invalid service IDs rejected |
| FR3-T07 | FR3, NFR5 | Invalid calendar dates and year zero rejected |
| FR3-T08 | FR3, NFR5 | Missing date rejected |
| FR3-T09 | FR3, NFR5 | Consistent server error |
| FR3-T10 | FR3, NFR5 | Valid service ID boundaries accepted |
| FR3-T11 | FR3, NFR5 | Valid year boundaries and leap day |
| UNIT-FR2-01 | FR2 | Service record to DTO conversion |
| UNIT-FR3-01 | FR3 | Nonexistent service rejected before slot query |
| UNIT-FR3-02 | FR3 | Inactive service rejected before slot query |
| UNIT-FR3-03 | FR3 | Correct service ID and date forwarded |
| UNIT-FR3-04 | FR3 | ISO timestamp conversion |
| DB-FR2-01 | FR2 | Actual database active-service filtering |
| DB-FR3-01 | FR3 | Actual database service filtering |
| DB-FR3-02 | FR3 | Actual database Berlin date filtering |
| DB-FR3-03 | FR3 | Reserved slots excluded |
| DB-FR3-04 | FR3 | Future cancelled slots included |
| DB-FR3-05 | FR3 | Past slots excluded |
| DB-FR3-06 | FR3 | Chronological slot ordering |
| DB-FR3-07 | FR3 | Rebooked slot remains hidden |
| NFR3-T01 | NFR3, FR3 | Availability response time under concurrent load |

#### Test Files and Execution Results

M3 services and availability results:

| Test File | Test Type | Passed |
|-----------|-----------|--------|
| `backend/tests/integration/services.test.ts` | HTTP integration with mocked database | 4/4 |
| `backend/tests/integration/availability.test.ts` | HTTP integration with mocked database | 23/23 |
| `backend/tests/unit/serviceService.test.ts` | Isolated unit testing | 5/5 |
| `backend/tests/integration/services.database.test.ts` | Real PostgreSQL integration | 8/8 |
| Total | Automated functional tests | 40/40 |

Parameterized tests execute multiple input cases under the same test ID.

### 6. TDD and Testing Techniques

FR2 and FR3 were developed using test-first development.

- RED: Write failing HTTP integration tests.
- GREEN: Implement the minimum functionality required to pass the tests.
- Regression verification: Execute the existing test suite after implementation.

A year-zero validation defect was later identified through an actual API request. The invalid date returned HTTP 500 instead of HTTP 400.

The existing parameterized invalid-date test was extended before applying a minimal Zod validation refinement. The failing regression test and subsequent passing result provide additional RED/GREEN evidence.

The dedicated unit and real database integration tests were added after the initial implementation to strengthen verification. They are not claimed as original test-first development evidence.

Testing techniques include:

- Arrange, Act, Assert.
- Equivalence partitioning.
- Boundary value analysis.
- Parameterized testing.
- Dependency-based isolated unit testing.
- Real database integration testing.
- Regression testing.

### 7. Performance Testing

From the backend directory, build and start the application:

```bash
npm run build
npm start
```

In a separate terminal, from the backend directory:

```bash
node tests/performance/availability-load.mjs
```

On the day you seed, the default is the printed demo date. Later, pass the printed date as YYYY-MM-DD while it is still in the future. Use a future Berlin date with at least one free slot for every active service in an isolated database. See [M3 conditions and results](docs/NFR3-performance.md).

See the [performance report](backend/tests/performance/README.md) for test conditions, complete results and limitations.

### 8. End-to-End Verification

#### Automated Cross-Module Customer Journey

| Property | Value |
|---|---|
| Test ID | E2E-CUSTOMER-01 |
| Requirements | FR1, FR2, FR3, FR4 |
| User stories | US01, US02, US03 |
| Test file | backend/tests/integration/bookings.test.ts |
| Test type | Cross-module HTTP integration |
| Database | Real PostgreSQL |
| Result | PASS |

The automated test verifies the following customer journey:

1. Authenticate a customer using valid credentials.
2. Retrieve available services.
3. Retrieve available appointment slots.
4. Create a PENDING booking using the authenticated customer token.
5. Verify that the reserved appointment is excluded from availability.
6. Cancel the booking.
7. Verify that the appointment becomes available again.
8. Verify the persisted CANCELLED booking in PostgreSQL.

The test reuses the existing booking integration test infrastructure, fixtures and database cleanup mechanism.

No additional dependencies or production code changes were required.

#### Manual Browser Verification

The customer booking journey was also verified manually through the React frontend.

The verification covered customer login, service selection, appointment selection, booking creation, booking persistence, cancellation and restoration of appointment availability.

Booking persistence was verified after reloading the application.

#### Isolated Booking Test Database

The PostgreSQL-dependent booking tests were executed using a dedicated local database named `quickbook_booking_test`.

The existing restricted test account, `quickbook_test_app`, was granted CONNECT and CREATE privileges on this database to allow the booking suite to create and remove its temporary test schema.

The connection string was supplied through the `QUICKBOOK_BOOKINGS_TEST_DATABASE_URL` environment variable.

Database credentials are not committed to the repository.

#### Historical M2 regression results

| Verification | Result |
|---|---|
| Booking integration suite | 27/27 passed |
| Complete standard suite with booking database enabled | 78/78 passed |
| Dedicated services PostgreSQL suite | 7/7 passed |
| Total automated tests | 85/85 passed |
| Total test suites | 10/10 passed |
| TypeScript source typecheck | PASS |
| TypeScript test typecheck | PASS |
| Backend build | PASS |
| Post-integration NFR3 | PASS |

The booking integration suite is included in the standard suite and is not counted twice.

The services and availability contribution at M2 contained 35 dedicated functional tests and one additional cross-module customer journey test.

#### Verification Scope

The automated journey exercises the REST API, authentication, business logic and real database persistence.

It does not automate browser interactions. Browser verification was performed manually.

The cross-module test was added after the initial implementation as regression and integration evidence, rather than as original test-first development evidence.

Staff workflows and notification delivery are outside the scope of this verification.


## Branching Strategy

| Branch | Purpose |
|--------|---------|
| `main` | Stable project versions |
| `develop` | Team integration |
| `feature/auth-security` | Omar Hany |
| `feature/services-availability` | Ali Zaher |
| `feature/booking-management` | Mahmoud |
| `feature/staff-notifications` | Shady (M2) |
| `feature/m3-shady-staff-notifications` | Shady (M3) |

Each member develops their assigned functionality on their feature branch and submits pull requests to `develop`.

Feature branches should be synchronized with `develop` before integration.

The `main` branch is reserved for stable project versions.


## Teamwork and Development Evidence

The Services and Availability module was developed on the `feature/services-availability` branch and integrated through pull requests targeting `develop`.

| Pull Request | Contribution |
|--------------|--------------|
| [PR #5](https://github.com/Ali-Zaher-1/QuickBook/pull/5) | Services and availability development seed data |
| [PR #7](https://github.com/Ali-Zaher-1/QuickBook/pull/7) | FR2 services API and test-first development |
| [PR #9](https://github.com/Ali-Zaher-1/QuickBook/pull/9) | FR3 availability API and test-first development |
| [PR #11](https://github.com/Ali-Zaher-1/QuickBook/pull/11) | Customer services and availability frontend |
| [PR #12](https://github.com/Ali-Zaher-1/QuickBook/pull/12) | NFR3 performance test and measured results |

M3 integration history includes [date boundaries](https://github.com/Ali-Zaher-1/QuickBook/pull/17), [decision rules](https://github.com/Ali-Zaher-1/QuickBook/pull/18), [security](https://github.com/Ali-Zaher-1/QuickBook/pull/19), [browser and performance evidence](https://github.com/Ali-Zaher-1/QuickBook/pull/20) and [CI and traceability](https://github.com/Ali-Zaher-1/QuickBook/pull/21).

The Git commit history records the test-first and implementation stages for FR2 and FR3.

Pull requests provide evidence of individual contributions, integration history and code changes.



## AI Assistance

ChatGPT assisted with the Observer and Adapter guide, integration tests DP-01 and DP-02, and regression execution.

ChatGPT assisted with integrating Omar’s authorization work with the existing customer and staff routes, the read-only admin views, regression tests and documentation.

ChatGPT assisted in drafting the shared project foundation, development seed scripts and project documentation.

For the Services and Availability module, ChatGPT also assisted in drafting the backend implementation, frontend components, validation schemas, automated tests, performance test script and documentation.

ChatGPT assisted with Member 3's booking API, PostgreSQL queries, customer interface, tests and API documentation.

AI-assisted contributions must be reviewed, understood and verified by the responsible team members.

Reported test and performance results are based on local execution rather than AI-generated measurements.

## M3 bonuses

See the [demonstration guide](docs/bonuses.md) for Nx boundaries, single-origin deployment, the [OpenAPI contract](docs/openapi.yaml), [Gherkin scenario](docs/customer-booking.feature), email duplicate protection and performance measurements.
