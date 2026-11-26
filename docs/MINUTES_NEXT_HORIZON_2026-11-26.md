# Minutes: the next horizon — 26 November 2026

## System review

Minutes already connects authenticated people, organization branches, group subspaces, personal spaces, review and publication, assigned actions, goals, and media. The sharpest product gap was **retrieval**: an approved decision remained inside a record and its follow-through was elsewhere. People could preserve a decision but could not easily answer what became of it across their spaces. The existing product review covers the full workflow and launch gates in [MINUTES_PRODUCT_REVIEW_2026-11-25.md](MINUTES_PRODUCT_REVIEW_2026-11-25.md).

## Implemented now: a living, source-linked briefing

**Your briefing** gathers approved and published decisions and the viewer's assigned open actions from their workspaces. A decision card carries its source workspace, visible place, date, audience, and a direct route to the record. Its follow-through pulse derives complete and overdue counts from the record's actions and assignee progress. This is a projection: it does not edit a locked, approved record when someone completes a task.

Retrieval starts with the current member's workspaces and a permission-aware MongoDB filter. The application checks `canRead` again before projecting each result. A branch or subspace name hidden from the viewer is replaced with a generic place label. Anonymous requests are rejected. The included connected check covers two workspaces, a hidden branch, text search, and progress changing the pulse.

The briefing deliberately uses deterministic database retrieval, with no external AI service or model access to private record text. Results are bounded at 80 decision records and 80 assigned-action records per workspace, then 100 items per section; the view warns when a limit is reached. Full pagination and ranked search remain separate work.

## Research and design direction

1. **A source trail for every answer.** W3C PROV-O models entities, activities and agents as provenance. Minutes should keep each synthesized answer connected to the exact record and revision that supports it. The implemented briefing starts with source links; a later correction feature should preserve the original and explicitly mark a superseding record. [W3C PROV-O](https://www.w3.org/TR/prov-o/)
2. **Permission-first assistance.** The NIST Generative AI Profile frames oversight and risk management as core concerns, while OWASP identifies sensitive-data exposure as a failure mode for generative systems. A future natural-language assistant should retrieve only authorized records before generation, cite each answer, reject unsupported claims, and remain opt-in at the workspace level. Access checks must stay on the server and be tested with hidden-branch cases. [NIST AI RMF Generative AI Profile](https://www.nist.gov/publications/artificial-intelligence-risk-management-framework-generative-artificial-intelligence), [OWASP Sensitive Data Exposure](https://genai.owasp.org/glossary/sensitive-data-exposure/)
3. **Find a decision through time.** Add an explicit correction or supersession link, followed by a timeline of the original decision, actions, goals, later records, and related media. This could become Minutes' distinctive “what happened next?” journey. Corrections must remain visible as additions, with a clear current version, rather than silently replacing approved history.
4. **Scale discovery after the pilot.** MongoDB's documented text-search options offer a path beyond bounded regex matching. Evaluate Atlas Search or a compatible index only after measuring the pilot's record volume and retrieval needs; add cursor pagination and filters for workspace, date, audience, and record type. [MongoDB text search documentation](https://www.mongodb.com/docs/manual/text-search/)
5. **Make trust visible.** Show decision source, approval date, audience, and whether later correction exists. Add a durable audit timeline for membership, publication, deletion, and restoration. Treat publication to a wider audience as an explicit event. The next implementation priority is correction and supersession, followed by a review inbox.

## Product guardrail

The briefing is a discovery aid, not a new source of authority. The original approved record remains authoritative. Any future summarization must preserve that distinction and never infer that a task's completion means a decision itself has changed.
