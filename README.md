# Hotel Management System (HMS)

A production-ready, full-stack Hotel Management System built with **Node.js, Express, MySQL** and a clean **vanilla HTML/CSS/JS** frontend. It includes role-based auth (customer/admin), hotel & room management, room availability checking, online booking with a mock payment gateway, check-in/check-out flows, reviews, and admin analytics reports.

---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Setup Instructions](#setup-instructions)
  - [1. Create the database](#1-create-the-database)
  - [2. Configure the environment](#2-configure-the-environment)
  - [3. Install dependencies](#3-install-dependencies)
  - [4. Run the application](#4-run-the-application)
- [Default Login Credentials](#default-login-credentials)
- [API Overview](#api-overview)
- [Verifying the Core Flow](#verifying-the-core-flow)
- [Security Notes](#security-notes)
- [Troubleshooting](#troubleshooting)

---

## Features

**Customer features**
- Register & login (JWT sessions, bcrypt-hashed passwords)
- Search hotels by city, price range and star rating
- Check real-time room availability for any date range
- Book a room (live price calculation: nights x rate)
- Pay online via a mock gateway (Card / UPI / NetBanking)
- View and cancel bookings
- Review hotels after a completed (checked-out) stay

**Admin features**
- Manage hotels & rooms (CRUD, mark rooms under maintenance)
- Manage all bookings: confirm, check in, check out, cancel
- Manage customer accounts: view / search / edit / deactivate
- Reports: revenue by date range, occupancy per hotel, bookings by status, top-rated hotels

---

## Tech Stack

| Layer      | Technology                                   |
| ---------- | -------------------------------------------- |
| Backend    | Node.js, Express.js                          |
| Database   | MySQL (via `mysql2` connection pooling)      |
| Auth       | JWT (`jsonwebtoken`) + `bcryptjs`            |
| Validation | `express-validator`                          |
| Frontend   | Plain HTML, CSS, vanilla JS (fetch API)      |

---

## Project Structure

```
hotel-management-system/
├── backend/
│   ├── server.js                 # Express app entry point
│   ├── config/db.js              # MySQL connection pool + transactions
│   ├── middleware/auth.js        # JWT verification + role-based access
│   ├── utils.js                  # Shared helpers (room status, booking states)
│   ├── routes/
│   │   ├── authRoutes.js         # register, login, me
│   │   ├── hotelRoutes.js        # CRUD hotels, search with filters
│   │   ├── roomRoutes.js         # CRUD rooms, availability check
│   │   ├── bookingRoutes.js      # create/cancel/confirm/check-in/check-out
│   │   ├── paymentRoutes.js      # mock payment gateway
│   │   ├── reviewRoutes.js       # submit/list reviews
│   │   ├── reportRoutes.js       # admin reports (revenue, occupancy, etc.)
│   │   └── adminRoutes.js        # admin customer management
│   ├── package.json
│   └── .env.example
├── database/
│   ├── schema.sql                # DDL - all tables + indexes
│   └── seed.sql                  # Sample users, hotels, rooms, bookings
├── frontend/
│   ├── index.html                # Home + quick search
│   ├── login.html / register.html
│   ├── hotels.html               # Search results + filters
│   ├── room-details.html         # Rooms + availability + reviews
│   ├── booking.html              # Booking confirmation + price calc
│   ├── payment.html              # Mock payment form
│   ├── customer-dashboard.html   # My bookings + reviews
│   ├── admin-dashboard.html      # Manage hotels/rooms/bookings/customers
│   ├── reports.html              # Charts & analytics
│   ├── css/style.css
│   └── js/                       # api.js, common.js, page scripts
└── README.md
```

---

## Prerequisites

- **Node.js** 16+ (tested on 20/22)
- **MySQL** 5.7+ or MariaDB 10.3+ (the app uses a connection pool via `mysql2`)

---

## Setup Instructions

### 1. Create the database

Create the schema, then load the seed data. Both files use `USE hotel_management;`
so you only need to point the MySQL client at them:

```bash
mysql -u root -p < database/schema.sql
mysql -u root -p < database/seed.sql
```

This creates the `hotel_management` database with all tables, indexes and sample data.
If your MySQL `root` user uses `unix_socket` authentication (common on Linux), you can run
`sudo mysql` instead.

Optionally create a dedicated MySQL user for the app:

```sql
CREATE USER 'hms_user'@'localhost' IDENTIFIED BY 'hms_password_2024';
GRANT ALL PRIVILEGES ON hotel_management.* TO 'hms_user'@'localhost';
FLUSH PRIVILEGES;
```

### 2. Configure the environment

```bash
cd backend
cp .env.example .env
```

Edit `.env` and set your database credentials and a strong `JWT_SECRET`:

```ini
PORT=3000
DB_HOST=localhost
DB_PORT=3306
DB_USER=hms_user
DB_PASSWORD=hms_password_2024
DB_NAME=hotel_management
DB_CONNECTION_LIMIT=10
JWT_SECRET=replace-with-a-long-random-string
JWT_EXPIRES_IN=7d
CORS_ORIGIN=
```

`CORS_ORIGIN` is a comma-separated allow-list for the browser origin. It can stay empty
because the frontend is served by the same Express server (same-origin requests don't
trigger CORS).

### 3. Install dependencies

```bash
cd backend
npm install
```

### 4. Run the application

```bash
npm run dev        # development (auto-restart via nodemon)
# or
npm start          # production mode
```

The server:

- Connects to MySQL on boot (exits with an error message if it cannot).
- Serves the REST API on `http://localhost:3000/api`
- Serves the frontend on `http://localhost:3000`

Open `http://localhost:3000` in your browser.

---

## Default Login Credentials

These users are created by `database/seed.sql` (passwords are bcrypt-hashed):

| Role     | Email               | Password        |
| -------- | ------------------- | --------------- |
| Admin    | admin@hms.com       | Admin@123       |
| Customer | customer@hms.com    | Customer@123    |
| Customer | rahul@hms.com       | Customer@123    |

---

## API Overview

All endpoints return JSON. Success shapes include `{ success: true, ... }`;
errors use the consistent shape `{ success: false, message: "..." }`.

Auth-protected routes expect: `Authorization: Bearer <token>`.

| Method | Endpoint                          | Access    | Description                                    |
| ------ | --------------------------------- | --------- | ---------------------------------------------- |
| POST   | `/api/auth/register`              | Public    | Create a customer account                      |
| POST   | `/api/auth/login`                 | Public    | Login, returns JWT                             |
| GET    | `/api/auth/me`                    | User      | Current user profile                           |
| GET    | `/api/hotels`                     | Public    | Search hotels (city, minPrice, maxPrice, starRating) |
| GET    | `/api/hotels/:id`                 | Public    | Hotel detail + rooms                           |
| POST   | `/api/hotels`                     | Admin     | Create hotel                                   |
| PUT    | `/api/hotels/:id`                 | Admin     | Update hotel                                   |
| DELETE | `/api/hotels/:id`                 | Admin     | Delete hotel                                   |
| GET    | `/api/hotels/:hotelId/rooms`      | Public    | List rooms of a hotel                          |
| GET    | `/api/rooms/availability`         | Public    | Available rooms for a date range               |
| POST   | `/api/hotels/:hotelId/rooms`      | Admin     | Create room                                    |
| PUT    | `/api/rooms/:id`                  | Admin     | Update room (incl. Maintenance)                |
| DELETE | `/api/rooms/:id`                  | Admin     | Delete room                                    |
| POST   | `/api/bookings`                   | User      | Create a Pending booking                       |
| GET    | `/api/bookings/my`                | Customer  | My bookings                                    |
| GET    | `/api/bookings`                   | Admin     | All bookings (filters: status, hotelId, q)     |
| GET    | `/api/bookings/:id`               | Owner/Admin | Booking detail                              |
| PUT    | `/api/bookings/:id/cancel`        | Owner/Admin | Cancel (Pending/Confirmed only)             |
| PUT    | `/api/bookings/:id/confirm`       | Admin     | Confirm a Pending booking                      |
| PUT    | `/api/bookings/:id/checkin`       | Admin     | CheckedIn a Confirmed booking                  |
| PUT    | `/api/bookings/:id/checkout`      | Admin     | CheckOut a CheckedIn booking                   |
| POST   | `/api/payments`                   | Owner/Admin | Mock payment (confirms booking on success)   |
| POST   | `/api/reviews`                    | Customer  | Review a hotel after a CheckedOut stay         |
| GET    | `/api/hotels/:hotelId/reviews`    | Public    | Reviews + average rating for a hotel           |
| GET    | `/api/reports/overview`           | Admin     | Revenue, occupancy, bookings-by-status, top hotels |
| GET    | `/api/admin/customers`            | Admin     | List/search customers                          |
| PUT    | `/api/admin/customers/:id`        | Admin     | Edit customer                                  |
| PUT    | `/api/admin/customers/:id/activate` / `deactivate` | Admin | Enable/disable a customer |

### Mock payment

`POST /api/payments` accepts `{ booking_id, payment_method, outcome? }`:

- `payment_method`: `Card`, `UPI` or `NetBanking`
- `outcome` (optional): `success` (default) or `failed`, to simulate the gateway deterministically.

On success the payment is recorded as `Success` and the booking moves `Pending → Confirmed`.
The payment UI also has a "Simulate a failed payment" checkbox for testing.

---

## Verifying the Core Flow

The full end-to-end happy path is:

1. Register a customer → 2. Login (get JWT) → 3. Search & pick a hotel/room with dates →
4. Create booking (Pending) → 5. Pay (becomes Confirmed) →
6. Admin confirms/check-in/check-out → 7. Customer leaves a review → 8. Admin sees the numbers in Reports.

A ready-to-run acceptance script is included in this repo as `backend/scripts/e2e-test.sh`
(or re-create it from the checklist in the prompt). Alternatively, run the flow manually:

```bash
# Health
curl http://localhost:3000/api/health

# Admin login (capture the token with a JSON tool like jq)
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@hms.com","password":"Admin@123"}'
```

---

## Security Notes

- Passwords are hashed with **bcrypt** (cost factor 10) — never stored in plaintext.
- **JWT** tokens carry the user id and role; admin-only routes verify the role and return `403` for non-admins.
- All POST/PUT routes validate & sanitize input with `express-validator`.
- All SQL uses **parameterized queries** (mysql2 placeholders) — no string-concatenated SQL.
- Consistent error shape `{ success: false, message }`; no stack traces leak to clients.
- CORS is restricted to the configured frontend origin.
- Secrets live in `.env` (git-ignored); `.env.example` documents every variable. **Never commit real credentials.**

---

## Troubleshooting

| Symptom                                        | Fix                                                             |
| ---------------------------------------------- | --------------------------------------------------------------- |
| `ERROR: Could not connect to MySQL`            | Ensure MySQL is running and `DB_*` values in `.env` are correct. |
| `Unknown database 'hotel_management'`          | Run `schema.sql` first.                                         |
| Empty hotel/room lists                         | Run `seed.sql` to load sample data.                             |
| `JWT_SECRET` warnings                          | Set a strong secret in `.env` for anything beyond local dev.    |
| Port already in use                            | Change `PORT` in `.env`.                                        |
