# Minutes: six-day pilot

The pilot proves the defining workflow: a branch creates minutes, submits them to headquarters, headquarters approves the record, then chooses its audience. This is a scoped pilot target, not a promise that the full concept is production-ready in six days.

## Delivery sequence

| Day | Outcome                                                                                         | Release check                                                                             |
| --- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 1   | Restore build, redesign navigation, establish workspace and permission models                   | Type checks and permission tests pass                                                     |
| 2   | Connect Minutes authentication and MongoDB; create personal, group, and organization workspaces | Two signed-in users cannot access each other's private workspaces                         |
| 3   | Minutes and event editor, draft saving, branches, search, exports                               | A saved record survives logout and reload                                                 |
| 4   | Review, approval, publishing, archive, revision history                                         | Branch administrators cannot widen distribution; stale writes fail                        |
| 5   | Invitations, public record links, mobile checks                                                 | Invitations require the intended verified email; private and unpublished links return 404 |
| 6   | Real-database integration tests, backups, deployment, pilot feedback                            | Invite a small pilot cohort only after authorization tests and restore checks pass        |

## Implementation choices

- Keep Next.js Pages Router, React, TypeScript, Tailwind and MongoDB. Better Auth now manages authentication within Minutes; Auth0 has been removed.
- A single authenticated identity can belong to multiple workspaces. Personal, family/group and organizational spaces share the same record workflow.
- New collections (`MinutesWorkspace`, `MinutesRecord`) coexist with legacy account data. Existing accounts are not automatically migrated.
- Branches use parent IDs, allowing nested organizational structures. A branch's records and membership permissions are scoped to that exact branch; parent membership does not imply access to descendants.
- Start with fixed role presets. A custom role builder, configurable permission grants and arbitrary record-specific sharing follow the pilot.
- Approval (`draft`, `pending`, `approved`, `changes_requested`), publication (`draft`, `published`, `archived`) and visibility (`private`, `branch`, `workspace`, `public`) are independent fields.
- Owners and headquarters administrators have explicit oversight of all workspace records. Branch administrators see their branch's non-private drafts. Ordinary members see published records allowed by their audience.
- Approved content is locked. A correction creates a linked record and follows review and publication without silently modifying the historical decision.
- Record writes compare revision numbers atomically. Record content snapshots and workflow events are retained in history.
- Invitations use expiring, hashed tokens. Accepting one atomically adds the verified email's user and consumes the invitation in the workspace document.
- Public pages query only approved, published, explicitly public records, without returning private IDs, member lists or revision history. Responses are not cached, so unpublishing removes subsequent public access.

## Included now

**Post-approval corrections:** an authorized writer can propose a separate private correction to an approved, published record. It must change substantive content, pass the existing review flow, and match the source audience before publication. Original content and assignments remain untouched. A visible history thread and public-page links connect published versions; the briefing marks corrected decisions. See [the next-horizon review](MINUTES_NEXT_HORIZON_2026-11-26.md).

**Implementation choices 7–11 verified locally:** the MongoDB read filter and permission checks are proven to agree for every role, branch scope and record state, and all record responses hide history from unauthorized readers. Approved content is locked by both the permission policy and the atomic database write. Stale writes always return 409, and revisions must be stated. Headquarters can list, reissue and revoke invitations; acceptance remains atomic and verified-email-only, and invitation writes check the administrator's current role. Public pages and their data route return content fields only and are never cached. All 19 connected integrity checks passed, alongside the existing workflow (15), branch (20), authentication (13) and smoke suites. See [access and integrity details](ACCESS_AND_INTEGRITY.md).

**Implementation choices 5 and 6 verified locally:** the five fixed role presets now have one shared definition, and custom permission/role payloads are rejected. Approval, publication and visibility have independent controls and server/demo transition rules. Approval does not publish, audience changes do not approve, and unpublishing preserves approval. Review feedback and state snapshots are retained, with draft history limited to authorized writers/reviewers. All 15 connected workflow checks and the existing 20 branch checks passed. See [role and workflow details](ROLES_AND_WORKFLOW.md).

**Implementation choices 3 and 4 verified locally:** stable, separate workspace/record collections coexist with legacy collections without email-based relinking. A five-level branch hierarchy, renaming/reparenting, exact branch assignments, access revocation, cycle/sibling validation and concurrent edits passed a four-account MongoDB acceptance run. Record reads filter unauthorized records in MongoDB. See [storage and branch details](STORAGE_AND_BRANCHES.md).

**Day 2 verified locally:** MongoDB ping and replica-set support; registration, required email verification, sign-in, HttpOnly database sessions, password reset with session revocation, protected sign-out, rate limits, and isolation between two real test accounts. Connected checks also cover record persistence, approval/publication, unpublishing and verified-email invitation acceptance. Temporary test data is removed after the run. See [authentication details](AUTHENTICATION.md).

Redesigned dashboard and sign-in, local sample workspaces with browser persistence, workspace creation and switching, nested branch creation, structured minutes/event editor, action items, search and audience/status filters, review and publication actions, archives, snapshot history, Markdown export, print/PDF layout, connected API routes, link invitations, public record pages and automated permission/validation checks.

## Still needed before a real pilot

- Configure production SMTP delivery, HTTPS origin, and trusted proxy handling. Local MongoDB connectivity and authentication have been verified; credentials are in ignored `.env.local`.
- Repeat the completed owner/branch-admin/secretary/member acceptance checks in the deployment environment, including the organizations and branch scopes intended for the pilot cohort.
- Configure infrastructure backups and demonstrate a restore; set deployment secrets, logs and uptime monitoring.
- Add rate limits for invitations, workspace creation and record writes, and pagination for growing datasets. Pending invitations are capped at 100 per workspace, but issuing is not yet rate limited.
- Record history is embedded in each record document; move it to a separate collection before supporting heavily edited records with very large content (MongoDB's 16 MB document limit).
- Attachments live in MongoDB GridFS with a deployment-wide storage cap (`MINUTES_FILE_STORAGE_MB`). Before broad use: confirm the Atlas tier's storage, add per-workspace quotas, and move files to object storage with resumable uploads if videos larger than about 150 MB or slow connections must be supported. Configure the reverse proxy's request-body size and timeouts to match `MINUTES_MAX_VIDEO_MB`.
- Check contrast, mobile interaction and assistive technology with representative users.
- Plan a deliberate ownership migration if historical records use old Auth0 IDs; new accounts are not silently linked by email.
- The legacy journal uses the maintained React Quill fork with DOMPurify on displayed HTML. Quill 2.0.3 still has an npm advisory for HTML export; do not introduce unsanitized HTML export. Recheck the audit before deployment. Next's nested PostCSS is overridden to a patched compatible 8.x release.

The newer workspace, tasks, media and goals expansion is tracked in [MVP expansion review](MVP_EXPANSION_REVIEW.md). Its implementation is separate from the six-day pilot release check.

## Deferred

Automatic email delivery, extra OAuth providers, billing, realtime coediting, AI transcription, custom roles, explicit-person record shares, ownership transfer, correction withdrawal/reassignment, restoration of archived records, global public discovery, analytics, broader cross-record timelines and a standalone administrative audit log. Old journals and quotes are preserved as legacy features rather than expanded.
