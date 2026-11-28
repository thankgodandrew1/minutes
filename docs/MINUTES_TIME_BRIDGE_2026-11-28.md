# Time Bridge — 28 November 2026

Minutes can preserve an approved decision, but a later reader may still need three things that ordinary minutes rarely carry: **when the decision should change, what else was considered, and what the people who made it wanted their successors to know**. Time Bridge keeps all three beside the original record without editing its approved content. It is available across the signed-in person's workspaces and inside each record.

## 1. Tripwire — a precommitted reason to change course

**Problem.** A team may keep investing in a plan because it has already invested so much. After the facts change, people can disagree about whether the original decision was meant to continue. The meeting record alone often contains no observable stopping condition.

**What Minutes does.** An authorized writer records a specific signal, the response the team commits to if it appears, and a review date. For example: “If the catalogue misses its first review, bring the delay to the next meeting and assign a new owner.” The signal and response are locked at creation. A writer later marks the signal **appeared** or **did not appear**, explains the result, and attaches a separate later approved, published record as evidence. An unsettled item is highlighted when review is due. The original statement remains visible beside the result.

**What it does not claim.** The app does not automatically cancel a decision or create a new task. People must interpret the evidence and perform the promised response. Research on [conditional precommitment and trust](https://pubmed.ncbi.nlm.nih.gov/39666491/) motivates recording a concrete future condition; it does not guarantee that every tripwire improves a decision.

## 2. Path Not Taken — preserve the alternative without inventing its outcome

**Problem.** Once a choice is implemented, an unchosen option and the reasons for rejecting it tend to disappear. Later teams can mistakenly treat a plausible alternative as something that was tried, or romanticize a path whose outcome was never observed.

**What Minutes does.** A writer names the unchosen path, records why it was set aside and what could justify another look, then sets a review date. A later authorized writer can mark it **revisited** or **retired** only with a separate approved evidence record and explanation. The card retains its original date, wording and source. It never labels the alternative a success or failure, because its counterfactual outcome is unknowable from the recorded decision alone.

This separation is consistent with research on [memory for unchosen options](https://pubmed.ncbi.nlm.nih.gov/37199971/) and with the archival value of keeping records in context described by [NARA](https://www.archives.gov/about/speeches/04-19-01.html). Those sources motivate a dated alternative ledger, not a claim that Minutes can infer what would have happened.

## 3. Future Letter — carry context to the next custodians

**Problem.** An approved record may survive its authors, while the reasons, cautions or human meaning behind it do not. A future branch member or family member may inherit the decision without knowing what its makers hoped they would remember.

**What Minutes does.** A writer attaches a subject and message to an approved record and chooses an opening date. Until then, its author and headquarters oversight can read it; it is omitted entirely from ordinary readers' API results. On the date, any **current** member who can read the source can read the letter in Time Bridge or on that record. If the source audience narrows, the letter narrows with it. This is an application access rule, not encryption against database operators. There is no email or push delivery yet.

The design follows the archival principle that durable records need [content, context and protected access](https://www.archives.gov/files/records-mgmt/policy/digitization-success-criteria.pdf). Minutes does not claim to solve long-term digital preservation by itself.

## Shared integrity and access rules

- Creation requires an approved, published source record and write permission in its **exact** branch or subspace. A parent branch grant does not reach a child branch.
- Every read rechecks current workspace membership and source-record visibility. A hidden branch cannot discover another branch's items. A scheduled letter is returned before opening only to its writer and headquarters oversight.
- Tripwires and alternatives are immutable through the API. Their result is a separate, one-time conditional update. The evidence record must be later, approved, published, readable by the settling writer, and at least as visible as the source to current readers. A public source requires public evidence. If the evidence audience later narrows, its link and the result explanation are withheld from former readers.
- The system presents the recorded assertion and the evidence as different things. A “signal appeared” result is a human-reviewed claim, not an automatic conclusion from text similarity.

## Verification and limits

`npm test` covers input and date bounds, letter opening and allowed outcomes. `npm run test:bridge` exercises real sign-in, exact-branch creation, the hidden letter before its date, opening to permitted readers, private-evidence rejection, one-time settlement, later audience narrowing, and fixture cleanup against the local server and MongoDB.

Time Bridge currently uses an unpaged cross-workspace feed. It should gain cursor pagination before a large archive is loaded. Scheduled letters and due tripwires appear in the Time Bridge view and record detail; they do not send external alerts. The three ideas are a distinctive combination in Minutes, but no worldwide “never done before” claim can be verified.
