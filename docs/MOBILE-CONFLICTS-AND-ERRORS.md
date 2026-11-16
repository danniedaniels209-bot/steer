# Mobile conflict recovery and safe errors

This is a nonvisual layer. No comparison, recovery or error screen is rendered yet.

`SQLiteStore` adds an account/server-scoped `sync_conflicts` table with an additive `CREATE TABLE IF NOT EXISTS` migration. Before an authoritative push conflict or later remote pull replaces a pending row, the store saves the local `PendingWrite`, server payload/version/deletion flag and timestamp in the same transaction. An archive failure rolls back replacement/outbox removal. Repeated snapshots deduplicate by scope/mutation/version. A newer in-flight local draft is archived rather than automatically sent over the conflicting server version.

`store.conflicts(scope)` and `runtime.syncConflicts()` return the saved comparison data. `restoreConflictAsCopy` accepts an optional reviewed payload and atomically creates a new queued row with a fresh ID while removing the archive. It never revives or overwrites the original server record. A repeated recovery cannot create a second copy from the same archive. A conflicting local deletion remains inspectable but cannot be replayed through copy recovery; review and initiate any deletion separately. `discardConflict` removes only that account's selected archive. Archives persist across restart and are deleted only by explicit discard or successful copy recovery. They have the same private-app-storage protection as the existing offline rows, without extra application-level encryption.

The implementation uses the existing SQL abstraction and exclusive transaction pattern documented for [Expo SDK 58 SQLite](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/). No new native dependency or build is required by these methods.

`ApiError` preserves `status`, an allow-listed `code`, generated `fieldErrors`, `retryAfterSeconds` and `needsConfirmation`. It does not preserve arbitrary upstream messages, Pydantic `input`/`ctx`, request bodies or credentials. Validation hints come from recognized validation types, rather than reflecting the server's raw message. Unknown/large error shapes fall back to generic text. Retry metadata is advisory; the client still does not automatically replay consequential requests. Some older plain-string errors cannot identify a field and retain a generic fallback.

`ApiClient.approvals(status)` supports executing/unknown. `recentApprovals()` queries executed, rejected, failed, executing and unknown, deduplicates transitions and sorts by decision time. Each response is capped by the server; the result is not an exact total or a complete paginated history. Unknown means inspect actual effects before starting another action; it does not mean retry safely.

Verification: full mobile 14 suites / 104 tests passed, strict TypeScript and ESLint. Tests exercise real Node SQLite plus mocked HTTP/native adapters; no phone, real account, AI or delivery provider was used.
