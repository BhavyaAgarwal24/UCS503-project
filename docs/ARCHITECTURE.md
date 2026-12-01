# Architecture

## Current application

```text
Browser
  └── Vite + React frontend
       ├── Static demo feed and prototype interactions
       └── HTTP/JSON through the Vite /api proxy
             └── Express API (Node.js)
                   └── SQLite database (api/data/titalks.sqlite)
```

The API persists account registration, password authentication, server sessions, user-created posts, user connections, conversations, and messages. The campus sample feed and interactions such as stories, reels, saves, and comments remain client-side demo behavior. The web client polls conversation summaries and open message threads for near-live updates.

## API layout

```text
api/
  src/server.js       Express routes, SQLite schema, and session handling
  data/               Local SQLite database (generated, ignored by Git)
```

The API uses Node's built-in `node:sqlite` module and Express. Start it with `npm run dev` inside `api`; start the frontend separately inside `code/web`. Vite forwards `/api` to port 3001.

## Next backend steps

1. Move uploaded media to object storage.
2. Add persistent likes, saves, and comments.
3. Move shared deployments to PostgreSQL and add migrations.
4. Add request throttling, email verification, and deployment secrets before public hosting.

Keep the MVP as one frontend, one API, and one database. Use normal REST endpoints and keep business logic in the API.
