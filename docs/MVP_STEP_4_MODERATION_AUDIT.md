# MVP Step 4 Moderation Audit

Established: 2026-12-31  
Scope: Step 4 of [MVP Phase 1 Starter Plan](MVP_PHASE_1_STARTER_PLAN.md), following [Step 3 sign-off](MVP_STEP_3_ACCESS_POLICY_AUDIT.md). Product rules come from [MVP Product Memory](MVP_PRODUCT_MEMORY.md).

## Summary and resume point

- Execution: **10/10 passed; 0 failed; 0 blocked; 0 not tested.**
- Step 4 and supplemental refresh fixtures were removed after user-confirmed UI checks.
- Record actual requests, statuses, before/after row checks, fixture IDs, and UI observations. Static review alone does not count as a pass.
- Keep notification delivery stopped during local tests; inspect queued work without sending real messages.

## Known design gap to resolve

The former `workshop_response_acceptance` boolean used `0` for both an unreviewed free response and an intentional decline. The new migration adds `moderation_status` with pending/approved/declined values. Legacy `0` rows were backfilled as pending because their history is unknowable; they remain hidden until an admin intentionally reviews them. The acceptance flag stays synchronized for existing analytics and AI readers.

## Test matrix

| ID | Surface | Action | Expected result | Evidence | Status |
| --- | --- | --- | --- | --- | --- |
| M4-001 | API/DB | Submit a new open free-response prompt | Response starts pending/unreviewed, invisible to public analytics; owner cannot revise until declined. | Prompt 157 created response 1902 as pending/0; immediate second POST returned 409. | PASS |
| M4-002 | API | Participant/guest tries to moderate another response | Denied before status, notification, or analytics changes. | Participant 68 PATCH of response 1902 returned 403; state stayed pending. | PASS |
| M4-003 | API/DB | Admin declines a pending/approved response | Explicit declined state persists; repeat request is idempotent and does not duplicate notice. | Admin 67 PATCH returned changed=true, then changed=false on repeat; one queued job observed in isolated local API. | PASS |
| M4-004 | API/DB | Owner revises their declined response while module is open | Same response row updates once and returns to pending; another immediate revision is denied. | Owner POST returned 201 revised=true on row 1902, pending/0; immediate retry returned 409. | PASS |
| M4-005 | API/DB | Owner revises a declined response after module enters processing | Denied with content and state unchanged. | Module 115 briefly set processing; POST returned 409, response unchanged; module restored open. | PASS |
| M4-006 | API/DB | Admin approves, declines, and reopens a response | Each state is clear and intentional; only approved content reaches public/community analytics. | Admin PATCH sequence approved→declined→pending synced acceptance 1→0→0. With approved row 1903 and pending row 1902, participant GET returned only 1903; admin GET returned both. | PASS |
| M4-007 | AI input/data | Check eligible AI input selection against mixed response states | Only approved responses are selected; pending and declined content stays out. No live OpenAI call during validation. | Ran the exact approved-only response query used by `runPromptAIAnalysis` for prompt 157. It returned only 1903 with 1902 pending and again with 1902 declined. | PASS |
| M4-008 | Queue/template | Decline an open response and inspect notice | One targeted notice includes the prompt link and the actual closing deadline when known; a processing decline does not invite editing. | Isolated API on 3037 queued one waiting `responseDeclined` job for row 1902; repeat decline queued none. Job removed, row restored pending. Template test covers open edit link/deadline and closed no-edit copy. Delivery intentionally not run. | PASS |
| M4-009 | UI, admin | Review pending, approved, and declined response cards | One clear dynamic moderation control communicates each state; changes match the API. | User confirmed response 1902's single control changed Pending review→Approved→Declined as expected. DB row 1902 is now declined/0. | PASS |
| M4-010 | UI, participant | View own declined response in open versus processing module | Edit action appears only for owner while open; saving clears the declined state. Processing stays read-only. | User confirmed open declined response could be edited and saved, then saw the expected Next Module screen. DB row 1902 was reused and returned to pending/0 with new content. For the processing retest, the admin deliberately declined it again and module 115 was set to processing. User confirmed the answer was read-only, no Edit response action appeared, and the final arrow returned to workshop detail. | PASS |

## Fixture and cleanup

- Removed labeled Step 3 module 111/prompts 152–153/responses 1892–1895 and Step 4 module 115/prompt 157/responses 1902–1903 after the user confirmed the last UI check.
- Deleted the Step 3 admin RSVP for user 67 in workshop 60. The guarded cleanup transaction removed six responses, three prompts, two modules, and one RSVP. Workshop 60 and test accounts 67–68 were preserved. Follow-up queries confirmed zero fixture rows remain.
- The notification worker remained stopped; the temporary queued decline job had already been removed.
- Supplemental refresh retest fixture in workshop 60: module 116 (`M4 Revision Refresh Retest`), prompts 158–159, and response 1904. The user confirmed the admin page showed the revised answer and pending state when returning without a refresh. Response 1904 was then approved via admin moderation; the API log records that separate approval. No RSVP was created. The labeled response, both prompts, and module were removed in a guarded transaction.

## Findings and execution log

- Baseline before the migration: a pending `acceptance=0` response accepted an immediate revision (201), confirming the state ambiguity. After the migration and API change, that revision returned 409.
- Migration `back_end/migrations/add_workshop_response_moderation_status.sql` was applied to the local development database only. Backfill produced 103 approved/1 and 16 pending/0 rows, including the temporary new response; historical declines cannot be reconstructed.
- Backend test suite: 24/24 passed. Frontend production build passed. Targeted ESLint on the two touched UI files still reports pre-existing unused imports and hook issues; lint is not counted as passed.
- The local PM2 API was reloaded. Notification worker stayed stopped. The short-lived port 3037 API and queued test job were removed after the queue check.
- User confirmed the admin moderation card's single state button worked through pending, approved, and declined. Local DB check confirmed response 1902 remains declined while module 115 remains open for the participant edit test.
- User confirmed the participant edit and expected Next Module screen. Response 1902 stayed the same row, returned to pending, and contains the new answer. For the final browser check, the admin declined it again and changed only temporary module 115 to processing; notification creation remains disabled.
- User confirmed the final processing view is read-only, has no Edit response action, and exits to workshop detail. The admin view later showed Declined because the response had been deliberately declined again for this test, after its revision had correctly reset it to pending.
- Follow-up improvement: an open admin prompt page now refetches response states on window focus or tab visibility return, and after an admin moderation change. Response cards remount when their server-side state changes, preventing a previously open card from retaining a stale state. User confirmed the revised response appeared as pending on return to the admin page without manual refresh. The later approved state was a separate admin action, confirmed in the API log. Frontend build passed. Targeted ESLint still reports the same 26 pre-existing issues; no new lint count was introduced.

## Completion / sign-off

Step 4 audit signed off 10/10 PASS. The supplemental admin-page refresh retest passed, and all labeled fixtures were removed.
