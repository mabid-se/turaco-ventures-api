# M2-14 Profile fields and avatars

Status: implemented
Repo: api
Related spec: API `M2-05-profile-endpoints` and `M2-13-leads-inbox-support` (the code this slice extends); web `M2-07-profile-page` and web `M2-06` staff page (wait for this slice)
Drafted: November 28th, 2026
Approved: November 28th, 2026 (owner)
Notes: `docs/specs/M2/m2-14-profile-fields-and-avatars.notes.md` (owner Q&A)
Tests: first (unit + HTTP e2e), see Test evidence

## Goal

Give the web's profile page the fields from decision 37 (second phone, city, preferred contact, emergency contact, date of birth, last sign-in, sign-in methods). Put each person's photo (`image`) on the staff and lead lists, and give the staff list filters several values and an exclude form (decision 35).

## Non-goals

- No photo upload. `image` stays the Google or Facebook picture, or `null`; the web shows initials then.
- No staff route shows the new profile fields yet. The rule for when one does is in Authorization behavior (Q3).
- No change of email or password here; those stay on Better Auth's routes (M2-05).
- No `image` on staff invites (`invitedBy`); no new sort on the staff list.
- No dashboard stats on the profile (M4-08).

## Acceptance criteria

AC-1 The profile shows the new fields
Given a signed-in user of any role who has never set them
When they call `GET /me`
Then the answer adds `secondPhone`, `city`, `preferredContact`, `emergencyContact`, `dateOfBirth`, all `null`, plus `lastSignInAt` and `signInMethods` (AC-7, AC-8).

AC-2 Second phone, city and preferred contact are saved
Given a signed-in user
When `PATCH /me` sends `secondCountryCode: "+92"`, `secondPhoneNumber: "0321 7654321"`, `city: "  Lahore "`, `preferredContact: "whatsapp"`
Then they are saved and returned as `+923217654321`, `Lahore`, `whatsapp`; name and phone are unchanged.

AC-3 Emergency contact is saved as one unit
Given a signed-in user
When `PATCH /me` sends `emergencyContact: { name: "Usman Khan", countryCode: "+92", phoneNumber: "0300 1112223" }`
Then `emergencyContact` is `{ name: "Usman Khan", phone: "+923001112223" }`. A name without a phone, or the other way round, is `400`.

AC-4 Date of birth is a calendar day
Given a signed-in user
When `PATCH /me` sends `dateOfBirth: "1994-05-12"`
Then it is returned as `"1994-05-12"` (no time, no time zone shift).

AC-5 Each new field can be cleared
Given a user with every new field set
When `PATCH /me` sends `null` for `secondPhoneNumber`, `city`, `preferredContact`, `emergencyContact` or `dateOfBirth`
Then that field becomes `null` and the others stay as they were.

AC-6 Bad values are refused and nothing is saved
Given a signed-in user
When a value breaks a rule in Error behavior (bad phone, unknown contact word, city over 100 characters, a future or impossible date)
Then the answer is `400` naming the field. An empty body is `400` "Send at least one profile field".

AC-7 Last sign-in time
Given a user who signs in with email and password, Google or Facebook
When they call `GET /me`
Then `lastSignInAt` is the time of their latest sign-in (UTC ISO string), or `null` if they never signed in after this slice and have no session.

AC-8 Sign-in methods
Given a user with a password and a linked Google account
When they call `GET /me`
Then `signInMethods` is `["email", "google"]` (fixed order: `email`, `google`, `facebook`; only the ones they have).

AC-9 Photos on person references
Given staff with and without a photo
When staff call `GET /admin/staff`, `GET /admin/staff/options`, `GET /admin/leads`, `GET /admin/leads/:id` or add a note
Then each staff row, option, `assignedTo` and note `author` carries `image` (the URL or `null`).

AC-10 Staff list filters take several values and an exclude form
Given staff of every role, active and deactivated
When the super admin sends `role=sales&role=admin` or `status=active&status=deactivated`, each with an optional `roleMode` or `statusMode` of `exclude`
Then the rows match any value (include) or none of them (exclude), combined with `q` and each other (AND).

## Affected modules

- `prisma/`: one migration (new user columns, backfill of the last sign-in).
- `src/profile/`: `GET /me` and `PATCH /me` DTOs, rules and mapper.
- `src/auth/auth.ts`: record the sign-in time when a session is created.
- `src/staff/`: list query (multi-value, modes), list rows and options carry `image`.
- `src/leads/`: the person reference (`assignedTo`, note `author`) carries `image`.
- `openapi.json`: exported again.

## API contract

| Method and path                   | Request                                                                                                                                                                | Responses                           |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| GET `/api/v1/me`                  | none                                                                                                                                                                   | 200 adds the AC-1 fields; 401       |
| PATCH `/api/v1/me`                | today's body, plus optional `secondCountryCode`, `secondPhoneNumber`, `city`, `preferredContact`, `emergencyContact { name, countryCode, phoneNumber }`, `dateOfBirth` | 200 the `GET /me` shape; 400, 401   |
| GET `/api/v1/admin/staff`         | today's query, plus repeated `role` and `status` (`active`, `deactivated`), `roleMode`, `statusMode` (`include` default, `exclude`); `isActive` is removed (Q1)        | 200 rows add `image`; 400, 401, 403 |
| GET `/admin/staff/options`, leads | unchanged                                                                                                                                                              | 200 person references add `image`   |

`preferredContact` is `whatsapp` or `call`. `emergencyContact` in answers is `{ name, phone }` or `null`.

## Data and transaction behavior

- Migration `m2_14_profile_fields`: adds nullable `user` columns `second_phone`, `city`, `preferred_contact` (the `whatsapp` / `call` enum the leads already use), `emergency_contact_name`, `emergency_contact_phone`, `date_of_birth` (a date with no time), `last_sign_in_at`.
- The migration fills `last_sign_in_at` from each user's newest session, if they have one. Nothing else changes.
- `last_sign_in_at` is set right after Better Auth creates a session (every sign-in creates one).
- `signInMethods` is read from Better Auth's `account` rows (`credential` is `email`); nothing new is stored.
- Phones are saved in the same E.164 form as the main phone (`+923001234567`).
- `PATCH /me` is still one update of the caller's own row.

## Authorization behavior

| Route                                   | Who                                                   |
| --------------------------------------- | ----------------------------------------------------- |
| `GET /me`, `PATCH /me`                  | every signed-in role, own row only (unchanged, M2-05) |
| `GET /admin/staff`                      | `super_admin` only (unchanged)                        |
| `GET /admin/staff/options`, lead routes | unchanged (M2-10, M2-13)                              |

The new fields can only be set through `PATCH /me`; Better Auth's `update-user` and sign-up cannot set them.

Personal fields (date of birth, emergency contact, second phone, city) are seen only by the person and by `super_admin` and `admin` (Q3). No staff route returns them in this slice; the first one that does uses this rule.

## Error behavior

| Case                                                                 | Status | Message                                  |
| -------------------------------------------------------------------- | ------ | ---------------------------------------- |
| Second or emergency phone refused (too short, too long, no digits)   | 400    | the main phone's message, on that field  |
| Country code and number not sent together                            | 400    | as the main phone (M2-05), on that field |
| `emergencyContact` missing a name or phone; name over 100 characters | 400    | on `emergencyContact`                    |
| `city` empty after trimming or over 100 characters                   | 400    | on `city`                                |
| `preferredContact` not `whatsapp` or `call`                          | 400    | `Validation failed`, names the field     |
| `dateOfBirth` not `YYYY-MM-DD`, not a real day, future, before 1900  | 400    | on `dateOfBirth`                         |
| Unknown `role`, `status` or `…Mode` on the staff list                | 400    | `Validation failed`, names the field     |

## Observability behavior

- The existing `PATCH /me` log line lists the changed field names (now also `secondPhone`, `city`, `preferredContact`, `emergencyContact`, `dateOfBirth`), never their values.
- No log line for recording a sign-in.

## Assumptions

- The second phone uses the main phone's flat pair (`secondCountryCode`, `secondPhoneNumber`); the emergency contact is one object, so `null` clears name and phone together.

## Decisions (owner, November 28th, 2026)

- Q1 B: the staff list's active filter is repeated `status` (`active`, `deactivated`) with `statusMode`, like every other filter; `isActive` goes (AC-10).
- Q2 A: `lastSignInAt` is the newest sign-in, usually the current one (AC-7).
- Q3: personal fields are seen only by the person, `super_admin` and `admin`. Not shown to staff now; if the owner needs them later, they go on the user list table (Authorization behavior).

## Test evidence

Red (before the code, real output):

- Unit `profile.logic.spec.ts`, `staff-list.logic.spec.ts` (stubs): `Tests 10 failed | 4 passed (14)`, assertion failures such as `expected [] to deeply equal [ 'email', 'google' ]`.
- e2e, the 5 changed files: `Tests 33 failed | 31 passed (64)`. Reasons: unknown Prisma arguments (no columns yet), missing `image`, `lastSignInAt` and `signInMethods` keys, `status`, `role[]` and `roleMode` refused with `400`.

Green (after the code, real output, November 28th, 2026):

- Unit: `Test Files 46 passed (46)`, `Tests 763 passed (763)`.
- e2e, the 5 changed files plus health: `Test Files 6 passed (6)`, `Tests 76 passed (76)`.
- Full `npm test`: 371 of 376 e2e passed; the 5 others were timeouts in untouched files (destinations-admin, vehicle-rates, health) on a slow network; re-run `Test Files 3 passed (3)`, `Tests 28 passed (28)`.
- `npm run lint`, `typecheck`, `format:check` clean; a second `openapi:export` changed nothing.

Implementation notes:

- The migration was written from `prisma migrate diff` because the Prisma CLI could not reach Neon at first (`P1001`); `docs/reference/prisma-cli-connectivity.md` has the fix.
- `preferred_contact` reuses the leads' existing `PreferredContact` enum; no new database type.
- The sign-in time is set in Better Auth's `session.create.after` hook, so email, Google and Facebook sign-ins all record it.
- Hotels, room types and vehicles keep a name-only reference (`NAME_SELECT`); only people carry `image`.
- On this machine, run the e2e tests with `NODE_OPTIONS=--network-family-autoselection-attempt-timeout=1000`: Neon's ~255 ms connect is just over Node's 250 ms default.

Plan:

| AC           | Level | File                                                                                             | Test name                                                  |
| ------------ | ----- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| AC-2 to AC-6 | unit  | `src/profile/profile.logic.spec.ts`                                                              | `builds the update for the new fields; refuses bad values` |
| AC-1         | e2e   | `test/profile.e2e-spec.ts`                                                                       | `AC-1 GET /me returns the new fields as null`              |
| AC-2         | e2e   | `test/profile.e2e-spec.ts`                                                                       | `AC-2 saves second phone, city and preferred contact`      |
| AC-3         | e2e   | `test/profile.e2e-spec.ts`                                                                       | `AC-3 saves the emergency contact as one unit`             |
| AC-4         | e2e   | `test/profile.e2e-spec.ts`                                                                       | `AC-4 date of birth comes back as the same day`            |
| AC-5         | e2e   | `test/profile.e2e-spec.ts`                                                                       | `AC-5 null clears one field and keeps the others`          |
| AC-6         | e2e   | `test/profile.e2e-spec.ts`                                                                       | `AC-6 bad values are 400 and nothing is saved`             |
| AC-7         | e2e   | `test/profile.e2e-spec.ts`                                                                       | `AC-7 lastSignInAt is set on sign-in`                      |
| AC-8         | e2e   | `test/profile.e2e-spec.ts`                                                                       | `AC-8 signInMethods lists email and google`                |
| AC-9         | e2e   | `test/staff-admin.e2e-spec.ts`, `test/staff-options.e2e-spec.ts`, `test/leads-admin.e2e-spec.ts` | `AC-9 person references carry image`                       |
| AC-10        | e2e   | `test/staff-admin.e2e-spec.ts`                                                                   | `AC-10 role and active filters include and exclude`        |
