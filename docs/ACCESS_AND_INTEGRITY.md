# Record access, integrity, invitations and public pages

**Expanded MVP update:** headquarters still reads every branch record and makes approval/publication decisions, but branch content editing is now restricted to branch editors and administrators. Exact branch and group-subspace grants, task-only progress, attachments and goals are described in [MVP expansion review](MVP_EXPANSION_REVIEW.md). The connected checks below predate this expansion and must be repeated for the new routes.

This completes implementation-choice items 7–11 of the pilot. Post-approval corrections, explicit person-by-person sharing and automatic invitation emails remain outside this pilot.

## 7. Oversight and audience-limited reading

| Reader                             | Can read                                                                                                                  |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Owner / headquarters administrator | Every record in the workspace, in every state, through the explicit `workspace_oversight` preset permission               |
| Branch administrator               | Non-private records in exact assigned branches, in any state; their own private records there; published audience records |
| Secretary / member                 | Their own records in exact assigned branches; otherwise only approved, published records allowed by the audience          |

"Allowed by the audience" means `workspace` or `public` visibility, or `branch` visibility for an exact assigned branch. Approved-but-unpublished, archived and privately published records are not readable by ordinary members.

`canRead` (`src/lib/minutes/permissions.ts`) is the rule. `readableRecordsFilter` applies the same rule inside MongoDB, so unreadable records never leave the database, and the API checks every returned record again. A unit test evaluates both against every combination of role, branch scope and record state (4,320 cases) and fails if they ever disagree. Create, update and read responses all pass through `recordForReader`, so history is shown only to authorized writers and reviewers.

## 8. Approved content is locked

Content can change only while approval is `draft` or `changes_requested` **and** publication is `draft` (`EDITABLE_APPROVALS` in `states.ts`). The lock is enforced twice:

1. `canEdit`/`workflowChanges` refuse `save` for reviewing, approved, published or archived records, for every role (403).
2. The atomic database write for `save` also requires the stored record to be in an editable state (`editableContentFilter`), so a future code path that skips the permission check still cannot overwrite approved content.

No action can withdraw approval: `request_changes` requires a pending record, and unpublishing or archiving preserves approval. The `approve` history event stores the approved content snapshot.

**Future corrections** must not reopen or edit an approved record. A correction workflow should create a new record version that goes through review and approval again, linked to the original, leaving the historical decision untouched.

## 9. Atomic revisions and retained history

Every `PATCH /api/minutes/records` request must include the integer `revision` it is changing (400 otherwise). The server checks staleness **before** evaluating the action, so a stale request always returns 409, even when the newer state no longer permits the action (for example, two reviewers approving at once). The write itself matches `id`, `workspaceId` and `revision`, increments the revision and appends one history event in a single atomic update; a lost race also returns 409.

Each history event stores the actor, time, action, the three state fields, review feedback where relevant, and a full content snapshot. Earlier draft wording remains in history but is never shown to ordinary readers or public pages.

After a 409, the interface reloads the stored record and states the new revision. An open editor keeps the user's text and explains that saving again replaces the other person's changes; both versions remain in history.

**Known limit:** history is embedded in the record document. Every event stores a full content snapshot, so a record with very large content and hundreds of revisions could approach MongoDB's 16 MB document limit. Typical minutes stay far below this. A separate history collection would be needed before supporting long-lived, heavily edited records.

## 10. Invitations

- Tokens are 32 random bytes (64 hex characters). Only the SHA-256 hash is stored, inside the workspace document. Invitations expire after seven days.
- Acceptance requires a signed-in, verified account whose email matches the invitation. One atomic update adds the member with the invited role and branches and removes every pending invitation for that email; concurrent attempts add the member once. The role and branches are re-validated at acceptance.
- **Pending invitations** appear for headquarters under **Members**. Listing returns email, role, branches and expiry, never the token or its hash. Management IDs are derived from the hash, so older invitations need no migration.
- **Revoke** stops a link immediately. **Reissuing** an invitation to the same email replaces the earlier link. Expired invitations are pruned whenever a new invitation is issued.
- Administrators can replace or revoke only invitations for roles they could grant: a headquarters administrator cannot revoke an owner-issued headquarters invitation.
- Invitation writes apply only while the administrator still holds their role (checked atomically). A workspace may hold at most 100 pending invitations.
- The invitation page is `noindex` and sends no referrer, because its URL carries the token.

## 11. Public pages

`/public/:id` queries `publicRecordCriteria` (approved, published, public) on every request and selects `PUBLIC_RECORD_FIELDS`: the twelve content fields, with no record, workspace, branch or author IDs, author name, member list, revision, review feedback or history. Responses use `Cache-Control: private, no-store`, including Next's `/_next/data` route, so unpublishing, narrowing the audience or archiving removes access on the next request. Pages are `noindex`.

## Verification

- `npm test`: filter/permission agreement for every role and state, public criteria, public field selection, content locks for every role and action, and invitation token, summary and authority rules.
- `npm run test:integrity`: six verified temporary accounts against the running local server and MongoDB. It checks the read matrix (list and direct lookup for 12 records × 6 readers), approved-content locks, simultaneous saves and approvals, revision validation, history snapshots, invitation hashing/expiry/reissue/revocation/atomic acceptance, and public page and data-route contents. It removes only its own fixtures.
- Like the other connected suites, it needs `npm run dev` and `AUTH_EMAIL_MODE=local`. Run suites one at a time; the shared fixtures wait when authentication rate limits apply.
