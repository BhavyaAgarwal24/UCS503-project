# Profile Contributions and Saved Posts

Project: TiTalks (UCS503)
Date: 1 December 2026
Area: Profile screens, frontend

---

## 1. Summary

Profile pages in TiTalks were showing images that had nothing to do with the user. Unrelated Explore images were appearing as profile contributions or collaborations.

My task was to fix this so profiles show only real content, and to add clear empty states for sections that have nothing to show.

---

## 2. Background

### 2.1 The profile sections

A profile has several sections that show posts in different ways:

- Contributions: posts the user owns
- Saved posts: posts the user has saved
- Collaborations: posts shared with other accounts

### 2.2 The problem

Images from the Explore area were showing up in the contributions and collaborations sections. They were not the user's posts, not saved by them, and not collaborations. This made profiles look wrong.

### 2.3 Why it is a real problem

A profile is supposed to represent a person. Showing content that does not belong to them is confusing and makes the app look unfinished.

---

## 3. Goals

1. Remove unrelated Explore images from profiles.
2. Build profile tiles from real owned or saved posts.
3. Open the selected post when a tile is clicked.
4. Add clear empty states.
5. Add test coverage.

---

## 4. What Changed

### 4.1 Removed unrelated images

The Explore images that appeared as profile contributions or collaborations were removed.

### 4.2 Tiles use real posts

Profile tiles now use actual owned or saved posts.

### 4.3 Opening a post

Clicking a tile opens the selected post.

### 4.4 Empty states

Contributions, saved posts and collaborations each have a clear empty state.

---

## 5. Why Empty States Matter

When a section has nothing in it, a blank space can look like a bug. A clear empty state tells the user the section is empty on purpose.

The three sections covered are:

- Contributions
- Saved posts
- Collaborations

---

## 6. Behavior After the Change

### 6.1 A user with posts

Their own posts appear as contribution tiles, and clicking one opens that post.

### 6.2 A user with saved posts

Posts they saved appear in the saved section, and clicking one opens it.

### 6.3 A user with nothing in a section

The section shows an empty state instead of unrelated images or a blank gap.

---

## 7. Tests

I added a profile view test that:

- opens a real contribution
- shows the empty collaborations state

This covers one case where content exists and one case where it does not.

---

## 8. Verification

### 8.1 Type check

The TypeScript check passed.

### 8.2 Production build

The production build passed.

### 8.3 Team-level gate

The frontend quality gate (`npm run test:all`) passed with 78 tests, the TypeScript check, the production build, the UI smoke check and the staging route and asset checks.

---

## 9. Limitations

- The journal records one added test for this task. Other cases are covered only by the broader frontend suite.
- The content shown depends on the data in the database.

---

## 10. Related Work in This Pass

- The seed data gives profiles posts and saved posts to display.
- The post data comes from the same persistent social data used by the Activity and comment work.

---

## 11. Remaining Work

No open items specific to this task. Wider items from the pass:

- Configure Google OAuth credentials and callback URLs.
- Configure a transactional email provider.
- Connect dashboard events and timetable actions to a real events service if needed.

---

## 12. Conclusion

Profiles now show only real owned or saved posts, tiles open the selected post, and empty sections have clear empty states, with a test, a passing type check and a passing production build.
