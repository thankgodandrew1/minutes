# Minutes operator console

For sign-in and first-time setup, see [OPERATOR_ACCESS.md](OPERATOR_ACCESS.md).

The operator console at `/operator` is for the people running the Minutes service. It has its **own sign-in**, password, authenticator and session. A regular Minutes sign-in does not open the console, and an operator sign-in does not open a workspace. A platform grant never adds the operator to a workspace and gives no record, attachment, secret ballot, or scheduled-letter access. Workspace owners do not receive platform access automatically.

## What is available

| Console area     | Available behavior                                                                                                                                                                                                                                        |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Command centre   | Database response time; account, workspace, record and file counts; file storage; open cases and incidents; recent platform actions; release identifier when supplied by the host; email and AI provider configuration state.                             |
| Workspaces       | Search and paginate workspace name, ID, type, member count, record count, file count and bytes, last record update and creation date. No members, record text or files are returned.                                                                      |
| Accounts         | Search and paginate verified account metadata. Operations and owners can revoke an account's Minutes product sessions with a recorded reason. Operator sessions are controlled separately through operator sign-out, role changes and access removal.     |
| Support cases    | Paginated, searchable queue with status, priority and assignee filters. Open one case at a time to see the customer, workspace, conversation and private notes. Look up a customer by email, assign an operator, reply, or create a case in a side panel. |
| Incidents        | Paginated, searchable queue with status and severity filters. Open the timeline in a side panel, create an incident or update severity and status there.                                                                                                  |
| Recovery         | Record an operator attestation for a backup and isolated test restore, with dates, environment, outcome and evidence reference. The console does not perform or schedule a restore.                                                                       |
| Feature controls | Pause or resume **new** workspace creation, **new** uploads or AI draft requests. A reason is required and each change is audited. Existing workspace access, downloads and records continue. All switches default to enabled.                            |
| Platform audit   | Paginated log of operator actions and attempted mutations. Ordinary workspace activity has its own separate log.                                                                                                                                          |
| Operators        | Platform owners can grant a verified account an owner, operations, support or auditor role, change another operator's role or disable access. All operator sessions are revoked on role change.                                                           |
| Configuration    | Read-only release and integration status without exposing credentials. Billing and backup automation are shown as unconfigured until real providers are connected.                                                                                        |

### Operator roles

| Role           | View metadata | Support cases | Incidents and feature controls | Session revocation and recovery checks | Manage operators |
| -------------- | ------------- | ------------- | ------------------------------ | -------------------------------------- | ---------------- |
| Platform owner | Yes           | Yes           | Yes                            | Yes                                    | Yes              |
| Operations     | Yes           | Yes           | Yes                            | Yes                                    | No               |
| Support        | Cases only    | Yes           | No                             | No                                     | No               |
| Auditor        | Yes           | No            | No                             | No                                     | No               |

Operator APIs verify a platform-only session and action permission; they do not accept a Minutes product session. Operators set a separate password of at least 14 characters and enroll an authenticator with a one-time setup code. Passwords use salted scrypt hashes. The operator session expires after 20 minutes. Setup codes expire after 24 hours, are stored as hashes, and are displayed only once to the granting owner. TOTP secrets are encrypted with a key derived from `AUTH_SECRET`; rotating that secret requires re-enrollment. Authenticator codes can be used once, repeated failures lock verification for 15 minutes, and operator sign-in attempts are limited by client address. A platform owner cannot disable or demote their own grant, and the final active owner cannot be removed through the console.

## Customer requests and support workflow

Signed-in customers use **Contact support** in Minutes or visit `/support`. Their request automatically carries their account identity. They can optionally choose a workspace they belong to, read their own cases and reply. They cannot read another account's cases. Internal operator notes and legacy case notes stay hidden; only messages explicitly marked for the customer appear on the customer page. The customer page asks people to avoid passwords, authenticator codes and private record contents. A customer can open up to 10 cases in 24 hours and send up to 30 replies across a case in 24 hours.

The small **Help** launcher in Minutes opens only when a customer clicks it. It supports a quick new request, links to recent requests and shows a count of cases with unread staff replies; `/support` remains the full history and conversation view. This is an asynchronous case channel, not a live-chat promise. The launcher does not cover the workspace or show unsolicited prompts. Requests from people who cannot sign in still need a separate verified intake channel.

The **support** operator role opens directly into the case desk. It cannot view platform accounts, workspace inventory, incidents, audit, recovery, configuration, flags or operator management. Support agents find the reporter by name and email on the case; an email lookup resolves an existing customer account and its workspace choices when opening or linking a case. No one needs to copy an account ID or workspace ID from the customer. Cases created before this workflow may be linked by an operator; earlier notes remain internal. Agents can assign a case to an active support, operations or owner operator. Only a case explicitly linked to a customer can receive a visible reply.

To handle a case, an agent assigns it, replies to the customer or records an internal note, and marks it **Waiting on customer** when a customer-facing question has been sent. A customer reply puts it back in **Open**. To resolve it, the agent uses **Resolve case**, writes a resolution summary, then selects **Send resolution and close**. A linked customer must see that summary. A customer who disagrees can reply and reopen the case; the previous resolution remains in the conversation. Open customer and operator conversations check for changes about every five seconds while visible, without discarding typed drafts. Lists and the Help badge refresh in the background, and hidden tabs pause checks. These are short polls rather than WebSocket delivery; changes may take a few seconds to appear. Concurrent staff edits require a fresh case version before saving. Incidents use the same explicit resolution-note requirement in their internal timeline. Neither status change sends an email automatically; customers see unread replies in Minutes.

The operator console remains the internal service workspace. Customer requests belong in Minutes itself; platform incidents remain with operations and owners. A support role does not inherit permission to view the customer's records, attachments or ballots.

## First owner setup

1. Deploy or run Minutes with `MONGODB_URI`, `DATABASE_NAME`, `AUTH_SECRET` (at least 32 characters), HTTPS in production, and working account email delivery.
2. Create a normal Minutes account and verify its email.
3. From a trusted terminal with database access, first run `npm run operator:bootstrap -- --email=you@example.com --check` to verify the target database, account and existing grant count without making changes. When the live `/operator` route is available, run `npm run operator:bootstrap -- --email=you@example.com`. It refuses to bootstrap if any operator grant already exists. It prints a one-time setup code; deliver it only to the named operator and do not place it in tickets, chat logs or screenshots.
4. Open `/operator` and choose **First-time setup**. Enter the operator email and setup code, create an operator-only password, add the displayed key to an authenticator app, then enter its current six-digit code. Your regular Minutes password is not used here.
5. Grant other operators from the Operators tab. Each needs an existing verified Minutes account.

If the only owner loses their authenticator, a database-authorized administrator can use `npm run operator:bootstrap -- --email=you@example.com --recover --reason="documented incident reason"`. This resets that owner's operator authenticator enrollment, invalidates operator sessions and logs the recovery. Treat the terminal and database credential as emergency access.

## Recovery, privacy and deployment limits

The `npm run backup` command now records a SHA-256 checksum for each compressed collection. Run `npm run backup:verify -- backups/<timestamp>` after copying a backup to its private storage destination. `npm run restore -- backups/<timestamp>` verifies **all** archives, document counts and available checksums before connecting to or writing the destination database. Older backups without checksums still receive archive and document checks. A checksum detects accidental corruption; it is not proof against someone who can replace both the archive and manifest.

A **passed** Recovery entry means an operator reports a real restore in an isolated database; Minutes does not verify that claim automatically. Keep the backup files and evidence private. Connect a scheduled backup service and an independent restore test before representing this as automated protection. MongoDB Atlas backup capabilities vary by cluster tier.

The platform audit is written to a dedicated MongoDB collection and normal operator APIs offer no edit/delete path. An administrator with direct database privileges can still alter it. Export or replicate audit events to a separately controlled immutable destination before treating it as tamper resistant. Operator mutation flows write an attempted event before the change and a success event after it; if the process fails between them, the attempt remains for investigation.

No operator endpoint searches private record contents, opens files, impersonates a user or exports a workspace. Workspace exports remain under the workspace owner's own controls. Case notes are free text; operators should avoid pasting secrets or private record bodies into them. Billing is intentionally inactive until prices, plans, tax handling and a payment provider are chosen. The console exposes usage counts to support that later work without creating fictional invoices or unenforced quotas.

The console does not require a separate deployment. It runs in the existing Pages Router application with a separate `/api/operator` boundary. It should be tested with a verified account, a non-operator account and each role before production use. Keep deployment credentials and the emergency bootstrap terminal restricted to trusted maintainers.

`npm run test:operator` runs connected checks against a **new, empty** database named `minutes_operator_test_*`, a localhost app origin, and local email mode. It creates fixture accounts, verifies that product sign-in does not grant operator access, enrolls operators with separate credentials, tests role limits, cases, incidents, a feature switch, origin checks, audit events and session separation, then removes test documents from that verified-empty database. Do not point it at the pilot or production database.
