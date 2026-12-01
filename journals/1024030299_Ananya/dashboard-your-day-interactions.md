# Dashboard "Your Day" Interactions

Project: TiTalks (UCS503)
Date: 1 December 2026
Area: Dashboard, agenda, frontend

---

## 1. Summary

The "Your day" agenda on the TiTalks dashboard used to respond to clicks with a generic toast message. That did not tell the user anything about the event.

My task was to make the interaction useful. Agenda items now open an event details dialog showing the time, location and activity description.

---

## 2. Background

### 2.1 What "Your day" is

"Your day" is an agenda section on the dashboard. It lists items for the day, such as events and activities.

### 2.2 The problem

Clicking an item only showed a generic toast. A toast disappears quickly and says the same thing for every item, so it gave the user no real information.

### 2.3 A second concern

A generic action can also suggest that something happened, for example that an item was added to a calendar. No connected calendar service exists, so that would have been misleading.

---

## 3. Goals

1. Make agenda items open something useful.
2. Show the time, location and activity description.
3. Avoid suggesting a connected calendar service was updated.

---

## 4. What Changed

### 4.1 Event details dialog

Clicking an agenda item now opens a dialog for that event.

### 4.2 What the dialog shows

- the time
- the location
- the activity description

### 4.3 What it does not do

The dialog only shows information. It does not claim that a calendar was updated or that anything was synced.

---

## 5. Design Decision

The goal was to make the agenda useful without overstating what the app can do.

Instead of a toast that implies an action was taken, the dialog presents the details of the item. This keeps the interaction honest, and the user gets the information they would want when clicking an event.

---

## 6. Behavior After the Change

### 6.1 Clicking an item

A dialog opens for the selected event.

### 6.2 Reading the dialog

The user sees when the event is, where it is and what it is about.

### 6.3 Closing the dialog

The user returns to the dashboard.

---

## 7. Verification

### 7.1 Production build

The production build passed.

### 7.2 Frontend suite

The frontend suite passed.

### 7.3 Browser UI smoke check

The browser UI smoke check passed.

### 7.4 Team-level gate

These belong to the frontend quality gate (`npm run test:all`): 78 tests, the TypeScript check, the production build, the UI smoke check and the staging route and asset checks.

---

## 8. Limitations

The agenda is still local demo content. It is not backed by an events or calendar API.

This means:

- the items shown are demo items
- there is no persistent event management
- there is no calendar service connection

---

## 9. Related Work in This Pass

- Hitesh's cleanup of unsupported controls follows the same idea of not suggesting features that are not there.
- The seed data covers social content. The dashboard agenda is separate local demo content.

---

## 10. Remaining Work

Connecting dashboard events and timetable actions to a real events service would be needed if persistent event management is required.

Other wider items from the pass:

- Configure Google OAuth credentials and callback URLs.
- Configure a transactional email provider.

---

## 11. Conclusion

Agenda items on the dashboard now open an event details dialog with the time, location and description, without implying that a calendar service was updated. The agenda is still local demo content and would need an events service for real event management.
