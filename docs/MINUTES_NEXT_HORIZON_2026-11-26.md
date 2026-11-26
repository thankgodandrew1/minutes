# Minutes: the next horizon — 26 November 2026

## System review

Minutes already connects authenticated people, organization branches, group subspaces, personal spaces, review and publication, assigned actions, goals, and media. The sharpest product gap was **retrieval**: an approved decision remained inside a record and its follow-through was elsewhere. People could preserve a decision but could not easily answer what became of it across their spaces. The existing product review covers the full workflow and launch gates in [MINUTES_PRODUCT_REVIEW_2026-11-25.md](MINUTES_PRODUCT_REVIEW_2026-11-25.md).

## Implemented now: a living, source-linked briefing

**Your briefing** gathers approved and published decisions and the viewer's assigned open actions from their workspaces. A decision card carries its source workspace, visible place, date, audience, and a direct route to the record. Its follow-through pulse derives complete and overdue counts from the record's actions and assignee progress. This is a projection: it does not edit a locked, approved record when someone completes a task.

Retrieval starts with the current member's workspaces and a permission-aware MongoDB filter. The application checks `canRead` again before projecting each result. A branch or subspace name hidden from the viewer is replaced with a generic place label. Anonymous requests are rejected. The included connected check covers two workspaces, a hidden branch, text search, and progress changing the pulse.

The briefing deliberately uses deterministic database retrieval, with no external AI service or model access to private record text. Results are bounded at 80 decision records and 80 assigned-action records per workspace, then 100 items per section; the view warns when a limit is reached. Full pagination and ranked search remain separate work.

## Research and design direction

1. **A source trail for every answer.** W3C PROV-O models entities, activities and agents as provenance, including an explicit revision relationship. Minutes now links corrections to their original approved records and displays the visible chain. A future synthesized answer should cite the exact record and revision that supports it. [W3C PROV-O](https://www.w3.org/TR/prov-o/)
2. **Permission-first assistance.** The NIST Generative AI Profile frames oversight and risk management as core concerns, while OWASP identifies sensitive-data exposure as a failure mode for generative systems. A future natural-language assistant should retrieve only authorized records before generation, cite each answer, reject unsupported claims, and remain opt-in at the workspace level. Access checks must stay on the server and be tested with hidden-branch cases. [NIST AI RMF Generative AI Profile](https://www.nist.gov/publications/artificial-intelligence-risk-management-framework-generative-artificial-intelligence), [OWASP Sensitive Data Exposure](https://genai.owasp.org/glossary/sensitive-data-exposure/)
3. **Find a decision through time.** The correction thread now shows the original, later corrections, and the latest published version without rewriting the old record. The next step is a fuller “what happened next?” journey linking actions, goals, later records, and related media with explicit, reviewed relationships.
4. **Scale discovery after the pilot.** MongoDB's documented text-search options offer a path beyond bounded regex matching. Evaluate Atlas Search or a compatible index only after measuring the pilot's record volume and retrieval needs; add cursor pagination and filters for workspace, date, audience, and record type. [MongoDB text search documentation](https://www.mongodb.com/docs/manual/text-search/)
5. **Make trust visible.** The source record, correction reason, workflow state, audience, and published successor are visible to authorized readers. Add a durable audit timeline for membership, publication, deletion, and restoration. Treat publication to a wider audience as an explicit event. The next implementation priority is a review inbox.

## A larger idea: a human history map

Minutes could become a navigable map of **what people decided, why, and what followed** across families, organizations, and generations. Each node would be a real record, decision, goal, action, or memory; each connection would state who made it, when, and why. A person looking at a decades-old family choice could trace its source, a later correction, the work it caused, and the memories it left. The correction thread is the first narrow version of this: a verifiable path through time rather than an AI-written story that might invent causality.

The map must distinguish **recorded relationships** from inferred ones. A later record should never be labelled an outcome of an earlier decision merely because its text looks similar. Any AI-suggested connection would need a human reviewer, a citation to both records, and the current viewer's access checks before display. This follows the provenance model in [W3C PROV-O](https://www.w3.org/TR/prov-o/) and the archival expectation that additions to records be authorized and traceable in [NARA's electronic-records guidance](https://www.archives.gov/files/records-mgmt/faqs/pdf/electronic-signiture-technology.pdf).

### Current limits of correction threads

- A source has one correction proposal, enforced by a database index. The proposal can be edited through the normal draft workflow, but there is no withdrawal or reassignment flow yet.
- The thread is bounded to twelve visible ancestors and twelve visible successors. Hidden records stop traversal; they are not disclosed by a count or placeholder.
- Corrections copy the source's content but start with no actions, so old assignments are not duplicated. A writer must change substantive content before submission.
- A published correction uses the source's current space and audience. If those change while the correction is in review, an administrator must align them before publication.

## Product guardrail

The briefing is a discovery aid, not a new source of authority. The original approved record remains authoritative. Any future summarization must preserve that distinction and never infer that a task's completion means a decision itself has changed.
