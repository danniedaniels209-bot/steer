# Nearby sharing without Internet

This is a backend and nonvisual mobile foundation. The app entry point still renders no UI. Nothing starts discovery, pairs a device, opens a microphone/camera, or imports data at boot. No native build or two-phone radio/media test has been run. Automated tests exercise real cryptography and SQLite, plus mocked native APIs; they do not establish device compatibility or radio reliability.

## Supported paths

| Path | Implementation | Requirements and limits |
| --- | --- | --- |
| Nearby messages | Signed encrypted packets, phone outbox, durable receiver receipts | Previously enrolled identities, explicitly paired devices; Wi-Fi or small BLE frames |
| Local Wi-Fi | `react-native-zeroconf` mDNS discovery and `react-native-tcp-socket` | Same LAN or a phone hotspot; Internet can be off. Access-point client isolation can prevent connections. No automatic Wi-Fi Direct/hotspot creation |
| Bluetooth | `munim-bluetooth` central and peripheral GATT | Native development build, permission and suitable hardware on both phones. Foreground discovery; messages/small shares only |
| Audio/video calls | `react-native-webrtc`, encrypted nearby signalling | Local Wi-Fi only; explicit accept before capture. No STUN/TURN servers or Internet fallback |
| Classroom sharing | Receiver-owned local quiz/notes/deck copies | Available offline; idempotent education import later |
| Live quiz | Paired teacher sends one question, paired students answer once | Foreground Wi-Fi, up to8 selected students, subject to device/network limits; not the server exam/gradebook system |
| Generic selected items | One manifest for files, images, decks, quizzes, lesson plans, notes/memories, contacts, tasks/lists, space items, product/price lists/catalogues, invoices/quotations and voice notes | Imports are copies. They never execute imported instructions, send messages, move stock/money, or alter another owner's data |
| Files | Persistent staging, numbered chunks, missing-range resume, full SHA256 verification | 25MiB/file, 16 files, 100MiB/share; small totals up to16KiB may use BLE, larger transfers wait for Wi-Fi |

Wi-Fi is preferred when both links are present. Discovery advertises a device pseudonym, never the account handle, message body, or public/private keys. BLE discovery uses a shortened device pseudonym; it is only a connection hint and cannot authenticate a peer. TCP connects only to private/link-local IP addresses. TCP frames are capped at256,000 bytes; BLE frames at8192 bytes and split into20-byte GATT writes. Discovery traffic is not an invitation to receive application data.

## Identity, pairing and blocks

The app must first activate this installation online through `POST /v1/devices/register`. Nearby key enrollment now requires that same `install_id` and an active registered phone belonging to the caller; old unbound rows may be upgraded, but missing installation IDs in new enrollment requests are refused. The client requires an unexpired activation lease before opening the nearby store, discovery, pairing, sharing, calls or voice capture. Valid offline use stops at `lease_until`; clock rollback also locks until online check-in. See [Activation and offline limit](ADMIN-AND-UPDATES.md#activation-and-offline-limit). This client lock can be bypassed on a modified phone; server authentication and current device-key checks remain authoritative.

Targeted phone sign-out revokes its mapped nearby keys and the account's legacy unbound keys; other mapped phones remain active. It does not remotely erase offline files. Peers learn revoked registrations on reconnect, and the server refuses imports from revoked identities. Existing staged transfers remain stored but feature access is blocked after activation expires.

First sign in online, claim a people handle, then enroll this phone's nearby identity. The phone generates independent Ed25519 signing and X25519 box keys using Expo's secure random source. Private keys are stored only in account/server-scoped Expo SecureStore with device-only unlocked access. The server stores public keys, verifies enrollment proof and signs a90-day certificate binding the account ID, handle, device ID, public keys and server realm. Its attestation key is derived separately from the persistent auth secret; changing that secret changes the nearby authority.

The authority is cached from an authenticated HTTPS response. A QR contains the signed certificate, not an authority to trust. The peer verifies it against its own cached authority. Both users inspect the identity and compare the same12-hex-character pairing code before explicitly confirming. A pairing code authenticates the comparison; it is not a low-entropy encryption password. Existing peer keys cannot silently change. New devices or rotated keys require pairing again. The handle is the last certified handle; offline operation cannot discover a later rename.

Only paired devices can decrypt/submit nearby packets. Every content packet is signed and encrypted end to end using TweetNaCl Ed25519 and X25519/XSalsa20-Poly1305 with a fresh24-byte nonce. Header device IDs are authenticated by the encrypted and signed payload checks. Recipient receipts sign a domain-separated copy of the exact original body. Replayed durable messages deduplicate by ID and conflicting bodies are refused. Calls and live/transfer control packets use a bounded replay cache and freshness checks. This protocol uses static device box keys rather than a forward-secret messaging ratchet.

The local blocklist is checked before pairing, sending and accepting data; blocking closes links and local calls. Offline block intents survive a server blocklist refresh and are uploaded on sync. Online preparation/sync checks cached device registrations and unpairs revoked devices. The server checks current blocks, suspension and both active device registrations on reconciliation. Administrator sign-out-all/password reset revoke nearby registrations through `admin.revoke_all_sessions`. Cached peers cannot learn that revocation while completely offline. Offline journal data remains available if later synchronization is refused.

Use `resetNearbyIdentity(api)` explicitly after revocation/authority replacement, then enroll and pair again. It removes the local private-identity cache, not message history or staged files. Old signed messages retain their old identity and are not silently re-signed as a new device.

## Mobile integration

The existing `SQLiteStore` exposes `nearby(scope)` using the same SQL connection abstraction as the normal offline store. Nearby adds separate scoped tables and does not pretend people messages belong to the existing13-namespace sync protocol.

```ts
const journal = await runtime.store.nearby(runtime.api.scope!);
const nearby = await prepareNearby(runtime.api, journal, false); // online enrollment/renewal
// Later, with no Internet: prepareNearby(runtime.api, journal, true).
const inspected = nearby.inspectPairing(otherPhoneQr);
// A future screen displays both identities/codes and obtains explicit confirmation:
await nearby.service.pair(inspected.certificate, confirmedMatchingCode);
await nearby.start({ wifi: true, bluetooth: true, onPeer: showDiscoveredPeer });
await nearby.service.send(peerDeviceId, 'text', { text: 'Hello offline' });
await nearby.shares.send(peerDeviceId, 'Selected items', [
  { kind: 'task', title: 'Review notes', data: { notes: 'Chapter two' } },
  { kind: 'document', title: 'Worksheet', data: {}, fileIndexes: [0] },
], [{ uri: selectedLocalUri, name: 'worksheet.pdf', mime: 'application/pdf' }]);
const receivedCopies = await nearby.shares.copies();
// After Internet returns, under this same account:
await nearby.sync();
await nearby.dispose();
```

`start` discovers and connects only known paired device hints, with throttled connection attempts. Pair before starting, or stop/start discovery after adding another pair. Actual packets must still authenticate. An authenticated hello makes an incoming connection available for replies and drains queued messages. Closed sockets/radios clear stale links so discovery can reconnect. Discovery and media stop when the app leaves the foreground or identity changes. Individual transport factories (`wifi`, `bluetooth`) are exposed for callers managing discovery themselves; do not start duplicate owners of the same native radio. Wi-Fi allows eight simultaneous links and BLE four; larger paired lists wait for available links.

Pairing, starting calls, copying data and enabling discovery require future product controls. These methods provide those operations without building the UI. Callers can instantiate `NearbyCalls(service, await nativeRtcFactory(), newId)` and subscribe to call state. A remote invite only rings; `accept()` requests capture. Hangup/disposal stops tracks. Local ICE allows private host or `.local` candidates and rejects public, relay and STUN-reflexive candidates. No server call endpoint is used. Existing Internet call signalling remains separate.

The text journal persists before sending; a link write is not called delivery. The recipient commits the signed body before returning its signed receipt. Out-of-range messages remain pending and drain on reconnect. Text history merges by stable IDs; server edits/deletion tombstones override the local mirror after `fetchHistory(conversationId, before?)`. `history(peerUserId, conversationId?)` combines the cached server page with nearby messages without duplicates. Original nearby timestamps are retained; server sequence numbers are assigned during import.

## Generic files and copies

Each share has a versioned manifest containing selected typed snapshots and file descriptors: random file ID, display filename, MIME, size, SHA256 and fixed chunk size. The generic `snapshot` kind carries other selected app objects as data without adding executable import behavior. Files are copied into account-scoped app-private persistent storage before sending. No peer-supplied filesystem path is used. Receiver files are created under generated transfer/file IDs. Text metadata is bounded; a file frame never carries the entire file.

Wi-Fi file chunks are49,152 bytes; small-share BLE chunks are2048 bytes. The receiver requests windows of up to16 missing chunks, commits each written chunk's index, verifies every completed file's SHA256, and then marks the transfer complete. A dropped connection resumes missing ranges rather than starting the file again. A ten-second foreground retry is active only while nearby sharing is enabled. A process restart reconstructs transfer work from the durable journal and file tables. Transport packets are signed/encrypted; full file bytes are not duplicated into the chat journal.

Limits per account are ten incomplete transfers,500 retained transfers,256MiB declared retained file storage and32MiB pending text/manifest journal storage. Full capacity fails explicitly. `shares.remove(id)` removes that local transfer's staged files and retains a removal tombstone; use it to free local storage deliberately. A server copy already imported is separate. The journal, file staging and ordinary offline mirror use private app storage, without additional application-level at-rest encryption; private cryptographic keys remain in SecureStore.

Locally received selected items are immediately available from `shares.copies()` with receiver ownership and generated local identities. No server is needed to inspect their selected data or open a completed local file. Classroom bundles likewise become independent copies. Online import adds canonical Documents for raw files, Tasks/Contacts for safe basic fields and receiver-owned education shares for decks/quizzes/notes. Tasks start open without inherited alarms; contacts do not inherit outreach watchers. Other kinds remain owned snapshots in the generic copy library, preserving their selected fields without changing shared spaces, inventory, accounting or AI memories. Generated files are copied as raw files; import does not automatically parse, OCR, execute or send them to AI.

## Server API

All routes require the current authenticated account. Device enrollment is limited to five active nearby identities per account. Public keys/certificates are not login credentials.

| Route | Purpose |
| --- | --- |
| `GET /v1/people/nearby/authority` | Authenticated realm/public attestation key |
| `POST /v1/people/nearby/devices` | Enroll/renew public keys with signing proof; return certificate |
| `DELETE /v1/people/nearby/devices/{id}` | Revoke one owned nearby identity |
| `POST /v1/people/nearby/devices/check` | Check cached public device pseudonyms for revocation; returns no account/key metadata |
| `POST /v1/people/nearby/reconcile` | Import exact signed text/classroom body with recipient receipt |
| `POST /v1/share/import` | Begin/retrieve a receiver-owned generic copy from signed manifest and receipt |
| `GET /v1/share/copies` | Latest100 receiver-owned server copies |
| `GET /v1/share/import/{id}` | Owned state and missing file ranges |
| `PUT /v1/share/import/{id}/files/{file}/chunks/{index}` | Idempotent base64 chunk upload |
| `POST /v1/share/import/{id}/finish` | Validate complete files/checksums and create owned canonical records once |
| `DELETE /v1/share/import/{id}` | Remove the copy record and staged chunks; already-created owned records remain |

Text reconciliation checks both sender signature and recipient receipt against currently registered public keys. It creates a fresh direct conversation only with that two-party proof. It never restores left memberships or bypasses blocks/pending conversation consent. Sender and receiver importing the same message produces one server message ID. Generic imports belong only to the signed receiver; IDs/content hashes, chunk indices and checksums make unknown HTTP outcomes safe to retry. Finalization has an atomic claim, bounded concurrency and restart recovery. Storage uses the configured local/R2 backend; no Docker is required.

Synchronizing ordinary chat history sends its plaintext body over authenticated HTTPS and stores it in the existing people model. The nearby radio path is end-to-end encrypted; this is not a claim that synchronized server history is opaque to the server. Generic copies follow the same explicit online reconciliation rule.

## Native build and device checks

These dependencies contain native code and do not run in Expo Go: TCP socket, mDNS, BLE/Nitro and WebRTC. This project uses Expo SDK58/React Native0.88. Install dependencies through `npx expo install`; app config supplies Bonjour/local-network, Bluetooth and call permission settings via config plugins. Background BLE and audio capture are disabled. No generated `ios`/`android` project directories were hand-written.

When native testing is authorized, install `expo-dev-client` with `npx expo install expo-dev-client`, then create a development build using Expo's cloud build flow or a local native toolchain. iOS local compilation requires Xcode/macOS; cloud iOS builds can be initiated from Windows. Build and sign-in/setup/pair two phones before turning Internet off. Test same-LAN and hotspot discovery, denied permissions, Bluetooth availability, both device roles, QR/key mismatch, reconnect/resume, audio/video acceptance/hangup, app backgrounding and online import. BLE hardware and iOS background constraints vary; the implementation deliberately promises foreground operation only.

Primary references: [Expo58 reference](https://docs.expo.dev/versions/v58.0.0/), [Expo development builds](https://docs.expo.dev/develop/development-builds/introduction/), [TCP socket](https://github.com/Rapsssito/react-native-tcp-socket), [mDNS](https://github.com/balthazar/react-native-zeroconf), [BLE central/peripheral API](https://github.com/munimtechnologies/munim-bluetooth), [React Native WebRTC](https://react-native-webrtc.github.io/handbook/guides/basic-usage.html), [TweetNaCl](https://github.com/dchest/tweetnacl-js).

Validation commands: `npx tsc --noEmit`, `npx eslint . --max-warnings 0`, `npx jest --runInBand --silent` in `mobile`; focused `uv run pytest -q tests/test_nearby.py tests/test_nearby_shares.py tests/test_migrations.py` in `engine`. Native compatibility, device performance and real transport/media behavior remain unverified until that device exercise is completed.
