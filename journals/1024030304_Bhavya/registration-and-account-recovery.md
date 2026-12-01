# Registration and Account Recovery

Project: TiTalks (UCS503)
Date: 1 December 2026
Area: Authentication, onboarding, password reset

---

## 1. Summary

My second task covered how people get into TiTalks and how they get back in when they lose access.

It had two parts:

1. Restrict registration to Google OAuth.
2. Build a persistent, single-use password reset flow for the local environment and connect the UI to it.

I also made the production API behave honestly about password reset while email delivery is not configured.

---

## 2. Background

### 2.1 What OAuth is

OAuth lets a user sign in through a provider they already use, here Google, instead of creating a new password for the app. The app does not handle the user's Google password.

### 2.2 What a reset token is

When someone forgets a password, the app gives them a token that proves they are allowed to set a new one. The token is normally sent to them in a link.

### 2.3 What single-use means

A single-use token can be used one time only. After it has worked, it cannot be used again. This stops an old reset link from being replayed later.

### 2.4 What persistent means

A persistent token is stored by the backend, not just held in memory. It survives across requests, and the server can check it when the user comes back with it.

---

## 3. Goals

1. Make Google OAuth the only way to register.
2. Make password reset work through the backend with stored, single-use tokens.
3. Make the UI use the backend endpoint instead of handling recovery itself.
4. Avoid claiming an email was sent when email is not set up.

---

## 4. Registration Changes

### 4.1 OAuth only

Registration is restricted to Google OAuth. The onboarding flow was changed so Google sign-in is the route for creating an account.

### 4.2 Why this approach

- The app does not need to manage new passwords at sign-up.
- Onboarding becomes one clear path instead of several.
- The sign-up experience is the same for every new user.

### 4.3 Frontend coverage

Frontend integration tests cover the OAuth-only onboarding.

---

## 5. Password Reset Changes

### 5.1 Persistent tokens

I added persistent reset tokens for the local flow. They are stored so the backend can validate them when the user returns.

### 5.2 Single-use tokens

Each token can be used once. After a successful reset, the same token cannot be used again.

### 5.3 Backend endpoint

The UI now uses the backend reset endpoint. Before this, the frontend did not rely on the server for the reset itself. Moving the logic to the backend means the server decides whether a reset is allowed.

### 5.4 Flow overview

1. The user asks to reset their password.
2. The backend creates a stored, single-use token.
3. The user comes back with the token and sets a new password.
4. The backend checks the token, applies the change and marks the token as used.
5. The user signs in with the new password.

---

## 6. Production Behavior

### 6.1 No email provider yet

Email delivery is not configured. A real reset flow normally sends the token by email, so in production the system has no way to deliver it.

### 6.2 Honest response

The production API reports that password reset is unavailable until email delivery is configured. It does not claim that an email was sent.

### 6.3 Why this matters

A message saying "we sent you an email" when nothing was sent would leave a user waiting for something that will never arrive. Saying plainly that the feature is unavailable is more honest and less frustrating.

---

## 7. Verification

### 7.1 Frontend integration tests

Tests covered:

- OAuth-only onboarding
- the password reset flow in the UI

### 7.2 Two-account local API flow

I ran a local API flow with two accounts. It exercised a password reset and then verified that the account could sign in afterward.

This shows the reset really changes the password and that the account is usable after it.

### 7.3 Backend checks

The team backend run (`npm test` and `npm run test:local`) passed and included password reset checks.

### 7.4 What was not verified

Live Google OAuth was not verified, because provider credentials were not configured. The OAuth-only registration is covered by tests, but it has not been tried against the real Google service.

---

## 8. Limitations

- Live Google sign-in has not been tested.
- Production password reset email is unavailable until an email provider is set up.
- The reset flow was exercised locally.

---

## 9. Remaining Work

1. Configure Google OAuth credentials and callback URLs before saying live Google sign-in is operational.
2. Configure a transactional email provider before enabling production password reset email delivery.

---

## 10. Related Work in This Pass

- The Change password control in Settings was removed by Hitesh, and the account recovery route was kept available through its own flow. That recovery route is the one this task supports.
- The seed data from my first task provides the accounts used for local sign-in checks.

---

## 11. Conclusion

Registration is now Google OAuth only. Password reset uses stored, single-use tokens through the backend, and the production API is honest that reset is unavailable until email is configured. Two items of configuration remain before these features can be called fully live.
