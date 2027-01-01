# M4-06 Share link and public quote: notes

Owner answers, December 2nd, 2026.

## Q1 Keep the token readable

Options: A store the token as is, the detail shows `shareUrl` any time; B store only a SHA-256 hash (like staff invites), so copying again means a new link.
Owner: asked for an explanation, then "keep suggestions" (A). A quote link only shows a read-only quote, and anyone holding the database could read the quotes anyway, so a hash adds little; staff can copy the same link again.

## Q2 Can a draft get a link

Options: A every status, shown status included (as the PDF); B only `sent` and later, a draft is `409`.
Owner: "a".

## Q3 Turning a link off without a new one

Options: A rotating is the only way to revoke; B also `DELETE /admin/quotations/:id/share-link`.
Owner: asked for an explanation, then "keep suggestions" (A). A new link already kills the old one; a separate "stop sharing" route can be added later if missed. The spec was approved the same day.

## Q4 After the validity date

Options: A the link keeps working and shows `expired`; B the link answers `404` after `validUntil`.
Owner: "a".
