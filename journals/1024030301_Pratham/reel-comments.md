# Reel Comments

Project: TiTalks (UCS503)
Date: 1 December 2026
Area: Reels, comments, frontend and backend integration

---

## 1. Summary

My second task was to make reel comments real, saved data. The reel comment controls needed to load existing comments, submit new ones, and keep them in the backend.

I also added loading and error states to the UI and test coverage on both the frontend and backend.

---

## 2. Background

### 2.1 What reels are

Reels are short videos posted by users. Like posts, they can be commented on.

### 2.2 What was needed

Comments on a reel need to be:

- saved when someone writes one
- loaded again when someone opens the reel
- connected to the right reel
- connected to the right account

Without a backend connection, comments would not survive a refresh and could not be shown to other accounts.

---

## 3. Goals

1. Load existing comments for a reel from the backend.
2. Submit new comments to the backend.
3. Show loading and error states.
4. Make sure each comment belongs to the correct reel and account.
5. Add tests.

---

## 4. What Changed

### 4.1 Loading existing comments

When a reel is opened, existing comments are loaded from the backend.

### 4.2 Submitting comments

When a user writes a comment, it is sent to the backend API and stored.

### 4.3 Loading state

While comments are loading, the UI shows a loading state so the user knows something is happening.

### 4.4 Error state

If loading or submitting fails, the UI shows an error. The user is not left guessing.

### 4.5 Correct association

Each stored comment is linked to:

- the reel it was written on
- the account that wrote it

---

## 5. Why Loading and Error States Matter

A network request can be slow or fail. Without a loading state, the comment area looks empty or frozen. Without an error state, a failed comment looks like it worked.

Showing these states makes the feature honest about what is happening.

---

## 6. Why Association Matters

A comment attached to the wrong reel would show up in the wrong place. A comment attached to the wrong account would be shown under the wrong name and could create the wrong notifications.

That is why I added backend coverage for it.

---

## 7. Tests Added

### 7.1 Frontend

UI coverage for the comment controls.

### 7.2 Backend

Backend coverage for association with the correct reel and account.

---

## 8. Verification

### 8.1 Frontend tests

The frontend tests for reel controls passed.

### 8.2 Local API smoke flow

The local API smoke flow verified that:

- comments persist
- the relevant account can see them after a refresh

### 8.3 Team-level runs

The frontend quality gate (`npm run test:all`) passed with 78 tests, the TypeScript check, the production build, the UI smoke check and the staging route and asset checks. The backend runs (`npm test` and `npm run test:local`) passed, including checks for comments.

---

## 9. Limitations

- Verification is based on the local API flow and the automated tests described above.
- The journal does not record any extra comment features, so none are claimed here.

---

## 10. Related Work in This Pass

- Comment notifications rely on the notification support I built in my first task.
- The seeded reels and accounts from Bhavya's seed data are what the local comment checks ran against.

---

## 11. Remaining Work

No open items specific to this task. Wider items from the pass:

- Configure Google OAuth credentials and callback URLs.
- Configure a transactional email provider.
- Connect dashboard events and timetable actions to a real events service if needed.

---

## 12. Conclusion

Reel comments are now stored in the backend, load when a reel is opened, show loading and error states, and are tied to the correct reel and account, with tests on both the frontend and the backend.
