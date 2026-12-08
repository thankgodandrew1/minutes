# Fixed role presets and independent record states

**Expanded MVP update:** the fixed workspace roles now coexist with exact branch and group-subspace access grants. Headquarters can review and publish branch records but cannot edit their content. See [MVP expansion review](MVP_EXPANSION_REVIEW.md) for the expanded authority model.

This completes implementation-choice items 5 and 6 of the pilot. Custom role creation, member-specific permission grants and arbitrary person-by-person record sharing remain outside this pilot.

## Fixed presets

`src/lib/minutes/roles.ts` is the shared definition for role labels, supported assignment choices and preset capabilities. The database role enum, membership/invitation validation, server checks, demo and role menus use these presets. **Workspace settings → Role presets** shows the available roles without offering a custom-role editor.

| Preset             | Scope and responsibilities                                                                                                             |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Owner              | Explicit oversight of the whole workspace; approve, publish, archive, manage members/branches, and appoint headquarters administrators |
| Headquarters admin | Workspace oversight, approval and publishing; cannot appoint/manage other headquarters administrators or change ownership              |
| Branch admin       | Manage permitted drafts and publish approved minutes to exact assigned branches; no organization-wide or public publishing             |
| Secretary          | Create/edit own editable drafts in assigned branches, choose private/branch draft visibility, and submit for review                    |
| Member             | Read records allowed by their audience; no creation, editing, approval or publication                                                  |

Groups offer owner, group administrator and member choices. Personal workspaces have their owner only. Organization branch roles require explicit branch assignments; parents do not confer descendant access. The owner preset is assigned during workspace creation and cannot be granted/transferred through member editing.

The member/invitation APIs reject unknown role names and payloads requesting custom `permissions`, `grants`, `customRole` or `roleDefinition` fields. Preset capabilities are code-defined; there is no database override for an individual member's privileges.

## Three independent fields

| Field       | Values                                              | Meaning                                                                                         |
| ----------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Approval    | `draft`, `pending`, `approved`, `changes_requested` | Review progress                                                                                 |
| Publication | `draft`, `published`, `archived`                    | Whether the approved record is distributed or archived; `draft` is displayed as **Unpublished** |
| Visibility  | `private`, `branch`, `workspace`, `public`          | Intended/active audience                                                                        |

The record table displays approval and publication separately, alongside visibility. Record details and print/export output name all three fields. Selecting **Public** does not by itself make an unpublished record available publicly.

Examples:

| Approval   | Publication | Visibility  | Result                                                                       |
| ---------- | ----------- | ----------- | ---------------------------------------------------------------------------- |
| `pending`  | `draft`     | `public`    | Waiting for review; public URL returns 404                                   |
| `approved` | `draft`     | `private`   | Approved but not distributed                                                 |
| `approved` | `published` | `private`   | Published privately; remains limited to the author/authorized administrators |
| `approved` | `published` | `workspace` | Available to workspace members; public URL returns 404                       |
| `approved` | `archived`  | `public`    | Preserved history, with public access removed                                |

Independent does not mean every combination is a permitted transition. Publishing requires approval, approved/reviewing content is locked, and archived records cannot be republished or redistributed in this pilot.

## Actions

- **Save draft** changes content only. A correction remains `changes_requested` until explicitly resubmitted.
- **Submit for review** changes approval to `pending` and clears the current feedback display. It does not publish or change visibility.
- **Request changes** requires written feedback and changes approval only. The author sees that feedback; its historical event is preserved.
- **Approve record** changes approval to `approved`; it does not publish or broaden the audience.
- **Save audience** changes visibility only. Headquarters can choose a wider audience. Branch administrators remain restricted to their branch; secretaries can change their own editable private/branch drafts only. Saving an audience change on a published record takes effect immediately, as the interface explains.
- **Publish record** changes publication only. Save audience changes separately first. The API rejects a publish request that also tries to change audience.
- **Unpublish** changes publication to `draft`, preserving approval and visibility. It removes public access and does not unlock approved content.
- **Archive** changes publication to `archived`, preserving approval and visibility. It removes public access. Restore/correction workflows follow the pilot.

The server and local demo call the same transition policy in `src/lib/minutes/workflow.ts`. Clients cannot set workflow fields through document-content edits or forge an approved/published record at creation. Writes compare revision numbers atomically; a stale request returns 409 before the action is evaluated. See [access and integrity](ACCESS_AND_INTEGRITY.md).

## History and publication safety

Each new history event stores the authenticated actor ID/name, content snapshot and the three state values. Review-feedback events also preserve the note. Existing older events are retained without inventing historical state values.

Published-record access does not grant access to private draft snapshots. History is returned only to authorized writers/reviewers within their record scope. Ordinary published-record readers receive the current record with an empty history and `historyVisible=false`. Public pages continue to return only the approved, published, explicitly public record content without internal history.

## Verification

- `npm test` covers preset capabilities, supported assignment options, custom-grant rejection, independent transition fields, invalid operations, review feedback, content locks and history access.
- `npm run test:workflow` creates four temporary verified users and records in the connected MongoDB database. It exercises the real API and public URLs, including headquarters-role delegation, private publication, unpublished public-audience records, unpublishing, archives and hidden draft history.
- The live test uses local email mode, sends no real emails and removes only its own fixtures. Run connected suites one at a time; authentication rate limits remain active.
