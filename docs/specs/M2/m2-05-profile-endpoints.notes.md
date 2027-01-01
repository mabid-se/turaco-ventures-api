# M2-05 profile endpoints notes

Date: November 13th, 2026
Spec: `docs/specs/M2/M2-05-profile-endpoints.spec.md`
Web counterparts: `M2-00-auth-client-and-rewrites` (session from `GET /me`), `M2-07-profile-page` (`/account/profile`)

## Q&A decisions (owner confirmed)

1. **Q: What shape does the phone take in `PATCH /me`?**
   - **A: The quote form's pair, `countryCode` + `phoneNumber`. The API cleans it up with `normalizePhone` and stores one E.164 string.**
   - **Why:** the web reuses the phone input it already has on the quote form, and the API reuses the tested helper, so every phone in the database (leads and users) has the same format. Matching people by phone (duplicate check now, account-to-lead matching in M5) only works when the format is the same everywhere.
   - **Example:** `{ "countryCode": "+92", "phoneNumber": "0300 1234567" }` is saved and returned as `"phone": "+923001234567"`. Sending only one of the two fields is `400` on the missing one.

2. **Q: Should Better Auth's own `POST /api/auth/update-user` still be able to change the phone?**
   - **A: No. `phone` changes from `input: true` to `input: false` in `src/auth/auth.ts`, so `PATCH /me` is the only way to set a phone.**
   - **Why:** Better Auth saves the phone exactly as typed (`0300-123 4567`, or even `hello`), without the clean-up `PATCH /me` does. Two doors with different rules would let messy numbers in and break phone matching. Closing one door is a one-line change.
   - **Side effect:** sign-up (`POST /api/auth/sign-up/email`) can no longer take a phone either. That costs nothing today, because the web register page does not send one; people add their phone on the profile page afterwards. Better Auth still changes `name` and `image` through its own route, which is harmless because names are not used for matching.
   - **Example:** `POST /api/auth/update-user` with `{ "phone": "+923001234567" }` answers `400 phone is not allowed to be set`; the same call with only `{ "name": "Ayesha Khan" }` still works.

3. **Q: Can a user remove their phone once it is saved?**
   - **A: Yes, with `{ "phoneNumber": null }`.**
   - **Why:** phone is optional everywhere else (email and Google/Facebook sign-ups start without one), and the user stays in control of their own data. No lead information is lost, because each lead keeps its own copy of the phone the visitor typed in the quote form.
   - **Example:** a customer with `+923001234567` sends `{ "phoneNumber": null }` and `GET /me` then shows `"phone": null`. Their earlier leads still show `+923001234567` to sales.

## Implementation guardrails for Prompt B

- Keep the feature in `src/profile/`. The only changes outside it are the `ProfileModule` import in `src/app.module.ts` and the one `phone` line in `src/auth/auth.ts`.
- The user id always comes from `@CurrentUser()`; the DTO has no id field.
- Reuse `normalizePhone` from `src/common/phone/phone.logic.ts`; do not write a second phone rule.
- The update log line carries the user id, the changed field names and the request id only; never the name, phone or email.
- No migration: `user.name` and `user.phone` already exist.
- Run `npm run openapi:export` after the endpoints exist, so the web can generate `getMe` and `updateMe`.
