# M2-03 staff invites and deactivation notes

Date: November 11th, 2026
Spec: `docs/specs/M2/M2-03-staff-invites-and-deactivation.spec.md`
Web counterparts: `M2-01-auth-pages` (`/accept-invite`), `M2-06-staff-management` (`/admin/staff`)

## Q&A decisions (owner confirmed)

1. **Q: Where should the invite link point, and how does the API know the website's address?**
   - **A: A new `WEB_URL` setting. Production is `https://turacoventures.vercel.app` (staying on Vercel for the next few months); locally it defaults to `http://localhost:3000`.**
   - **Why:** the email is sent by the API, but the link must open the website's `/accept-invite` page. `BETTER_AUTH_URL` is the API's own address and `CORS_ORIGINS` is a security allow-list, not "the" website address; taking the first `CORS_ORIGINS` entry would silently break invite links if the list order changed. A dedicated setting is clear and is reused later by quotation share links (M4) and receipts (M6).
   - **Example:** the invite email contains `https://turacoventures.vercel.app/accept-invite?token=<token>`. The value is written directly in `render.yaml` (not a secret). When the site moves to its own domain, change `WEB_URL` and `CORS_ORIGINS`.

2. **Q: How long does an invite link stay valid?**
   - **A: 7 days.**
   - **Why:** long enough for someone who misses the email for a few days; an unused link still stops working on its own.
   - **Example:** an invite sent on November 11th, 2026 at 9:30 AM stops working on November 18th, 2026 at 9:30 AM. Accepting after that returns `409 This invite has expired. Ask for a new one.`

3. **Q: What if the invited email already has an account (for example a customer)?**
   - **A: Refuse with `409 An account with this email already exists`, on invite and on accept. Customer accounts are never upgraded to staff.**
   - **Why:** keeps customer history and staff access separate, and keeps the rule "only an accepted invite grants a staff role" simple.
   - **Example:** a past customer who joins the team uses a different (work) email for their staff account.

4. **Q: Should the super admin get the invite link back in the response?**
   - **A: Yes, once, as `inviteUrl` in the `201` response.**
   - **Why:** the super admin can send the link on WhatsApp if the email does not arrive. They could already invite anyone, so seeing the link adds no new power. Locally it is also how the owner tests the flow, because Resend's sandbox only delivers to the account owner.
   - **Example:** the staff page shows a "Copy link" button right after sending an invite. The link cannot be shown again later, because only a hash of the token is stored; to get a new link, invite the same email again.

5. **Q: Should accepting the invite sign the person in?**
   - **A: No. The web sends them to `/login`.**
   - **Why:** signing in from a Nest route would mean creating a Better Auth session by hand; the normal login keeps Better Auth in charge of sessions.
   - **Example:** the person sets name and password on `/accept-invite`, sees "Your account is ready", and signs in on `/login` with the new password.

6. **Q: Can a super admin invite another super admin?**
   - **A: Yes.**
   - **Why:** useful as a backup owner account.
   - **Example:** the invite `role` may be `super_admin`, `sales`, `operations` or `accounts` (never `customer`). The rule "at least one active super admin" still stops the last one from being demoted or deactivated.

7. **Q: Can the super admin see outstanding invites and cancel them?**
   - **A: Yes, in this slice: `GET /admin/staff/invites` and `DELETE /admin/staff/invites/:id`.**
   - **Why:** without them a sent invite is invisible until accepted, and a link sent to a mistyped email (or someone who left before joining) stays usable for up to 7 days.
   - **Example:** the staff page lists "ayesha@gmial.com, sales, pending, expires November 18th, 2026" with a Cancel button. Cancel sets `revoked_at` (the row is kept), the invite leaves the list and its link answers `404 This invite link is not valid`. Cancelling an accepted invite returns `409`; to remove that person, deactivate them instead.

## Implementation guardrails for Prompt B

- Keep the feature in `src/staff/`; the only changes outside it are the ones listed under "Affected modules" in the spec.
- Store only the SHA-256 hash of the invite token; never log the token, the link or the invited email.
- Accept and cancel use conditional updates (`accepted_at IS NULL AND revoked_at IS NULL`) so a race has exactly one winner.
- Deactivation deletes the user's sessions in the same transaction; role changes do not.
- State the migration `m2_03_staff_invites` and its impact (additive, new table only) before applying it.
