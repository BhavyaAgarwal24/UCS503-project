# Development Seed Data and Local Setup

Project: TiTalks (UCS503)
Date: 1 December 2026
Area: Development environment, database fixtures, documentation

---

## 1. Summary

My first task in this pass was to make TiTalks easy to run, look at and test on a local machine.

TiTalks is a social app. Almost every screen in it depends on other people's activity: the feed, profiles, stories, reels, notifications and chats. If the database is empty, most of these screens are blank, and it is very hard to tell whether a feature works or not.

To fix this I added a development seed command that fills a local SQLite database with realistic campus accounts and social activity. I also wrote down how to start the app and how to seed a local database.

---

## 2. Background

### 2.1 What a seed command is

A seed command is a script that puts starting data into a database. In development it is used to give everyone on the team the same predictable data to work with.

### 2.2 Why TiTalks needs it

TiTalks has a lot of features that only make sense with several users:

- a user needs other users to follow
- posts need likes and comments from other accounts
- notifications only appear when someone else does something
- direct and group conversations need more than one participant
- stories and reels need creators and viewers

With only one empty account, none of this can be checked properly.

### 2.3 The problem before this task

Before the seed data existed, a person running the app locally had to create accounts and activity by hand before they could see anything useful. That is slow, and every person ended up with different data, so it was hard to compare results or reproduce a problem.

---

## 3. Goals

The goals for this task were:

1. Give the local app realistic data so every major screen has content.
2. Make the seed process safe to repeat.
3. Make sure the fixture data can never reach production.
4. Document the setup so teammates can run the app without extra help.

---

## 4. What I Added

The seed data creates realistic campus accounts and the social activity around them.

### 4.1 Profiles

Campus accounts with profile information, so the profile screens have real users to show.

### 4.2 Posts

Posts from the seeded accounts, so the feed and profile post sections are filled.

### 4.3 Follows

Follow relationships between accounts, so follower and following features and follow-related screens have data.

### 4.4 Likes

Likes on posts, which supports like counts and like-based notifications.

### 4.5 Comments

Comments on posts, which supports comment displays and comment-based notifications.

### 4.6 Stories

Stories from the seeded accounts, so the stories area is not empty.

### 4.7 Reels

Reels from the seeded accounts, so the reels area can be tried out.

### 4.8 Notifications

Notifications for the seeded accounts, so the Activity screen has entries to display.

### 4.9 Direct conversations

One-to-one chats between accounts, so the messaging screens have conversations.

### 4.10 Group conversations

Group chats with multiple participants, so group messaging can be tried out as well.

---

## 5. How the Seed Command Behaves

### 5.1 Idempotent

The command is idempotent. This means running it again leaves the database in the same correct state instead of adding duplicate accounts and posts every time.

Why this matters:

- a teammate can run it without worrying about breaking their data
- it can be re-run to get back to a known state
- it makes testing predictable

### 5.2 Refuses production mode

The command checks the environment. If the app is in production mode, it refuses to run.

### 5.3 Refuses a configured DATABASE_URL

The command also refuses to run when a `DATABASE_URL` is configured. In this project a configured `DATABASE_URL` points to a real database rather than the local SQLite file, so the seed command stays away from it.

### 5.4 Why both guards are needed

Fake accounts and fake activity in a real database would be a serious problem. Having two separate guards means one mistake, such as a wrong environment variable, does not immediately cause it.

### 5.5 SQLite only

The seed command is for local SQLite development. It is kept separate from the production database setup on purpose.

---

## 6. Local Setup Documentation

I documented how to start the app and how to seed a local database.

The documented flow, at a high level, is:

1. Start the backend API.
2. Run the seed command to fill the local SQLite database.
3. Start the frontend.
4. Open the app in the browser.

The reason for writing this down is simple: if setup only lives in one person's head, everyone else has to ask. Having it in the repository means a new teammate can get going alone.

---

## 7. Verification

### 7.1 Seed command run twice

I ran the seed command twice. Both runs completed successfully.

This checks the idempotent behavior. If the command was not safe to repeat, the second run would have failed or created duplicates.

### 7.2 Health endpoint

I confirmed that the local API health endpoint reports SQLite as the database. At the end of the day the endpoint at `http://localhost:3001/api/health` returned `{"ok":true,"database":"sqlite"}`.

### 7.3 Frontend

I confirmed that the frontend responds on port 5173. The local app stayed available at `http://localhost:5173`.

### 7.4 Summary of checks

- Seed run 1: completed
- Seed run 2: completed
- API health: ok, database is sqlite
- Frontend on 5173: responding

---

## 8. How This Helped the Other Tasks

The other work in this pass needed multiple accounts with existing activity.

- Notifications and Activity needed accounts that follow, like and comment on each other.
- Reel comments needed reels and more than one account.
- Profile contributions and saved posts needed users who own and save posts.
- The Connect button needed follow notifications from other accounts.
- The two-account local API flows used for smoke testing relied on having accounts to log in with.

Having one shared starting dataset made these checks easier to run and easier to repeat.

---

## 9. Limitations

- The seed data is for development only and is not meant to represent real users.
- It runs against SQLite for local use. It is not a production data tool.
- The seed command refuses to run in production, so it cannot be used there even if wanted.

---

## 10. Remaining Work

This task has no open items of its own. The open items from the wider pass are:

- Configure Google OAuth credentials and callback URLs.
- Configure a transactional email provider for production password reset.
- Connect dashboard events and timetable actions to a real events service if persistent event management is needed.

---

## 11. Conclusion

The local app now starts with realistic campus data, the seeding process can be repeated safely, production is protected from it, and the setup steps are written down for the whole team.
