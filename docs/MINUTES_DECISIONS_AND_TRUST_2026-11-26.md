# Minutes: deciding, proving and following through — 26 November 2026

This note covers five additions built alongside the briefing and correction work in [MINUTES_NEXT_HORIZON_2026-11-26.md](MINUTES_NEXT_HORIZON_2026-11-26.md). It explains why each was chosen, the rules each one follows, and what is left for later.

## What the research pointed to

- **Board portals combine voting, written resolutions and e-signature.** Their "e-voting" collects votes and written consents outside meetings as well as inside them. Minutes could record decisions but could not *make* one between meetings. ([Diligent](https://www.diligent.com/en-gb/resources/blog/board-portal), [Boardable](https://boardable.com/features/), [Capterra](https://www.capterra.com/board-management-software/features/296-electronic-signature/))
- **Carrying unfinished work into the next meeting is the weakest-supported area.** Minutes tools now extract decisions and actions as standard, but few carry open actions into the next agenda automatically. ([ClickUp](https://clickup.com/blog/ai-minutes-of-meeting-generators/), [Webex](https://www.webex.com/us/en/articles/ai-meeting-notes.html), [G2](https://learn.g2.com/best-ai-meeting-assistants?hs_amp=true))
- **Printed documents are verified with a QR code that points to the issuer's own page.** The code should be *signed*, not just a link, because a guessable URL pattern lets a forger fake the check. ([arXiv 2210.07884](https://arxiv.org/pdf/2210.07884.pdf), [Certifyr](https://certifyr.featurebase.app/help/articles/6167346-verifying-documents-with-certifyr))
- **Private calendar feeds need one long, revocable secret per person.** Serve them as `text/calendar` and rate-limit them, because a leaked link invites scraping. ([OneUptime](https://oneuptime.com/docs/en/on-call/calendar-feeds), [IndieWeb](https://indieweb.org/authenticated_ICS))
- **On unreliable connections, work must be saved on the device the moment it is written.** Field teams on 3G learned this by losing it. ([Smashing Magazine](https://smashingmagazine.com/2026/05/architecture-local-first-web-development/), [Paneo](https://paneo.tech/insights/offline-first-field-operations-pwa-twa-android))
- **Family archives resurface memories by date ("on this day").** Few apps do it for shared family memories. ([Memories: Story Keeper](https://apps.apple.com/app/id6755405329))

## What was built

| Feature | Problem it solves | Main rules |
| --- | --- | --- |
| **Votes** (written resolutions) | Decisions that cannot wait for the next meeting were made by phone or chat and never recorded. | Writers in a space put motions to that space. Who can vote is fixed when the vote opens; people who later leave the space stop counting. Totals are hidden until voting closes. Secret ballots never name anyone. Recorded votes name only people the viewer can already see. A vote closes at its deadline, when everyone has voted, or early by the proposer or an administrator. The result is minuted as a draft record that goes through normal review. |
| **Verified records** | A printed or forwarded copy could not be checked against what was approved. | The seal is a SHA-256 fingerprint of the approved content plus an HMAC signature (key derived from `AUTH_SECRET`). The verification page shows only what the copy already shows. It reports whether the record is current, archived, re-approved, or corrected by a published correction. The QR encoder is built in, unit-tested against the standard's reference values, and independently decoded. |
| **Calendar subscription** | Due dates, next meetings and vote deadlines lived only inside Minutes. | One link per person, holding a 256-bit secret. Only a hash of the secret is stored. The link is shown once and can be replaced or turned off. Every fetch re-applies current permissions. Limited to 60 requests per hour. |
| **Meeting continuity** | Unfinished actions quietly dropped between meetings. Minutes typed on a bad connection could be lost. | Matters arising come from the space's approved records only. Templates fill empty fields only. Drafts are kept in the browser per person, workspace and record, and are cleared on a successful save. |
| **On this day** | Memories had no reason to be revisited. | Albums from within three days of today's date in earlier years. Dates wrap across the year's end. |

## Guardrails

- **The approved record stays the authority.** A vote result becomes a *draft* record. A seal describes an approval; it never replaces the record. A correction is announced on the verification page, but the original copy still verifies for what it says.
- **No new external service and no AI processing of record text.** This follows the briefing note's principle: any future assistant must be opt-in per workspace, retrieve only authorized records, and cite its sources.
- **No new dependency.** Installing a QR library was blocked in this environment, so the encoder is local: 254 lines, tested, and decoded by an independent reader.

## Left for later

- Notify eligible voters when a vote opens, by email or a notification centre (fits the planned review inbox).
- Proxy votes, and quorum based on attendance as well as ballots, for annual general meetings.
- Signing the seal with an asymmetric key (Ed25519) so that copies can be verified offline, plus a public key page.
- A service worker for fully offline drafting and installing as an app. Drafts already survive on the device; queued saves do not yet replay automatically.
- Votes in branches or subspaces that are later deleted: they stay readable to headquarters and close without quorum. The space-deletion flow could close or relocate them explicitly.

## Tests

- Unit tests: `tests/resolutions.test.mjs`, `tests/seal.test.mjs`, `tests/calendar.test.mjs`, `tests/continuity.test.mjs` and `tests/albums.test.mjs`. They include a decoder that reads each generated QR code back.
- Connected: `npm run test:decisions` runs eight checks against the running server and MongoDB, covering votes, seals (including a published correction) and calendar feeds.
