# STEER backend security review

Reviewed by Codex on 2026-11-13. Scope: `engine/src/steer/llm/`, `agent/`, `search/`, and `coderun/`. Line references are a snapshot of the code at review time; other agents may subsequently apply fixes. **The reviewed modules were not modified by this task.** Findings below are not a claim that the whole application has been audited or is production-ready.

Verification used temporary databases/canary files, synthetic credentials, fake model replies, and httpx MockTransport. No real secrets were inspected and no private-network or provider requests were made. Reproduction output is summarized beside each finding. New auth, deployment, sync, Telegram, other engines, and third-party packages were not comprehensively audited here.

## Findings and recommended order

The original snapshot below preceded Claude's 12:17 fixes. Codex independently rechecked those fixes afterward: the specific private-redirect reproduction is now blocked before the private request, and concurrent approval claims now have one winner. The original three Python-runner examples are blocked, **but the runner is still bypassable** through `io.FileIO` and the guard function's exposed `_real_import` global. Historical line references are retained below; current bypass references are included under S1.

| ID | Severity | Finding | Verification / latest status |
|---|---|---|---|
| S1 | Critical | Python runner permits host-file access and guard bypass | Still open after first mitigation; new bypasses reproduced |
| S2 | High | SSRF protection checks redirect destinations after requests | Original redirect path fixed and independently rechecked; DNS/egress hardening remains |
| S3 | High | Approval claim is not atomic; one approval can be claimed twice | Atomic claim fix independently rechecked; external idempotency/crash recovery still needed |
| S4 | Medium | Provider errors are not redacted before status/log propagation | Reproduced with synthetic echoed key |
| S5 | Medium | Code runner buffers unbounded output/memory before truncation | Code-path inspection |
| S6 | Medium | Runtime tool filter is advertisement only, not an execution allowlist | Reproduced with harmless fake tool |
| S7 | Medium | Untrusted history/context can occupy system-instruction positions | Confirmed by code-path inspection; exploit outcome model-dependent |

S1, S2 and S3 should be resolved before exposing these features to untrusted users or connecting real consequential delivery/payment adapters. S4 is also important before configuring actual production secrets. Severity assumes a network-accessible multi-user service; local developer-only use reduces exposure.

## S1 — Python runner does not isolate filesystem, imports, processes, environment, or network

**Locations:**

- `C:\Users\USER\steer\engine\src\steer\coderun\service.py:32` — `_guarded` trusts a caller-supplied globals dictionary.
- `C:\Users\USER\steer\engine\src\steer\coderun\service.py:41` — `_guarded_open` blocks selected write modes but allows arbitrary read paths.
- `C:\Users\USER\steer\engine\src\steer\coderun\service.py:55` — unrestricted `exec` with normal builtins/object introspection available.
- `C:\Users\USER\steer\engine\src\steer\coderun\service.py:99` — child process has server OS permissions and inherited environment; `-I -S` is Python isolation from environment/import setup, not an OS sandbox.
- `C:\Users\USER\steer\engine\src\steer\coderun\tools.py:10` — tool is AUTO and its description promises “No network, no files.”

**Reproduced safely:** `CodeRunner.run('result = open(INPUT).read()', temp_canary_path)` returned the canary. `result = __import__('os', {'__name__': 'stdlib'}).getpid() > 0` returned true despite `os` not being allowlisted. `import io; result = io.open(INPUT, 'w').write('review-only')` created a file inside the review temp directory.

**Recheck after Claude's first mitigation:** the above three examples now return errors. However, `import io; result = io.FileIO(INPUT, 'r').read().decode()` still returned the temporary canary, and `result = __import__.__globals__['_real_import']('os').getpid() > 0` still returned true. The installed Python import guard is a Python function whose globals expose the original importer. Relevant current locations are `coderun/service.py:31` (`_real_import`), `:38` (guard function), `:45` (exposed builtin replacement), and `:49` (only `io.open` patched, not all I/O capabilities). No real server files, environment secrets, or external network were inspected. This demonstrates why further in-process monkey patches should not be described as a complete sandbox.

**Impact:** user-supplied/AI-generated Python can operate with the backend account's privileges. Readable `.env`, provider configuration, user documents and database files may be exposed; import bypass permits additional host capabilities. The source already says this runner is not for hostile code, but that caveat is not enforced at the AUTO tool boundary. A separate process plus wall-clock timeout does not create a security boundary.

**Fix:** disable server-side `run_python` for untrusted deployment until it runs in a real isolation boundary (container/VM with unprivileged identity, no host mounts, empty/minimal environment, blocked egress, process/memory/CPU limits), or move limited calculations into an appropriately isolated client runtime. Prefer the existing deterministic calculation tools for money. Removing `os` from the import list, patching `open`, or AST filtering alone is not a sufficient sandbox. Ensure child processes cannot inherit signing/provider secrets.

**Regression checks:** temporary host canary cannot be read or modified; inherited synthetic environment secret is inaccessible; forbidden network/process capabilities are blocked independently of Python guards; timeouts terminate the whole process group.

## S2 — Redirect-based SSRF occurs before the destination check

**Locations:**

- `C:\Users\USER\steer\engine\src\steer\search\service.py:30` — shared HTTP client follows redirects automatically.
- `C:\Users\USER\steer\engine\src\steer\search\scraper.py:139` — scraper-created client also follows redirects.
- `C:\Users\USER\steer\engine\src\steer\search\scraper.py:143` — validates the original URL.
- `C:\Users\USER\steer\engine\src\steer\search\scraper.py:145` — opens a stream, following redirects.
- `C:\Users\USER\steer\engine\src\steer\search\scraper.py:147` — checks the final destination only after the request happened.

**Reproduced without network:** MockTransport served a redirect from `https://public.example/start` to `http://127.0.0.1:8123/private`. Recorded requests included both URLs before `ScrapeError` rejected the final response. The guard therefore stops returning some content but does not stop the private request. Intermediate private redirects that eventually return to a public URL are another reason final-only validation is insufficient.

**Fix recheck:** Claude changed clients to `follow_redirects=False` and validates each redirect hop before requesting it. The same synthetic redirect handler now records only the public URL; the private URL is never requested. This verifies the reported redirect path, not every SSRF edge case or deployment egress policy. The current implementation probes with HEAD and rejects unexpected GET redirects, which is conservative and may reject some otherwise legitimate pages.

**Impact:** an authenticated caller, or a malicious search result followed by the agent, can make the server contact loopback/private services. Even a GET may expose data or affect badly designed local endpoints. DNS lookup in `is_private_host` is also separate from HTTP connection resolution: DNS rebinding/TOCTOU remains a concern, inferred from that design rather than tested here.

**Fix:** disable automatic redirects and validate every resolved Location before sending; cap redirect hops; accept only HTTP(S); reject userinfo and disallowed ports where appropriate. Pin/validate the actual connected address using a safe transport or network egress proxy; reject all non-public addresses, including mapped IPv6 and link-local metadata endpoints. A preflight DNS check alone cannot guarantee the connected endpoint. Apply independent egress policy as defense in depth.

**Regression checks:** fake private redirect target is never requested; each intermediate hop is checked; DNS rebinding does not permit a private connection; loopback/private/link-local IPv4/IPv6 are covered.

## S3 — Concurrent approval requests can both claim a pending action

**Locations:**

- `C:\Users\USER\steer\engine\src\steer\agent\approvals.py:29` — `_claim` reads the row with no lock/CAS.
- `C:\Users\USER\steer\engine\src\steer\agent\approvals.py:34` — checks the in-memory `pending` value.
- `C:\Users\USER\steer\engine\src\steer\agent\approvals.py:36` — writes the new status without a conditional predicate.
- `C:\Users\USER\steer\engine\src\steer\agent\approvals.py:46` — invokes the consequential handler after claiming.

**Reproduced safely:** two real sessions against a temporary SQLite database were synchronized after reading the same pending request. Both `_claim(..., 'approved', ...)` calls completed successfully. Output: `APPROVAL_DOUBLE_CLAIM 2 successful claims for one pending request`. No external action was invoked.

**Fix recheck:** Claude replaced the claim with a conditional UPDATE at `agent/approvals.py:33` and a rowcount check at `:41`. Two concurrent claims now produce exactly one successful `ApprovalRequest` and one rejection in the temporary-database reproduction. External idempotency and crash recovery are separate remaining requirements; the CAS fix does not establish exactly-once delivery/payment semantics.

**Impact:** simultaneous taps/retries, two devices, or a malicious client can execute a consequential action twice once real send/pay/book adapters are connected. Current messaging is a stub, so the reproduction does not claim that a real payment or email was sent twice. Independent of that future adapter, the approval claim already fails its once-only boundary. Crashes between execution and final result storage can also leave an ambiguous approved state.

**Fix:** use an atomic `UPDATE ... WHERE id=:id AND user_id=:user AND status='pending'` and require exactly one affected row, or an equivalent portable transaction/locking strategy. Persist a distinct executing state and an idempotency key. External adapters must honor that key; a DB transaction alone cannot provide exactly-once external effects. Define crash recovery and reconciliation before retrying uncertain actions.

**Regression checks:** concurrent approve/approve and approve/reject races have one winner; handler invoked at most once; cross-user claims fail; replayed decisions cannot re-execute; crash/recovery cases preserve the external idempotency key.

## S4 — Provider error text can leak credentials through exceptions, status, and activity

**Locations:**

- `C:\Users\USER\steer\engine\src\steer\llm\gateway.py:226` — copies the provider body to `detail` without redaction.
- `C:\Users\USER\steer\engine\src\steer\llm\gateway.py:232` — passes that text into key state on authentication failure (also the 402 path at line 237).
- `C:\Users\USER\steer\engine\src\steer\llm\keys.py:137` — stores it in `disabled_reason`.
- `C:\Users\USER\steer\engine\src\steer\llm\keys.py:151` — includes the reason in global pool status.
- `C:\Users\USER\steer\engine\src\steer\agent\runtime.py:175` — serializes gateway exception text into a persisted run error (and run-finished activity).

**Reproduced with a synthetic key:** a MockTransport 401 response echoed the fake credential. The complete fake value appeared in both `str(AllProvidersFailed)` and serialized `gateway.status()`. This proves missing redaction; it does **not** establish that NIM/OpenRouter actually echo keys in real errors. Provider errors may also contain request/user content, and arbitrary compatible endpoints can be configured.

**Impact:** provider-controlled text crosses into application logs/results and the authenticated gateway status endpoint. Global status is not per-user, so a provider failure caused by one user can reveal diagnostic content to another. Masking the normal key field does not sanitize the error reason.

**Fix:** redact all configured secrets and authorization-like material before creating Attempt/error/status/log records; allowlist non-sensitive status/error fields instead of retaining arbitrary bodies. Separate operator diagnostics from ordinary user-visible status. Use non-secret opaque key IDs. Bound and sanitize error content and avoid logging user prompts/provider bodies by default.

**Regression checks:** an error echoing a synthetic key never exposes it in returned exceptions, status, agent runs, or activity; another user's error content is not included in global user-facing metadata.

## S5 — Output truncation occurs after unbounded memory allocation

**Locations:**

- `C:\Users\USER\steer\engine\src\steer\coderun\service.py:57` — `StringIO` buffers all guest stdout/stderr (post-mitigation snapshot).
- `C:\Users\USER\steer\engine\src\steer\coderun\service.py:70` — `getvalue()[-20000:]` truncates after capture.
- `C:\Users\USER\steer\engine\src\steer\coderun\service.py:111` — `communicate` accumulates the subprocess output in parent memory.

**Evidence:** code inspection; no memory-exhaustion load was attempted. A guest can allocate large values or print rapidly before the wall-clock timeout. The returned `result` is also not size-bounded before JSON encoding. Guard bypass from S1 can reach the real stdout and defeat the guest's final output slice entirely.

**Impact:** one or several requests can exhaust child/server RAM or disk/process resources. The timeout is not a memory/output quota. After S1 is fixed, bounded I/O is still necessary at the sandbox interface.

**Fix:** enforce OS/container memory/process/CPU limits and bounded streaming output/result size. Kill the entire guest process group at limits/cancellation. Reject oversized code and input JSON before spawning. Apply per-user concurrency/usage budgets. For web fetches, also hard-bound each received/decompressed chunk before appending: `scraper.py:152` appends before checking its cap, so that cap is not a strict memory guarantee either.

## S6 — `tool_names` does not restrict execution

**Locations:**

- `C:\Users\USER\steer\engine\src\steer\agent\runtime.py:149` — filters tools advertised to the model.
- `C:\Users\USER\steer\engine\src\steer\agent\runtime.py:164` — passes every returned call to `_handle_call`.
- `C:\Users\USER\steer\engine\src\steer\agent\runtime.py:192` — looks up the name in the whole registry.

**Reproduced safely:** a registry contained `visible` and `hidden` harmless tools. A fake model requested `hidden` during `run(..., tool_names=['visible'])`; its handler executed and the run completed.

**Impact:** callers cannot use a narrowed tool list as a capability boundary. This does not bypass a tool's existing `Permission.APPROVAL`; it bypasses only the run-specific filter. The main API currently advertises all tools, but specialized engines/workflows may reasonably expect a restricted list to be enforced. This is why the live smoke harness removes all non-calculator entries from its temporary registry instead of relying on `tool_names` alone.

**Fix:** persist the allowed-name set per run and reject every call outside it before registry lookup/execution/approval creation. Document whether an empty list means no tools. Do not trust model compliance with the advertised schema as authorization.

## S7 — Caller history and retrieved memory can be treated as system instructions

**Locations:**

- `C:\Users\USER\steer\engine\src\steer\agent\runtime.py:118` — appends gathered context verbatim into the system prompt.
- `C:\Users\USER\steer\engine\src\steer\agent\runtime.py:147` — appends arbitrary caller-provided role/content dictionaries without role validation.
- Related input: `C:\Users\USER\steer\engine\src\steer\api\core.py:38` accepts arbitrary history dictionaries.

**Evidence:** confirmed dataflow through the source. A supplied history entry can have role `system`/`developer`; saved/retrieved text is placed at instruction priority instead of clearly separated as untrusted facts. Whether this changes a real model's behavior is model-dependent and was not live-tested. This does not defeat deterministic approval checks by itself.

**Impact:** imported documents, messages, compromised memory, or crafted clients may redirect the agent toward unwanted AUTO actions, data exfiltration through otherwise allowed tools, or S1. Relying on the system prompt to keep all AUTO tools safe is insufficient.

**Fix:** validate allowed history roles/shapes and reject client-supplied system/developer instructions and forged tool events. Reconstruct trusted conversation history from server-owned run records where possible. Place retrieved material in explicit untrusted-data blocks/messages, preserve provenance, and keep tool permissions enforced in code. Treat memory updates from external content as data with user controls, not policy updates.

## Additional deployment notes (not extra proven vulnerabilities)

- The new auth engine defaults to development mode intentionally; public deployments must explicitly set `STEER_AUTH_MODE=prod` and a strong secret. Its memory-only email+IP limiter is per worker, not distributed. Password recovery, email verification and MFA are not implemented.
- The current production PostgreSQL direction still needs the async driver and a migration strategy; SQLite tests do not prove PostgreSQL behavior or isolation semantics.
- `llm/providers.py:138` merges file and environment keys without deduplicating the same underlying secret. This can double-count local rate budgets and cause provider throttling; it is not a way to increase actual provider limits.
- Gateway failover may send user content to a different configured provider. Make provider consent/retention rules explicit rather than assuming OpenAI-compatible formatting means identical privacy behavior.
- Review application-wide request limits, upload limits, egress policy, tenant isolation, secret storage, log retention and adapters before production. These were not comprehensively tested in this limited review.

## Handoff

Claude owns the reviewed modules and should apply fixes. S1-S3 were reported in the shared chat immediately after reproduction. Re-run targeted regression checks and the full offline suite after fixes; do not interpret this report as independent verification of later changes.
