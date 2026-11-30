
# QuickBook - Service Booking Platform

## Project Overview
QuickBook is a web-based appointment booking platform
for barber shops and salons.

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
- backend: REST API and business logic
- frontend: Web user interface

## Current Milestone
Milestone 2 - Beta Development


## Prerequisites

- Node.js and npm
- PostgreSQL
- Git

## Project Setup

### 1. Clone the repository

Clone the QuickBook repository and open it in VS Code.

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

Connect to the quickbook database as the administrator.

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

Copy `.env.example` to `.env` and configure your
local database credentials.

Never commit the `.env` file.

Seed the demo users from the backend directory:

```bash
psql -U postgres -h localhost -d quickbook -v ON_ERROR_STOP=1 -f database/seed.sql
```

Demo credentials:

| Role | Email | Password |
|------|-------|----------|
| Customer | customer@quickbook.test | customer123 |
| Staff | staff@quickbook.test | staff123 |
| Admin | admin@quickbook.test | admin123 |

## Member 1: Authentication API

Set `JWT_SECRET` in `backend/.env` to a private, random value before starting the API.
Never use the example placeholder in a shared or production environment.

`POST /api/auth/login` accepts:

```json
{
  "email": "customer@quickbook.test",
  "password": "customer123"
}
```

On success it returns `200` with a signed, one-hour bearer token and public user details
(`id`, `name`, `email`, and `role`). Invalid request data returns `400`; invalid credentials
return `401`. Errors use the same structure:

```json
{
  "error": {
    "code": "INVALID_CREDENTIALS",
    "message": "Invalid email or password"
  }
}
```

`GET /api/auth/me` demonstrates token-protected access. Send
`Authorization: Bearer <token>`; missing or invalid tokens return `401`. The exported
`requireRole("CUSTOMER" | "STAFF" | "ADMIN")` middleware protects role-specific endpoints
and returns `403` when an authenticated user lacks the required role.

### 4. Start the backend

```bash
npm run dev
```

Backend: http://localhost:3000

### 5. Start the frontend

Open another terminal in the frontend directory:

```bash
npm ci
npm run dev
```

Frontend: http://localhost:5173

### 6. Verify the installation

Open the frontend and confirm that the backend
connection is successful.

From the backend directory, run:

```bash
npm test
npm run typecheck
npm run test:typecheck
npm run build
```

## Branching Strategy

- main: Stable project versions.
- develop: Team integration.
- feature/auth-security: Member 1.
- feature/services-availability: Member 2.
- feature/booking-management: Member 3.
- feature/staff-notifications: Member 4.

Each member develops their assigned functionality
on their feature branch and submits pull requests
to develop.
