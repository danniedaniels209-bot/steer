# Task F2 closure map

16 November 2026. The 47 findings in [the independent review](TASK-F2-REVIEW.md) are addressed in the diagram sources. Final visual checklist is recorded in TASK-F-REVIEW.md. No application source or UI was changed during this documentation pass; Claude's runtime freeze was preserved.

Numbers below follow the original finding order. Domain-specific status lists do not replace global authentication/suspension enforcement. These corrections document actual behavior and planned recovery controls; they do not certify production or physical-device journeys.

| Findings | Corrected diagram(s) | Closure |
| --- | --- | --- |
| 1–2 | 01 | Suspended login clears/blocks access; installation registration/version/lease gate precedes onboarding. |
| 3 | 01b | Briefing 400 and non-owner S28 key-guide recovery. |
| 4–5 | 01c | Reset 403/503; Cancel/Back and expired-link resend paths. |
| 6–7 | 01d | Verify 403/422/503/network; waiting/error resend and Back. |
| 8–10 | 02 | Save and approve; rejection x icon; terminal/Recent return paths. |
| 11–12 | 06a | Staff GET/remove DELETE with 204 and error exits; PUT 401/5xx; S91 business switcher and setup-another path. |
| 13 | 06b | Visitor WS plus HTTP fallback; 4400/4401 session recovery and 1009/429 failure. |
| 14–15 | 07 | Connection decisions/cancel 429; accepted connection removal; handle submission explicitly a planned editor extension. |
| 16 | 07b | Create/send rate-limit outcomes. |
| 17 | 07c | Concurrent block 409, block/report 429. |
| 18–19 | 07d | Add STEER 409; message/job 422/429/5xx. |
| 20–22 | 07e, new 07h | Delete domain 409 removed; reaction 409/429 and edit 429; attachments moved to their own sheet. |
| 23–25 | 07f, new 07i | Revoke invitation, targeted accept, 410/429; ownership-transfer errors in 07i; invite and member-management diagrams separated. |
| 26–27 | 11, new 11e/11f | IMAP disconnect 404; account setup and compose/send separated from inbox/thread. |
| 28 | 11b, new 11f | Contacts and message sending separated. |
| 29 | 11c | Delivery lookup unavailable/404; cancel 404; refresh preserves actual status. |
| 30 | 11d | Address rotate 429; instruction PATCH 404/422; message DELETE 404/409 and saved-state recovery. |
| 31–32 | 15, new 15c | Ticket AI/resolve PATCH 422; escalation GET; assignment/priority/AI/resolve moved to 15c. |
| 33 | 16a, new 16h | Agent error categories split from run/stop/continuation. Known-run-ID limitation retained. |
| 34–35 | 16b, 02 | Preference 400/422; Recent cross-reference instead of duplicate flow; account/server paths use 16c/16d. |
| 36 | 16c | Activation/lease/clock gate before offline reads/edits/sync; Task A render already refreshed and inspected. |
| 37–38 | 16e | 413/422 before agent start; 401 sign-in; timeout/5xx uncertainty; own Groq key path alongside speech/text fallback. |
| 39 | 16f | Registration/lease heartbeat; admin routes only from S27 Admin, separate from S77 personal phones. |
| 40 | 16g | Owner-only environment Tavily keys; uses_owner_keys; non-owner keyless fallback; save 503, toggle 404. |
| 41 | 20, new 20c | Member/ownership/leave controls split from creating/joining spaces. |
| 42 | 20b | Shared item PUT 429 retains draft. |
| 43 | 21 | Cancel 429; no invented domain 403. |
| 44 | 21b | Decline 429; accept 404/409/429/network with no media capture on refusal. |
| 45 | 21c | ICE 429/503; call end 429; native controls/bot actions return to current call. |
| 46 | 22 | Meta verification challenge 429. |
| 47 | 22d | Bot configured-state gate; link-code API correctly has 400/403/422/network, no invented 429/503; configuration absent does not prevent the API from issuing a code. |

## Layout verification

The eight diagrams identified as unclear are all narrower after splitting/restructuring. Original widths come from the independent review; current values come from rendered PNGs.

| Diagram | Previous width | Current width |
| --- | ---: | ---: |
| 07e | 4660 | 2956 |
| 07f | 5545 | 3099 |
| 11 | 5054 | 3782 |
| 11b | 5009 | 3640 |
| 15 | 5552 | 4011 |
| 16a | 4740 | 3362 |
| 16b | 4899 | 4088 |
| 20 | 5964 | 3851 |

37 new/changed PNGs were rendered in this pass; the two Task A activation diagrams 16c/23 were already rendered and inspected. The [47-diagram index](CODEX-FLOWS.md) has unique links, matching editable sources and fresh PNGs within the renderer canvas bounds. Seven focused subflows are new: 07h, 07i, 11e, 11f, 15c, 16h, 20c. The shared renderer is unchanged. An interrupted crop of 07h was rerendered successfully before verification.

The user's subsequent whole-project page estimate is [SCREEN-MAP.md](../SCREEN-MAP.md): 111 proposed active mobile routes, approximately 28 sheet families, and shared states. Three Android-only phone-hands pages are deferred by the user's hold decision (114 only if resumed). This inventory covers every active engine area and is separate from the number of flow diagrams.


Scope update after freeze release: phone hands is on hold by user decision. The current [screen map](../SCREEN-MAP.md) counts **111 active pages + three deferred Android-only pages** (114 only if the deferred feature resumes).
