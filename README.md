# Minutes

> **New here?** Read **[the complete guide](docs/MINUTES_GUIDE.md)**. It explains what Minutes does, how to use every part of it, how to run it and how to host it on Render.

A home for meeting minutes, decisions, and shared history. The pilot centers on one workflow: branches create records, headquarters reviews them, and authorized administrators choose the publication audience.

Minutes customers can send and follow requests through **Contact support** at `/support`; their account is linked automatically. Service maintainers use the separate [operator console](docs/OPERATOR_CONSOLE.md) at `/operator`. Support operators see only the case desk; platform operations and owners handle incidents, recovery, feature controls and audited access. Platform roles do not grant access to private workspace content.
See [operator access instructions](docs/OPERATOR_ACCESS.md) for the separate sign-in and first-time setup.

## Start the local pilot

Use Node.js 22.18+; Node.js 24 is recommended.

```powershell
npm ci
npm run dev
```

Open **http://localhost:3000/login?mode=signup** to create an account. Verify it using the development inbox linked on the sign-in screen, then sign in and create a workspace. Real credentials are in ignored `.env.local`; `.env.example` is a safe template. The local email inbox previews verification/reset messages without sending them.

Authentication is managed inside Minutes with **Better Auth and MongoDB**. Auth0 has been removed. Registration, email verification, login, password recovery, database sessions, sign-out, CSRF checks, and database-backed rate limits are implemented. See [authentication setup and production requirements](docs/AUTHENTICATION.md).

The home page offers a clearly labelled demo when signed out, covering the core pilot workflow: an organization with nested branches and branch administrators, a family group with private subspaces, a personal space, records in every approval state with full histories, assigned tasks, goals, scheduled quotes, and photos and a video in Memories. **View as** switches between the sample people (owner, headquarters, branch administrator, secretary, subspace member) so visitors can see the permission rules from each side. Demo changes, including uploaded files, stay in this browser (localStorage and IndexedDB) and are never uploaded; **Reset the demo** restores the sample. Demo dates are relative to today. Demo public records do not have shareable public URLs.

## Pilot behavior

- One identity can own or join multiple organization, family/group and personal workspaces.
- Organizations can nest branches. Membership is scoped to exact branches, without implicit access to descendant branches.
- The hierarchy view supports branch renaming/reparenting, cycle checks and protected concurrent edits. Headquarters can assign/revoke exact branch access through **Members**. See [storage and branch behavior](docs/STORAGE_AND_BRANCHES.md).
- Minutes and events include attendees, agenda, discussion, decisions, action items and the next meeting date.
- Drafts start restricted. Submission, approval and publication are separate steps.
- Approval, publication and visibility are displayed independently. **Save audience** changes only visibility; **Publish record** changes only publication. Review corrections require feedback. See [roles and workflow](docs/ROLES_AND_WORKFLOW.md).
- Role presets: owner, headquarters administrator, branch administrator, secretary and member.
- Each person sees only their own branches or subspaces and the people in them; headquarters sees everything. Menus and buttons show only what a role can use, and a personal space never mentions other people.
- Only headquarters (or group administrators) can delete a branch or subspace, in two steps: choose where its records go, then type its exact name. Records and goals are always kept.
- Every action that changes something asks for confirmation first, including signing out.
- Photos and videos can carry a caption, added when uploading or later by anyone who can attach files to the record. Memories and quotes have a heart: everyone sees how many people like an item, but names only of people they can already see. **Favorites** collects your own liked memories and quotes from every workspace.
- Headquarters has workspace oversight. Branch administrators cannot publish to other branches, the entire workspace, or the public.
- **Review routing.** A branch's own records are reviewed, approved, published, unpublished and archived by its branch administrator (a subspace's by its subspace administrator); headquarters can read them but not decide on them. Headquarters reviews headquarters records and anything a writer sends to headquarters with **Send to headquarters for review**. Headquarters record lists show headquarters records, records sent there and records published to the whole workspace; choosing a branch in the space filter shows that branch's records. Records submitted before routing existed stay with headquarters, and so do the records of a branch or subspace with no administrator of its own, until one is appointed.
- Approved content is locked by the permission policy and by the database write itself. Saved revisions and workflow transitions retain snapshots. Stale writes return HTTP 409, and the interface reloads the latest version.
- Only approved, published, explicitly public records appear at `/public/:id`, with content fields only. Unpublishing removes subsequent access; public responses are not cached.
- Invitation links expire after seven days. Tokens are stored as hashes and can be accepted once by their intended verified email address. Headquarters can see pending invitations under **Members**, revoke them, or reissue a link (which replaces the earlier one). The invitation is emailed, and the link can also be copied and shared directly. See [access and integrity](docs/ACCESS_AND_INTEGRITY.md).
- **Branches** and **Subspaces** each show their people: administrators can change access, add existing members, or invite someone by email straight into one branch or subspace. Branch and subspace administrators can invite into the spaces they run.
- **Memories** (photos and videos shared from readable records) and **your profile** are views inside the app. Files attached to one record appear as one album: opening it gives a carousel (arrows, arrow keys, swipe or thumbnails) through its photos and videos, then the record’s documents, which can be downloaded. Documents only travel with a record that has shared photos or videos, and only to people who can read that record.
- **Your briefing** brings approved decisions and your assigned open actions together across workspaces. Each decision links to its original record and shows how many linked actions are complete or overdue. The server applies current workspace and branch permissions before returning results. This pilot view returns recent results in bounded batches; use a decision search to narrow older records.
- **Correction threads** let an authorized writer propose a new private record from an approved, published source. The copied record must materially change before submission, then follows the usual approval and publication steps. The source and its tasks stay intact; publication requires the same space and audience. Readers can follow a permission-checked history thread, and public corrections link both public pages. A source currently allows one correction proposal; continue or revise that proposal instead of opening a competing branch.
- **Meeting minutes** and **event or historical records** have different forms. An event asks what happened, when and where, who hosted, who was there and its highlights, with photos up front; the programme and follow-ups are optional. Both kinds share the same review, history, audiences and print layout, each in its own words. **Quotes** has its own page; owners schedule them and they appear on the overview.
- **Print / PDF** produces a formal A4 minutes document: letterhead, reference number, numbered sections and resolutions, action-item table, approval line, signature blocks, and a DRAFT watermark until approved. Markdown export is also available.
- **Verified records.** An approved record prints with a seal: a QR code, a verification link and a fingerprint (SHA-256) of the approved content. The link opens `/verify/<code>`, which confirms the record was approved in Minutes, by whom and when, and whether it is still current, archived, re-approved or publicly corrected. The code carries a signature only this server can issue (HMAC with a key derived from `AUTH_SECRET`), so codes cannot be guessed and altered database entries stop verifying. The page never shows the record's text; signed-in readers who can already open the record get a link to it. The QR encoder is built in (no dependency).
- **Votes** decide motions between meetings (written resolutions). A writer puts a motion to a space; the people of that space when it opens can vote for, against or abstain, and change their vote until it closes. Simple, two-thirds or unanimous majorities, an optional quorum (abstentions count toward it), and secret or recorded ballots. Totals stay hidden until voting closes; it closes at the deadline, early when everyone has voted, or by the proposer or an administrator. Recorded votes name only voters the viewer can already see. A decided vote can be minuted as a draft record for the usual review.
- **Vote emails.** When a vote opens, everyone who can vote is emailed (never the proposer, other branches or headquarters), and a proxy is emailed when someone asks them to vote for them. Each person can turn this off in their profile under **Email alerts**. Proposers and administrators can preview the email from the vote; the demo shows the preview and how many people would be emailed, and sends nothing.
- **Your calendar.** From the profile, each person can create a private calendar link (iCalendar) that Google, Apple or Outlook calendars subscribe to: open actions assigned to them, the next meeting of each of their spaces, votes waiting for them and their goal targets. Every fetch re-applies current permissions; only a hash of the link's secret is stored; links can be replaced or turned off. The demo offers a downloadable sample.
- **Navigation.** The sidebar is grouped into collapsible sections (Records, Decisions, Foresight, Keepsakes, Manage); collapsed sections still show waiting counts, the section holding the current page opens itself, and open sections are remembered per browser. The address keeps your workspace, page and open record, so a refresh returns you to the same place; opening Minutes without a link returns to the workspace you used last on that device.
- **Record updates.** Authors and reviewers are told in **Notifications** and by email when a record is submitted to them, approved, sent back, published or commented on, and when an agenda proposal is scheduled or declined. **Review comments** are working notes between writers and reviewers, separate from the record. **Sign-off** lets the chairperson and secretary sign an approved record; signatures appear in print and on its verification page.
- **Agenda, insights and activity.** Members propose items on the **Agenda** page for the next meeting. **Insights** shows, per space, meetings recorded, follow-through on actions, overdue actions, approval time and quiet spaces over six months. The **Activity log** records who did what. Both are for headquarters and for branch or subspace administrators within their spaces.
- **Search** (Ctrl/Cmd+K) finds records by title, decisions, discussion, agenda, attendees, venue and action items across every workspace a person belongs to, limited to records they can read, accent-insensitive.
- **Workspace settings.** Headquarters sets the name, a description and the colour of printed records, and can **export the workspace** as one ZIP (records as text, attached files, JSON data). The owner can **hand over ownership** and turn on **AI drafting from notes** (off by default; only the notes a writer chooses to draft are sent to Claude, and only when they press the button; requires `ANTHROPIC_API_KEY`). The demo drafts with a simple offline reader instead.
- **Profile and display.** People can upload a profile photo (cropped and shrunk in the browser) or choose an icon instead of initials. **Display** choices on each device: menu language (English, French, Yoruba, Igbo, Hausa; menus and titles only), **Data saver** (media load only when opened) and the look-ahead tools on records. **Your briefing** lists decisions from the last 12 months by default, with 3 months, 6 months or all time to choose from.
- **Personal spaces** show only what one person needs: no votes, approvals, members, branches or notification centre; one status per record (Draft, Finalized, Archived); no audience or assignee choices on goals; no Blind Chorus on personal forecasts.
- **Overview** opens with the quote, goals in focus and the welcome and attention cards, then the counters, **Needs you** (every item waiting on you, with counts), **Coming up** (your next three weeks of due actions, meetings, vote deadlines and goal targets), **Follow-through** (share of agreed actions done, overdue actions, decisions and votes in the last 30 days), **Recent moments**, recent records and, per branch or space, when it last met and what waits for review.
- **Meeting continuity.** A new meeting offers **matters arising**: open action items from the space's approved records, carried onto the agenda in one step. Templates (board, AGM, family meeting, project check-in, outreach, celebration, memorial, milestone) fill empty fields only. Unsaved work is kept on the device as you type and offered back if the editor closes or the connection drops; an offline notice explains this.
- **On this day.** Memories brings back albums recorded around today's date in earlier years.
- **Future Witness** lets a writer attach a dated, yes-or-no forecast and confidence estimate to an approved record. The original forecast stays fixed; a later approved record can settle the outcome and show a Brier score. Readers see forecasts only when they can read the source. Due tests appear in the notification centre for writers in the exact source space. The demo includes a sample.
- **Blind Chorus** gives each source-record reader one independent, locked forecast and one estimate of what the group believes. Other answers and the original writer's probability remain hidden until the review date or settlement. The reveal shows the private-belief distribution, expected-consensus gap and group Brier score. Names and account IDs are never returned with the revealed answers; written signals may still identify their author.
- **Time Bridge** connects three future-facing artifacts to an approved record: a **Tripwire** names an observable reason to change course and the response promised now; a **Path Not Taken** preserves an alternative and why it was set aside; a **Future Letter** opens on a chosen date for the people who can then read the source. Its writer and headquarters retain early oversight. Tripwires and paths can later be settled once with a separate, approved evidence record. The demo shows all three.

## Validation

```powershell
npm test
npm run test:auth
npm run test:branches
npm run test:workflow
npm run test:integrity
npm run test:expansion
npm run test:uploads
npm run test:spaces
npm run test:favorites
npm run test:briefing
npm run test:corrections
npm run test:decisions
npm run test:vote-emails
npm run test:future
npm run test:bridge
npm run test:smoke
npm run typecheck
npm run build
```

`test:auth` needs the running local development server and local email mode. It uses two temporary users and one temporary workspace in your configured database, then cleans up its own data. Unit tests cover permissions, validation and authentication configuration. Production builds include type checks; lint is a separate command because legacy pages retain formatting/lint issues.

`test:branches` uses four temporary verified accounts and isolated legacy fixtures to check storage coexistence and exact branch access, then removes its own data. `npm run storage:check` performs a read-only collection inspection without migrating anything.

`test:workflow` checks the fixed presets and independent approval/publication/visibility states against MongoDB and public URLs, including hiding draft history from ordinary readers. Run connected suites serially; authentication throttling stays enabled.

`test:integrity` uses six temporary verified accounts to check implementation choices 7–11: the full read matrix for every preset, approved-content locks, simultaneous writes and revision checks, history snapshots, invitation hashing/expiry/reissue/revocation/atomic acceptance, and public page contents and caching. The shared fixtures wait out authentication rate limits, so this suite takes about a minute longer than its checks alone.

`test:uploads` streams a 60 MB video (set `MINUTES_TEST_VIDEO_MB` to change it) and checks exact downloads, byte-range seeking, the 25 MB and video limits, cleanup after rejected uploads, storage accounting, and that access checks run before any upload data is read. Its duration depends on your connection to MongoDB.

## Attachments

Records accept images, PDFs, plain text and Word files up to 25 MB, and MP4, QuickTime (iPhone) or WebM videos up to `MINUTES_MAX_VIDEO_MB` (default 150 MB). Files stream into MongoDB GridFS. `MINUTES_FILE_STORAGE_MB` (default 256 MB) caps total file storage; keep it well below your cluster's capacity, since an Atlas M0 free cluster holds 512 MB for everything. Each upload is one request, and Node ends requests after five minutes, so the practical video size also depends on upload speed. See [the expansion review](docs/MVP_EXPANSION_REVIEW.md).

## Production email

Use HTTPS and set `AUTH_EMAIL_MODE=smtp`, `SMTP_HOST`, `SMTP_PORT`, and `EMAIL_FROM` in the private environment. Add SMTP credentials if your provider requires them. Where SMTP ports are blocked (Render's free tier), set `AUTH_EMAIL_MODE=api` with `EMAIL_API_PROVIDER` (`resend`, `brevo`, `sendgrid` or `postmark`), `EMAIL_API_KEY` and `EMAIL_FROM`. Local email preview is development-only and is intentionally rejected in production. Test actual delivery and configure backups, monitoring, and trusted proxy handling before a public launch.

## Structure

- `src/lib/auth/`: Better Auth, session compatibility, email delivery and configuration
- `src/components/minutes/`: application, authentication screens and shared legacy shell
- `src/lib/minutes/`: record types, permissions, validation and sample data
- `src/models/Minutes*.ts`: workspace and record schemas
- `src/pages/api/minutes/`: authenticated workspace, branch, record and invitation routes
- `src/pages/api/auth/`: authentication endpoints
- `src/pages/public/`, `src/pages/invite/`: public records and invitation acceptance
- `src/styles/minutes.css`: responsive design and print styling
- `tests/`, `scripts/auth-integration.mjs`: unit and connected acceptance checks

New collections coexist with old account, journal and quote data. Legacy identities are not automatically linked to new accounts; historical ownership migration needs a verified mapping. Old account/home URLs redirect into the workspace flow. Journals and quotes remain legacy features with refreshed navigation and server-derived identity checks.

Compatible dependency updates refresh the old lockfile. The journal editor uses `react-quill-new` and DOMPurify. A PostCSS override selects a patched compatible release. Quill still reports a low-severity advisory for HTML export; no unsanitized HTML export is provided. Recheck advisories before deployment.

See [the six-day pilot plan](docs/PILOT_PLAN.md) for completed work, remaining launch checks and deferred features.

The [horizon implementation notes](docs/MINUTES_HORIZON_IMPLEMENTATION_2026-11-27.md) cover briefing pagination and ranked search, voting notifications, proxy and attendance quorum, Ed25519 seals, offline drafting, deleted-space votes and reviewed history links. For offline drafting, open Minutes once while signed in on the device, then use **Offline drafting** from the app header. Set and back up `MINUTES_SEAL_SEED` before issuing production seals.

[Future Witness notes](docs/MINUTES_FUTURE_WITNESS_2026-11-27.md) explain its review flow, access rules and scoring.

[Time Bridge notes](docs/MINUTES_TIME_BRIDGE_2026-11-28.md) explain Tripwires, Paths Not Taken and Future Letters, including their evidence and access rules.
