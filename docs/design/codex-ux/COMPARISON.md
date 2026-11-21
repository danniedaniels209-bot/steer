# Independent proposal comparison

17 November navigation follow-up: the user preferred the Codex navigation direction and requested refinements. [nav-demo.html](nav-demo.html) now demonstrates the adaptive fourth tab, STEER/People chat, the living brand mark, reachable voice, consequence-first approvals and editable shortcuts. [nav-demo-v1.html](nav-demo-v1.html) preserves the initial demo. Current Codex planning scope is 111 destinations, 30 overlays (new O30) and 19 decision entries. The comparison below records the earlier static samples and their dated checks; it does not certify every workflow in the newer navigation prototype.

Review updated after Antigravity's 18:00 completion report, 16 November 2026. **The five requested follow-up corrections are verified and closed.** Codex checked the revised text, scanned stale patterns/resource IDs and grayscale tokens, then rendered and visually inspected the new SVG. This closes the specified review findings; it is not a complete functional audit, user study, accessibility certification or approval to implement either proposal unchanged.

| Area | Codex proposal | Antigravity proposal / reviewed sample |
| --- | --- | --- |
| Visual density | A short daily overview and one main approval at a time | More simultaneous briefing, business and task information; useful for an experienced operator but needs progressive disclosure for a new user |
| Typography | Inter across functional content; Bebas Neue only for the voice display label | Four-role system using Bebas Neue, Space Grotesk, Inter and JetBrains Mono; strong hierarchy but more families to maintain |
| Materials | Restrained glass/light on hero, composer and dock; opaque reading surfaces | More specular rims and glass panels across the dashboard; needs opaque and reduced-transparency variants in actual components |
| Chat | Separates answer, completed task receipt, proposed email and run detail | Rich sales receipt and follow-up actions; revised sample now uses human-readable completed-action chips |
| Approval review | Recipient, subject, sender and full message precede Approve & send | Revised Today opens Review & decide; the main approval card now includes sender, recipient, subject, message, reason and consequence |
| Voice | Explicit natural-end submission notice, Finish & send, typing fallback | Revised sample distinguishes the last spoken reply and has an automatic-submission notice; editable capture remains a separate proposed contract |
| Monochrome fidelity | Neutral grayscale in the rendered sample | Revised SVG and visual-system hex tokens are achromatic; colored lock/mic/bell emoji were replaced by vector glyphs and the Today header now fits |
| Evidence | 111 page IDs checked exactly once; 29 overlay contracts; tool schemas and source declaration appendices | Broad screen descriptions and 28 sheet families; the five requested route, transaction, capability and visual corrections are checked and closed |

Evidence files: [Codex rendered sample](codex-comparison.png), [Antigravity final reviewed snapshot](antigravity-comparison-reviewed.png), [initial Antigravity snapshot](antigravity-comparison.png), [Antigravity original SVG](../antigravity-ux/comparison-sample-preview.svg), [Antigravity specification](../antigravity-ux/README.md). Snapshots are stored here for comparison; Antigravity's original files were not edited by Codex. Final reviewed SVG SHA-256: `e3ff363d7a3d32ad1ff64b7c601505e0be9e68222952675e2380f6d05c6fe581`. The two proposals use different example content, so this is a layout/content-hierarchy comparison, not a controlled timing experiment.

## Follow-up findings: all five closed after the 18:00 revision

1. **Onboarding paths — resolved:** Uses `GET /v1/onboarding` and `POST /v1/onboarding/finish`; stale status/complete paths are absent.
2. **Update IDs — resolved:** Opportunity-watch and event PATCH references now include `{watch_id}` and `{event_id}`.
3. **Held-cart editing guarantee — resolved:** Inspect is read-only; confirmed Complete sale and Cancel hold remain supported. In-place editing/deposit transfer is explicitly a backend transaction gap, with no promise that two separate writes cannot double-bill.
4. **Manual/AI distinction — resolved:** README explains that direct invocation avoids agent orchestration while AI-backed tools still require provider/model access.
5. **Visual issues — resolved:** Both inspected files contain 23 distinct six-digit hex tokens and zero non-neutral values. Vector glyphs replace colored emoji. The re-rendered Today header shows the greeting and shortcuts without overlap; voice clearly distinguishes Finish & send from Cancel / Close.

Other apparent mismatches from a static path scan were discarded where a parent router adds the authentication prefix or a concrete action legitimately matches a parameterized route. No live HTTP/provider/native behavior was tested. Closing these five findings does not certify every control in 111 proposed screens.

## Source findings sent back for correction

1. Held carts use `/v1/shop/carts`, `/hold`, `/{id}/resume`, `/{id}/cancel`; an assumed `/held-carts` GET/DELETE is incorrect. The resume mutation completes a sale. Opening/reviewing a cart must not execute it.
2. Direct/manual operation removes agent orchestration; it does not remove the model/provider dependency of AI-backed helpers, image generation or summarization.
3. S99's current voice session submits at natural speech end. A future editable transcript gate must be a separate deliberate capture contract, not a second submission step after execution.
4. An approved marking draft records a gradebook result; it is not a broadcast of exam answers or a notification to students/parents. Window-based sealed-answer visibility is a separate policy.

Codex's own draft was corrected during this source review for marking-release semantics, exact flashcard rating values and personal device sign-out. Static samples were rendered and inspected; a voice/control overlap and a hidden chat link were corrected before this comparison. Neither preview has live actions or validated native behavior.

## Recommended next selection step

Use Codex's readable consequence-first flow as the baseline for review, and evaluate Antigravity's richer operational summaries as optional expanded sections. This is a design recommendation, not measured usability evidence or a final merged selection. Keep both independent proposals until the same scenario walkthroughs in [the overlay document](OVERLAYS-AND-DECISIONS.md) have been compared.

Before choosing a final UI, review one dense shop/payment form and an enlarged-text approval view, along with first task, denied microphone permission, missing SMTP setup, uncertain send, held cart completion, partial PO receiving and offline conflict recovery. A polished four-screen sheet alone cannot validate all 111 destinations.
