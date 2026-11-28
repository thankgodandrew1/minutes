# Minutes horizon implementation — 27 November 2026

This follows the retrieval, trust and human history map proposals in `MINUTES_NEXT_HORIZON_2026-11-26.md`.

## Shipped

- **Briefing pagination and ranked search:** Decisions and assigned action records have separate 20-record pages. The UI advances with stable cursors; numbered page requests remain available to API clients. Search uses a MongoDB text index with title weight 10 and decision text weight 4, followed by date and ID for stable ordering. The server filters by current membership and record audience before projection. There is no 80-record cutoff.
- **Voting notifications:** A notification centre lists open votes requiring the signed-in user's ballot or proxy ballot across all their workspaces. The bell refreshes when the app opens, on view changes, every minute and when the tab becomes visible. This is an in-app notification, not an email or push notification.
- **Proxy and attendance voting:** A voter may appoint another eligible voter in the same space, revoke the appointment while voting remains open, or cast their own ballot after revocation. Ballots record who cast them. Check-ins count proxy representation for attendance quorum. New motions choose ballot, attendance, or combined quorum.
- **Deleted-space votes:** The space deletion transaction retains votes, closes open ones with `no_quorum`, records the former space name and limits access to headquarters. Historic ballot counts remain visible to headquarters.
- **Ed25519 seals:** Newly issued approved-record seals use an Ed25519 signature. `/seal-key` publishes the public key and offers browser-side verification of the code plus the printed fingerprint without a network request. Existing HMAC seal codes remain verifiable online. Set `MINUTES_SEAL_SEED` to a backed-up 64-character hexadecimal value before issuing production seals so auth-secret rotation does not change the public key. An offline signature proves issuance and binds the record ID, approval time and fingerprint; the online verification page remains authoritative for current, archived, superseded and withdrawn status.
- **Offline drafting:** A service worker caches the offline editor, verifier, app assets and install manifest. The offline editor uses the last signed-in workspace snapshot on this device. Text-only draft saves enter IndexedDB and replay on reconnection or Background Sync when supported. The server verifies the original writer and deduplicates replayed creates and edits. File uploads need a connection. Signing out removes the saved workspace snapshot; queued saves stay on the device for the original writer.
- **Reviewed history links:** A record's history map can explicitly link to later records, action items, goals and media, including across workspaces. The server checks access to both ends on every read and write. A link carries a relationship, maker, time and explanatory note. Hidden targets do not appear as links or search suggestions.

## Verification and limits

Unit tests cover vote delegation, attendance quorum, deleted-space privacy and offline signature verification. Connected tests cover both briefing pages, search ranking, notification audience, proxy voting, link access and deleted-space votes. The service worker requires HTTPS in deployment; localhost also qualifies as a secure context. Offline queue items rejected by the server remain on the device and are reported to open clients. A conflict still needs the writer to reconcile the record after reconnecting.

The notification centre refreshes on activity and does not deliver email or system push alerts. Offline drafting uses the saved role and workspace snapshot for editing; the server rechecks current permissions when queued work replays.

The later [Future Witness implementation](MINUTES_FUTURE_WITNESS_2026-11-27.md) adds evidence-linked forecasts and Blind Chorus, which collects independent member estimates before revealing the group's expectation gap.

The [Time Bridge implementation](MINUTES_TIME_BRIDGE_2026-11-28.md) adds precommitted reversal signals, preserved unchosen paths, and dated letters to future readers of the same approved source.
