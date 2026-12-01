# Activity, Notifications and Social API Persistence

Project: TiTalks (UCS503)
Date: 1 December 2026
Area: Backend API, SQLite, PostgreSQL schema

---

## 1. Summary

The TiTalks frontend already expected activity and notification features, but the SQLite API did not fully support them. My task was to complete that backend support so the Activity screen works against real stored data.

I also added the related persistent social interactions and kept the PostgreSQL schema and API path aligned with the SQLite one.

---

## 2. Background

### 2.1 What Activity is

Activity is the screen where a user sees what happened involving them: someone followed them, liked a post, commented, or replied.

### 2.2 What notifications are

A notification is a record created when one of those events happens. It belongs to the account that should be told about it.

### 2.3 Why persistence matters

If notifications only exist in memory, they disappear on refresh or restart. Persistent notifications are stored in the database, so they are still there later.

### 2.4 The gap

The frontend was already built to show activity and notifications, but the SQLite API was missing the support it needed. That meant the frontend had nothing real to talk to for these features.

---

## 3. Goals

1. Add the missing SQLite API support for activity and notifications.
2. Support read and unread state.
3. Create notifications for follows, likes, comments and replies.
4. Add the related persistent social interactions.
5. Keep the PostgreSQL schema and API in line.

---

## 4. What I Implemented

### 4.1 Activity support

The SQLite API now provides what the frontend needs to display activity.

### 4.2 Notification support

The API supports notifications for the account they belong to.

### 4.3 Read and unread updates

Notifications can be marked as read or unread through the API. The state is stored, so it stays the same across requests.

### 4.4 Notification triggers

Notifications are created for:

- follows
- likes
- comments
- replies

### 4.5 Persistent social interactions

I added the related persistent social interactions that these events come from, so a follow, like or comment is saved and can create a notification.

---

## 5. How the Pieces Fit Together

1. A user performs an action, such as following another user.
2. The action is saved in the database.
3. A notification is created for the account that receives it.
4. The recipient opens Activity and sees the notification.
5. The recipient reads it, and the read state is stored.

Each step relies on stored data, which is why persistence was the focus of this task.

---

## 6. PostgreSQL Alignment

The project supports a PostgreSQL path as well as SQLite. If only one of them is updated, they begin to behave differently depending on which database is used.

I kept the PostgreSQL schema and API path aligned with the SQLite changes so both stay consistent.

---

## 7. Verification

### 7.1 Backend schema tests

The backend schema tests passed.

### 7.2 Local multi-account smoke test

I ran a local smoke test with multiple accounts. It verified that:

- notifications were created for the right accounts
- read state was saved
- the stored notifications and read state persisted across API requests

### 7.3 Team backend run

The team-level backend run (`npm test` and `npm run test:local`) passed, including checks for persistence, authorization and Activity.

---

## 8. Limitations

- The smoke test is a local flow with a small number of accounts.
- The checks listed here cover SQLite locally and the schema tests, as recorded in the journal.

---

## 9. Related Work in This Pass

- Ananya's Connect button fix works on follow notifications, so it builds on the notification support in this task.
- Bhavya's seed data provides the accounts and activity used for testing.
- Reel comments, my second task, rely on the same persistent social data.

---

## 10. Remaining Work

There are no open items specific to this task. Wider items from the pass:

- Configure Google OAuth credentials and callback URLs.
- Configure a transactional email provider.
- Connect dashboard events and timetable actions to a real events service if needed.

---

## 11. Conclusion

Activity and notifications are now backed by persistent data in SQLite, including read and unread state and notifications for follows, likes, comments and replies, and the PostgreSQL path has been kept in line with it.
