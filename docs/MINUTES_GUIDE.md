# Minutes: the complete guide

Minutes is a shared memory for meetings, decisions and the moments around them. It helps an organization, a family or a single person write down what was agreed, check it, share it with the right people, follow it through, and keep it for whoever comes next.

This guide explains what Minutes does and how to use every part of it. Sections 7–9 cover running and hosting it.

**Contents**

1. [Why Minutes exists](#1-why-minutes-exists)
2. [The main ideas](#2-the-main-ideas)
3. [A tour of the app](#3-a-tour-of-the-app)
4. [How to use Minutes, step by step](#4-how-to-use-minutes-step-by-step)
5. [Privacy, security and trust](#5-privacy-security-and-trust)
6. [The demo](#6-the-demo)
7. [Running Minutes on your computer](#7-running-minutes-on-your-computer)
8. [Hosting on Render](#8-hosting-on-render)
9. [How it is built](#9-how-it-is-built)
10. [Glossary](#10-glossary)
11. [Known limits](#11-known-limits)

---

## 1. Why Minutes exists

Decisions get made in meetings and then get lost. Minutes are typed by one person, kept on one laptop or in a chat thread, and nobody is sure later:

- what was actually agreed, and whether that version was checked;
- who was meant to do what, and whether they did;
- which branch decided what, and whether headquarters knew;
- why a choice was made, and what else was considered.

Families and groups lose a different kind of history: the reunion plans, the photos, the decisions about a parent's care, the stories of who was there.

Minutes keeps all of this in one place, with a clear path from **draft → review → approval → publication**. Each record goes only to the people it is meant for. Every record keeps its history, and approved content cannot be quietly changed.

It works for three kinds of workspace:

| Workspace | For | Shape |
| --- | --- | --- |
| **Organization** | Churches, associations, companies, NGOs with branches | Headquarters plus branches (branches can sit inside branches, e.g. Lagos → Ikeja) |
| **Family / group** | Families, clubs, alumni, savings circles | The whole group plus private **subspaces** (e.g. "Family reunion 2027") |
| **Personal** | One person | Private notes, decisions and reflections, with no one else involved |

One account can belong to many workspaces of any kind, and switch between them from the workspace menu at the top of the sidebar.

---

## 2. The main ideas

### Spaces

- In an **organization**, each record belongs to **headquarters** or to one **branch**. People are given access to *exact* branches: access to Lagos does not include its sub-branch Ikeja unless granted.
- In a **group**, each record belongs to the **whole group** or to one **subspace**.
- A **personal** workspace has one space: yours.

Everyone sees only their own branches or subspaces and the people in them. A Lagos member never sees Abuja, its people or its records. Headquarters (and group administrators) see everything.

### Roles

| Role | What they can do |
| --- | --- |
| **Owner** | Everything, including appointing headquarters administrators. Created with the workspace. |
| **Headquarters admin** (group administrator in a group) | Oversee the whole workspace: review, publish and archive headquarters records and anything a branch sends to headquarters, and manage branches and members. Can read a branch's own records but cannot edit, approve, publish, unpublish or archive them. |
| **Branch admin** (subspace admin in a group) | Run their own branch: review, approve, publish, unpublish and archive its records, manage drafts, invite people to the branch. |
| **Secretary** | Write and edit their own drafts in their branches, then submit them for review. |
| **Member** | Read records published to them, tick off tasks assigned to them, vote, and like memories and quotes. |

Inside a branch or subspace, a person's access can be **Can view**, **Can write** or **Admin**. Roles are fixed presets; there are no custom roles.

Roles belong to a workspace, not to a person. The same account can be a secretary at one organization, a member of a family group and the owner of a personal space; the workspace menu switches between them, and each workspace sees only its own role. An invitation is tied to the email address it was sent to.

### Records

There are two kinds of record, with different forms:

- **Meeting minutes**: title, date, venue, chairperson, secretary, attendees, agenda, discussion, decisions, action items and the next meeting date.
- **Event or historical record**: what happened, when, where, who hosted, who was there, highlights, and photos up front. The programme and follow-ups are optional.

### The life of a record

A record has three separate settings:

| Setting | Values | Meaning |
| --- | --- | --- |
| **Approval** | Draft → In review → Approved (or Changes requested) | Has it been checked? |
| **Publication** | Unpublished → Published → Archived | Has it been released? |
| **Audience** | Only me · Branch / Subspace · Whole workspace · Public | Who it is for |

The usual path:

1. A secretary **saves a draft**. It is restricted from the start.
2. They **submit it for review**.
3. A reviewer **approves** it or **requests changes**, which always requires written feedback. A branch's own records are reviewed by its branch admin; headquarters reviews headquarters records and anything a branch chose to **send to headquarters** (see 4.6). Whoever reviews a record also publishes, unpublishes and archives it.
4. Someone allowed to publish chooses the **audience** and **publishes** it.
5. Later it can be **unpublished** or **archived**. Nothing is deleted.

Approving does not publish, and choosing "Public" does not make an unpublished record public. Once a record is in review or approved, its **content is locked**. A mistake in an approved record is fixed with a **correction** (see 4.7), never by editing the original.

In a **personal space** there is no reviewer. You **finalize** a record, which locks it, and you can still publish it publicly if you choose.

---

## 3. A tour of the app

The sidebar is grouped into sections that open and close. Collapsed sections still show counts (for example, records waiting for review), and the section for the page you are on opens by itself.

| Section | Page | What it is for |
| --- | --- | --- |
| *(top)* | **Overview** | Your dashboard (see below). |
| | **Your briefing** | Approved decisions and your open actions from *all* your workspaces, with search. |
| | **Notifications** | Votes waiting for your ballot, forecasts due for review, and updates on your records: submitted, approved, sent back, published, commented on. |
| **Records** | **All records** | Every record you may read, with search and filters. |
| | **My drafts** | Your unfinished records. |
| | **Approvals** | The review queue (reviewers only). |
| | **Archive** | Preserved records that are no longer published. |
| **Decisions** | **Votes** | Motions decided between meetings. |
| | **Agenda** | Items members propose for the next meeting. |
| | **Action items** | Tasks agreed in records, with owners and due dates. |
| | **Goals** | Long-term goals with milestones. |
| **Foresight** | **Future Witness** | Forecasts locked before the outcome is known. |
| | **Time Bridge** | Tripwires, paths not taken and letters to future readers. |
| **Keepsakes** | **Memories** | Photos, videos and documents from records, as albums. |
| | **Quotes** | Words scheduled to appear on the overview. |
| | **Favorites** | The memories and quotes you have liked. |
| **Manage** | **Branches** / **Subspaces** | The structure of the workspace and who belongs where. |
| | **Members** | People, roles and invitations. |
| | **Insights** | How often each space meets and how much of what it agrees gets done (administrators). |
| | **Activity log** | Who did what, and when (administrators). |
| *(bottom)* | **Workspace settings** | Name, description, print colour, export, ownership, AI drafting and the role presets. |
| | **Your profile** (avatar) | Your picture, workspaces, assignments, email alerts, display choices and calendar link. |

The bell in the top bar lights up when something needs you. **Search** (or Ctrl+K / Cmd+K) finds records across every workspace you belong to. The pencil icon opens **offline drafting**.

**The Overview**, from top to bottom:

1. **Quote of the moment**, if one is scheduled.
2. **Goals in focus**: progress of active goals.
3. **Welcome card** (create meeting minutes or record an event) and **Needs your attention** (the single most urgent item).
4. **Counters**: total records, published (or finalized), awaiting review (or drafts), open action items.
5. **Needs you**: everything waiting on you, with counts, such as votes to cast, reviews, overdue actions, changes requested, records ready to publish and drafts to finish.
6. **Coming up**: your next three weeks of due actions, meetings, vote deadlines and goal targets.
7. **Follow-through**: what share of the actions agreed in approved records are done, how many are overdue, and how many decisions and votes there were in the last 30 days.
8. **Recent moments**: the latest photos and videos.
9. **Recent records**, and each branch or space with when it last met and what waits for review.

Your place is kept in the address bar, so a refresh brings you back to the same workspace, page and open record.

---

## 4. How to use Minutes, step by step

### 4.1 Get started

1. Open Minutes. Signed out, you see a **demo** you can explore freely (see [section 6](#6-the-demo)).
2. Choose **Create your free account**, enter your name, email and a password (12+ characters).
3. Open the verification email and follow the link, then sign in.
4. Create a workspace: **Organization**, **Family / group** or **Personal**. You become its owner.

### 4.2 Set up an organization

1. Go to **Manage → Branches** and add branches. A branch can sit inside another (choose its parent).
2. Go to **Members → Invite**. Enter the person's email, choose a role (member, secretary, branch admin, or headquarters admin) and the branches they belong to.
3. Minutes emails the person a **secure invitation link**, and you can also **Copy invitation link** to send it yourself (by WhatsApp, for example). The link works once, only for that email address, and expires after seven days. You can revoke or reissue it from **Members**.
4. When they accept, they see only their branches. To change someone's access later, open **Members** or the branch page.

Branch admins can invite people into the branches they run.

### 4.3 Set up a family or group

1. Go to **Manage → Subspaces** and create subspaces for smaller circles, such as "Savings circle" or "Grandma's 80th".
2. Invite people from **Members**, or straight into a subspace from the subspace page, with **Can view**, **Can write** or **Admin** access.
3. Records for the whole group stay visible to everyone in it. Subspace records stay inside the subspace.

### 4.4 Write meeting minutes

1. Click **New record** (or **Create meeting minutes** on the overview) and keep **Meeting minutes** selected.
2. Optionally **Start from** a template (board, AGM, family meeting, project check-in). Templates fill empty fields only, never your writing.
   - If the owner has turned on AI drafting, **Draft from rough notes** takes notes you paste and suggests the title, attendees, agenda, discussion, decisions and action items. It fills empty fields only, and you check everything before saving.
3. **Start the agenda** appears when this space has unfinished action items from earlier approved records or items members proposed on the **Agenda** page. Tick the ones to carry over and add them.
4. Fill in the details, decisions and **action items**. Give each action people to do it and a due date.
5. Attach photos, videos, PDFs, text or Word files. Photos and videos can carry a caption and appear in **Memories**.
6. **Save draft**. Your work is also kept on the device as you type: if the editor closes or the connection drops, Minutes offers **Restore** next time. An "offline" notice appears when you lose connection.

### 4.5 Record an event or a piece of history

Choose **Record an event** (or switch the form to **Event or historical record**). The form asks what happened, when and where, who hosted and who was there, then highlights and outcomes, with photos and documents up front. Templates include community outreach, celebration, memorial and milestone. Events go through the same review and publishing as minutes.

### 4.6 Review, approve and publish

- **Author:** open your draft and click **Submit for review**. In a branch, the branch admin reviews it. Tick **Send to headquarters for review** when headquarters asked for the record (for example, a meeting headquarters called); headquarters records always go to headquarters. A branch with no branch admin yet has its records reviewed by headquarters until one is appointed.
- **Reviewer:** open the record from **Approvals**, read it, then **Approve** it or **Request changes** with a note. The author is told in **Notifications** and by email, and sees the note in **My drafts**.
- **Review comments:** while a record is in review, writers and reviewers can leave comments on it and reply. Comments are working notes, not part of the record, and can be resolved.
- **Publisher:** choose the audience with **Save audience**, then **Publish record**. Headquarters publishes its own records and those sent to it, to a branch, the whole workspace or the public. Branch admins publish, unpublish and archive their branch's records within the branch. Headquarters can read a branch's records but does not publish, unpublish or archive them; to reach the whole workspace, a branch sends the record to headquarters.
- **Sign-off:** once approved, the chairperson and secretary can each sign the record. A branch's own minutes are signed by the branch's writers; headquarters signs only its own records and those sent to it. Signatures show on the printed copy and on its verification page.
- **Headquarters list:** headquarters' record lists show headquarters records, records sent to headquarters and records published to the whole workspace. To see everything a branch keeps, choose that branch in the list's space filter.
- A **public** record gets a page at `/public/<id>` that anyone with the link can read. It shows content only, never internal history, and disappears the moment the record is unpublished.

Every change is kept in the record's **history**, which reviewers and writers can see. If two people edit at once, the second is told the record changed and gets the latest version. Nothing is silently overwritten.

### 4.7 Correct an approved record

Approved records are locked. To fix one, open it and **propose a correction**. Minutes makes a private copy, which must actually change something before it can be submitted. The copy then goes through review and publication like any record, to the same audience. The original stays as it was, and both are linked in a visible history thread. The briefing and verification pages show that a correction exists.

### 4.8 Follow through: action items and goals

- **Action items** lists the tasks from records. A person assigned to a task ticks it off themselves. This doesn't edit the approved record; it records their progress. Overdue tasks stand out, and your own appear in **Needs you** and **Coming up**.
- **Goals** have milestones, people responsible, a target date, a status (active, paused, completed) and an audience. Milestones are ticked off as they are done, and active goals appear at the top of the overview.

### 4.9 Decide between meetings: votes

1. Go to **Votes → Put a motion to a vote**. Write a title and the motion ("That…").
2. Choose **who votes** (the whole organization, a branch or a subspace). Everyone in that space when the vote opens can vote.
3. Choose how it is decided:
   - **Majority:** simple, two-thirds or unanimous.
   - **Quorum:** a minimum share of people taking part, based on ballots, on attendance check-ins, or both.
   - **Ballot:** **recorded** (names shown after closing) or **secret** (totals only).
4. Set when voting closes and **Open the vote**.

Voters choose **For**, **Against** or **Abstain**, and can change their vote until it closes. They can also **Check in as attending** for an attendance quorum, or **Appoint a proxy**: another eligible member who votes for them. Totals stay hidden until voting closes, so early votes cannot sway later ones.

A vote closes at its deadline, as soon as everyone has voted, or early by the proposer or an administrator. The proposer or an administrator can also withdraw it. Once decided, **Minute this result** creates a draft record of the outcome for the usual review. If a branch or subspace is deleted while a vote is open, the vote closes without quorum and is kept for headquarters.

### 4.10 Notifications and email alerts

- **Notifications** (and the bell) list votes waiting for your ballot, votes where someone asked you to be their proxy, forecasts due for review, and updates on records: a record submitted to you, your record approved, sent back with a note, published or commented on, and agenda proposals scheduled or declined.
- **Email alerts:** when a vote opens, everyone who can vote is emailed, except the proposer. A proxy is emailed when someone appoints them. Record updates are emailed too. **Reminders** about actions due soon and a **weekly digest** go out on a schedule. Each can be turned off in **Your profile → Email alerts**. The proposer or an administrator can **Preview the email** from a vote.

### 4.11 Put Minutes in your calendar

In **Your profile → Your calendar**, choose **Create my calendar link**. Add the link to Google Calendar (Other calendars → From URL), Apple Calendar (New Calendar Subscription) or Outlook (Subscribe from web). It shows your due actions, the next meeting of each of your spaces, votes waiting for you and your goal targets, and it updates on its own: each time your calendar app checks the link, Minutes builds the calendar afresh, including things scheduled after you subscribed. Calendar apps decide how often to check (Google Calendar can take up to a day; Apple and Outlook are usually quicker). A one-off **.ics download** is a snapshot and does not update. The link is shown once. If it leaks, create a new one (the old one stops working) or turn it off.

### 4.12 Print, export and verify

- **Print / PDF** on a record produces a formal A4 document: letterhead, reference number, numbered sections, a resolutions list, an action-item table, the approval line and signature blocks. Drafts carry a DRAFT watermark. Headquarters chooses the colour (purple, navy, green, maroon, teal or charcoal) in **Workspace settings**.
- **Export** downloads the record as Markdown. **Export the workspace** (owner and headquarters, in **Workspace settings**) downloads one ZIP with every record as readable text, the attached files, and the same data as JSON.
- **Verified copies:** an approved record prints with a **seal**: a QR code, a verification address and a fingerprint of the approved text.
  - Anyone holding a paper copy can scan the code. The `/verify/…` page confirms the record was approved in Minutes, by whom and when, and whether it is still current, archived, re-approved or corrected. It never shows the record's text.
  - The **`/seal-key`** page lets someone check a seal without a network connection, using the published public key.

### 4.13 Memories, quotes and favorites

- **Memories** gathers the photos and videos shared from records you can read, as **albums**: all files from one record appear together. Open an album to move through photos and videos (arrows, keyboard or swipe), then the record's documents, which you can download.
- Filter by photos or videos, sort by newest or most loved, and see **On this day** for albums from around today's date in past years.
- Writers can add or edit captions. Everyone can **like** a memory or quote, and you see how many people liked it, named only if they are people you can already see.
- **Quotes** are scheduled by owners to appear on the overview for a chosen period.
- **Favorites** collects everything you have liked, from every workspace.

### 4.14 Your briefing

**Your briefing** brings together approved decisions and your open actions from all your workspaces. Each decision links to its record and shows how its actions are going. Search ranks titles and decision text.

Decisions do not expire: an old decision stands until a correction replaces it. The list shows the **last 12 months** by default, and you can choose 3 months, 6 months or **All time** (remembered on this device). Your open actions are never hidden by age; they stay until they are done.

### 4.15 Foresight: Future Witness and Time Bridge

These tools keep the *reasoning* behind decisions, not just the decisions.

- **Future Witness**: attach a yes-or-no forecast to an approved record. It contains the question, what counts as yes, your chance (1–99%), your reasoning, an alternative, and a review date. It is locked once saved.
  - When the date comes, someone who can write in that space records the outcome, using a later approved record as evidence.
  - Minutes shows a **Brier score**, a simple measure of how well forecasts matched reality (lower is better).
- **Blind Chorus**: each reader of the record can lock one independent estimate, plus a guess of what the group thinks. Nobody sees others' answers until the review date. The reveal shows the spread and the **expectation gap**, the difference between what people privately believe and what they think everyone else believes. Names are never shown.
- **Time Bridge** keeps three things beside an approved record:
  - **Tripwire**: a signal that would mean "change course", and the promised response.
  - **Path not taken**: an option that was set aside, and why.
  - **Future letter**: a message that opens on a chosen date for whoever can read the record then.

  Tripwires and paths can later be settled with evidence. Nothing is edited after the fact.
- **History links** on a record connect it to later records, action items, goals and media ("implements", "shows evidence for", "continues", "related to"), even across workspaces. Each link is checked against what the reader may see.

### 4.16 Working offline

Open Minutes once while signed in on a device. Later, without a connection, use the pencil icon (**Offline drafting**) to write text drafts. They are saved on the device and sent when the connection returns. File uploads need a connection. The server rechecks your permissions when queued work arrives.

### 4.17 A personal space

A personal space shows only what one person needs. There are no votes, approvals, members, branches or notification page. Records are **Draft**, **Finalized** or **Archived**, goals have no audience or assignee choices, and forecasts have no Blind Chorus. Records stay private unless you publish one publicly.

### 4.18 Deleting a branch or subspace

Only headquarters (or group administrators) can delete one, in two steps: choose where its records go, then type its exact name to confirm. Records, goals and votes are always kept.

### 4.19 Search everything

Press **Ctrl+K** (Cmd+K on a Mac), or the search button in the top bar, and type. Minutes searches titles, decisions, discussion, agenda, attendees, venues and action items in every workspace you belong to, showing only records you can read, including your own drafts. Every word must match; accents don't matter, so "oyo" finds "Ọ̀yọ́". Use the arrow keys and Enter to open a result.

### 4.20 Your picture and display choices

- **Profile picture:** in **Your profile**, upload a photo (it is cropped square and made small before upload) or choose an icon and colour. People in your workspaces see it beside your name. **Use my initials** goes back to the default.
- **Display** (saved on this device): the **language for menus** (English, French, Yoruba, Igbo or Hausa; records stay as written), **Data saver** (photos and videos wait until you open them), and whether records show the **look-ahead tools** (Future Witness and Time Bridge, folded at the bottom of each record).

### 4.21 Insights and the activity log

- **Insights** (headquarters for everything; branch and subspace admins for their own spaces): for the last six months, how many meetings each space recorded, what share of the actions due were done on time, how many are overdue, how long approval takes, and which spaces have gone quiet. The month-by-month chart can be switched to a table.
- **Activity log:** who submitted, approved, published, invited, changed roles, exported and more, newest first, filterable by kind. Administrators see the entries for the spaces they run.

### 4.22 Workspace settings

Headquarters can change the workspace's **name**, **description** (shown at the top of the overview) and **print colour**, and **export the workspace**. The owner can also:

- **Hand over ownership** to another member, typing the workspace name to confirm. The previous owner stays on as a headquarters administrator.
- Turn on **Draft from notes with AI**. It is off until the owner turns it on, and asks for confirmation first. When a writer presses the button, only the notes they pasted are sent to Claude, an AI model by Anthropic; nothing else in the workspace is sent. The server needs `ANTHROPIC_API_KEY` set.

---

## 5. Privacy, security and trust

- **People only see what they are allowed to.** The server checks every request, and the same rules run in the demo. Hidden branches, people and records are not sent to the browser at all.
- **Approved means fixed.** Approved content is locked in the app *and* in the database write. Changes go through corrections. Every save and state change is kept in history.
- **No silent overwrites.** Concurrent edits are detected, and the later one is refused with the latest version shown.
- **Invitations:** single-use, tied to one verified email, expire after seven days, and are stored only as a hash.
- **Accounts:** email verification required, passwords hashed (scrypt), database sessions (seven days), sign-out revokes the session, and sign-in attempts are rate-limited. Every change asks for confirmation; small, reversible actions such as likes and ticks do not.
- **Public pages** show approved, published, explicitly public content only, are never cached, and disappear on unpublish.
- **Seals** are signed by the server, so they cannot be forged or guessed, and an altered database entry stops verifying.
- **Calendar links** are long secrets stored only as a hash. Each fetch re-applies your current permissions.
- **Emails** go only to people who can act on them, and every vote email says how to turn them off.
- **AI drafting** is off unless the owner turns it on. Only the notes a writer chooses to draft are sent, only when they press the button, and the activity log records that drafting happened without recording the notes.
- **Profile pictures** are shrunk in the browser before upload and are shown only to people who share a workspace with you.
- **The demo** keeps everything in your browser and uploads nothing.

---

## 6. The demo

Signed out, Minutes shows a full sample:

- **Meridian Collective**, an organization with headquarters and Lagos (with Ikeja), Abuja and Uyo branches;
- **The Morgan Family**, a group with subspaces;
- a **personal space**.

It includes records in every state, actions, goals, votes, quotes, photos and a video, forecasts and Time Bridge items.

Use **View as** in the purple bar to see the app as different people: owner, headquarters, a branch admin, a secretary or a member. This is the quickest way to understand who sees what. Everything you do stays in your browser. **Reset the demo** (in your profile or settings) restores the sample, and nothing is ever sent or emailed.

The sample's dates move forward each day, so its quotes, meetings and votes stay current however long ago you first opened it. In the demo, **Draft from rough notes** is a simple offline reading of the notes; no AI is involved.

---

## 7. Running Minutes on your computer

**You need:** Node.js 22.18 or newer (24 recommended), and a MongoDB database. A free MongoDB Atlas cluster works.

```powershell
npm ci
copy .env.example .env.local   # then fill it in, or run: node scripts/configure-auth-env.cjs
npm run dev
```

Open `http://localhost:3000/login?mode=signup`, create an account, and open the **development inbox** linked on the sign-in page to verify it. In local mode no real email is sent.

### Settings (`.env.local`)

| Variable | Purpose |
| --- | --- |
| `APP_BASE_URL` | The exact address of the app (e.g. `http://localhost:3000`; HTTPS in production) |
| `AUTH_SECRET` | 32+ random characters; signs sessions and seals |
| `MINUTES_SEAL_SEED` | 64 hex characters for the seal signing key. Set and back up before issuing real seals. |
| `MONGODB_URI`, `DATABASE_NAME` | The database connection |
| `MONGODB_TRANSACTIONS` | `true` for Atlas (a replica set), `false` for a standalone MongoDB |
| `MONGODB_DNS_SERVERS` | Optional DNS servers if your network refuses Atlas lookups |
| `AUTH_EMAIL_MODE` | `local` (development inbox), `smtp` (real email) or `api` (a provider's HTTPS API, for hosts that block SMTP) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM` | Real email delivery over SMTP |
| `EMAIL_API_PROVIDER`, `EMAIL_API_KEY` | For `api` mode: `resend`, `brevo`, `sendgrid` or `postmark`, and its key |
| `TRUSTED_PROXY_HOPS` | `1` behind Render's proxy, so sign-in limits apply per visitor |
| `CRON_SECRET` | Shared secret for the scheduled reminders and weekly digest |
| `ANTHROPIC_API_KEY` | Optional: enables AI drafting from notes (owners still turn it on per workspace) |
| `MINUTES_MAX_VIDEO_MB` | Largest video upload (default 150) |
| `MINUTES_FILE_STORAGE_MB` | Total file storage cap (default 256) |

Never commit `.env.local` or `.local-mail/`; both are ignored by Git.

### Checks

```powershell
npm test               # unit tests
npm run typecheck
npm run build
npm run test:smoke     # and the connected suites below, against a running dev server in local email mode
```

Connected suites (run one at a time): `test:auth`, `test:workflow`, `test:branches`, `test:integrity`, `test:expansion`, `test:uploads`, `test:spaces`, `test:favorites`, `test:briefing`, `test:corrections`, `test:decisions`, `test:vote-emails`, `test:future`, `test:bridge`. Each creates its own temporary accounts and data and removes them afterwards.

---

## 8. Hosting on Render

The plan is Render's **free** web service with a **free MongoDB Atlas** cluster. Read the limits first: two of them affect Minutes directly.

### What the free tier means for Minutes

| Limit | Effect on Minutes | What to do |
| --- | --- | --- |
| **Free services cannot send email over SMTP** (ports 25, 465 and 587 are blocked since September 2025) | Sign-up verification, password reset and alert emails would fail over SMTP | Set `AUTH_EMAIL_MODE=api` with `EMAIL_API_PROVIDER` and `EMAIL_API_KEY` (Resend, Brevo, SendGrid or Postmark). A paid Render instance also allows SMTP on 465/587. |
| **Behind Render's proxy, every visitor appears to come from the proxy** | The sign-in limit (8 attempts per minute per address) would be shared by **all** users | Set `TRUSTED_PROXY_HOPS=1` so Minutes reads the visitor address Render forwards. |
| **Sleeps after 15 minutes without visitors**; the next visit waits about a minute | The first visitor waits; calendar apps may time out on a sleeping service | Acceptable for a pilot. An uptime ping every ~10 minutes keeps it awake, and one service uses about 744 of the 750 free hours a month. |
| **750 free hours per month per Render workspace** | Enough for one always-on service | Don't run a second free service in the same Render workspace if the first is kept awake. |
| **Atlas free cluster storage is small** (about 512 MB for everything) | Video uploads fill it quickly | Lower `MINUTES_MAX_VIDEO_MB` (e.g. 50) and `MINUTES_FILE_STORAGE_MB` (e.g. 200). |

### Setting it up

1. **MongoDB Atlas:** create a free cluster and a database user. Under Network Access, allow connections from anywhere (`0.0.0.0/0`), because free Render services have no fixed address. Copy the connection string.
2. **Render:** New → Web Service → connect the GitHub repository and branch.
   - **Runtime:** Node. Set the environment variable `NODE_VERSION=22` (or 24).
   - **Build command:** `npm ci && npm run build`
   - **Start command:** `npm start` (Next.js listens on Render's `PORT` automatically)
3. **Environment variables** (Render → Environment):
   - `APP_BASE_URL=https://<your-service>.onrender.com`
   - `AUTH_SECRET` and `MINUTES_SEAL_SEED` (new random values; keep a backup of the seal seed)
   - `MONGODB_URI`, `DATABASE_NAME`, `MONGODB_TRANSACTIONS=true`
   - The email settings for your provider
   - Lower upload limits (see above)
4. Deploy, open the address, create the first account and workspace, and run through the demo-style checks with real people in each role.
5. Before inviting a pilot group:
   - turn on Atlas backups (or schedule exports) and practise a restore;
   - add uptime monitoring;
   - confirm emails arrive and aren't marked as spam (set up your sending domain's SPF/DKIM with the provider).

HTTPS comes with Render. It is required for secure cookies, offline drafting and calendar subscriptions.

### Why Render and not Netlify or Vercel

Minutes is a **long-running Node server**. It streams large uploads (videos up to 150 MB) into the database, serves video with seeking, uses database transactions and sends email.

Netlify and Vercel run code as short-lived functions with small request limits:

- **Netlify:** about 6 MB per request, roughly 4.5 MB for a file.
- **Vercel:** 4.5 MB per request (20 MB in an opt-in beta).

Photo and video uploads would fail on either. Moving there would mean rebuilding uploads to go straight to object storage. That is possible, but it is a project of its own.

| Host | Fits Minutes as built? | Notes (check current terms before choosing) |
| --- | --- | --- |
| **Render (free)** | Yes, with the email API and proxy settings above | Sleeps after 15 min idle; SMTP blocked; 750 h/month |
| **Render (Starter, paid)** | Yes | No sleeping; SMTP on 465/587 allowed |
| **Railway** | Yes | Usage-based with a small monthly credit; always on while credit lasts |
| **Koyeb (free)** | Probably | One small free service (very low CPU); slow builds and pages likely |
| **Google Cloud Run** | Mostly | 32 MiB request limit over HTTP/1, so large videos fail; scales to zero; needs a billing account |
| **Fly.io** | Yes | No free tier for new accounts |
| **Netlify / Vercel** | No, not without rework | Small upload limits per request (see above) |

---

## 9. How it is built

- **Next.js 15** (Pages Router), **React 18**, **TypeScript**, **MongoDB** with Mongoose, **Better Auth** for accounts, **GridFS** for files.
- No paid services and few dependencies. The QR code encoder and calendar (iCalendar) builder are written in the project.
- The same permission rules (`src/lib/minutes/`) run on the server and in the demo.

| Folder | Contents |
| --- | --- |
| `src/components/minutes/` | The app: shell, views, editor, dialogs |
| `src/lib/minutes/` | Rules and logic: permissions, workflow, votes, seals, calendar, albums, demo data |
| `src/lib/auth/` | Accounts, sessions, email |
| `src/models/` | Database collections (`minutes_*`) |
| `src/pages/api/minutes/` | Signed-in API routes |
| `src/pages/public/`, `verify/`, `invite/`, `offline.tsx`, `seal-key.tsx` | Public, verification, invitation and offline pages |
| `src/styles/minutes.css` | Design, responsive layout and print styles |
| `tests/`, `scripts/*-integration.mjs` | Unit tests and connected checks |
| `docs/` | Design notes for each feature |

Older parts of the project (journals and legacy quotes from an earlier version) remain in the codebase but are separate from Minutes.

---

## 10. Glossary

| Term | Meaning |
| --- | --- |
| **Workspace** | An organization, a family/group, or a personal space. |
| **Headquarters** | The top level of an organization, and the people with oversight of it. |
| **Branch / subspace** | A smaller space inside an organization / group, with its own people. |
| **Record** | Meeting minutes or an event record. |
| **Audience** | Who a record is for: only me, a branch or subspace, the workspace, or the public. |
| **Correction** | A new record that fixes an approved one, linked to it; the original never changes. |
| **Matters arising** | Unfinished actions from earlier meetings, carried onto a new agenda. |
| **Motion / vote** | A proposal decided by the people of a space between meetings. |
| **Quorum** | The minimum participation for a vote to count. |
| **Proxy** | A member who votes on behalf of another eligible member. |
| **Seal** | The QR code and fingerprint that prove a printed record is genuine. |
| **Future Witness** | A forecast recorded before the outcome is known. |
| **Blind Chorus** | Independent, hidden estimates from readers, revealed together. |
| **Time Bridge** | Tripwires, paths not taken and future letters attached to a decision. |

---

## 11. Known limits

- **Menu translations** (French, Yoruba, Igbo, Hausa) cover menus and page titles only, and the Yoruba, Igbo and Hausa wording still needs review by native speakers.
- **Search** reads up to the 400 most recent matching records per search; very large workspaces will want a dedicated search index.
- **Large archives:** the Future Witness and Time Bridge pages load everything at once and will need paging as they grow. Record history lives inside each record and should move to its own collection for very heavily edited records.
- **Files** live in MongoDB. For large videos or many files, move to object storage with resumable uploads.
- **Not included yet:** custom roles, sharing a record with one specific person, restoring archived records, real-time co-editing, audio transcription, push notifications, and billing for paid plans.

For the reasoning behind individual features, see the design notes in [`docs/`](.).
