# encore

Event ticket resale web app

A full stack web application where people can list unused event tickets for resale, search and buy tickets from others with a simulated payment, and where an admin manages users, listings and system logs. Built as a college project from the ERMS document (functional requirements, DFD levels 0-2 and data dictionary).

**Tech stack:** React (Vite) and React Router for the frontend, Node.js with Express for the backend, MongoDB (Mongoose) for the database (local MongoDB or MongoDB Atlas), JWT and bcrypt for authentication.

## Features

| Area | What it does |
|------|--------------|
| User management | Register, log in, stay logged in, log out. Every user can both buy and sell. Default admin account. |
| Listing tickets | List a ticket (event, Ticket ID, venue, seat, type, price, date), get a unique Listing ID, edit price or details, cancel, and see "My listings" with status. Duplicate listings are blocked. |
| Search and filter | Public search by event, location, date, ticket type and price range, with keyword search, sorting and pages. |
| Purchase and payment | Clear bill (ticket price plus 2% service charge), simulated payment by UPI, card or net banking, transaction ID and receipt number. |
| Ticket transfer | In one database transaction the ticket is marked sold and ownership moves to the buyer, who receives a digital ticket. Two buyers cannot get the same ticket. |
| Transactions | My tickets, purchases (including failed attempts), sales, receipts (printable), dashboard totals, and reselling a ticket you bought. |
| Admin panel | Overview numbers, search and deactivate or reactivate users, remove listings, view all transactions, and view system logs and audit data. |

## Quick start (Windows, Mac or Linux)

You need **Node.js 20, 22 or 24** (download the LTS version from nodejs.org, check with `node -v`) and **a MongoDB**: either MongoDB installed on your computer, or a free MongoDB Atlas cluster (see [SETUP.md](SETUP.md)).

```
npm run install-all
```

Then copy `server/.env.example` to `server/.env` and fill in at least `MONGODB_URI` and `JWT_SECRET`. Then:

```
npm run dev
```

Open http://localhost:5173 in your browser. The API runs on http://localhost:5000. The collections and the admin account are created automatically the first time the server starts.

**Deploying it?** See **[DEPLOY.md](DEPLOY.md)** (MongoDB Atlas + a hosting service, step by step).

Step-by-step instructions with troubleshooting are in **[SETUP.md](SETUP.md)**.

## Demo data (optional)

The database starts empty. To fill it with sample users and listings, stop the app and run:

```
npm run seed
```

Demo logins, password `Demo@123` for all: `aarav@demo.com`, `diya@demo.com`, `kabir@demo.com`. To remove the demo data, drop the database (in MongoDB Compass or the Atlas website, or use a new `MONGODB_DB` name) and start again.

## Default admin account

- Email: `admin@encore.app`
- Password: `Admin@123`

Change `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `server/.env` **before the first run** (the admin is only created once, when it does not exist yet). `server/.env` is not included in the zip: copy `server/.env.example` to `server/.env` and fill it in. `MONGODB_URI` and `JWT_SECRET` are required (the server refuses to start without them). Generate a secret with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.

## Scripts

| Command | What it does |
|---------|--------------|
| `npm run install-all` | Installs dependencies for the root, server and client |
| `npm run dev` | Starts server and client together (development, with auto reload) |
| `npm run seed` | Optional: adds demo users, 10 ticket listings, 2 completed sales and 1 failed payment so the app is not empty. Safe to run twice |
| `npm test` | Runs 51 automated end-to-end checks of the API. Needs a MongoDB at `mongodb://127.0.0.1:27017` (or set `TEST_MONGODB_URI`); it creates and drops its own temporary database |
| `npm run build` | Builds the React app into `client/dist` |
| `npm start` | Production mode: after `npm run build`, serves the whole app on http://localhost:5000 |
| `npm run deploy-build` | What a hosting service runs to build for production (installs what is needed, then builds the React app) |

## Try it (demo walkthrough)

1. Register two accounts (use two browsers, or one normal window and one private window).
2. Account A: click **Sell your ticket**, list a ticket, then open **My listings** to edit or cancel it.
3. Account B: use the search bar or **Browse**, open the ticket and click **Buy ticket**.
4. Pay with UPI `test@bank` (or card `4111 1111 1111 1111`, any future expiry, any 3-digit CVV). You get a receipt and a digital ticket, and the ticket disappears from search.
5. Open **Transactions** to see your tickets, purchases and sales. Use **Resell** on a ticket you bought.
6. Log in as the admin and open **Admin** to see users, listings, transactions and system logs. Try deactivating a user.

### Simulated payment test values

No real money is used and card details are never saved.

| Method | Result |
|--------|--------|
| UPI `anything@bank` | Success |
| UPI `fail@upi` | Declined |
| Card `4000 0000 0000 0002` | Insufficient funds |
| Card `4000 0000 0000 0119` | Declined by bank |
| Any other valid 16-digit card, future expiry (MM/YY), 3-digit CVV | Success |
| Net banking, any bank | Success |

A failed payment is recorded as a failed transaction and the ticket stays available.

## API overview

All routes start with `/api`. "Login" means a `Authorization: Bearer <token>` header from the login or register response.

| Method and path | Access | Purpose |
|-----------------|--------|---------|
| `POST /auth/register`, `POST /auth/login`, `GET /auth/me` | Public, Public, Login | Register, log in, current user |
| `GET /tickets/search` | Public | Search and filter available tickets |
| `GET /tickets/:id` | Public | Ticket details (original Ticket ID shown only to the seller or owner) |
| `POST /tickets`, `GET /tickets/mine`, `PUT /tickets/:id`, `POST /tickets/:id/cancel` | Login | List, my listings, update, cancel |
| `GET /purchases/quote/:listingId`, `POST /purchases`, `POST /purchases/cancel`, `GET /purchases/:id` | Login | Bill, buy and pay, cancel checkout, receipt and digital ticket |
| `GET /transactions`, `GET /transactions/tickets`, `GET /transactions/summary` | Login | History, tickets I hold, dashboard totals |
| `GET /admin/stats`, `/users`, `/listings`, `/transactions`, `/logs`; `PATCH /admin/users/:id/status`; `POST /admin/listings/:id/remove` | Admin | Admin panel |

## Project structure

```
encore/
  README.md, SETUP.md, DEPLOY.md, PROGRESS.md, MONGODB_MIGRATION.md
  package.json            root scripts
  docs/
    ER-diagram.png/.svg   database diagram
    REQUIREMENTS_CHECKLIST.md   ERMS requirements mapped to the code
    VIVA_NOTES.md         explanation, demo script, likely questions
    screenshots/          screenshots of the main pages
  server/
    .env.example          settings (MongoDB address, JWT secret, service charge, admin account, ...)
    src/
      index.js            Express app
      db/                 connection.js (MongoDB), seedAdmin.js (default admin), seed-demo.js
      models/index.js     MongoDB collections: users, tickets, transactions, audit_logs, counters
      middleware/auth.js  login check, optional login, admin check
      routes/             auth, tickets, purchases, transactions, admin, health
      utils/              validate.js, payment.js (simulated gateway), logger.js (audit log)
    tests/e2e.test.js     automated tests
  client/
    src/
      api.js              fetch helper (adds the login token)
      context/            AuthContext
      components/         Navbar, Footer, TicketCard, TicketForm, ProtectedRoute
      pages/              all pages; pages/admin/ for the admin panel
```

## Documents for the project report

- ER diagram: `docs/ER-diagram.png` (each table in the diagram is a MongoDB collection)
- Requirements mapped to code: `docs/REQUIREMENTS_CHECKLIST.md`
- Explanation, demo script and viva questions: `docs/VIVA_NOTES.md`
- Page screenshots: `docs/screenshots/`

## Known limitations

This is a college project, so some things are intentionally simple: payment is simulated, tickets are not verified with the event organiser, there is no email or SMS, no login rate limiting, and the login token is kept in the browser's local storage. See `docs/VIVA_NOTES.md` for what a production version would add.
