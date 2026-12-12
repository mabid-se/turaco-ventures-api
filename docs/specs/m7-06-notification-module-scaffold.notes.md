# M7-06 notes: notification module scaffold

Spec: `M7-06-notification-module-scaffold.spec.md`. Drafted, answered and approved December 12th, 2026.

## Owner's answer (December 12th, 2026)

Owner, in chat: "keep the suggestions, but stay aligned with both docs".

| #   | Question                        | Options                                                                                        | Answer and why                                                                                                                        |
| --- | ------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | What moves into the module now? | A: the module only. B: the module plus the three auth emails. C: B plus a new-lead email alert | B. One email path, already covered by the auth email tests. C is a new feature; customer notifications wait for launch (decision 31). |

## Background

- Requirements (decision 31, section 14 "WhatsApp automation"): in-app customer notifications wait until after launch;
  a `notifications` module placeholder is kept for email now and WhatsApp later.
- Today the auth emails are sent from `src/auth/` through the Gmail API sender (M2-11); a failed send is logged,
  never thrown. The module keeps that rule.
