# Backend and Google sign-up setup

The API requires Node.js 22.12 or newer (Node 22 LTS) for the built-in SQLite module.

## Run locally

Start the API in one terminal:

```bash
cd api
npm install
Copy-Item .env.example .env
npm run dev
```

Start the web app in another terminal:

```bash
cd code/web
npm install
npm run dev
```

Vite proxies `/api` requests to `http://127.0.0.1:3001`. The API creates `api/data/titalks.sqlite` automatically. For the original demo account use `john.doe@thapar.edu` / `demo123`.

### Seed local development data

Start the API once so it initializes the local schema. In another terminal, run:

```powershell
$env:NODE_ENV = "development"
npm run db:seed
```

This idempotently adds campus accounts, posts and comments, connections, stories, reels, notifications, and direct/group conversations to the local SQLite database. Seeded accounts use the password `DevPassword123!`; for example, `aaravmehta@thapar.edu` and `meherkaur@thapar.edu`. The seed command refuses to run when `NODE_ENV` is production or when `DATABASE_URL` is set. PostgreSQL development databases use the separate `npm run db:seed:postgres` command with `NODE_ENV=development`.

With the API running and data seeded, run the local persistence/authorization smoke suite using `npm run test:local` from `api`.

## Enable Google OAuth registration

Google OAuth is the only account-creation path. In Google Cloud Console, create a Web application OAuth client, add `http://localhost:5173` as an authorized JavaScript origin, and add `http://localhost:3001/api/auth/google/callback` as an authorized redirect URI. Put the client ID and secret in `api/.env` using the keys in `.env.example`, then restart the API.

Google registration accepts only verified `@thapar.edu` accounts. After Google verifies the email, the user chooses a username, password, branch, and year. The account starts with a blank avatar. Password login remains available after registration. The API rejects direct password-only registration.

Password recovery creates short-lived, single-use reset tokens. In local development the API returns a reset URL for an existing account so the flow can be tested without an email provider. Production password recovery stays unavailable until a transactional email provider is configured; the API returns an explicit configuration error instead of claiming an email was sent.

## Commands

Run frontend commands inside `code/web`:

```bash
npm run build
npm test
npm run test:all
```

Run the API with `npm run dev` or `npm start` inside `api`.

## Local backend behavior

The SQLite development API and PostgreSQL production API both persist posts, likes, bookmarks, archive entries, comments and replies, story views/highlights, reels and reel comments, notifications, follows, and direct/group conversations. Activity entries refresh while open and retain read state across reloads. Inbox lists and profiles refresh every four seconds; the open conversation refreshes every 1.5 seconds. Local media uploads are stored as data URLs in SQLite. Production media uses Cloudinary.
