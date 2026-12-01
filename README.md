# QuickBook - Service Booking Platform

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

Milestone 2 - Beta Development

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

The scripts are designed to prevent duplicate seed records during repeated sequential execution in a controlled development database.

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

## Services and Availability - Member 2

### Requirements

- FR2: Customers can view available services and their details.
- FR3: Customers can check available appointment slots for a selected service and date.
- NFR3: At least 95% of availability requests must complete within one second under 50 concurrent users.

### Planned API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/services` | Retrieve active services |
| GET | `/api/services/:id/slots?date=YYYY-MM-DD` | Retrieve available appointment slots |

### Current Progress

The development seed script has been prepared to support services and availability implementation and testing.

API implementation, automated tests and performance verification are pending.

## Booking Management - Member 3

FR4 lets customers reserve a slot, view their own appointments and cancel an eligible booking.
NFR2 uses the existing PostgreSQL `unique_reserved_slot` partial unique index. Creation checks slot
eligibility and reserves it in one statement. Cancellation locks the booking while checking ownership
and status, then releases the slot by marking the record `CANCELLED`.

### Booking API

All three endpoints require a customer bearer token in the `Authorization` header. The API derives
the customer ID from that token. IDs are positive PostgreSQL integers.

| Method and path | Request | Success |
|---|---|---|
| `POST /api/bookings` | JSON body with `serviceId` and `slotId` | `201` with `{ booking }`. The status starts at `PENDING`. |
| `GET /api/bookings/me` | No body | `200` with `{ bookings }`, newest first. An empty list is valid. |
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
| `404` | `BOOKING_NOT_FOUND` | Booking ID does not exist when cancelling |
| `409` | `SLOT_UNAVAILABLE` | Slot is reserved, missing, past or belongs to a different or inactive service |
| `409` | `INVALID_BOOKING_STATUS` | Booking is already cancelled or completed |

### Status changes and notification integration

The shared `canTransitionBooking` rule permits `PENDING → CONFIRMED → COMPLETED` and cancellation
from `PENDING` or `CONFIRMED`. `COMPLETED` and `CANCELLED` are terminal. Staff can reuse this rule in
their status workflow.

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

## Testing

The backend uses Jest and Supertest.

From the backend directory, execute:

```bash
npm test
npm run typecheck
npm run test:typecheck
npm run build
```

To generate a test coverage report:

```bash
npm run test:coverage
```

From the frontend directory, execute:

```bash
npm run build
npm run lint
```

## Branching Strategy

| Branch | Purpose |
|--------|---------|
| `main` | Stable project versions |
| `develop` | Team integration |
| `feature/auth-security` | Member 1 |
| `feature/services-availability` | Member 2 |
| `feature/booking-management` | Member 3 |
| `feature/staff-notifications` | Member 4 |

Each member develops their assigned functionality on their feature branch and submits pull requests to `develop`.

Feature branches should be synchronized with `develop` before integration.

The `main` branch is reserved for stable project versions.

## AI Assistance

ChatGPT assisted in drafting the shared project foundation, development seed script and project documentation. AI-assisted contributions must be reviewed and understood by the responsible team members.

ChatGPT assisted with Member 3's booking API, PostgreSQL queries, customer interface, tests and API documentation.
