# EventHive API

Event and ticket booking platform backend. Organizers create and manage events. Attendees (and organizers, for other people's events) book seats with automatic seat-inventory checks and price calculation.

- **Live API:** https://eventhive-api-virid.vercel.app
- **Interview video:** `https://<your-video-link>` <!-- TODO: replace after uploading -->

## Tech stack

- Node.js 22, TypeScript (strict mode)
- Express 5
- PostgreSQL with the native `pg` `Pool`, raw parameterized SQL (no ORM)
- `bcrypt` for password hashing (10 salt rounds)
- `jsonwebtoken` for auth
- Zod for request validation
- Centralized error handling with a custom `AppError` class

## Project structure

```text
src/
├── app.ts                  # Express app, routes, error handlers
├── server.ts               # Creates the tables, then starts the HTTP server
├── config/index.ts         # Environment variables
├── db/
│   ├── index.ts            # pg Pool and table creation (initDB)
│   └── transaction.ts      # BEGIN/COMMIT/ROLLBACK helper
├── middleware/
│   ├── auth.ts             # JWT verification and role guard
│   ├── validateRequest.ts  # Zod validation for body and params
│   ├── globalErrorHandler.ts
│   └── notFound.ts
├── types/                  # Shared types and the req.user declaration
├── utils/                  # AppError, sendResponse, shared validation
└── modules/
    ├── auth/               # route → controller → service (+ interface, validation)
    ├── events/
    └── bookings/
```

## Setup

```bash
git clone <repo-url>
cd eventhive-api
npm install
cp .env.example .env     # then fill in the values
npm run dev              # development, with reload
# or
npm run build && npm start
```

The tables (`users`, `events`, `bookings`) are created on startup if they do not exist yet.

### Environment variables (`.env.example`)

```env
PORT=5000
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/eventhive?sslmode=require
JWT_SECRET=replace-with-a-long-random-secret
JWT_EXPIRES_IN=7d
```

## Authentication

- Send the token as `Authorization: Bearer <JWT_TOKEN>` or `Authorization: <JWT_TOKEN>`.
- The JWT payload is `{ "id": <user id>, "role": "<role>" }`.
- A missing, malformed, expired or invalid token returns `401`. A valid token with the wrong role, or a request on another user's resource, returns `403`.
- For `:id` routes, the API checks that the resource exists (`404`) before it checks ownership (`403`).

## Response format

Success:

```json
{ "success": true, "message": "Operation description", "data": {} }
```

Error:

```json
{
  "success": false,
  "message": "Validation Error",
  "errors": [{ "field": "tickets_booked", "message": "Must be at least 1" }]
}
```

`errors` appears only on validation failures.

## API endpoints

Base URL: `/api/v1`

| # | Method | Path | Access |
|---|--------|------|--------|
| 1 | POST | `/auth/signup` | Public |
| 2 | POST | `/auth/login` | Public |
| 3 | POST | `/events` | Organizer |
| 4 | GET | `/events?search=` | Public |
| 5 | GET | `/events/:id` | Public |
| 6 | PATCH | `/events/:id` | Organizer who owns the event |
| 7 | DELETE | `/events/:id` | Organizer who owns the event |
| 8 | POST | `/bookings` | Attendee or organizer |
| 9 | GET | `/bookings` | Any authenticated user |
| 10 | PATCH | `/bookings/:id/cancel` | Owner of the booking |

### 1. Sign up: `POST /api/v1/auth/signup`

```json
{ "name": "Sarah Connor", "email": "sarah@eventhive.com", "password": "securePassword123", "role": "organizer" }
```

`role` is optional and defaults to `attendee`. Only `attendee` and `organizer` are accepted. Passwords must be 6 to 72 characters. Emails are trimmed and stored in lowercase.

- `201`: returns `{ id, name, email, role, created_at, updated_at }` (the password is never returned)
- `400`: validation failure
- `409`: email already registered

### 2. Log in: `POST /api/v1/auth/login`

```json
{ "email": "sarah@eventhive.com", "password": "securePassword123" }
```

- `200`: returns `{ token, user: { id, name, email, role } }`
- `400`: validation failure
- `401`: `"Invalid email or password"` (the same message whether the email or the password is wrong)

### 3. Create an event: `POST /api/v1/events` (organizer)

```json
{
  "title": "TypeScript Advanced Architecture",
  "description": "Deep dive into enterprise TS patterns and modular design.",
  "category": "tech",
  "date": "2026-12-10T10:00:00.000Z",
  "location": "Dhaka Tech Hub",
  "total_seats": 50,
  "price": 1500.00
}
```

`organizer_id` is taken from the token. `available_seats` starts equal to `total_seats`. `price` is returned as a string with 2 decimals (`"1500.00"`).

- `201`: returns the created event
- `400`: validation failure
- `401`: missing or invalid token
- `403`: caller is not an organizer

### 4. List events: `GET /api/v1/events?search=TypeScript`

`search` is optional. It does a case-insensitive partial match (`ILIKE`) on `title` or `description`. Results are ordered newest first.

- `200`: returns an array of events (`[]` when nothing matches)

### 5. Get one event: `GET /api/v1/events/:id`

- `200`: returns the event plus `organizer: { id, name, email }`
- `400`: invalid id
- `404`: event not found

### 6. Update an event: `PATCH /api/v1/events/:id` (owner)

Updatable fields: `title`, `description`, `category`, `date`, `location`, `total_seats`, `price`. At least one is required, and only the fields sent are changed.

When `total_seats` changes, `available_seats` is recalculated as `new total_seats - confirmed tickets sold`. If that would go below 0, the request is rejected with `400`. A price change applies only to future bookings.

- `200`: returns the updated event
- `400`: validation failure, empty body, or `total_seats` below tickets sold
- `401`: missing or invalid token
- `403`: caller does not own the event
- `404`: event not found

### 7. Delete an event: `DELETE /api/v1/events/:id` (owner)

Deletion is blocked while the event has `confirmed` bookings. Cancelled bookings are deleted with the event (cascade).

- `200`: `"data": null`
- `400`: the event has confirmed bookings
- `401`: missing or invalid token
- `403`: caller does not own the event
- `404`: event not found

### 8. Book tickets: `POST /api/v1/bookings`

```json
{ "event_id": 1, "tickets_booked": 2 }
```

The checks run in this order: the event exists (`404`), the caller is not its organizer (`403`), the event date has not passed (`400`), and enough seats are available (`400`). Then `total_price = price × tickets_booked` is calculated, seats are decremented, and the booking is stored as `confirmed`. All of this runs in a single transaction with a row lock, so concurrent requests cannot oversell seats.

- `201`: returns the booking
- `400`: validation failure, insufficient seats, or the event has already passed
- `401`: missing or invalid token
- `403`: organizer booking their own event
- `404`: event not found

### 9. My bookings: `GET /api/v1/bookings`

Returns the caller's bookings, newest first. Each booking has the shape `{ id, event: { id, title, date, location }, tickets_booked, total_price, status, created_at }`.

- `200`: returns the array (`[]` when the caller has no bookings)
- `401`: missing or invalid token

### 10. Cancel a booking: `PATCH /api/v1/bookings/:id/cancel`

Sets the status to `cancelled` and returns the tickets to `available_seats`.

- `200`: returns the updated booking
- `400`: invalid id, or the event has already started
- `401`: missing or invalid token
- `403`: the booking belongs to another user
- `404`: booking not found
- `409`: booking already cancelled

## Deployment

Deployed on **Vercel** with a **NeonDB** PostgreSQL database.

- Vercel builds the project itself. It detects the Express app in `src/app.ts` (default export), compiles the TypeScript and runs it as a serverless function. `dist/` is never committed or uploaded.
- `npm run build` (tsup → `dist/server.js`) and `npm start` are for running a production build locally or on a regular Node host.
- Every push to `main` deploys automatically through the Git integration.
- The tables are created the first time a request reaches a new instance (`ensureDB` in `src/db/index.ts`).
- Set these environment variables in the Vercel project: `DATABASE_URL` (filled in automatically by the Neon integration), `JWT_SECRET` and `JWT_EXPIRES_IN`.

```bash
git push          # deploys automatically
# or, from the CLI:
vercel --prod
```
# PHL2-A2
