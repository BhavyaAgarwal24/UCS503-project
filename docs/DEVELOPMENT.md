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

Vite proxies `/api` requests to `http://127.0.0.1:3001`. The API creates `api/data/titalks.sqlite` automatically. For demo email/password sign-in use `john.doe@thapar.edu` / `demo123`.

## Enable Google OAuth registration

Google OAuth is offered from the **Create an account** screen only. In Google Cloud Console, create a Web application OAuth client, add `http://localhost:5173` as an authorized JavaScript origin, and add `http://localhost:3001/api/auth/google/callback` as an authorized redirect URI. Put the client ID and secret in `api/.env` using the keys in `.env.example`, then restart the API.

Google registration accepts only verified `@thapar.edu` accounts. After Google verifies the email, the user chooses a username, password, branch, and year. The account starts with a blank avatar. Password login remains available after registration. Manual institutional-email registration remains available too.

## Commands

Run frontend commands inside `code/web`:

```bash
npm run build
npm test
npm run test:all
```

Run the API with `npm run dev` or `npm start` inside `api`.

## Backend boundaries

The API supports account registration, password sign-in, server sessions, profile edits, persistent posts (create, edit, delete, and feed listing), registered-user discovery, persisted connections, and persisted direct/group conversations. Inbox lists and profiles refresh every four seconds; the open conversation refreshes every 1.5 seconds, so updates appear for other signed-in members without reloading. Stories, reels, likes, saves, and comments remain client-side demo features. Uploaded profile, post, and message images are stored as data URLs in SQLite, which is suitable for a local prototype rather than production media volume.
