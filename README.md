## Run locally
 
Use two terminals from the repository root. Start the API:

```bash
cd api
npm install
npm run dev
```

Start the web app:

```bash
cd code/web
npm install
npm run dev
```

The API creates a local SQLite database in `api/data/`. For demo email/password sign-in use `john.doe@thapar.edu` / `demo123`. Google OAuth registration can be enabled with credentials in `api/.env`; see [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

To populate a local development database with campus accounts and social activity, start the API once, then run `$env:NODE_ENV="development"; npm run db:seed` from `api`. Seed accounts use `DevPassword123!`. This command is SQLite-only and refuses to run with production mode or a configured `DATABASE_URL`.

Build the production bundle with `npm run build` from `code/web`. Run the complete frontend quality gate with `npm run test:all` there.

Start with [docs/README.md](docs/README.md) for the active documentation and [docs/CONTENT.md](docs/CONTENT.md) for content sourcing and mock-data boundariess.

