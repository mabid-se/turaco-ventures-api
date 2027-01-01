# M4-12 Admins manage content: notes

Drafted December 7th, 2026.

## Background

- Web `M4-02-add-lead-and-lead-detail` Q3 (December 7th, 2026): the lead form's trip, hotel and vehicle lists show
  published items only, with a hint to ask staff to add a missing one. The owner: "super admin, operations and admins
  all can add trip. record in api also if needed."
- Today `content:create`, `content:update` and `content:delete` are `super_admin` and `operations` only
  (`src/auth/permissions.ts`); the role reference (`docs/reference/roles-and-permissions.md`) shows admin as `R`.

## Findings while drafting

- `POST /admin/uploads/presign` asks for `content:update`, so admins get image uploads with no extra key (AC-4).
- `content:delete` guards seven archive routes: destinations, trips, hotels, room types, hotel rates, vehicles and
  vehicle rates. Trip days, inclusions and departures are replaced with `PUT` (`content:update`), so building a trip
  never needs `content:delete`.
- A hotel's and a vehicle's vendor are optional, so admins can add them without vendor rights (Q2 C still works).
- Cost price stays behind `rates:cost-price` (super admin); the existing rate tests already cover other roles.

## Owner answers (December 7th, 2026)

"1. a, 2 c".

- Q1 A: admins archive destinations, trips, hotels, room types, rates and vehicles, like operations (archiving hides,
  never deletes). Rejected: B (only the super admin and operations archive).
- Q2 C: vendors stay with the super admin and operations; admins keep reading them. Rejected: A (admins add and edit
  vendors) and B (vendors follow content).
