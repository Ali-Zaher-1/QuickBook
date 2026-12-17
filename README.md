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

Milestone 3 - Final Delivery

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

Missing, invalid, and expired tokens return HTTP `401`. Protected requests reload the
user from PostgreSQL, so deleted users lose access and role changes take effect
immediately instead of trusting a stale role embedded in a token.

Passwords are checked using bcrypt hashes and are never included in API responses.
Successful login returns a signed one-hour bearer token and public user details.

## Role-Based Access and Resource Ownership

The API enforces authorization on the server; frontend role navigation is not an
authorization boundary. All booking routes require a valid bearer token.

| Role | Protected access |
|------|------------------|
| Customer | `GET /api/customer/bookings` returns only the authenticated customer's bookings. |
| Staff | `GET /api/staff/bookings` returns only bookings assigned to that staff member. |
| Admin | `GET /api/admin/bookings` lists all bookings; `GET /api/admin/users` lists public user fields. |

`GET /api/bookings/:id` applies the resource-ownership rule: Customers can access
their own booking, Staff can access bookings assigned to them, and Admins can access
any booking. A valid user without the required role or ownership receives HTTP `403`.
Unknown bookings return `404`.

Protected API errors use the same JSON envelope:

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "Forbidden: insufficient role"
  }
}
```

Invalid request bodies and booking IDs return `400`; missing, invalid, and expired
tokens return `401`; role or ownership violations return `403`. Unexpected server
errors return a generic `500` response without exposing database or internal details.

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

`GET /api/services` returns active services and is covered by Supertest integration
tests. The availability endpoint and its performance verification are not implemented
yet.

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

The integration security tests cover missing, malformed, and expired tokens (`401`),
role mismatches (`403`), current-role revalidation, Customer booking ownership,
Staff schedule scoping, Admin access, and invalid booking IDs. Run them with
`cd backend && npx jest tests/integration/security.test.ts --runInBand`.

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