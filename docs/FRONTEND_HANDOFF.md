# Frontend to Backend Handoff

The core frontend is connected to the local API for accounts and posts. See [DEVELOPMENT.md](DEVELOPMENT.md) for setup.

| Frontend feature | Current behavior | Backend status |
| --- | --- | --- |
| Sign in | Institutional email and password form | Institutional email/password and cookie session; Google OAuth is reserved for registration. |
| Registration | Name, username, branch and year onboarding | Manual `@thapar.edu` registration and Google-verified registration; both use unique usernames and scrypt password hashes. New accounts use a blank avatar. |
| Feed | Static campus sample data plus server posts | `GET /api/posts/feed` loads persisted user-created posts |
| Create post | Image upload and caption | `POST /api/posts`; stores image data URL and post in SQLite |
| Edit/delete post | Context menu actions | Owner-checked `PATCH` and `DELETE` for server posts |
| Stories, reels, likes, saves, follows, comments, messages | Local demo interactions | Still client-side only |
| Profile and account settings | Local UI state | Backend profile editing is not yet connected |

## Next backend work

1. Replace local image data URLs with object storage.
2. Connect likes, comments, follows and profile editing.
3. Add email verification and require configured Google OAuth for account registration in hosted environments.
4. Add database migrations, rate limits, and production secrets before deployment.
