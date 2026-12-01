# Remove Unsupported Chat and Settings Controls

Project: TiTalks (UCS503)
Date: 1 December 2026
Area: Chat, Settings, event cards, frontend cleanup

---

## 1. Summary

Some controls in TiTalks were visible on screen but did not do anything useful, or were labeled in a misleading way. My task was to remove them instead of leaving them in the app.

Three things were removed:

1. The audio and video call buttons in chat.
2. The Change password control in Settings.
3. The event-card comment count labeled "conversations".

---

## 2. Background

### 2.1 Why unsupported controls are a problem

A button that does nothing makes an app feel unfinished. Users press it, nothing happens, and they are not sure whether the app is broken or whether they did something wrong.

### 2.2 Why misleading labels are a problem

A label that does not match what it shows leads users to read the wrong thing. A comment count labeled "conversations" suggests something different from what it counts.

### 2.3 The approach

If a feature is not supported, the better choice is to remove its control until it is really built.

---

## 3. What Was Removed

### 3.1 Audio and video call buttons in chat

Calling is not supported in TiTalks. The buttons made it look as if it was. They were removed from chat.

### 3.2 Change password control in Settings

This control was removed from Settings.

### 3.3 Event-card comment count labeled "conversations"

The event card showed a comment count under the label "conversations". The label did not describe what the number was, so it was removed.

---

## 4. What Was Kept

The account recovery route is still available through its own dedicated flow.

This is important because removing the Change password control from Settings could have looked like removing the ability to deal with passwords. Recovery is still possible through the dedicated route, which Bhavya's task supports with the backend reset endpoint.

---

## 5. Behavior After the Change

### 5.1 In chat

The chat header no longer shows audio or video call buttons.

### 5.2 In Settings

The Change password control no longer appears.

### 5.3 On event cards

The "conversations" comment count no longer appears.

---

## 6. Reasoning for Each Removal

### 6.1 Call buttons

- Calling is not supported.
- Showing the buttons suggests it is.
- Removing them avoids a false promise.

### 6.2 Change password

- The control was not a working feature to keep on screen.
- Account recovery remains available separately.

### 6.3 Conversations count

- The label did not match what was counted.
- Removing it avoids a misleading number.

---

## 7. Verification

### 7.1 Frontend suite

The full frontend suite passed.

### 7.2 Production build

The production build passed.

### 7.3 UI smoke and staging checks

The UI smoke check and the deep-route staging checks passed.

### 7.4 Team-level gate

These are part of the frontend quality gate (`npm run test:all`): 78 tests, the TypeScript check, the production build, the UI smoke check and the staging route and asset checks.

---

## 8. Limitations

- This task only removes controls. It does not add calling or a new password feature.
- If calling or in-app password change is wanted in future, they would need to be built properly first.

---

## 9. Related Work in This Pass

- Bhavya's task provides the backend password reset used by the recovery route.
- Ananya's dashboard change follows a similar principle: not suggesting something works when it does not.

---

## 10. Remaining Work

No open items specific to this task. Wider items from the pass:

- Configure Google OAuth credentials and callback URLs.
- Configure a transactional email provider.
- Connect dashboard events and timetable actions to a real events service if needed.

---

## 11. Conclusion

The nonfunctional audio and video call buttons, the Change password control in Settings and the misleading "conversations" count were removed. Account recovery stays available from its dedicated flow, and the full frontend suite and production build pass.
