# 90 · Decision tables

Owner: Claude; Codex and Antigravity add theirs from D30 (Codex) and D60 (Antigravity) upward.
Format: Condition | Shown to the user | Primary action | Other actions | Never.

### D01 · Sign-in failed
| Condition | Shown | Primary | Other | Never |
|---|---|---|---|---|
| 401 | "Email or password is wrong" | Try again | Forgot password → N01 | say which one was wrong |
| 429 | G09 countdown | Try again after | — | lock the account in the app |
| Offline | "Signing in needs internet" | Try again | Server S4 | sign in from cache for a new account |
| 403 suspended | G04 | Contact support | Sign out | show account data |

### D02 · Email already used (S3)
| An account exists | "An account with this email exists" | Sign in instead → S2 | Forgot password → N01 | reveal anything else |

### D03 · Leaving with unsaved changes
| Changes not saved, no draft store | "Discard your changes?" | Keep editing | Discard | discard silently |
| Item has a draft store (messages, notes) | auto-save, toast "Draft saved" | — | — | ask |

### D04 · Changing server
| Signed in on the old server | "You'll be signed out of the current server" | Change and sign out | Cancel | keep the old account's data visible |

### D05 · Reset link expired or used
| Token invalid | "This link expired" | Send a new link → N01 | Back to S2 | show who the account is |

### D06 · Destructive action (delete, cancel task, forget memory, revoke, rotate address)
| Undo available | toast with Undo (4 s) | — | Undo | confirm dialog |
| No undo | "This can't be undone" + exact item | Delete | Cancel | default focus on Delete |
| Very destructive (forget all memory) | type the word to confirm | Delete | Cancel | one-tap |

### D07 · Outcome not confirmed (send, call, payment, refund, publish)
| Server says unknown / timeout | "We couldn't confirm it finished" + what was attempted | Check status → N09/N21 | Contact support | Retry before status is checked; show it as Done |
| Status now confirms failure | "It did not go through" | Try again | Edit first | retry automatically |
| Status confirms success | normal Done | — | — | — |

### D10 · AI needed but no key (not the owner)
| No key for the provider | O-KEY with that provider's steps | Save and test | Later (tool stays, draft kept) | use the owner's server keys |
| Key rejected / used up | "Your key was rejected / credits used up" | Open My AI keys → S28 | Try another key | hide the cause |
| Offline | G06 | Keep draft | Try again | — |

### D11 · Permission needed (camera, mic, notifications, contacts, nearby radios)
| First use | O-PERM reason, then the phone's prompt | Continue | Not now | ask at first open |
| Denied before | "Turn it on in phone settings" | Open settings | Not now | ask again in a loop |

### D12 · When the later setup questions are asked
| First briefing offered | quiet hours + briefing time | Save | Later | block the briefing |
| First approval appears | autonomy preset with examples | Choose | Keep Careful | skip the explanation |
| First draft written by STEER | writing voice (optional) | Save | Skip | — |

### D13 · Reading aloud
| Natural voice on and works | Fish Audio MP3 | — | Stop | — |
| Off, or 503 use_phone_voice, or any error | phone's own voice | — | Stop | silent failure |

### D14 · Regenerate today's briefing
| One exists | "Replace today's briefing?" | Replace | Cancel | replace silently |

### D15 · Answer to STEER's question no longer needed
| 409 already answered / not waiting | "Already answered" + open the continued job | Open job → N09 | Back | send twice |
| 422 not one of the options | message under the options | Choose again | Type your own (if allowed) | — |

### D16 · A job failed (error_code)
| no_internet / provider_down / rate_limited / usage_limit / keys_rejected / model_unavailable / no_keys | plain sentence per code | Try again (or the setup it needs: S28) | Edit the request | raw error text |
| stopped_loop / max_steps | STEER's own explanation | Continue | Change the request | hide partial work |

### D17 · Let STEER finish the rest on its own (O-PLAN)
| Remaining steps are reversible | applies at once | — | Turn off | — |
| Any remaining step sends, pays, books, deletes | still goes to approval; text says so | — | — | skip approval |

### D18 · Voice leads to an action
| Spoken request is a question | sent on pause | — | Close | — |
| Spoken request becomes an action | transcript with names/amounts highlighted | Looks right → approval card | Edit text | queue it without showing the transcript |

### D19 · Offer to stop asking (approval fatigue)
| Same low-risk kind approved 2–3 times in a row | suggestion card | Record automatically | Keep asking | offer it for sending, paying, deleting, inviting, blocking, ringing |

### D20 · Approval tiers
| Reversible, stays inside STEER | one tap Approve + Undo | Approve | Edit, Reject | — |
| Leaves STEER or can't be undone (send, pay, publish, ring, invite, block, delete, release grades) | exact content + inline second confirm | Yes, do it now | Edit, Reject | Approve all; hide the content |

### D21 · Changing autonomy preset
| Preset differs from current | list of areas that will change | Apply | Cancel | change silently |


---------------------------------------------------------------------------------------------------------------------
## Codex decisions (D30–D59: People, communications, care, settings and admin)

### D30 · Call route, ringing and media eligibility
| Condition | Shown | Primary | Other | Never |
|---|---|---|---|---|
| Agent-prepared call not yet approved | exact people, audio/video and route | Approve | Edit, Reject | ring anyone or open mic/camera |
| `auto`, one recipient, paired active same Wi-Fi/hotspot | "Calling nearby" | Start nearby invite | Use internet | claim Bluetooth carries media |
| `auto` without eligible nearby peer, or group call | "Calling over internet" | Start internet signalling | Cancel | fail merely because nearby is unavailable |
| explicit `nearby`, Bluetooth-only or peer not active on Wi-Fi/hotspot | "Calls need the same Wi-Fi or a hotspot" | Use internet | Open Nearby setup, Cancel | silently change the requested route |
| explicit nearby group | "Nearby group calls aren't available yet" | Use internet | Cancel | start an unsafe partial group |
| recipient has not accepted | Ringing / invited | Cancel or Decline | — | create media or expose signalling to non-acceptors |

### D31 · People membership and role changed
| Condition | Shown | Primary | Other | Never |
|---|---|---|---|---|
| Active authorized member | current role and allowed controls | Continue | Back | rely only on a cached role |
| Message request not accepted / viewer role | why reply or edit is unavailable | Accept request / Ask an owner | Back | send or mutate anyway |
| Role changes while a form is open | "Your access changed" + retained safe draft | Reload permissions | Copy draft, Back | submit with the old role |
| Removed, blocked, suspended or conversation no longer shared | G08 / safe parent list | Back to parent | Report if applicable | reveal former private content |

### D33 · Nearby pairing, transport and import integrity
| Condition | Shown | Primary | Other | Never |
|---|---|---|---|---|
| Peer not paired | who must verify the code | Pair in O25 | Cancel | transfer before mutual verification |
| Active same Wi-Fi/hotspot | sender, receiver, items and total size | Review manifest in O26 | Cancel | send an unreviewed selection |
| Bluetooth-only or item exceeds BLE-safe limit | "Use the same Wi-Fi or a hotspot" | Wait / connect Wi-Fi | Cancel | imply a large transfer or call can continue over Bluetooth |
| Transfer interrupted | verified completed ranges | Resume | Cancel | restart completed chunks without need |
| Hash/signature fails or sender identity changed | "This transfer could not be verified" | Reject | Pair again | import the payload |

### D34 · Missing service, key or sender and safe return
| Condition | Shown | Primary | Other | Never |
|---|---|---|---|---|
| Email sender/account missing | G11 with the needed account/sender | Set up N18/N19 | Not now | discard the draft |
| Telegram/channel missing | G11 with the named service | Set up N15/N35 | Not now | claim the message was sent |
| AI/search key missing or rejected | provider-specific reason | Set up S28/S76 | Choose another key, Later | expose or reuse another person's secret |
| Setup succeeds | retained task/draft summary | Return and continue | Review first | restart at an unrelated root |
| Setup cancelled or fails | retained task/draft | Keep editing | Try setup again | loop the person back into setup |

### D35 · Offline write, stale data and sync conflict
| Condition | Shown | Primary | Other | Never |
|---|---|---|---|---|
| Cached read is safe | Offline + last-updated time | Read cached data | Retry | show it as live |
| Online-only write attempted offline | G06 and retained edits | Keep draft | Try again | queue a consequential send/admin write silently |
| Server version conflicts with local edit | both versions and timestamps in O35 | Keep server / save as new copy | Copy text | auto-merge identity, role, money or security fields |
| Server record was deleted or access revoked | G08 parent state | Back to parent | Save local text as a new draft where safe | resurrect the deleted/revoked record |

### D36 · Security or admin action that removes access
| Condition | Shown | Primary | Other | Never |
|---|---|---|---|---|
| Revoking a key or another phone/session | exact target and affected access | Revoke / Sign out | Cancel | use vague "device" or "key" copy |
| Revoking the current phone/session | "You'll return to sign in on this phone" | Sign out this phone | Cancel | leave account-scoped cache visible |
| Platform-admin write | exact user/service/action plus fresh role check | Confirm | Cancel | treat a visible Admin entry as authorization |
| Role lost before confirm | G07 | Close admin stack | — | submit the stale action |
| Outcome unknown | D07 | Check status/audit | Contact support | repeat the destructive write blindly |

### D37 · Target removed, revoked or no longer visible
| Condition | Shown | Primary | Other | Never |
|---|---|---|---|---|
| Record removed or link stale | G08 without private details | Back to parent | Refresh | leave a dead detail screen interactive |
| Membership/device/key revoked while open | what access changed | Close to safe parent | Copy unsent personal draft where safe | continue showing protected content |
| Deep link target belongs to another scope | "This item isn't available here" | Open correct parent | Switch account only through access flow | infer or reveal the other scope |

### D38 · Support internal note versus customer reply
| Condition | Shown | Primary | Other | Never |
|---|---|---|---|---|
| Internal note selected | persistent "Staff only" label | Save note | Switch to Reply, Cancel | send it to the customer |
| Customer reply selected | customer, channel and exact body | Review in O-CONFIRM | Switch to Note, Edit | send without showing recipient/channel |
| Mode unclear after restoring a draft | "Choose who should see this" | Choose Reply or Staff only | Cancel | guess from the previous mode |
| Delivery outcome unknown | D07 / N21 | Check status | Return to ticket | duplicate the reply |


---------------------------------------------------------------------------------------------------------------------
## Antigravity Decisions (D60–D89: Commerce, Money, Learning, and Tools)

### D60 · Out of stock item added to POS cart (S24) or order fulfilled (S89)
| Condition | Shown | Primary | Other | Never |
|---|---|---|---|---|
| Stock is 0 or insufficient | "Only N in stock (needs M)" | Allow backorder / back-office adjustment | Cancel item | add negative inventory silently |
| Batch has 0 remaining | "Selected lot batch is depleted" | Select newer FEFO batch | Restock batch | sell depleted batch |

### D61 · Customer credit limit exceeded on checkout (S24, S26)
| Condition | Shown | Primary | Other | Never |
|---|---|---|---|---|
| Total balance would exceed limit | "Exceeds credit limit by $X" | Require cash/card for excess | Request owner override | extend credit silently |
| Customer has 60+ days overdue balance | "Account overdue (N days)" | Collect past debt first | Cash only | approve new credit sale |

### D62 · Expired lot batches detected (S85, S24)
| Condition | Shown | Primary | Other | Never |
|---|---|---|---|---|
| Batch expiry date is in past | "Batch #B expired on YYYY-MM-DD" | Mark as waste / write-off | Select valid batch | sell expired perishable goods |
| Batch expiring within 7 days | "Expiring in N days" badge | Apply clearance promo | Proceed | hide expiry warning |

### D63 · Resuming expired held cart (S88)
| Condition | Shown | Primary | Other | Never |
|---|---|---|---|---|
| Cart held longer than policy (e.g. >24h) | "Held cart expired; items released" | Re-check live stock & resume | Cancel cart | sell released items without stock check |
| Customer deposit paid on held cart | "Deposit $X recorded" | Apply deposit to resume sale | Refund deposit | forfeit deposit without notice |

### D64 · Changing product retail price (N30, S25)
| Condition | Shown | Primary | Other | Never |
|---|---|---|---|---|
| Price change entered | "New price $X (was $Y) · Reason required" | Save with audit reason | Cancel | change retail price without audit log |
| Price drops below wholesale cost | "Price is below cost ($Z) · Negative margin" | Confirm below-cost sale | Adjust price | allow loss-leader without confirmation |

### D65 · Register shift cash count variance (N32, S84)
| Condition | Shown | Primary | Other | Never |
|---|---|---|---|---|
| Counted cash matches expected cash | "Cash balanced ($0.00 variance)" | Close shift & print Z-report | Back | — |
| Counted cash != expected cash (over/short) | "Variance: -$X.XX short (expected $Y, counted $Z)" | Explain discrepancy & close | Re-count drawer | close shift silently hiding variance |

### D66 · Category budget limit exceeded on new expense (S32, S33)
| Condition | Shown | Primary | Other | Never |
|---|---|---|---|---|
| Expense exceeds monthly budget | "This expense puts Groceries $X over budget" | Log anyway | Edit amount / category | block user from recording real expense |
| Budget reaches 80% threshold | Warning alert bar | Acknowledge | Adjust budget ceiling | spam repeated modal dialogs |

### D67 · Exam revision plan calendar slot clash (S36, S42)
| Condition | Shown | Primary | Other | Never |
|---|---|---|---|---|
| Revision slot clashes with existing event | "Clashes with 'Meeting with Bob' at 14:00" | Find next free slot | Allow conflict | overwrite existing calendar event |
| Daily study hours limit exceeded | "Exceeds daily target study hours" | Rebalance across next days | Proceed | cram unspaced study days |

### D68 · Classroom live room closed or PIN invalid (S38)
| Condition | Shown | Primary | Other | Never |
|---|---|---|---|---|
| PIN not found or expired | "Classroom code #A7X9K2 not found" | Try code again | Scan QR | join random session |
| Teacher closed live session | "Teacher has ended this session" | View released results | Back to Study | submit answers after session close |

### D69 · Exam quiz timer expired during assessment (N27)
| Condition | Shown | Primary | Other | Never |
|---|---|---|---|---|
| Timer hits 00:00 | "Time expired · Auto-submitting answers" | Auto-submit current answers | — | allow continued editing after timeout |
| Network disconnects during live quiz | "Offline: answers cached locally" | Reconnect & sync | Wait | discard student answers |

### D70 · Voiding a completed sale vs issuing refund (S87, N31)
| Condition | Shown | Primary | Other | Never |
|---|---|---|---|---|
| Sale in current shift with no refunds | "Void entire sale and restore inventory?" | Void transaction (approval) | Issue line refund | void sale after shift is closed |
| Shift already closed or partial return | "Shift closed; must process return" | Process line refund | — | void closed-shift sales |

### D71 · Releasing marked grades to students (S83, S69)
| Condition | Shown | Primary | Other | Never |
|---|---|---|---|---|
| Teacher clicks Release Grades | "Release grades for N students? Cannot be undone." | Release grades now (approval) | Keep in review | publish individual grades without teacher gate |
| Student average drops below threshold | "Student falling behind alert (<60%)" | Draft parent progress message | Acknowledge | publicly display failing status |

### D72 · Web scrape blocked or robots.txt disallowed (S75)
| Condition | Shown | Primary | Other | Never |
|---|---|---|---|---|
| robots.txt disallows path | "Robots.txt disallows automated scraping" | Open original link in browser | Cancel | bypass robots.txt or spoof headers |
| 429 rate limit from website | G09 countdown timer | Retry after delay | Cancel | hammer server with retry loop |
