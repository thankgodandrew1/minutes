# Storage coexistence and branch hierarchy

These are implementation-choice items 3 and 4 in the pilot plan. They are not an automatic migration of historical accounts.

## Dedicated storage

| Application model  | MongoDB collection  | Ownership                                                       |
| ------------------ | ------------------- | --------------------------------------------------------------- |
| `MinutesWorkspace` | `minutesworkspaces` | Explicit workspace membership; the creator is the initial owner |
| `MinutesRecord`    | `minutesrecords`    | Workspace ID, optional exact branch ID, authenticated author ID |

Collection names are declared in `src/lib/minutes/storage.ts` and explicitly attached to the Mongoose schemas. They match the names already used by the initial pilot. Existing pilot workspaces without `branchRevision` are treated as revision zero when the branch structure is first updated.

Legacy collections such as `individuals`, `organizations`, `families`, `entries`, `quotes`, `goals` and `favorites` coexist with the new collections. The workspace and record APIs do not import or relink them. Matching an email address does not transfer ownership from an old Auth0 identity to a new Minutes account.

Run `npm run storage:check` for a read-only count of known collections. It displays no record contents, emails, connection strings, or secrets and performs no migration. A future historical-data migration must be a separate, explicit operation with a verified ownership map.

## Hierarchy and access

Branches are embedded in their organization with stable IDs and a `parentId`. A null parent means headquarters. Multiple nested levels are supported; the hierarchy view and selectors show full paths.

The parent relationship is organizational metadata. It does not grant permission to read, edit or create records in descendant branches.

| Role                               | Restricted branch records                                                                                                            | Creation/editing                                     | Wider publishing                                          |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- | --------------------------------------------------------- |
| Owner / headquarters administrator | All workspace records through explicit oversight                                                                                     | Headquarters and all branches                        | Can approve and publish to the selected audience          |
| Branch administrator               | Non-private records in exact assigned branches, plus their own private records there                                                 | Drafts in exact assigned branches                    | Approved records can be published to the same branch only |
| Secretary                          | Their own restricted records in assigned branches; other records only after publication to an allowed audience                       | Their own editable drafts in exact assigned branches | Cannot independently approve or publish                   |
| Member                             | Published records for exact assigned branches or a deliberate workspace/public audience; their own existing drafts if still assigned | Cannot create or edit                                | Cannot publish                                            |

For example, assignment to **West** does not grant access to **West / Lagos / Ikeja**. Headquarters must assign Ikeja explicitly, or intentionally publish a record to the workspace.

Removing a branch assignment immediately removes restricted access, including the former author's private drafts. Demoting a writer to member while retaining their branch assignment permits reading their existing drafts but removes editing rights. Approved/reviewing records remain content-locked regardless of role.

Record reads apply these rules in the MongoDB query and validate returned records again on the server. Direct record lookup at `GET /api/minutes/records?workspaceId=...&id=...` returns 404 for inaccessible records. Client-supplied workspace/branch IDs cannot bypass membership checks.

## Managing the organization

1. Open **Branches**, then **Add branch**. Choose headquarters or an existing parent.
2. Use **Edit branch** to rename it, update its location, or choose another parent.
3. Open **Members** and use the member's **Manage access** control. Select their role and each branch they should access. Child branches need separate selections.

Only the owner and headquarters administrators can edit the hierarchy. A branch cannot report to itself, a descendant, or a branch from another organization. Sibling names must be distinct after trimming/case normalization. Structure changes compare revision numbers so concurrent changes return 409 instead of overwriting each other.

Renaming/reparenting changes only metadata. Record branch IDs and member assignments stay the same; moving a branch under a different parent does not broaden access. Deletion and ownership transfer are outside this change.

Only the owner can grant headquarters administration or manage another headquarters administrator. The member-access endpoint cannot transfer/demote ownership. Group workspaces support administrator/member roles without organizational branch roles; personal workspaces do not accept extra members.

## Verification

- `npm test`: hierarchy validation, non-inherited access, former-author restrictions, role delegation and existing record permission tests.
- `npm run test:branches`: four verified temporary accounts; personal/group/organization storage; five-level nesting; cross-workspace isolation; parent/child access checks; publishing restrictions; concurrent edits; assignment and revocation.
- The live check inserts uniquely identified legacy fixtures and proves they are unchanged after all new workflows, then removes only its own temporary users, workspaces, records, fixtures and local emails. Existing user data is left untouched.

The connected test requires the running local development server and `AUTH_EMAIL_MODE=local`, so no real invitation or verification emails are sent.
