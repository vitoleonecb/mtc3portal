# MVP notification behavior audit

Scope: notification preferences, event eligibility, email/SMS delivery, and the complete UI journey from registration/settings to message destinations.

Rules and inventory: [Notification Rules and Audit](MVP_NOTIFICATION_RULES_AND_AUDIT.md). Related coverage: [Step 4 moderation](MVP_STEP_4_MODERATION_AUDIT.md), [email design plan](EMAIL_TEMPLATE_DESIGN_PLAN.md), [product memory](MVP_PRODUCT_MEMORY.md).

## Status and execution order

**9/64 passed; 0 unresolved failed cases; 0 blocked; 55 not fully tested.** N-001–009 passed. N-010 is implemented and API/worker/isolated Redis checks passed; user UI sign-off remains.

Current: N-010 checkbox/default/save UI check. P-07 resolved: optional unchecked email reminder, 24 hours after the first opted-in partial save; one per guest/workshop. No real inbox delivery has occurred.

Run groups in order. Begin with N-001–010, the guest save/account journey discussed with the user. Run available API and mocked-worker checks before requesting UI observations. Clearly identify each handoff as UI, email inbox, or SMS handset testing. Do not advance a failed case to PASS until its correction is retested.

The desired guest registration behavior is that valid emailed account-creation proof verifies the unchanged email during registration, without a second confirmation email. N-002 reproduced the old redundant confirmation, then the implementation was corrected and API-retested. Ordinary registration still requires email verification. Email verification does not automatically confirm RSVP attendance.

## Test modes and evidence

- **API/DB:** exercise local HTTP endpoints with isolated accounts and compare relevant database rows before/after.
- **Worker/mock:** run the actual producer/consumer path with provider calls replaced by recording mocks. Capture recipient, channel, message, attempts, and suppression/failure reason. A template render alone does not prove worker delivery behavior.
- **UI:** use the browser as the specified role and report visible copy, controls, redirects, persistence, and error recovery. API success does not establish UI success.
- **Inbox/handset:** explicitly authorized delivery to designated test recipients, followed by human receipt/link checks. Provider acceptance alone is not delivery evidence.

Every case starts NOT TESTED. Use PASS, FAIL, BLOCKED, or NOT TESTED; a BLOCKED case must name the missing decision, infrastructure, or access. For multi-variant cases, list every variant's outcome; the case passes only when all required variants pass. Add evidence in the execution log using the template below.

## Decisions to settle before dependent cases can pass

These are product decisions, not implicit implementation approvals. Test unambiguous behavior while a decision remains open.

| Key | Decision | Affected cases |
| --- | --- | --- |
| P-01 | Guest policy decided: seven-day lifetime; requesting a fresh link leaves earlier links valid until their own expiry or account creation. Keep the existing shared guest continuation/registration proof. Confirmation-link replacement behavior remains to be reviewed in N-013. | N-003, N-004, N-006, N-013 |
| P-02 | Which requested/account/receipt messages bypass optional preferences. Proposed: confirmation, password reset, explicitly requested guest links, and purchase receipts use essential email; SMS remains separately consented. Decide RSVP and decline categories explicitly. | N-020, N-036, N-037, N-059 |
| P-03 | Exact audience for module announcements, submission reminders, materials notices, and showcase campaigns: all subscribed accounts versus workshop participants; verified status and guest eligibility. | N-027–030, N-035 |
| P-04 | Submission reminder lead time, timezone, behavior when deadlines change, and optional SMS quiet hours. Existing code includes a roughly 12-second test reminder offset; do not treat that as the release rule. | N-028, N-046, N-060 |
| P-05 | SMS consent wording, phone verification/number changes, supported countries, opt-out handling, and explicit re-subscription. | N-021, N-022, N-050, N-053, N-063 |
| P-06 | Admin review-alert recipients, email/SMS channels, batching, and repeat alerts after resubmission. | N-038 |
| P-07 | Decided: include one email-only reminder 24 hours after the first opted-in partial save, with an optional unchecked checkbox. Repeat saves do not postpone it; completion, upgrade, cancelled consent and closed/unavailable submissions suppress it. | N-010 |

## Fixtures and delivery isolation

1. Record API/UI URLs, code version, relevant worker state, queue name, and test run identifier. Do not record secrets or usable account-link tokens in this document.
2. Use separate sessions for a guest, an unverified participant, two verified participants, a member, and an admin. Use approved test destinations only. Record all disposable account/event/response IDs.
3. Prepare current, later, and past workshops; pending/open/processing/completed modules; incomplete and complete participants; declined and revised responses; materials; and showcase tickets in pending/confirmed/cancelled states. Keep test clocks and timezone explicit.
4. Local notification creation is currently disabled and the notification worker is stopped. Inventory existing queued jobs before any worker test. Do not start the production-connected worker to drain the existing queue. Run isolated test consumers with mocked Postmark/Twilio; use a separate queue/database namespace where practical.
5. Configure delivery mocks to capture messages and simulate success, temporary failure, permanent failure, and ambiguous timeout. Test both channels independently and together.
6. Test payment-triggered notices with existing test fixtures or provider mocks; no real charges. No email/SMS goes to real recipients during routine validation.
7. Keep database IDs, queue jobs, provider test IDs, and browser storage cleanup scoped to this run. Remove fixtures after sign-off; preserve shared workshop/account data.

## A. Guest saves → email → account → RSVP

| ID | Mode | Setup and action | Expected result | Status |
| --- | --- | --- | --- | --- |
| N-001 | API/DB + worker/mock | Finish every required prompt as a new guest and save once, then repeat the save. | One guest, one response per prompt, one unconfirmed RSVP, and one earned-account invitation for the logical completion. Message says account creation is next; no premature attendance confirmation. | PASS |
| N-002 | API/DB + UI | Follow the earned invitation, submit account details for its unchanged email, then open RSVP. | Same guest becomes a registered account with verified email; answers/RSVP survive; no second verification email. User can reach their earned RSVP, which remains unconfirmed until they choose to confirm attendance. | PASS |
| N-003 | API/DB + UI | Try expired, malformed, wrong-purpose, wrong-account, and changed-email account links. | No unauthorized upgrade or email verification. Invalid links show a useful recovery path; changing the address requires proof for the new address. Expiry follows P-01. | PASS |
| N-004 | API/DB | Replay a successfully redeemed registration link and submit it concurrently from two clients. | Only one guest-to-account upgrade; no password/identity overwrite, duplicate account, extra RSVP, or duplicate notice. Old guest authorizations no longer permit writes after upgrade. | PASS |
| N-005 | API/DB + UI | Open/preview the emailed link without submitting registration; also use an ordinary on-site Create Account button without emailed proof. | Link preview does not create an account, choose a password, or confirm attendance. The on-site path alone does not verify email ownership. | PASS |
| N-006 | API/DB + worker/mock + UI | Request a fresh guest link for a saved guest, unknown address, and already upgraded account; repeat beyond the limit. | Responses do not disclose account existence; mail goes only to the eligible destination. Rate limits and P-01 replacement policy apply. Existing accounts are directed to login/recovery. | PASS |
| N-007 | API/DB + worker/mock + UI | Save only part of a workshop, follow Continue on another device, finish the remaining work, and save. | Partial notice offers continuation, preserves answers, and does not claim an earned RSVP. Completion changes to the earned flow exactly once. | PASS |
| N-008 | API/DB + UI | Create an account using valid emailed proof while the guest still has unanswered required prompts. | Unchanged email can become verified; partial answers survive; no RSVP until all required prompts are complete. | PASS |
| N-009 | Worker/mock | Delay a partial-save invitation until the guest completes or upgrades; deliver queued notices out of order. | Worker uses current state: no stale “finish your responses” instruction after completion and no guest signup invitation after upgrade. Obsolete jobs are suppressed or replaced without duplicates. | PASS |
| N-010 | Worker/mock + UI | If P-07 includes a later reminder, simulate opted-in/out partial guests, then completion, upgrade, and cutoff before dispatch. | Only opted-in, still-incomplete, still-eligible guests receive the timed reminder. UI explains the choice; completion/upgrade/closed submissions suppress it. Otherwise record explicit out-of-scope decision, not an execution pass. | NOT TESTED — API/worker/isolated Redis passed; UI pending |

## B. Account confirmation and password recovery

| ID | Mode | Setup and action | Expected result | Status |
| --- | --- | --- | --- | --- |
| N-011 | API/DB + worker/mock + UI | Register normally without guest email proof; follow the confirmation email. | Account stays unverified until valid proof is submitted. The right account becomes verified and UI clearly reflects success; ordinary signup retains its verification requirement. | NOT TESTED |
| N-012 | API/DB + UI | Open confirmation links expired, already used, tied to an old address, signed out, or signed in as another account. | Proof only affects its intended current address/account. No silent switch or verification of the wrong account. Each state has a clear recovery or already-completed message. | NOT TESTED |
| N-013 | API/DB + worker/mock + UI | Use both public and authenticated confirmation-resend actions for unverified, verified, and unknown accounts; exceed rate limit. | Only eligible confirmation mail is produced; UI reports the request accurately without exposing other users. Link replacement behavior follows P-01. | NOT TESTED |
| N-014 | API/DB + worker/mock + UI | Request password reset for existing and unknown emails, including accounts with optional notifications off. | Request screens do not reveal account existence. Eligible requested email uses the intended recovery channel and correct destination. No password changes until valid completion. | NOT TESTED |
| N-015 | API/DB + UI | Complete reset; try invalid, expired, replayed, and concurrently submitted reset links. | One successful password change, no replay overwrite, clear invalid/expired state. Verify documented old-password/session handling and return to login. | NOT TESTED |
| N-016 | Worker/mock + UI | Delay confirmation/reset delivery until after address/account state changes or reset completion. | Stale jobs do not send an actionable credential for the wrong address/state. UI offers an appropriate new request or login path. | NOT TESTED |

## C. Channels, preferences, and recipient boundaries

| ID | Mode | Setup and action | Expected result | Status |
| --- | --- | --- | --- | --- |
| N-017 | API/DB + UI | Choose each supported notification setting during ordinary and guest-upgrade registration; reload Settings after login. | Persisted channel and event choices match registration. UI defaults match the documented consent policy; unsupported choices are not silently substituted. | NOT TESTED |
| N-018 | API/DB + worker/mock | For each optional event, dispatch with channel none/email/SMS/both and valid destinations. | None sends zero; email sends one email; SMS sends one SMS; both sends one per channel. No silent fallback to another channel. | NOT TESTED |
| N-019 | API/DB + worker/mock + UI | Toggle each event preference independently while channels remain enabled. | Disabled event is suppressed; other subscribed events still send. UI labels map to the exact persisted event keys. | NOT TESTED |
| N-020 | Worker/mock + UI | Repeat requested account and receipt messages with all optional notifications off and with SMS-only preference. | Outcome matches P-02 for every message type; UI explains essential-email exceptions. Essential email does not authorize unsolicited SMS. | NOT TESTED |
| N-021 | API/DB + UI | Choose SMS/both with missing, invalid, unverified, changed, and valid phone numbers at signup and in Settings. | UI provides a usable number-entry/verification path; API validates the same policy. No SMS is sent to an unusable or unauthorized destination. | NOT TESTED |
| N-022 | API/DB + worker/mock + UI | Change the email/phone after a job is queued and before sending. | Apply the documented recipient/ownership policy; no credential goes to a substituted address without fresh proof. Old phone does not receive newly authorized messages after replacement. | NOT TESTED |
| N-023 | API/DB | Attempt to read/write another user's preferences as guest, participant, and admin. | Only explicitly authorized actors succeed; denied requests do not mutate settings or send messages. Record intended admin authority before asserting its result. | NOT TESTED |
| N-024 | API/DB + worker/mock | Submit invalid channels, nonboolean event flags, unknown keys, missing settings, and malformed legacy JSON. | Server rejects/normalizes according to a documented contract. Malformed or absent preferences do not silently opt a user into both channels or crash a broadcast. | NOT TESTED |
| N-025 | API/DB + worker/mock | Queue an optional message, then opt out or disable the event before worker processing. | Worker rechecks current preferences and records suppression. Re-enabling later does not revive obsolete messages unexpectedly. | NOT TESTED |
| N-026 | API/DB + UI | Rapidly change several settings with slow/out-of-order saves; simulate offline/500 and reload. | Final persisted state matches the last confirmed choice. Failed saves are visible and recoverable; UI does not falsely imply success or overwrite newer choices with older requests. | NOT TESTED |

## D. Event-specific notification logic

For every Email/SMS event below, exercise email-only, SMS-only, and both variants through the real worker with mocks. Capture actual message content and destinations, not just queue counts.

| ID | Mode | Setup and action | Expected result | Status |
| --- | --- | --- | --- | --- |
| N-027 | API/DB + worker/mock | Open a module; replay the event; delay dispatch until it closes; include eligible and ineligible recipients. | One notice per recipient/channel/opening under P-03. Only a currently actionable opening message is sent; link targets that workshop/module. | NOT TESTED |
| N-028 | Worker/mock | Reach the reminder threshold with incomplete, complete, empty-module, and closed-module fixtures; test rescheduling and daylight-saving boundaries. | Only still-eligible incomplete users get the reminder. Lead time matches P-04; displayed timezone/cutoff matches the scheduler; old schedules are cancelled/suppressed. | NOT TESTED |
| N-029 | Worker/mock | Request materials notice while a module is pending/open/processing or no materials exist. | No “materials ready” notice before every module completes and viewable materials exist. | NOT TESTED |
| N-030 | API/DB + worker/mock | Complete all modules with materials, repeat event, and revoke recipient eligibility before dispatch. | Eligible recipients get one accurate notice and an accessible materials link; ineligible recipients are suppressed under P-03. | NOT TESTED |
| N-031 | API/DB + worker/mock | Decline an open response, repeat decline, and revise/approve it before a delayed notice sends. | Owner-only notice once per changed review decision; useful edit link/deadline while open. Superseded declines do not produce stale rejection mail/text. | NOT TESTED |
| N-032 | Worker/mock | Decline after processing/completion, or let the module close before the queued notice sends. | Notice communicates the current review state without inviting editing. Link leads to a permitted review/workshop view. | NOT TESTED |
| N-033 | API/DB + worker/mock | Registered participant earns an RSVP; repeat completion and confirm attendance before delayed dispatch. | One earned-RSVP notice, no duplicate guest invitation; copy distinguishes earned/unconfirmed from confirmed and reflects current state. | NOT TESTED |
| N-034 | API/DB + worker/mock | Monthly member ticket selection and showcase-created fallback overlap/retry; include confirmed/cancelled/existing tickets and ineligible subscriptions. | No duplicate ticket or notice, no revival of cancelled tickets, and no claim of entitlement absent a valid ticket. Confirmed recipients do not receive stale “unconfirmed” instructions. | NOT TESTED |
| N-035 | API/DB + worker/mock | Announce a new showcase to subscribed/unsubscribed, member/nonmember, existing ticket-holder, and past-event fixtures. | Audience follows P-03; suppress obsolete sales invitations. Date/time/location and CTA are accurate; membership/ticket holders are not told to buy again incorrectly. | NOT TESTED |
| N-036 | API/DB + worker/mock | Complete a test payment/valid member claim; replay confirmation/webhook; include pending, failed, and cancelled attempts. | Ticket message only after a valid ticket is created; one logical receipt per recipient/channel; no success notice for incomplete/failed payment. P-02 governs essential email. | NOT TESTED |
| N-037 | Worker/mock + UI | Delay a ticket message until the ticket is cancelled or the showcase ends. | Content and destination accurately reflect ticket/event state. Necessary receipt history can remain available without falsely presenting a cancelled ticket as active. Receipt policy follows P-02. | NOT TESTED |
| N-038 | API/DB + worker/mock + UI | Submit a pending free response, revise a declined response, approve before dispatch, and simulate several submissions close together. | Admin review alert reaches only designated staff under P-06, links to the correct review view, handles batching/revisions, and suppresses obsolete review tasks. Currently unimplemented; do not mark as passed from the participant decline template. | NOT TESTED |

## E. Queue and provider reliability

| ID | Mode | Setup and action | Expected result | Status |
| --- | --- | --- | --- | --- |
| N-039 | API/DB + worker/mock | Roll back the triggering data write; separately fail queue insertion after a successful commit. | No notice for rolled-back action. Committed actions retain recoverable delivery intent or an explicit failure requiring recovery; no silent loss disguised as a sent message. | NOT TESTED |
| N-040 | Worker/mock | Queue identical logical events twice and process them concurrently. | Recipient/event/channel deduplication prevents known duplicate accepted sends, while distinct events and explicitly requested resends remain possible. | NOT TESTED |
| N-041 | Worker/mock | Simulate temporary provider/network failures, rate limits, and eventual success. | Bounded retry/backoff honors provider signals. Job/channel failure remains visible until recovery; logged exceptions are not counted as successful delivery. | NOT TESTED |
| N-042 | Worker/mock | Simulate permanent bad destination/configuration errors and missing credentials. | Clear failed/suppressed outcome without endless retries or false sent status. Other recipients continue where appropriate. | NOT TESTED |
| N-043 | Worker/mock | Both channels selected: email succeeds/SMS fails, then SMS succeeds/email fails in a separate run. | Retry only the failed channel; preserve successful channel's provider result and avoid knowingly sending it again. | NOT TESTED |
| N-044 | Worker/mock | Crash/restart the consumer before sending, after provider acceptance, and after saving outcome; simulate timeout with ambiguous acceptance. | Recovery uses durable state and records ambiguous outcomes honestly. Document residual duplicate risk; do not claim guaranteed exactly-once external delivery. | NOT TESTED |
| N-045 | Worker/mock | One recipient fails in a multi-recipient event; restart the job. | Remaining recipients progress; retries resume without knowingly resending completed recipients/channels. | NOT TESTED |
| N-046 | Worker/mock | Process delayed jobs after event cutoff, cancellation, deadline reschedule, preference change, or quiet-hours boundary if adopted. | Current state and P-04 policy govern send/suppress/reschedule; obsolete jobs do not send misleading actions. | NOT TESTED |
| N-047 | Worker/mock | Restart repeatable scheduling and run monthly/fallback producers concurrently. | No duplicate repeat schedule or event notices. Cancellation/replacement keeps queue IDs and DB schedules consistent. | NOT TESTED |
| N-048 | Worker/mock + API/DB | Enable the no-send switch, then use an isolated mocked queue; inspect queued payloads and logs. | Disabled producers send nothing and report skipped state honestly. Mock runs cannot reach real providers. Secrets, passwords, and usable link credentials are absent from logs/evidence. | NOT TESTED |
| N-049 | Provider mock/API | Simulate accepted, delivered, bounced/undeliverable, duplicate, delayed, and invalid provider callbacks if callbacks are supported/required. | Provider callbacks are authenticated by established provider mechanisms, processed idempotently, and cannot falsely upgrade an outcome. If delivery tracking is absent, record that limit explicitly; acceptance is not delivery. | NOT TESTED |
| N-050 | Provider mock/API + UI | Simulate SMS opt-out, invalid number, changed number, and explicit re-subscription. | P-05 governs suppression and re-subscription; app settings and provider suppression agree. An ordinary retry never overrides opt-out. | NOT TESTED |

## F. UI and message usability

| ID | Mode | Setup and action | Expected result | Status |
| --- | --- | --- | --- | --- |
| N-051 | UI | Inspect registration preferences on desktop/mobile using pointer and keyboard. | Channel/event choices and defaults are understandable; labels are visible, focus works, and phone validation is actionable. Do not require registration to expose a choice that product scope intentionally limits to Settings; document parity. | NOT TESTED |
| N-052 | UI | Visit Settings, toggle master enable and every channel/event, navigate away/back, and sign in again. | Display agrees with persisted state; disabled controls and preserved event choices behave consistently; users can tell whether notifications are off. | NOT TESTED |
| N-053 | UI | Enable texts for an existing email-only account with no usable phone; correct/add/change the number. | A clear phone-entry/verification/consent path exists before SMS is treated as enabled. No dead-end text setting. | NOT TESTED |
| N-054 | UI | Save settings while offline or API-denied; retry successfully; trigger rapid toggles. | Visible save failure/recovery, accessible status text, and no false saved indicator. Confirm N-026's persisted result visually. | NOT TESTED |
| N-055 | UI | Complete partial and full guest saves; test duplicate save, invalid email, send request failure, and fresh-link request. | Copy distinguishes responses saved, RSVP earned, and link requested. Appropriate next button; no invitation to continue completed work or claim delivery without evidence. | NOT TESTED |
| N-056 | UI | Follow every email/SMS CTA while logged out, logged into the intended account, and logged into another account. | Correct event/prompt destination, appropriate account gate, intended destination preserved after login, no cross-account data exposure or unexplained dead end. | NOT TESTED |
| N-057 | UI | Open expired/used guest, confirmation, reset, and event links; include missing/deleted resources. | Human-readable state and safe next action. No endless Loading, inappropriate Submit, raw server error, or unauthorized mutation. | NOT TESTED |
| N-058 | Template preview + UI | Render every email with long names, missing optional fields, special characters, narrow width, blocked images, and plain text. | Essential content/action remains readable; supplied text is escaped; no overflowing cards, clipped action, or exposed internal IDs. Gallery-only results do not establish inbox compatibility. | NOT TESTED |
| N-059 | UI + template preview | Compare Settings descriptions, email footer/receipt wording, opt-out actions, and account-created screens. | Essential/optional policy matches P-02; working destinations only. Verified guest upgrade is not told to verify the same address again; opt-outs describe their real scope. | NOT TESTED |
| N-060 | SMS render + UI | Render every SMS with long event names, Unicode, timezone/deadline, and destination URL; open links on mobile. | Clear sender/event/action; record segment count and keep length within the adopted budget. No unsafe shortening, broken encoded URL, private answer content, or misleading deadline. | NOT TESTED |

## G. Explicitly authorized delivery and release checks

Do these after mock checks and after the user designates exact recipients and messages. Do not drain a shared backlog or treat this plan as authorization to send.

| ID | Mode | Setup and action | Expected result | Status |
| --- | --- | --- | --- | --- |
| N-061 | Inbox | Deliver approved samples covering every email family, including partial/earned guest and open/closed decline, to designated test inboxes. | Capture provider ID plus actual inbox receipt, subject/from/reply-to, plain text, links, and assets. Record each client tested and delivery delay; do not infer success for untested clients. | NOT TESTED |
| N-062 | Inbox + UI | Test agreed desktop/mobile email clients, images blocked, spam placement, long text, and keyboard/screen-reader action labels. | Readable action and correct destination in each tested client; account-link preview does not consume registration or confirm attendance. | NOT TESTED |
| N-063 | Handset + UI | Send explicitly selected SMS samples to designated opted-in test numbers; exercise links and agreed opt-out/re-subscription flow. | Actual receipt and mobile destination confirmed; segment count/status recorded; opt-out suppresses subsequent test messages under P-05. | NOT TESTED |
| N-064 | Deployment inspection + isolated smoke | Review deployed app URL/assets, provider configuration, required migrations, workers/schedules, pending backlog, suppression/delivery tracking, and test-data cleanup. | Correct environment links, healthy intended workers, no accidental backlog release or test recipients in production campaigns; documented monitoring/recovery and all release-blocking failures resolved. | NOT TESTED |

## Coverage map

| Message type | Primary cases |
| --- | --- |
| Guest earned RSVP / account creation | N-001–006, N-009, N-055–057 |
| Guest partial save / continuation | N-007–009, N-055–057 |
| Later partial reminder (scope decision) | N-010 |
| Email confirmation | N-011–013, N-016, N-059 |
| Password reset | N-014–016, N-057 |
| Module opened | N-027 |
| Submission deadline reminder | N-028, N-046 |
| Materials ready | N-029–030 |
| Response declined | N-031–032 |
| Workshop RSVP | N-033 |
| Showcase/member RSVP | N-034 |
| Showcase announcement | N-035 |
| Ticket confirmation | N-036–037 |
| Admin review alert | N-038 |

Apply shared preference N-017–026, reliability N-039–050, usability N-051–060, and authorized delivery N-061–064 cases to every applicable message. Email-only account links should not acquire an SMS variant merely because the user selects texts for optional updates.

## Execution log template

### Execution 2026-12-31, approximately 23:58 UTC onward

- Runner: `back_end/script_testing/notificationAudit/runGuestAudit.js`; instructions in its adjacent README. Real Express routes on port 3037 and the real worker handler use local development MySQL. BullMQ/Redis are in-memory test doubles; Postmark/Twilio are recording mocks. No actual queue retries or delivery callbacks were exercised. Normal PM2 notification worker stayed stopped and normal API notification creation stayed disabled.
- **N-001 PASS:** new guest save HTTP 201, two responses, one unconfirmed RSVP, one guest invitation and zero duplicate RSVP notices. Repeating without proof returned `guest_link_required` without writes; repeating with the emailed proof returned 201 with zero inserts and no extra invitation. Executing the captured job through the real worker produced exactly one mock email to the guest and zero SMS, with earned-RSVP/account-creation wording. The final full regression run used workshop 60/module 124/prompts 174–175/user 91, all temporary child/user rows removed afterward.
- **N-002 baseline failure:** registration upgraded the guest but wrote `email_verified=0` and queued one extra `confirmEmail` job. The registration success UI was also statically found to send users to Showcases.
- **N-002 API retest passed, UI pending:** same user row becomes verified, both answers remain, existing RSVP stays unconfirmed, zero extra confirmation jobs. Login returned 200; RSVP detail returned its existing success status 203 and the unconfirmed RSVP payload. Frontend success action is now View Your RSVP for an earned guest or Continue Workshop for a partial guest. Full case is not signed off without UI observation.
- **N-003/004 partial API evidence:** malformed, expired, wrong-purpose, wrong-account, changed-email, and legacy-without-email-proof credentials returned 403 before mutation. Two concurrent registrations produced one 201 and one rejection; stored username/password belonged only to the winner. Replayed registration was rejected, and old guest progress access returned 403 after upgrade. Remaining UI/recovery and full variants still need execution.
- **Regression checks:** ordinary registration remained unverified and queued one confirmation. Guest decline through the real worker placed email proof in its captured email but not in its captured SMS; the text used a public workshop URL. This is not a full N-031/032 pass.
- **Validation:** 24/24 backend tests passed; frontend build passed. Focused RegistrationPage ESLint passed. Full frontend lint failed with 117 errors/23 warnings across the existing repository; not counted as a pass. Harness setup corrections included supplying the UI's empty phone field and respecting current non-null settings/10-digit phone schema; failed-run fixture cleanup completed.
- **SMS follow-up:** test fixture preparation exposed that the current phone column rejects a full `+` country-code number. Investigate storage/normalization in N-021/060; no SMS delivery compatibility is established by the dummy ten-digit mock.
- **UI fixture retained:** run `0c42b831-1a93-496f-a9cd-fbe4fdfab377`, workshop 60/module 125/prompts 176–177/user 93. Two responses and one unconfirmed RSVP are already saved. Captured email: `/tmp/mtc-notification-audit-guest.html`; manifest: `/tmp/mtc-notification-audit-fixture.json`. The manifest contains a usable test registration link; do not copy it into repository evidence. After UI confirmation, remove this guest's responses/RSVP/user, the labeled module/prompts, and both temporary files. Preserve workshop 60.

### N-002 UI sign-off and N-003 handoff

- User confirmed the RSVP opened without another email-verification request and initially remained unconfirmed. Database check found user 93 upgraded to a verified regular account with both saved answers. The RSVP had subsequently become confirmed; the API log shows a separate successful `PUT /api/workshops/60/rsvp/93/update` after the initial detail GET. This later attendance action is distinct from account creation. N-002 PASS.
- The guarded cleanup removed user 93, its two responses/RSVP, prompts 176–177, module 125, and the old local email/manifest files. Workshop 60 was preserved. The earlier retained-fixture entry above is now historical.
- N-003 recovery API run `e606ee9d-af00-4ed3-922a-ad227480792b`: fixture workshop 60/module 126/prompts 178–179/guest 94. An expired token returned 403 for both progress and registration without upgrading the guest. A fresh-link request returned 200 and added exactly one invitation; executing the real worker with recording mocks captured its replacement email. The replacement returned 200 with both saved answers and email ownership proof. User remained guest/unverified; merely reading the link did not create the account. This also supplies partial N-005 evidence.
- N-003 browser check remains. Manifest `/tmp/mtc-notification-audit-fixture.json` now describes guest 94 and contains an expired URL plus its valid replacement. Keep this fixture until the recovery UI is confirmed; real notification creation remains disabled, so clicking Send Fresh Link in the ordinary UI will not deliver an actual email. API/worker replacement behavior has been tested separately with mocks.
- N-003 UI feedback: user screenshots confirmed the unavailable-link notice, prefilled email, Send Fresh Link action, and request acknowledgement. The input stretched across the viewport and the red acknowledgement exceeded the content column. Added a scoped recovery container using `--element-width`; heading/input/button container/message fill that bounded column, and long message text wraps within it. Visual retest remains before full UI sign-off.
- N-003 visual retest: user confirmed the bounded form and message now look good. API invalid/expired/wrong-purpose/wrong-account/changed-email checks plus the recovery UI satisfy N-003. Existing seven-day lifetime is retained; resend revocation is still a separate N-006 policy issue.
- N-004 supplemental run `703f75bc-5018-4391-aeda-0ad33d60b1b4` used disposable user 95 and the existing labeled module 126/prompts 178–179. One concurrent registration won; the losing credentials did not replace the winner. A redeemed-link registration replay was rejected. The old guest save returned `existing_user`, left response IDs/content unchanged, and queued no additional job. Exactly one account, two responses, one RSVP, and one original invitation remained. Ordinary signup still stayed unverified and queued confirmation. Disposable accounts/responses/RSVPs from this run were removed; UI guest 94 and its module were preserved. N-004 PASS.
- N-005 UI and DB sign-off: user opened the valid captured guest registration link and ordinary `/register` in separate tabs; both showed first-name entry and neither was submitted. The subsequent read-only DB check found exactly one account for the fixture email, still user 94/type guest/email_verified 0; both original answers were unchanged; exactly one RSVP remained with status `on hold` (unconfirmed). N-003's earlier link read likewise made no account transition, and the ordinary-registration API regression showed that even submitting an on-site signup leaves email unverified until proof is supplied. N-005 PASS. Retain guest 94/module 126 for N-006 recovery checks.


### N-006 API/mock checks and UI handoff

- Runner: `back_end/script_testing/notificationAudit/runFreshLinkAudit.js`, with a second `--ineligible` run. Real API on 3037 and real worker handler; local MySQL, in-memory queue/Redis doubles, recording Postmark/Twilio mocks. Normal API configuration and stopped notification worker were unchanged.
- Main run `ee64a883-ff7f-4cc5-9805-3ab219390faa`: five requests for saved guest 94 (twice, including whitespace/uppercase normalization), unknown email, verified account, and unverified account all returned identical generic HTTP 200 bodies. Exactly two explicitly requested guest invitations and one account-confirmation job were captured. Real worker execution recorded three emails to the corresponding normalized destinations and zero SMS. Unknown and verified accounts generated no jobs/mail.
- Requests six and seven (known and unknown address) returned 429, with a positive `Retry-After` of at most 3600 seconds, and no further jobs. This verifies the current in-process, per-IP five/hour limit; distributed/restart-persistent throttling is not established.
- Both freshly emailed guest links restored the same two responses and earned RSVP as the original link. Each new proof had the existing seven-day lifetime. Earlier links remained valid: resend currently does not revoke them. P-01 replacement behavior was presented to the user for a decision; do not count the whole case as passed until resolved.
- Supplemental run `af4ab08f-ce8e-4141-987d-0a0503bb3cd8`: a guest without saved responses and guest 94 requesting an unrelated/nonexistent workshop received the generic 200 without a delivery job. Invalid email and negative workshop ID returned 400.
- Before/after DB snapshots matched all fixture account fields (including credentials/verification), guest responses, and RSVP. No unknown account was created. Disposable accounts 97–102 were removed; retained guest 94, module 126 and prompts 178–179 were preserved.
- UI correction: the unavailable-link screen now always offers **Log in or reset your password**, without revealing whether the entered email exists. HTTP 429 gets specific wait-up-to-an-hour feedback. Both changes require the user's browser observation. UI requests on the ordinary local API still do not send email while notifications are disabled; delivery eligibility was checked separately above.
- Validation: frontend build and focused RegistrationPage ESLint passed; full lint still reports the existing 117 errors/23 warnings. `git diff --check` passed. The test runner emitted `notification history write failed` warnings; notification-history persistence was not established and needs investigation in the logging/reliability workstream. Delivery counts above come from the recording mocks, not those history writes.
- UI handoff: open an unavailable guest link for workshop 60, request a fresh link and check the generic acknowledgement; repeat until rate-limited and check the useful wait message; use the login/recovery link and verify Log In and Forgot Password are reachable. Do not send an actual reset email for this navigation check.

### N-006 sign-off

- User confirmed all three UI checks passed: generic request acknowledgement, rate-limit wait message, and navigation to login/Forgot Password. User explicitly chose to keep earlier guest links valid until expiry or account creation. Existing implementation matches that choice; no token-policy code change required. N-006 PASS.

### N-007 API/mock and partial UI fixture

- Initial partial-save API run returned 500 and rolled back: the current code requires `activity_events`, but local `localhost/mtc3_dev` (MySQL 9.0.1) had not received the existing activity migration. Confirmed database identity, reviewed and applied `back_end/migrations/create_activity_events.sql` to that local database. This additive prerequisite also resolved the earlier notification-history write warnings; no existing tables or participant data were changed by the migration.
- Retest runner: `back_end/script_testing/notificationAudit/runPartialGuestAudit.js`; real local routes on 3037 and real worker handler, with in-memory queues and recording providers. Run `6b3f7d82-9cd3-4072-b6eb-592140c4a3f8`, guest 104 on workshop 60/module 126/prompts 178–179. First save returned 201 with one answer and no RSVP; one captured email offered continuation without claiming an earned RSVP. A fresh HTTP request using only the emailed token restored that answer and email, with RSVP false.
- Repeating partial save inserted zero rows and queued no second invitation. Completing using the original proof preserved the first answer, added only the second answer, created exactly one unconfirmed (`on hold`) RSVP, and queued exactly one earned invitation. The actual worker captured its earned-account email. Replaying completion inserted zero rows and added no RSVP or job. Total: two emails (partial then earned), zero SMS and zero duplicate workshop-RSVP notices. Guest 104 and its response/RSVP rows were removed afterward; activity history is intentionally retained.
- UI fixture run `c2326602-cd42-45f6-81b6-76351295c727`: guest 105, same workshop/module/prompts; prompt 178 has `N-007 saved answer 1`, prompt 179 is unanswered, no RSVP exists. Captured email `/tmp/mtc-notification-partial-email.html`; private manifest `/tmp/mtc-notification-partial-fixture.json` contains Continue/registration URLs. Shared guest 94 and the original fixture manifest remain intact.
- User UI steps: open the captured Continue link in a fresh private browser session while signed out, confirm the first answer remains and continuation starts at the unanswered prompt, then answer it. Verify completion saves without another email entry and offers the earned-RSVP/account-creation path. Stop before registration; check DB after user confirmation. Ordinary local notification production remains disabled, so no real email is expected from this browser completion.
- Validation: runner syntax check and `git diff --check` passed; API/worker retest passed after the additive migration. No application code changed during this case. Cleanup after UI must remove guest 105's child rows/account and partial manifest/email before using the original module cleanup, which correctly refuses to delete prompts shared with another guest.

### N-007 sign-off and N-008 handoff

- User confirmed N-007 passed; screenshot shows “You earned an RSVP!” and Join Workshop. Read-only DB verification found guest 105 still guest/unverified, both answers saved, first answer unchanged, and exactly one workshop 60 RSVP with `on hold` status. N-007 PASS. Guest 105 remains retained pending scoped fixture cleanup.
- N-008's initial save returned 500 because the updated activity writer now requires nullable `showcase_id`/`ticket_id` columns. Confirmed both absent in identified local `localhost/mtc3_dev`, reviewed and applied existing `add_activity_ticket_references.sql` after the base migration. Failed save rolled back; retest passed. No production database changed.
- N-008 API run `71a41280-3395-4751-917d-61bb73800cf5`, disposable guest 107: partial save and captured email proof; registration returned 201 using the same user ID, email verified, saved response ID/content unchanged, zero RSVPs and no second confirmation job. Old guest progress returned 403; normal login returned 200. Authenticated submission of the remaining prompt then returned 201 and created exactly one unconfirmed RSVP. Temporary account/responses/RSVP removed; activity history retained. Providers and queues mocked throughout.
- N-008 UI fixture: guest 108, workshop 60/module 126/prompts 178–179, first answer saved and second unanswered, no RSVP. Captured email `/tmp/mtc-notification-partial-upgrade-email.html`; private manifest `/tmp/mtc-notification-partial-upgrade-fixture.json` contains account link. Use a fresh signed-out session, create the account with unchanged email, and verify no second email confirmation and a Continue Workshop action. Confirm saved work remains, then stop before submitting the remaining prompt so DB can verify no early RSVP.
- Harness: `runPartialGuestAudit.js --upgrade-partial`; add `--prepare-ui` to retain the partial guest instead of completing the API upgrade. This mode uses separate temporary files and preserves guests 94/105 and shared module/prompts. Remove retained guests' child records before original module cleanup. No application code changed for N-008.

### N-008 fixture refresh

- User requested fresh test data. Previous user 108 had already upgraded to a verified regular account, with one answer and zero RSVPs; preserved that account/data and archived its private manifest/email under filenames ending in `-108`. This DB observation alone does not sign off the remaining UI checks.
- New guest 115, workshop 60/module 126/prompts 178–179: one answer saved, second unanswered, no RSVP. Captured fresh email with the real worker and recording provider mocks; no real delivery. The main partial-upgrade manifest/email paths now describe guest 115. N-008 remains pending UI sign-off.

### N-008 UI and database sign-off

- User confirmed Continue Workshop appeared, the saved answer remained, and they stopped before the last prompt. Read-only verification of the current fixture found the same user 115 upgraded to type `user` with email verified; exactly one account matched the fixture email. Prompt 178 retained its original saved answer, prompt 179 remained unanswered, and zero RSVPs existed. Together with the earlier API upgrade/completion checks, N-008 PASS. No data was changed during verification; retained fixtures remain for scoped cleanup.

### N-009 delayed invitation audit

- Runner `back_end/script_testing/notificationAudit/runDelayedGuestAudit.js` uses real API routes on 3037, actual notification worker, local MySQL, in-memory queue/Redis doubles and recording email/SMS mocks. It creates separate disposable users on the guarded current audit module. Retained UI accounts and shared workshop/module/prompts are untouched.
- Baseline failure: guest 116 completed both prompts before its partial invitation was processed. The real worker sent a stale “finish your workshop” email because it trusted the queued `rsvpEarned=false`. Baseline user/response/RSVP rows were removed.
- Fix: before sending a guest invitation, require the workshop to exist and compare the queued invitation state with the current workshop RSVP record. Suppress mismatches with `state_changed`; missing workshop uses `missing_record`. Do not convert an obsolete partial job into an additional earned email: completion has its own earned invitation. Existing guest-to-account suppression remains. Explicit fresh-link requests while still eligible remain allowed. Legacy partial jobs without workshop/state fields retain recent-workshop fallback and default partial behavior.
- Retest `7421bf32-1399-4753-9bd7-1d16e534c9a9`, users 117–119: delayed partial before earned and earned before partial each produced exactly one earned email. Repeated/concurrent obsolete partial jobs sent nothing. Still-partial invitation and explicit fresh-link request both worked. A stale earned job without an RSVP was suppressed. Partial and earned jobs after account upgrade sent nothing. Missing workshop and deleted user also sent nothing. Actual activity history recorded 13 suppressions. Zero SMS and no real provider calls.
- Scope limits: this proves suppression of obsolete jobs at the worker's state check. It does not establish deduplication of repeated still-current deliveries, durable queue retries, or atomicity across state changes and external provider acceptance; those remain N-040–045. Production notification worker stayed stopped and normal notification creation stayed disabled.
- Validation: all 46 backend tests passed after rerunning with local HTTP listen permission (first run: 45 passed, one sandbox EPERM). Local API `/health` returned success; runner/worker syntax and diff whitespace checks passed. Disposable accounts/answers/RSVPs cleaned; history retained. N-009 PASS, no browser step required.
- Next handoff is a product decision, not UI execution: asked whether N-010's separate later reminder belongs in MVP. P-07 remains pending; no reminder job or delivery was added.

### N-010 implementation and automated checks

- User chose to include the later reminder at 24 hours and explicitly selected an optional unchecked email checkbox. Requested friendly copy; implemented **Want a reminder to finish? Email me in 24 hours.** Immediate save/continue email remains separate.
- Added `create_guest_workshop_reminders.sql`: one durable choice/due time/status per guest/workshop, without addresses or tokens. Choice is persisted in the response-save transaction; after commit, enqueue `guestWorkshopReminder` with a stable job ID, original due time, three attempts and exponential backoff. Unchecked/absent consent creates no reminder. Later saves preserve the due time; completed saves suppress consent. `guest-progress` restores consent; proof-authorized cancellation is available from the saved-work landing view.
- Worker checks the reminder row, consent, current guest record, due time, current workshop/event cutoff, RSVP absence, saved work, and an unanswered open prompt. Sends an email-only Continue link. Serializes duplicate consumers; marks sent only after provider acceptance; provider failure leaves pending state and throws for queue retry. Existing crash/ambiguous provider acceptance and save-commit/queue-enqueue gaps remain reliability coverage, not an exactly-once claim.
- Test runner `runReminderAudit.js` builds a disposable database from local schema on an independent MySQL server with TCP disabled. No copied user responses/accounts; only the labeled workshop/module/prompts are copied. Default mode uses real API and worker with recording providers and in-memory queues. It passed checkbox defaults, malformed consent rejection, 24-hour delay, unchanged deadline on repeat save, early-send rejection, concurrent/replayed job suppression, consent restoration/cancellation, account upgrade, completed answers/earned RSVP, all unavailable module phases, past cutoff, missing user, provider failure/retry and valid continuation restoring one saved answer. Zero SMS.
- `--real-queue` used a separate Redis Unix socket with real BullMQ, producer and worker. Verified a delayed job near 86,400,000 ms and stable-ID deduplication; accelerated only the disposable row/job, confirmed one accepted mock email and no second send on replay. It did not wait 24 wall-clock hours. The application queue was not drained.
- Local setup: applied the additive migration to identified `localhost/mtc3_dev` after disposable verification; restarted only API and verified health. `DISABLE_NOTIFICATION_JOBS=true` remains enabled. PM2 inventory showed the notification worker online (changed outside this audit); this audit did not start/restart it or enable real sending. UI saves therefore record consent without new outbound jobs.
- Validation: 48 backend tests passed; frontend build and focused HomepageModuleRunner ESLint passed. Full lint still reports 116 errors/22 warnings elsewhere. Initial test-environment setup hit application-user CREATE DATABASE denial; switched to a separate disposable MySQL instance. Temporary databases and private test servers were cleaned up afterward. UI still needs verification before N-010 PASS.
- UI handoff: fresh signed-out session, answer only the first prompt, open Save Responses, confirm checkbox defaults unchecked, select it and save with the designated `.invalid` test email. Confirm friendly copy/layout and successful save; stop before final prompt. Then inspect DB due time/consent. No real email is expected while local new-notification jobs are disabled.

For each case record:

- ID, date/time/timezone, tester, environment/version, mode, policy decision references.
- Fixture account/event IDs and channel/event settings; mask destinations in shared notes.
- Steps actually executed, HTTP statuses, before/after DB rows, queued job IDs and counts.
- Mocked or authorized real provider request/result per channel; provider ID and actual receipt evidence when available.
- UI observation, expected versus actual outcome, outcome for each required variant.
- PASS/FAIL/BLOCKED with issue/fix and retest reference. Cleanup performed and remaining fixture/job IDs.

Do not paste usable email tokens, passwords, API keys, or full confidential message bodies into audit evidence.

## Findings carried into the audit

Code review has already identified likely gaps: redundant guest email confirmation, provider exceptions swallowed by send helpers, invitation state captured before delivery, inconsistent event preference checks, and incomplete admin/partial-reminder features. These are investigation leads, not executed results. Step 4 established some decline behavior, but rerun the notification-specific cases above to verify the full worker and UI paths.

## Sign-off

Pending execution, recorded product decisions, failure retests, and fixture cleanup. Keep API/mock, UI, and authorized real-delivery evidence distinct. This audit alone does not establish overall site production readiness.
