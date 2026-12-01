# Activity Connect Action

Project: TiTalks (UCS503)
Date: 1 December 2026
Area: Activity screen, follow notifications, frontend

---

## 1. Summary

On the Activity screen, follow notifications have a Connect button. It was not behaving properly. My task was to make it clear and reliable.

After the change the button shows pending and success states, displays an error when a request fails, and does not toggle an existing connection off. Accounts that are already connected show a disabled Connected state.

---

## 2. Background

### 2.1 What the Connect button does

When someone follows a user, that user receives a notification in Activity. The notification includes a Connect button so they can connect back.

### 2.2 The problems

Before the fix:

- the button did not clearly show what was happening during the request
- a failed request had no clear error
- pressing Connect on an existing connection could toggle it off

### 2.3 Why the toggle problem matters

A user pressing a button labeled Connect expects to end up connected. If the action toggles, someone already connected could accidentally remove the connection.

---

## 3. Goals

1. Show pending and success states.
2. Display an error if the request fails.
3. Never toggle an existing connection off from this button.
4. Show Connected for accounts that are already connected.
5. Add test coverage.

---

## 4. What Changed

### 4.1 Pending and success state

The button reflects when the request is in progress and when it has succeeded.

### 4.2 Error display

If the request fails, an error is displayed.

### 4.3 No toggling off

The Connect action does not toggle an existing connection off.

### 4.4 Disabled Connected state

The current connection list is passed into Activity. Because of this, an account that is already connected shows a disabled Connected button.

---

## 5. How the Connection List Is Used

Activity now receives the current list of connections. For each follow notification, it can check whether the person is already connected.

- If they are not connected, the button shows Connect.
- If the request is running, the button shows a pending state.
- If the request succeeds, the button shows the success state.
- If they are already connected, the button shows a disabled Connected state.

---

## 6. Behavior After the Change

### 6.1 Not yet connected

The user sees Connect and can press it.

### 6.2 During the request

The button shows it is pending.

### 6.3 After success

The button updates to show the connection.

### 6.4 After failure

An error is displayed.

### 6.5 Already connected

The button is disabled and shows Connected, so it cannot be used to undo the connection.

### 6.6 Second click

A second click does not send another toggle request.

---

## 7. Tests Added

I added a notification component test that confirms:

- a successful connection updates the button
- a second click does not send another toggle request

---

## 8. Verification

### 8.1 Component test

The component test above passed.

### 8.2 Local API smoke tests

Local API smoke tests checked that follow and unfollow persisted across accounts.

### 8.3 Team-level gate

The frontend quality gate (`npm run test:all`) passed with 78 tests, the TypeScript check, the production build, the UI smoke check and the staging route and asset checks. The backend runs passed, including Activity checks.

---

## 9. Limitations

- The test covers one successful connection and one repeated click.
- Behavior depends on the notification and connection data provided by the backend.

---

## 10. Related Work in This Pass

- Pratham's notification support provides the follow notifications this button sits on.
- Bhavya's seed data supplies accounts for testing connections.

---

## 11. Remaining Work

No open items specific to this task. Wider items from the pass:

- Configure Google OAuth credentials and callback URLs.
- Configure a transactional email provider.
- Connect dashboard events and timetable actions to a real events service if needed.

---

## 12. Conclusion

The Connect button on follow notifications now shows clear states, reports errors, shows Connected for existing connections and no longer toggles a connection off, backed by a component test and local API smoke tests.
