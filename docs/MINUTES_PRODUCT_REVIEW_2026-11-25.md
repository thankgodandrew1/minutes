# Minutes product review — 25 November 2026

## Verdict and mission

**Minutes has a clear purpose:** preserve decisions, important events, tasks, goals, and their supporting media in one searchable record system, while letting each person see only the spaces and records they are authorized to use. Its strongest initial audience is an organization with headquarters and several branches. The same account can also hold a private personal space and family or group spaces.

The problem is practical: minutes and photos end up in separate documents, chats, inboxes, and drives. People cannot reliably find the approved decision, tell who must act, or know whether a branch record may be shared more widely. Minutes connects the record, its approval and audience, the assigned work, and its later history. The pilot's defining path is **branch draft → headquarters review → approval → deliberate publication**. A demo account is useful because visitors can see this path without first creating an account; it must remain clearly labelled as sample data.

**Current judgment:** the application is a coherent pilot, with meaningful server-side access controls and a useful demo. Deletion now uses a MongoDB transaction, with a forced-failure rollback check. It is not yet a dependable production archive: recovery after a completed deletion and the existing production gates (email, HTTPS, backup with restore, write rate limits, pagination) remain open.

## What the product does now

| Area | Current behavior |
| --- | --- |
| Identity and spaces | Better Auth sign-in; one account can join several organization, group, and personal workspaces. Organization branches can nest. Groups can have restricted subspaces. |
| Access | Five fixed role presets plus exact branch or subspace grants. Headquarters oversees records and makes review decisions, while branch content editing stays with its branch. Ordinary members see only published records for their audience. |
| Record lifecycle | Structured minutes and events, drafts, review feedback, approval, publication, audience, archive, revision history, export, and print/PDF. Approval, publication, and visibility remain separate. |
| Follow-through | Action items can have multiple assigned members and independent completion. Goals have owners, milestones, dates, progress, status, and visibility. |
| Memory and communication | Permission-checked attachments and an opt-in cross-workspace Memories feed; workspace quotes with schedules; profile page. |
| Try-before-sign-up | A browser-local sample with multiple roles and workspaces. Its **View as** control is a teaching tool, not a server permission bypass. |

This scope is already broad. The home screen should continue to prioritize the next decision or task for the signed-in person, and provide a clear path back to the originating record from any goal, action item, or memory.

## Changes in this round

1. The workspace response now filters branch and subspace structure for the viewer. A Lagos-only member receives Lagos and people who share Lagos; they do not receive Abuja, headquarters staff, or a child branch merely because it sits under Lagos. Workspace-wide published records can still reach that member without revealing the hidden branch tree.
2. Navigation and actions now follow the viewer's capabilities. The main mutations use a confirmation dialog that states what will happen; sign-out also asks first. Branch and subspace management is shown only where the viewer has access.
3. Headquarters can delete an organization branch and move its records and goals to headquarters **or another branch**. They become private in either destination. Group owner/administrators can delete a group subspace and choose a destination for its records. Both flows require the exact space name. A branch with children cannot be deleted. Pending invitations into the deleted space are cancelled and grants are removed.
4. A subspace-scoped record or goal becomes **private** when moved into another subspace. This prevents destination members from gaining access just because the record was relocated. The deletion dialog states the outcome and stays open if the server rejects the operation.
5. The invitation landing screen explains the role and space granted after acceptance.

The two deletion steps are **choose a destination and review the effect, then confirm the exact name**. Neither deletion path yet offers undo or restore. That distinction matters for an archive product. The workspace, records, goals, grants, and invitations now change in one MongoDB transaction; scoped record and goal creation also writes the workspace document so a concurrent deletion forces a retry against the current structure.

## Real connected check and its limits

The `test:spaces` script created temporary authenticated accounts and workspaces against the running local Next.js server and the configured MongoDB, exercised the HTTP API, then removed only its own fixtures.

| Scenario | Observed result |
| --- | --- |
| Lagos member opens the organization | Only Lagos and shared Lagos members were returned; headquarters, Abuja, and the Lagos child branch were absent. |
| Lagos member requests records | An approved organization-wide record appeared; an Abuja record was absent from the list and its direct request returned 404. |
| Lagos administrator adds an existing Abuja member | The person gained only a Lagos grant. The response did not disclose their Abuja assignment; an attempt to grant Abuja returned 403. |
| Lagos administrator removes that grant | The person disappeared from the administrator's branch view. |
| Branch deletion checks | A branch administrator was denied; a branch with children was refused; a wrong confirmation name was refused. |
| Headquarters deletes Abuja | Its record was retained at headquarters as private, its history recorded the move, the invitation was cancelled, and the former branch member could no longer fetch it. |
| Headquarters moves Port Harcourt to Lagos during deletion | Its record and goal retained Lagos as their new branch and became private. A Lagos member received 404 for the record; headquarters could still read it. |
| Group subspace deletion | Its record moved to the selected subspace as private. A member of that destination still received 404, so the move did not expand the audience. |
| Forced failure after content moves | The transaction restored the branch, grants, invitation, record, and goal to their exact previous values. |

All **8 connected space checks**, the **forced rollback check**, **84 unit checks**, TypeScript checking, and the isolated production build passed. An HTTP request rendered the home page with status 200. The browser bridge refused to attach to the local Chrome tab because the Codex desktop browser network policy was unavailable, so **no click-through browser test, mobile screenshot review, or assistive-technology check was completed**. The connected checks establish server behavior; they do not prove that every button renders and works correctly for each role.

## Gaps and recommendations

### Before trusting deletion with valuable history

1. **Add recovery.** Prefer a reversible archived space with a retention period, plus a restore operation for administrators. If permanent deletion remains, export a manifest of the records, goals, members, and invitations affected before final confirmation.
2. **Make the post-move owner clear.** Records moved from a deleted branch remain private until someone explicitly reviews them. Show a headquarters review queue and a count of these records after deletion.
3. **Plan for larger deletions.** MongoDB transactions have practical time and size limits. Measure the number of records and embedded history affected, and move unusually large spaces through a staged administrative workflow rather than a long request.

### To make everyday work clearer

1. **Center the decision and its follow-through.** For each record, show the approval state, publication state, current audience, assigned actions, and linked goals together. Explain why a viewer cannot act, and hide controls they cannot use. Keep confirmations specific to the consequence and use clear focus, keyboard, and screen-reader behavior.
2. **Improve discovery.** Search across a person's permitted workspaces, with filters for branch, date, approval, goals, and media. Add pagination before records or Memories grow; the current feed and some lists load in full.
3. **Add correction and supersession.** Approved content is intentionally locked. A formal correction should link a new version to the approved original, preserve both, and show which one is current. This is essential when Minutes becomes an authoritative archive.
4. **Add notifications and a durable audit view.** Review requests, requested changes, assigned actions, expiring goals, publication, membership changes, and space deletion should produce an inbox and an administrator audit trail. Avoid noisy email until recipients can tune preferences.

### For larger media and operations

1. GridFS streaming now permits video up to **150 MB by default**, while other files stay at **25 MB**. The deployment-wide storage cap defaults to **256 MB**. A single upload can still fail on a slow connection or proxy timeout. Before larger videos, use resumable direct-to-object-storage uploads, per-workspace quotas, transcoding/previews, malware scanning, and retention rules.
2. Complete the already identified release gates: production email, HTTPS, backup with a demonstrated restore, write rate limits, pagination, deployment monitoring, and representative mobile/accessibility review. Run the connected authorization suite against the actual deployment before inviting a cohort.
3. Plan a deliberate migration for legacy accounts and records. Existing Auth0-era identities are not silently joined to new accounts, which is safer than matching by email but leaves historical data outside the new workspace workflow.

## Product decisions for review

| Decision | Recommendation |
| --- | --- |
| What happens to records when a branch is deleted? | Move every record and goal to headquarters or a selected branch, always as private. Grant a new audience only through an explicit review action. |
| Is deleting a space truly permanent? | Archive first, allow restore for a defined period, and reserve hard deletion for a separate administrative action. |
| How should Minutes describe itself? | Lead with “the shared record of decisions, actions, and memories,” then explain organization, group, and personal spaces as three ways to use that record. |
| When should the pilot open? | After the deployment gates and a manual role-by-role walkthrough, starting with one organization and a small set of branches. |

The product is most compelling when it reliably answers **what happened, what was approved, who can see it, and what happens next**. Every new feature should strengthen one of those answers.
