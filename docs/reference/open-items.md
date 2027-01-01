# Open items (turaco-api)

Nothing here blocks the business. An item needs an approved spec before it is built. Steps done by hand are in
`shared: MY-CHECKLIST.md`. Background on settled items: `docs/reference/decisions-and-known-issues.md`.

## Small known gaps

| Gap                                                                                | Effect today                                                                            | Fix                                                                                                               |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `VendorBankAccountInputDto.branch` and `.notes` are exported as `object`, not text | None for people; the website's code works around it                                     | Correct the decorators, export `openapi.json`, then drop the workaround in `web: src/lib/vendor-bank-accounts.ts` |
| The "Account is deactivated" refusal has no error code (`src/auth/auth.ts`)        | A deactivated person who uses Google or Facebook sees a raw error, not the sign-in page | Give the error a code, then let the website handle it                                                             |
| The starter seed still names `picsum.photos` photos                                | Only sample content on a new database                                                   | Point them at the website's own photos                                                                            |

## Ideas for later

| Idea                                                                                                                                               | Waits for                                                |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Email from our own domain (a service such as Resend)                                                                                               | A domain                                                 |
| API on `api.<domain>`, and Cloudflare in front of it against floods                                                                                | A domain                                                 |
| A "delete for good" button for the super admin. Questions: may it remove payments and quotations (today never), and what happens to linked records | The owner's wish                                         |
| WhatsApp messages become leads by themselves                                                                                                       | Meta business verification and a separate number         |
| Notifications to customers inside the app (the module is prepared, M7-06)                                                                          | The owner's wish                                         |
| Urdu inside PDFs                                                                                                                                   | A need for it; it takes a font and right-to-left support |
| Phone app, Apple sign-in                                                                                                                           | A paid Apple developer account                           |
