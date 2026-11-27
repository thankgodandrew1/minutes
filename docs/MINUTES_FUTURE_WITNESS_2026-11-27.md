# Future Witness — 27 November 2026

Future Witness records an expectation **before** its outcome is known. A writer chooses an approved, published source record, writes a yes-or-no question and success criterion, estimates the chance from 1% to 99%, and sets a review date. Their reasoning and an alternative scenario are saved with the forecast. These fields cannot be edited through the API after creation.

When evidence arrives, a writer in the source record's exact space records **yes**, **no** or **cannot determine**. A yes/no outcome requires a separate, later approved and published record as evidence. The evidence must be readable by everyone who can currently read the source, including anonymous readers when the source is public. A cannot-determine outcome requires an explanation but is not scored. Resolution is one-time, using a conditional database update so two writers cannot settle the same test simultaneously.

The Future Witness page brings forecasts from all of a person's workspaces together, with source and evidence links. Each record also shows its own forecasts. The notification centre surfaces tests past their review date to people who can write in the source's exact space. Source-record read permission is checked on every API read. A narrower evidence link is withheld if access later changes.

For yes/no outcomes, the Brier score is `(predicted probability - actual outcome)^2`, with yes represented by 1 and no by 0. Zero is best; the page displays the mean across a user's resolved visible tests. This is a descriptive feedback measure, not a claim that a decision was good. A small sample is labelled as such.

The design is motivated by research on [hindsight bias](https://pubmed.ncbi.nlm.nih.gov/15915798/) and [feedback for probability judgments](https://pubmed.ncbi.nlm.nih.gov/33929323/). The source and outcome trail follows the broader idea of [provenance](https://www.w3.org/TR/prov-o/). [Brier scoring](https://pubmed.ncbi.nlm.nih.gov/35134071/) supplies a simple feedback measure for binary forecasts. These sources motivate the feature; Minutes does not claim to eliminate bias or improve decisions by itself.

## Verification

- `npm test` covers input bounds, dates and scoring.
- `npm run test:future` checks approved-source creation, exact branch permissions, due reminders, hidden-branch isolation, narrower-evidence rejection, one-time settlement and score calculation against a local Minutes server and MongoDB. It creates and removes its own accounts, workspace and forecasts.

The notification centre refreshes while the app is open. There is no email or push delivery for due tests. The current Future Witness feed is unpaged; a large history should gain cursor pagination before heavy use.

## Blind Chorus and the expectation gap

Every signed-in member who can currently read a Future Witness source record can lock one independent estimate before the review date: their own chance of yes, what they expect the group's average chance to be, and an optional signal they are watching. The estimate cannot be edited or replaced. The API shows a participant only their own entry and the total count while collection is open. It does not return anyone else's probability or signal, including to workspace administrators. A conditional update of the parent witness and a unique index protect the one-entry rule and reject entries that race with settlement.

To avoid anchoring responses, the original writer's probability, reasoning and alternative scenario also stay hidden from other readers until review or settlement. The writer can still see their own locked entry. The question and success criterion remain visible so members answer the same test.

On the review date, or when the witness is settled earlier, the API reveals the distribution to current readers of the source. Minutes reports the average and median private estimate, range, average expected group estimate, and **expectation gap** (private average minus expected average). When the outcome is yes or no, it also scores the group's average. These are descriptive measures, not proof that a minority position is right. The API never returns participant names, account IDs or submission times in the revealed list. Free-text signals can still identify their writers, so the form warns participants before submission. This is application-level blindness, not cryptographic secrecy from database operators.

The design combines research on [independent estimates and social influence](https://pubmed.ncbi.nlm.nih.gov/21576485/) with the idea of asking people to predict others' beliefs, studied in [crowd wisdom research](https://www.nature.com/articles/nature21054). Minutes uses those inputs to show a descriptive gap, not the paper's answer-selection algorithm. We cannot verify a worldwide claim that this combination has never been built elsewhere.

`tests/chorus.test.mjs` checks input bounds, reveal timing, the gap and scoring. `npm run test:future` checks that another branch cannot reach the chorus, readers submit once, peers cannot inspect entries early, review-day access reveals only anonymous responses, and settlement scores the group. Demo submissions stay on the current device.
