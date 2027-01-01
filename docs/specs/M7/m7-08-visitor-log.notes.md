# M7-08 and M7-09 notes: visitor log, refused requests and IP blocks

Background for the specs `M7-08-visitor-log` and `M7-09-refused-requests-and-ip-blocks` (planned November 21st,
2026; both approved December 12th, 2026). What the features do is in `docs/milestones/M7-hardening.md`; the short decision list is in
`docs/reference/open-items.md` ("TODO: visitor log"). This file keeps the questions, the owner's answers and the
research. Web side: the web repo's `docs/specs/M7/M7-08-visitor-log-notes.md` and `docs/reference/privacy-policy-drafts.md`.

## Owner questions and answers (November 21st, 2026)

| #   | Question                                     | Owner's answer                                                                                                                                                                                                                                                |
| --- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | What to record                               | "every user that visits the site should be logged in db with the complete details. i.e. ip, location time". Guests and registered users; registered users also get their user details.                                                                        |
| 2   | Why                                          | Stats on where traffic comes from while ads run, and security: spotting someone sending needless requests to bring the system down.                                                                                                                           |
| 3   | How long to keep visits                      | Permanently.                                                                                                                                                                                                                                                  |
| 4   | Who reads the log                            | `admin` and `super_admin`.                                                                                                                                                                                                                                    |
| 5   | What one row is                              | First: one session per tab, a new one when the tab or browser is reopened. Then the owner asked for the usual practice: one session for all tabs, ending when the browser closes or after 30 minutes without a page view (staying 20 minutes is one session). |
| 6   | Separate analytics API for the owner's apps? | Floated only, "might be in a year or later". Build it as a normal module of this API; no design rules for the move.                                                                                                                                           |
| 7   | Location source                              | ipstack first; its free plan is unusable (below), so DB-IP City Lite, "for now".                                                                                                                                                                              |
| 8   | Bots                                         | Usual practice: stored and marked as bots, left out of the stats.                                                                                                                                                                                             |
| 9   | Floods that skip the website                 | Usual practice: record refused requests and block repeat IPs for a limited time (`M7-09`).                                                                                                                                                                    |
| 10  | Consent banner                               | Ads do not target the UK or EU yet, and the date is unknown, so the region-based banner is its own web slice built in M7 (web `M7-10-region-consent-banner`), "otherwise it will be missed".                                                                  |
| 11  | Package                                      | `maxmind` approved.                                                                                                                                                                                                                                           |
| 12  | Why refresh a free file?                     | Answered below ("Refresh"); download at every deploy, no scheduled job for now.                                                                                                                                                                               |

## Location source research (November 21st, 2026)

ipstack (ipstack.com/pricing): Free is 100 lookups a month, HTTPS allowed, location fields only, and no commercial use.
Basic is USD 12.99 a month (50,000 lookups) and adds time zone, currency and connection (ISP). The security module
(proxy, VPN, Tor, crawler flags) needs Professional+ at USD 99.99 a month.

| Option                       | Cost and limits                                     | City? | Catch                                                                 |
| ---------------------------- | --------------------------------------------------- | ----- | --------------------------------------------------------------------- |
| DB-IP City Lite (file)       | Free, unlimited, commercial use allowed (CC BY 4.0) | Yes   | Lower accuracy (DB-IP rates it 77 of 100); link to db-ip.com required |
| MaxMind GeoLite2 City (file) | Free, unlimited                                     | Yes   | Account, licence key and agreement; attribution; less accurate        |
| IPinfo Lite (service)        | Free, unlimited, commercial use allowed             | No    | Country only                                                          |
| ipgeolocation.io (service)   | 1,000 lookups a day                                 | Yes   | Its pages disagree on commercial use                                  |
| ip-api.com (service)         | 45 lookups a minute                                 | Yes   | Non-commercial only                                                   |
| Vercel location headers      | Free, on each request through Vercel                | Yes   | Unverified that they reach Render through the rewrite; ties to Vercel |

Building our own IP-to-location data is not realistic (it comes from registry records and network measurements). Reading
a free database file on our own server is the practical "own" lookup.

Field comparison (from each provider's docs): both give continent, country code and name, province, city, latitude and
longitude, which is all the log needs. ipstack is flat (`city`, `region_name`); DB-IP is nested (`city.names.en`,
`subdivisions[0].names.en`, `location.latitude`). ipstack adds `zip` and paid modules; DB-IP Lite adds names in about 10
languages and `country.is_in_european_union`.

## Measurements (November 21st, 2026, November file, Node 24, `maxmind` 5.1.0)

- File: 60 MB download (`dbip-city-lite-2026-11.mmdb.gz`), 127 MB unpacked.
- Opening it added about 124 MB of memory (the whole file is held in memory) and took under 0.1 seconds.
- 100,000 lookups took under 0.1 seconds.
- The API alone (local build, light traffic) ran at about 145 MB, 215 MB briefly at start. With the file: about 270 MB,
  340 MB at start, against Render's free limit of 512 MB. Render's free plan shows no memory graph.
- Accuracy sample: three Pakistani mobile and PTCL addresses all returned Islamabad (one as "Islamabad (F 6/1)").
- If memory becomes tight later: a bigger Render plan, ipstack Basic, or DB-IP's much smaller country-only file.

## Refresh

The free file is a monthly snapshot; providers move address blocks between cities, so an old file drifts. Render's build
downloads the current month's file (last month's on the 1st, before the new one is out), so every deploy refreshes it at
no cost. A monthly job (GitHub Action calling a Render deploy hook) is added only if deploys become rarer than monthly.
Downloading at start-up was rejected: Render's free plan sleeps after 15 minutes idle, so each wake-up would fetch 60 MB.

## Package

`maxmind` (MIT) reads any MMDB file; `@maxmind/geoip2-node` wraps it for MaxMind's own databases and web service, which
we do not need. One pure `*.logic.ts` function maps a lookup to our own location shape (country code and name, province,
city, latitude, longitude), so changing the source later rewrites only that function.

## Refused requests and blocks

A flood calls the API directly, so the website's visit reports never see it. The usual layers: rate limits (already in
place), recording refused requests, temporary automatic blocks, manual admin blocks, and protection in front of the
server for real attacks (Cloudflare's free plan; the `onrender.com` address is public, so traffic can skip Vercel; for
`M7-05-security-review`). Blocks are temporary by default because Pakistani mobile carriers put many customers behind
one IP. Thresholds (for example 20 refusals in 10 minutes blocks for 1 hour) are set in the spec.

## Privacy

Pakistan has no data protection law in force yet (the Personal Data Protection Bill is a draft, and its drafts make
consent central), so a clear `/privacy` text is the baseline today; check again when the bill passes. UK and EU rules
expect consent before analytics, hence the region-based banner. Security records (refused requests) usually need no
consent; the lawyer confirms with the legal review in the web repo's open items.

## Still open

- Whether to fix the live `/privacy` page's account gaps now with a small web spec (web
  `docs/reference/privacy-policy-drafts.md`, section 1).
- How long sign-in records (the `session` table's IP and browser) are kept.

## Spec answers (December 12th, 2026)

Owner, in chat, for both specs: "keep the suggestions, but stay aligned with both docs".

| Spec  | #   | Answer and why                                                                                                                                                                                                |
| ----- | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M7-08 | Q1  | A: build now, release only after the web's part of M2-12 is live. Until then every website request carries Render's internal address (live session showed `10.27.173.133`), so all visits would share one IP. |
| M7-08 | Q2  | A: a failed DB-IP download does not fail the deploy; visits save with an empty location and a start-up warning. A missing map must not block a fix from going out.                                            |
| M7-08 | Q3  | A: our own short list of crawler words; no `isbot` package (no new dependency).                                                                                                                               |
| M7-09 | Q1  | A: 20 refusals in 10 minutes block for 1 hour (the milestone example); short because Pakistani mobile users share addresses.                                                                                  |
| M7-09 | Q2  | B: Better Auth's sign-in limiter counts too (`auth_rate_limit`); password guessing is the flood most worth seeing.                                                                                            |
| M7-09 | Q3  | A: released with M7-08. Private and Render-internal addresses are recorded but never blocked automatically (spec AC-4), so the website cannot lock itself out before web M2-12 is live.                       |

The web's draft `M7-08-visitor-log` spec proposed `reportVisit` (`POST /public/visits`) and `listVisits`
(`GET /admin/visits`) with the same filters (dates, guest or registered, country, city, campaign, IP, name or email,
bots) and 20 rows a page; the API spec keeps those names, so the web needs no rename.
