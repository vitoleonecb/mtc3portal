# MVP Phase 1 Starter Plan

Logging workstream: [MVP Logging Plan](MVP_LOGGING_PLAN.md) records the activity-history-first rollout. Backend coverage includes response/moderation, guest/RSVP/notification, ordinary registration/login/email verification, module transitions and ticket actions. Admin-only reads and 90-day retention remain. The first `/admin/activity` UI now adds filtering, admin-only email/username participant lookup, cursor pagination and expandable details; charts stay deferred. Apply `create_activity_events.sql`, then `add_activity_ticket_references.sql` before deploying API/workers. The first migration was applied to local `mtc3_dev` during N-007; the ticket-reference migration is now also verified on local `localhost/mtc3_dev` (already applied during the notification audit). Third-slice checks cover transactional rollback, repeat requests, paid-ticket races/webhook retries and real Redis lifecycle retries, with payment/delivery mocks. Local end-to-end verification now passes using temporary fixtures, real API/worker handlers and mocked Stripe/email/SMS/queue transport, including payment creation/confirmation and notification outcomes. Fixtures/history were cleaned up; all 46 backend tests passed. No real delivery or charges occurred.

Operational note (2026-12-14): `DISABLE_NOTIFICATION_JOBS=true` temporarily prevents new notification jobs from being queued. The local backend has this switch enabled while the notification worker is stopped. Existing Redis jobs are retained; restore the setting and restart the API and module worker when notification creation should resume.

Email design work: the current template inventory, first-pass implementation from the supplied Figma examples, local previews, and remaining client checks are tracked in [Email Template Design Plan](EMAIL_TEMPLATE_DESIGN_PLAN.md).

Next workstream: [Notification Rules and Audit](MVP_NOTIFICATION_RULES_AND_AUDIT.md) inventories the existing email/SMS messages and proposed reliability rules. N-001 passed using real local API/worker code with in-memory queue and recording delivery mocks. N-002 reproduced redundant guest confirmation, then corrected it: new email-only guest proof verifies the unchanged address in an atomic upgrade; ordinary signup still sends confirmation. The account-created UI now links to the earned RSVP or remaining modules. API/concurrency/invalid-link checks passed; the user confirmed N-002 opens the RSVP without another verification email and initially unconfirmed. Its fixture was cleaned up. N-003 expired-link recovery (including layout correction) and N-004 replay/concurrency checks have passed; N-005 link-opening behavior also passed user UI and unchanged-database checks. N-006 passed API/DB, mocked-worker, and user UI checks, including eligibility, unchanged data, five-per-hour throttling, and recovery navigation. Earlier guest links remain valid until their own expiry or account creation, as confirmed by the user. N-007 passed API/worker, UI and database verification. N-008 passed API, UI and database checks: user 115 upgraded with verified email and preserved partial answer, with zero premature RSVPs. N-009 passed after fixing stale partial invitations: worker checks current RSVP state and suppresses obsolete jobs, including after account upgrade. All 46 backend tests passed; no real delivery occurred. N-010 now implements the approved optional email reminder at 24 hours, with an unchecked checkbox, durable consent/due time, duplicate suppression and current-state eligibility checks. API/worker/isolated Redis checks pass; UI sign-off is pending. Apply create_guest_workshop_reminders.sql before deploying this API/worker revision (applied locally). Previous test accounts remain retained for scoped cleanup. The existing activity-events migration and subsequent ticket-reference migration were applied to the identified local mtc3_dev database after API saves exposed missing schema prerequisites. Recovery now offers login/password recovery and explicit rate-limit feedback. No real email/SMS was sent.

Notification execution plan: [Notification Behavior Audit](MVP_NOTIFICATION_BEHAVIOR_AUDIT.md) defines 64 cases covering guest/account journeys, channel and event preferences, every notification type, worker/provider failures, settings and destination UI, and explicitly authorized inbox/handset tests. Its execution log records results and the current UI handoff.

Use this when returning to the project to begin the first implementation phase. It translates `docs/MVP_PRODUCT_MEMORY.md` into concrete starting actions.

## Phase 1 objective

Make the public-to-participant path honest, safe, and coherent before expanding the rest of the MVP.

Phase 1 should answer:

- Can a public visitor understand and try the current workshop?
- Are preview responses preserved locally and submitted only after email/account context?
- Are public archive/showcase views accessible without accidentally exposing private tools or data?
- Are workshop/module phase permissions enforced by the backend rather than only by frontend routing?
- Can admins moderate responses cleanly, and can rejected users revise while the module is still open?

## Step 1 — Audit current homepage preview behavior

Files likely involved:

- `back_end/homepage.js`
- `front_end/my-app-vite/src/HomePage.jsx`
- `front_end/my-app-vite/src/HomepageModuleRunner.jsx` or equivalent homepage runner component
- `front_end/my-app-vite/src/Templates.jsx`

Audit notes are now captured in `docs/HOMEPAGE_BEHAVIOR_AUDIT.md`. Read that file before changing
the homepage preview or archive flow.

Actions:

1. Confirm what `/api/homepage/feed` currently returns:
   - current workshop;
   - open modules;
   - first prompt path;
   - public snippets;
   - sample analytics.
2. Confirm whether the homepage runner currently uses one module, all open modules, or a single prompt.
3. Confirm where unsent preview responses are stored:
   - React state only;
   - `localStorage`;
   - `sessionStorage`;
   - another custom cache.
4. Add/standardize `localStorage` persistence for public preview responses. Implemented 2026-09-26 for locally submitted homepage preview responses.
5. Ensure stored preview responses are keyed by workshop/module/prompt identity so stale responses from an older workshop do not leak into a new preview. Implemented 2026-09-26.
6. Audit the submit path that sends preview responses after email capture.
7. Update end-of-preview copy. Implemented 2026-09-26:
   - do not promise immediate RSVP;
   - explain that email saves/continues work;
   - explain that RSVP requires completing all required modules.
8. Add a post-save path back to the remaining preview modules/prompts, not only "Create Full Account." Implemented 2026-09-26.
9. Show public workshop date/time, but hide location behind a flat lock affordance with a registration tooltip. Implemented 2026-09-26 in the homepage runner.
10. Enforce workshop dates as a hard invariant. Implemented 2026-09-26:
   - frontend workshop creation forms block missing/invalid dates;
   - backend workshop creation rejects missing/invalid dates;
   - migration `back_end/migrations/require_workshop_date_not_null.sql` fails if existing workshops are undated, then makes `workshops.workshop_date` `NOT NULL` and adds a real-date check constraint.
   - Updated 2026-12-01: all workshop creation paths and showcase creation use the shared date-and-time picker (America/New_York, converted to UTC MySQL DATETIME); a time is required before committing the selection.
   - Updated 2026-12-14: the API MySQL pool interprets stored DATETIME values as UTC, and workshop creation previews parse the picker's UTC value explicitly before showing America/New_York time. This prevents 4:30 p.m. EST from appearing as 9:30 p.m. on browsers that parse an unqualified MySQL date as local time.
   - Follow-up 2026-12-14: showcase-linked workshop creation also compares the picker value with the showcase date as a UTC instant at the Next-step validation gate. Parsing the unqualified MySQL string as device-local time incorrectly rejected valid selections on mobile.
11. Add public-safe processing/completed module previews. Implemented 2026-09-26:
   - homepage feed includes processing/completed modules as `publicPreviewModules`;
   - only approved response snippets are exposed;
   - public preview UI anonymizes identities and locks private user details;
   - pending modules remain hidden.
12. Public feed privacy hardening: response snippets contain text only, without participant names or response IDs. Public previews never receive stored admin/AI analysis. Current processing previews omit analysis sections; current completed and archived previews show locked Admin Analysis and AI Analysis headings with registration/login tooltips. Authenticated participant and admin analysis views retain their existing behavior. No separate public-analysis fields or migration are required.
13. Archive response access update (2026-12-13): past workshops' completed modules show all approved prompt responses and public-safe analytics even when the viewer never responded. Public previews omit author identity and response IDs; authenticated participant views may show names. Current and processing workshop access rules remain in place, and public Admin/AI Analysis content stays locked.
   - Prompt-page follow-up: load completed-module responses independently of RSVP status and the viewer's own response. Refresh module status from the API so direct links and page reloads use the same read-only archive behavior. Show response-loading errors instead of silently omitting the section.

Acceptance checks:

- Refreshing the homepage does not erase locally submitted preview responses.
- Moving among open modules keeps each answer with its prompt; when the current workshop changes over time, old answers do not appear in the new runner.
- Entering an email submits the intended responses once.
- Returning-guest saves clear only the prompt answers confirmed by the API; duplicate answers stay local for account follow-up.
- Returning-guest saves require the signed continuation link. Email-only attempts leave local answers intact and offer a fresh link; they cannot append to the existing guest record or create an RSVP.
- Existing registered email stays local until login instead of silently attaching.
- Copy accurately describes the RSVP path.
- Saving midway through preview still lets the guest continue responding.
- Multi-module workshops do not unlock RSVP until all required modules/prompts are completed.
- Partial guest saves enqueue the incomplete-workshop email and create no RSVP; complete guest saves create one unconfirmed RSVP and enqueue the earned-but-account-required email.
- The partial-save email's Continue link returns to the same workshop while it remains current, including an unlinked workshop; its registration link preserves that workshop ID for local-answer import. A link to a workshop that is no longer current cannot accept new public responses.
- Continuation emails use a signed, seven-day guest link. It restores saved prompt answers and the email, skips repeated email capture, and resumes at the first unanswered prompt. A guest upgrade requires the emailed token; email/guest ID alone cannot claim the record. Older or expired links can request a fresh email without revealing whether the address exists.
- The preview landing rows show prompts left or a completed/check state with read-only answer review. Continue skips completed work. On the last available answer, an emailed guest continuation auto-saves and shows `Join Workshop` only when the API confirms the RSVP; failed saves remain retryable. Unsigned visitors still submit an email for their first database save.
- Registration import of the final locally held prompt creates one RSVP; a partial import creates none. Repeated saves and an explicit `/rsvp/create` check do not create duplicates.
- Guest RSVP detail/status access and self-confirmation remain blocked until account upgrade and email verification. Admin access and check-in of unconfirmed RSVPs remain allowed. Apply `back_end/migrations/unique_workshop_rsvp_per_user.sql` after resolving any duplicate rows, then verify duplicate submissions cannot create another RSVP.
- From the locked RSVP page, an unverified signed-in user can request a fresh account-confirmation email directly. The no-token `/confirm-email` page offers resend without calling the link invalid; a successful resend hides stale-token errors. Verification should unlock the same RSVP after a refresh.
- The expired guest-link `Send Fresh Link` action sends a guest continuation before upgrade, or a fresh account confirmation after upgrade when still unverified. Both cases return the same generic response; neither creates another RSVP.

## Step 2 — Add scoped archive views and public API shapes

Frontend direction:

- Keep `/showcases` as the public entry point.
- Use a `Current` / `Archive` view control on the showcase list.
- Preserve the same scoped view pattern inside `/showcases/:showcaseId` for linked workshops.
- When the selected showcase is already past, show its archive directly without a redundant Upcoming/Archive control.
- Keep the selected view in the URL query string so archive views are linkable and browser navigation works.

Backend surface:

- `/api/showcases/public` returns public showcase marketing details, including location, without user-specific fields.
- `/api/showcases/public/:showcaseId` returns safe showcase detail plus linked workshop card metadata.
- `/api/homepage/feed?workshopId=:workshopId` selects one workshop, but an exact link does not make a later future workshop eligible for the public module runner. Only the current workshop (the nearest upcoming workshop) may expose its modules for public participation, and only its `open` modules accept responses before the event time. Later future workshops remain pending until their cycle opens them. Past previews remain showcase-linked and read-only.
- Workshop and showcase `DATETIME` values are stored as UTC clock values. SQL event cutoffs and current/archive selection must compare them with `UTC_TIMESTAMP()`, even when the MySQL server uses a local timezone. Corrected the affected API, Stripe and notification-worker date gates on 2026-12-14 after SC-034 exposed a five-hour mismatch.
- Existing authenticated workshop endpoints remain private and should not be reused for guests.

Actions:

1. Route homepage workshop discovery CTAs to `/showcases`.
2. Add optional archive views to the showcase list and showcase detail rather than creating a separate archive page.
3. Return linked workshops in a safe public shape:
   - title/name;
   - description;
   - date;
   - whether a homepage preview is available.
   Do not return workshop addresses; public cards render the map-pin/lock tooltip without a location label until login.
4. For the current workshop card, label the exact-workshop action `Respond` when it has open modules before the event time; otherwise use `Preview` when read-only public modules are available. Label the account action `Sign Up`. Later future workshops with pending modules offer only `Sign Up`. Past workshop cards provide only `Preview` when available; past cards without a preview have no action. Logged-in users, including admins, open archived cards in the authenticated module view even when no public preview is available. Do not repeat the active archive tab in a separate list heading for either audience.
   - In showcase detail's Upcoming view, keep the Current Workshop heading with only the nearest future card and add an Upcoming heading above the later future cards.
5. Keep private fields out of public responses:
   - workshop locations;
   - personal response records;
   - RSVP attendee details unless explicitly public;
   - admin analysis drafts;
   - moderation controls.
6. Use actual safe workshop/showcase records. Do not use test data or ship private data behind a visual blur.
7. Treat past showcase details as archive-only and block new paid/member ticket creation after the showcase time.

Acceptance checks:

- Logged-out users can switch between current and archive views at each showcase-tree level.
- Public list/detail browsing does not require an access token.
- Public responses expose showcase logistics but not workshop locations or private participant/admin data.
- A guest can open an eligible workshop's exact homepage preview from its card.
- A guest can save responses from the current workshop while its modules are `open` and before its event time, including earlier on the workshop day. A later future workshop cannot accept public responses while it remains pending.
- Past workshops must not have `open` modules, and guests cannot submit from their read-only archive previews.
- Homepage workshop-discovery CTAs land on `/showcases`.
- Past showcase pages have no ticket action, and ticket creation endpoints reject past showcases.
- Ticket confirmation verifies a succeeded Stripe PaymentIntent for the exact showcase, user, currency, and amount before inserting a ticket. Delayed fulfillment of a payment begun before closing remains allowed.
- New ticket purchases are blocked when any ticket row already exists for that user and showcase, including a cancelled row; repurchase/reissue needs a separate lifecycle decision before charging again.

Execution update (2026-12-14): the showcase/archive audit has 61/64 passing cases, two failures (SC-064 concurrent test purchases produced two Stripe payments for one ticket; SC-065 cancelled membership batch selection collides with the unique ticket key), and one blocked product-policy case (SC-028 private workshop visibility). DEF-01's misleading Get Ticket action on a cancelled ticket was also confirmed. Step 2 remains unsigned pending fixes and retests for the failed cases and a decision on SC-028.

DEF-02 update (2026-12-14): paid ticket initiation now persists one purchase attempt and Stripe PaymentIntent per user/showcase, protected by a MySQL named lock and Stripe idempotency key. Apply `back_end/migrations/add_showcase_ticket_payment_attempts.sql` before deploying the API; it has been applied to the local development database. SC-064 passed its guest and signed-in concurrent API retest without making another charge. Current audit count is 62/64 passing, SC-065 failing, and SC-028 blocked. DEF-01 and DEF-04 remain open.

DEF-04 update (2026-12-16): batch membership issuance now excludes active members who have any existing ticket row for the showcase, including a cancelled ticket. This avoids the duplicate-key error and leaves an intentional cancellation in place. SC-065 passed two live local API calls against an isolated cancelled-ticket fixture; the fixture was removed. The audit now has 63/64 passing, no failed cases, and SC-028 blocked on the private-workshop policy decision. DEF-01 remains open.

SC-028 clarification (2026-12-16): `workshop_public` is an event-setting field, not an access flag: `1` means outdoors in public and `0` means in studio. Both settings use the same public discovery/preview rules and the same account gate for workshop location. The earlier private-workshop visibility concern (DEF-05) was based on a misread of the field and is closed. Creation forms now label the choices Outdoors / In Studio and save the selected value correctly. SC-028 is PASS using the prior guest observation and this clarified expectation; the showcase/archive audit now has 64/64 passing cases. Step 2 still needs review of remaining findings before sign-off.

Remaining findings update (2026-12-16): DEF-01 now explains cancelled-ticket support before purchase, including on the direct ticket page. DEF-03 now refreshes showcase/workshop date grouping while pages stay open and refetches showcase detail at a cutoff. DEF-06 now restricts public previews and saves to the nearest upcoming workshop; a later pending-workshop API probe returned 404 for the feed and 409 for a no-write save. Browser checks for DEF-01/03 and a later `open` module probe for DEF-06 remain before Step 2 sign-off. See the showcase/archive audit for evidence and limits.

DEF-01 sign-off update (2026-12-16): user confirmed both the showcase card and direct ticket page explain a cancelled ticket before purchase. Both now say "Ticket cancelled. Contact support for help." with a red `support` link to `/contact`; the temporary cancelled-ticket fixture was removed. DEF-03 cutoff and DEF-06 later-open-module retests remain before Step 2 sign-off.

Step 2 sign-off (2026-12-18): the showcase/archive audit has 64/64 PASS. The user observed both workshop cutoffs and the showcase cutoff without refreshing, including Respond appearing for the newly current open workshop and the ticket action disappearing after the showcase time. A temporary later open workshop returned 404 for exact public preview and 409 for public save without creating a response. The unusual archived-open Preview was a temporary test-data state; past modules should not remain open in the intended lifecycle. Added an Upcoming heading above later workshop cards. All cutoff fixtures were removed. Proceed to Step 3 access-policy checks.

## Step 3 — Centralize access policy for MVP-critical checks

Goal: stop relying on frontend-only gates for module phases and role visibility.

Create or identify a backend access helper that can answer:

- Can this request view public homepage/archive data?
- Can this user view this module?
- Can this user submit/edit a response for this prompt?
- Can this user view community responses/analytics for this prompt?
- Can this user view materials for this module/workshop?
- Can this user moderate responses?
- Can this user trigger AI analysis?

Rules to encode first:

- Public users:
  - can view homepage snippets;
  - can use homepage preview locally before DB submit;
  - can browse public archive;
  - can browse public showcases with date/time/location;
  - cannot view private modules/responses/materials/personal analytics.
- Participants:
  - can submit only while module is `open`;
  - can view community responses/analytics only after responding to that prompt;
  - can view workshop-level materials only after every module in that workshop is `completed`;
  - can revise rejected responses only while module remains `open`.
- Admin/staff:
  - can moderate responses;
  - can write admin analysis during processing/completed states;
  - can manually trigger AI analysis for eligible prompt types;
  - should not submit prompt responses during `processing`.

Acceptance checks:

- Direct API calls cannot submit/edit after a module enters `processing`.
- Direct API calls cannot fetch private module/material/analytics data while logged out.
- Frontend state and backend decisions agree.

Implementation update (2026-10-04): submission routes now check prompt ownership and `open` status; public email batches require the current workshop; community reads require a prior answer (admin bypass); workshop-level materials wait until all modules complete; direct RSVP creation checks eligibility. Backend policy tests run with `npm test`. Manual browser checks and a successful test-email save remain the final acceptance pass.

Execution audit established (2026-12-18): use [MVP Step 3 Access Policy Audit](MVP_STEP_3_ACCESS_POLICY_AUDIT.md) for the 45 role/phase/API/UI checks. Static review notes do not count as passes.

Step 3 API update (2026-12-30): AP-001–038 now pass against the local development API after fixing two findings. Admin analysis writes now require a processing/completed module. `POST /api/workshops/:workshopid/modules/:moduleid/prompts/:promptid/ai-analysis` is admin-only, requires a processing/completed eligible prompt (template 4, 6, or 8) with approved responses, and queues a stable-ID analysis job. Processing transitions no longer enqueue AI analysis automatically; the worker also filters to approved responses. No OpenAI call was made during validation. AP-039 initially failed in the logged-out UI (Loading and Submit); an account gate now links to the matching public workshop/module/prompt preview, which the user confirmed works. AP-040 and AP-041 later passed UI retests. AP-042 awaits a UI retest after materials phase hardening; AP-043 remains. AP-044 has partial no-write evidence and AP-045 still needs a designated test-email save and UI check. Queued AI jobs were removed.

Step 3 UI update (2026-12-31): AP-040 found that a regular user opening a pending prompt URL saw Loading and Submit even though the API returned 403. The prompt page now renders a pending-access notice with a workshop link and no response controls. An authorized admin opening the same pending prompt route is sent to the authoring editor. The user confirmed the pending denial, open controls, and admin pending/processing/completed views; AP-040 passes.

AP-041 setup (2026-12-31): the participant prompt page now loads community results after that participant answers the exact prompt, without requiring an RSVP. A temporary two-prompt module in current workshop 60 supplies approved and declined responses for UI comparison; leave the second prompt unanswered during this test so no RSVP is earned. Remove this fixture after the related access checks.
The user confirmed the current-prompt before/after UI behavior and the archived completed-prompt view; the database shows the expected approved-only results and no RSVP. AP-041 passes.

AP-042 correction (2026-12-31): no material may be prepared while any workshop module is pending or open. Temporary material 30 in still-open workshop 60 was removed. Once every module reaches processing, admins may prepare materials; only after every module completes may registered users view/download them. The workshop detail action follows the same phases. The user confirmed the UI retest passed.

AP-043 and AP-044 (2026-12-31): the user confirmed participant/admin moderation and admin-analysis UI checks passed. The public response API returned 409 for non-current/past, pending, and processing prompts without creating a guest or response; temporary current-workshop fixtures were removed. AP-045's first guest save persisted two responses and an RSVP correctly, but its confirmation card showed too much text and a false Continue Responding action. The saved-state copy/action was corrected. Further screenshots showed that a fully answered, single-module workshop still offered Finish Workshop, Resume Saved Work, and cautious RSVP copy before email capture. The feed now marks when every required module is open and nonempty, letting the runner offer Get RSVP only after all those prompts have been answered locally. UI retest remains before Step 3 sign-off.

AP-045 midway and final retests (2026-12-31): a temporary second open module let the user finish the first module and save with email before the second. The user confirmed the UI continuation, and the database had exactly the first module's two responses with no RSVP. The test guest and second module were removed. The user then confirmed the corrected single-module Get RSVP, email, and post-save states. The final guest had both prompt responses and one RSVP; that disposable guest and its rows were removed. Step 3 audit is signed off 45/45 PASS. The labeled AP-041 response fixture in current workshop 60 is retained for Step 4 and should be removed afterward.

## Step 4 — Fix moderation and rejected-response revision flow

Implementation update (2026-12-31): `add_workshop_response_moderation_status.sql` adds explicit pending/approved/declined state and backfills legacy acceptance `0` rows as pending because their decline history is unknowable. Apply this migration before deploying the updated API. The API permits revision only for the owner's declined response while its module is open, returns that row to pending, and makes repeat decline requests idempotent. Admin cards now use one state control; a declined participant sees an edit action only while open. A decline queues one targeted notice with an edit link and a scheduled processing deadline when available. The local notification worker remains stopped during the audit, so no delivery is being exercised. See [Step 4 Moderation Audit](MVP_STEP_4_MODERATION_AUDIT.md) for live API results and remaining UI checks.

Step 4 sign-off (2026-12-31): the user confirmed the admin state control, declined-response editing, and processing read-only UI. The revision reused its response row and reset moderation to pending. The admin later saw Declined because the same response was intentionally declined again to stage the processing check. The audit is 10/10 PASS; six temporary responses, three prompts, two modules, and one RSVP were removed, while workshop 60 and test accounts remain. An additional admin view refresh on focus/visibility and after moderation was built to prevent a long-open card from showing an outdated state; its supplemental browser retest is recorded below.

Step 4 supplemental retest (2026-12-31): the user confirmed that, after revising a declined response in a separate window, returning to the open admin page showed the new answer as pending without a manual refresh. A later admin approval was a separate action. The supplemental response, two prompts, and module were removed; no RSVP was created. Step 5 documentation updates are next.

Actions:

1. Replace two persistent approve/decline buttons with a clear dynamic moderation control.
2. Show current moderation state:
   - pending/unreviewed;
   - approved;
   - declined.
3. Allow admins to intentionally change/toggle moderation state.
4. When a response is declined:
   - notify the user;
   - include the module closing/processing deadline if known;
   - link to edit the response if module is still `open`.
5. Add frontend edit affordance only when:
   - response belongs to the user;
   - response is declined;
   - module status is `open`;
   - prompt is still editable/submittable by policy.

Acceptance checks:

- Approved/declined responses do not still show confusing twin buttons.
- Declined users can revise while open.
- Declined users cannot revise after processing.
- Rejected responses are excluded from analytics/AI analysis.

## Step 5 — Update first-pass docs during implementation

Step 5 update (2026-12-31): product memory now records the three moderation states, legacy `acceptance=0` migration limit, and revision rule. This plan records Step 4 implementation, UI sign-off, and supplemental refresh retest. `AGENTS.md` now documents migration order, response/notification behavior, approved-only reads, and the pending-module cycle rule. The email design plan now lists the declined-response notice and its remaining inbox/delivery checks. No further test group is defined in this phase-one starter plan; use the MVP product memory and remaining audit documents to select the next workstream.

As code changes happen, keep these docs current:

- `docs/MVP_PRODUCT_MEMORY.md`
- `docs/MVP_PHASE_1_STARTER_PLAN.md`
- `AGENTS.md` if new route maps, env vars, commands, or architectural decisions emerge.

Do not bury product decisions only in code comments.

## Suggested first branch

Use a branch name like:

```text
codex/mvp-phase-1-public-preview-access
```

## Suggested first commit scope

Keep the first implementation commit narrow:

1. homepage preview audit/fix;
2. localStorage persistence;
3. copy correction;
4. scoped showcase/archive view implementation if small.

Then make access policy hardening a second commit/PR-sized chunk.

## PR review fixes (2027-01-01)

- Scheduled lifecycle jobs arriving before their prerequisite phase remain pending and are delayed 30 seconds; retries do not consume later transitions. Jobs for phases already reached/passed and cancelled jobs remain no-ops.
- Manual AI requests retry retained failed jobs and deduplicate concurrent requests. Eligible admin prompt and materials-review views now offer Request AI analysis and Refresh results; an approved response is required.
- The disposable guest-journey fixture now applies the guest reminder migration.
- Validation: 53 backend and 10 frontend tests passed; production build passed. Disposable MySQL activity, account/ticket/API and guest-journey checks passed; real Redis lifecycle tests cover early completion followed by processing recovery, and AI queue tests cover failure retry, concurrent requests and regeneration. Browser checks with mocked APIs verified admin/phase/approval gating, scoped request URL, success/error feedback and refresh. Full frontend lint remains at 116 errors and 22 warnings; the new control and modified review panel pass focused lint. No external AI, payment or notification providers were called.
