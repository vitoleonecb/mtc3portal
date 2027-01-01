# MVP logging plan

Decision: collect structured activity history first, keep command-line diagnostics, then add a simple admin history UI. That first UI is now implemented; charts remain deferred. Technical process logs remain separate. This is support history, not a tamper-proof forensic system or a replacement for business records.

## Delivery order

1. **First implementation slice:** MySQL activity table, bounded admin read API, request references, strict event metadata, retention command, and atomic registered-participant response submission/revision and admin moderation events. No UI or chart endpoint yet.
2. **Complete journey coverage:** guest answer saves and account upgrades; RSVP earning, confirmation and check-in; notifications; account authentication/verification; module transitions and ticket outcomes. Add these in small changes with integration tests, preserving existing transaction and delivery semantics.
3. **Admin Activity UI:** filterable history and event details. Confirm usability against real support questions before adding charts.
4. **Optional chart:** daily event counts by outcome, using the same filters. No separate analytics infrastructure unless measurements justify it.

The three backend slices now cover response actions, guest saves/upgrades, workshop RSVPs, notifications, ordinary registration/login/email verification, module transitions and ticket mutations. Seed/import utilities, subscription lifecycle/refunds and provider delivery callbacks remain outside current coverage. Do not infer that an action did not happen merely because no event exists. No historical backfill: existing rows cannot reconstruct past transitions.

## Event inventory

| Area | Events to collect | Safe details |
| --- | --- | --- |
| Registered responses (first slice) | `response.submitted`, `response.revised` | Response/prompt/module/workshop IDs, resulting moderation state |
| Moderation (first slice) | `response.moderated` | Actor, affected participant, old/new state; unchanged requests emit no event |
| Guest participation | `guest.responses_saved` | Saved answer count, workshop and guest ID; server saves only |
| Accounts | `account.created`, `guest.upgraded`, `account.email_verified`, `auth.login_succeeded`, `auth.login_failed` | Known user ID and enumerated reason; do not store attempted email/password |
| RSVP | `rsvp.earned`, `rsvp.confirmed`, `rsvp.unconfirmed`, `rsvp.checked_in` | Participant, workshop, actor; only actual transitions |
| Notifications | `notification.queued`, `notification.skipped`, `notification.provider_accepted`, `notification.failed` | Message type, channel, recipient user ID, job ID, attempt, safe reason/provider reference |
| Lifecycle | `module.status_changed` | Module/workshop, old/new state, admin or scheduled actor |
| Tickets | `ticket.created`, `ticket.claimed`, `ticket.confirmed`, `ticket.unconfirmed`, `ticket.cancelled`, `payment.confirmation_rejected` | User/showcase/ticket references, safe reason; no card data or raw provider payload |
| Rejected actions | `response.rejected` and selected authorization failures | Enumerated reason, known actor and validated target references; separate from success events |

Notification job completion is not evidence of provider acceptance: delivery helpers preserve fail-soft behavior and now record actual provider outcomes in slice 2. Provider acceptance is not delivery; delivery requires provider callbacks. Disabled notification jobs must be recorded as skipped, never queued. Retries have distinct attempt information, while duplicate business transitions must not produce duplicate success events.

## Event storage and integrity

Use one `activity_events` MySQL table. Fields: numeric event ID, server UTC timestamp (milliseconds), event type, outcome, actor kind and ID, affected user ID, workshop/module/prompt/response/showcase/ticket references, request ID, optional job ID, and small allowlisted JSON metadata. IDs are historical references without cascading foreign keys. Retention/deletion policy must also account for account erasure requests and backups.

Keep actor and affected participant separate: an admin moderation event belongs in the participant's timeline. Never trust browser-supplied actor identities or timestamps. Generate request UUIDs on the server and return `X-Request-ID` for support. Notification producers propagate this reference in an optional `_activity.requestId` job field. Existing jobs without it remain supported; no new logging queue is introduced.

For response changes, moderation, guest saves/upgrades and workshop RSVP changes, write the event in the same database transaction as the mutation. Event-write failure rolls back that mutation and returns an error: deploy the migration first. This is an intentional reliability choice for these critical events. Do not mark an action successful before commit. Rejections and external-provider outcomes require separate, bounded best-effort recording; their failure must be visible in sanitized process logs without falsely claiming success.

No response text, notification body/subject, email/phone, passwords, authorization headers, continuation/reset/check-in tokens, full URLs, IP addresses, raw errors, or arbitrary request/job payloads. Metadata is defined per event, not an unrestricted object. Render UI values as text, never HTML. Replace raw URL logging with route templates and stop dumping worker payloads. Broader console redaction remains a follow-up audit.

## Permissions and API

Central permission: `activity.read`, granted only to the current database-backed admin role for MVP. Membership and merit levels do not grant it. Existing authentication middleware refreshes role from MySQL; all list/detail requests also pass the explicit permission check. No public event-write endpoint and no API to edit/delete history. Any later chart/export endpoint must use the same permission. No browser API secret.

- `GET /api/admin/activity`: filtered list plus next cursor.
- `GET /api/admin/activity/:eventId`: one event; 404 for missing/expired records.
- `GET /api/admin/activity/accounts?q=...`: admin-only live account lookup by email/username prefix, separate from stored history.
- Future: `GET /api/admin/activity/summary`.

Responses use `Cache-Control: no-store`. Apply a modest per-admin request limit. Return generic internal failures plus a support reference, never SQL errors. Read permission is global admin access initially; reassess scope before granting it to support staff.

## Filtering and pagination

Initial parameters: `from`, `to` (explicit UTC ISO timestamps), `userId` (affected participant), `actorUserId`, `workshopId`, `showcaseId`, `ticketId`, `eventType`, `outcome`, `requestId`, `jobId`, `limit`, `cursor`. Default seven days, maximum 90-day range, 50 results, hard cap 100. Reject malformed or unknown parameters. Exact matches only; no JSON substring search or arbitrary SQL sorting.

Newest first by `(occurred_at, id)` with cursor pagination. Cursor retains the original date window so subsequent pages do not drift; changing filters requires a fresh cursor. Parameterize values and allowlist all SQL fields. Start with chronological, participant, workshop, showcase, ticket, actor, request and job indexes; use measured query plans before adding event-type/outcome indexes. Do not load all events into React. UI event categories can map to explicit event types in a later API revision.

## Retention and operations

- Activity history: rolling **90 days**. Read API excludes older events even if cleanup has not run.
- Technical process logs: target **7–14 days**, with size-limited rotation. Host rotation is a separate deployment task, not enabled by this feature.
- Cleanup: daily command, deleting batches of 1,000 with a bounded maximum per run. Report if the batch cap is reached; schedule another run rather than an unbounded deletion.
- Keep migration deployment time in the operations record. Future UI shows history coverage start and explains partial event coverage.
- Measure event count, table/index bytes, free disk and memory after the first week. VM capacity is not established by this repository. Check deployed host before deciding a disk budget.
- At 1 KB/event before indexes/overhead, 500 events/day for 90 days is ~45 MB; 2,000/day ~180 MB; 10,000/day ~900 MB. Binary logs and backups are additional. Deleting rows makes space reusable but does not necessarily shrink MySQL files.
- No partitioning, dedicated search service, full payload capture, or live streaming for MVP.

## UI design direction

Admin-only `/admin/activity`: filter card, compact timeline/table, expandable details, then optional chart. Use existing App.css conventions: white background, black 1px borders, -4px 4px shadows, 20px corners, tan selected filters, green success and existing error red. Use labels/icons as well as color. Mobile rows become stacked cards; keyboard focus follows the existing press-in pattern.

Display America/New_York time with a visible timezone and exact timestamp in details. Preserve filters in URLs using IDs, never tokens or email addresses. Link related resources through their existing access-controlled pages. Copyable request ID is the support reference. Recharts/ChartContainer can render daily event counts by outcome later; label event counts distinctly from unique people, and clicking a day narrows the list.

## Validation and rollout

Test permission denial for guests/participants/stale admin roles, SQL parameter handling, date/page limits, cursor stability, metadata rejection, transaction rollback, no-op moderation, distinct actor/subject, and retention bounds. Test actual SQL against a disposable MySQL database when available. Exercise list/detail HTTP endpoints with fixtures; no real messages or payments.

Apply `back_end/migrations/create_activity_events.sql`, then `back_end/migrations/add_activity_ticket_references.sql` before deploying the current API/workers. It is additive; response flows also require the existing moderation migration. Deploy API, verify health and one controlled response/moderation event, then schedule cleanup. Existing UI remains unchanged. Do not run migrations against an unidentified database automatically.

Security references: [OWASP Logging](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html), [OWASP Authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).

## First-slice implementation and verification

Implemented: additive migration; strict event writer; transactional registered response submission/revision and moderation; admin-only list/detail routes; request IDs; safe request route logging; removal of notification job payload dumps; bounded retention command. No frontend files changed. At the end of slice 1, guest and notification outcomes were uninstrumented; slice 2 extends that coverage as described below.

From `back_end/`, run `npm run activity:prune` daily using the deployment host scheduler. It deletes at most 100,000 expired rows per run (100 batches of 1,000), prints a count, and exits 2 if it reaches that cap. The read API hides expired history independently. No cleanup schedule or production log rotation has been installed by this change.

CLI investigation example (replace the participant ID):

```sql
SELECT id, occurred_at, event_type, actor_user_id, user_id, workshop_id, metadata
FROM activity_events
WHERE user_id = 123
  AND occurred_at >= UTC_TIMESTAMP(3) - INTERVAL 7 DAY
ORDER BY occurred_at DESC, id DESC
LIMIT 50;
```

The initial read API accepts timestamps such as `2026-12-31T12:00:00.000Z` (UTC with milliseconds). A next-page request repeats its filters and supplies `nextCursor` as `cursor`; it may omit dates because the cursor preserves the original window. Changing filters requires discarding the cursor. `recordedEventTypes` identifies the implemented coverage.

Validation: 33 backend tests passed, including mocked HTTP list/detail access and transaction failure cases. Disposable MySQL 9.5 verification passed for migration SQL, concurrent submissions, duplicate moderation, forced event-write rollback, metadata privacy, tied-timestamp cursor pagination, detail lookup and retention. MySQL 8 has not been exercised directly. Actual API startup, `/health`, server request references, unauthenticated activity denial and query-value redaction also passed with notifications disabled and dummy database credentials; the health endpoint itself does not verify database connectivity. No populated application database was migrated and no email/SMS/payment was sent. Apply the migration to the intended deployment database before running this API version against real participant submissions.

## Second slice: guest, workshop RSVP and notification history

Implemented backend coverage:

- `guest.responses_saved`: one event per committed save with a positive inserted count; duplicate-only saves emit none. The guest account, saved answers, earned RSVP (if any) and their events share one transaction. Locks protect current-workshop/module eligibility and concurrent guest saves. Validation/authorization failures create no success events. This is server persistence, not browser-local work.
- `guest.upgraded`: the conditional guest-to-user transition and event commit together. Fresh email ownership proof remains required; unchanged user ID preserves responses and RSVP. Concurrent attempts cannot emit two upgrade events. The history records no email, password, proof token or avatar payload.
- `rsvp.earned`: the common eligibility service records only newly created workshop RSVPs, under a participant row lock. Standalone callers commit before queuing notices. Guest callers participate in the save transaction and send their guest notice only after commit.
- `rsvp.confirmed`, `rsvp.unconfirmed`, `rsvp.checked_in`: row-locked changes emit one event only when the underlying state changes. Admin check-in retains the admin actor and affected participant separately. Owner/admin and verified-email access rules remain unchanged. Showcase ticket actions were added in slice 3 below.
- `notification.queued`: a successful queue-add acknowledgement, with job ID and request reference where available. This is not a delivery event or a count of unique messages; repeated scheduler registration/custom job IDs may acknowledge an existing BullMQ job. Batch queue events have no single recipient; delivery events identify individual recipients.
- `notification.skipped`: disabled queue creation, channel/event preferences, missing destination/record, stale guest/moderation state, already-completed work, no recipients, unknown job or no applicable job action. Broadcast SQL selects eligible audiences; it does not write a skip for every opted-out account excluded from that selection.
- `notification.provider_accepted` and `notification.failed`: recorded at actual email/SMS provider calls, independently per recipient/channel. A failed send is never recorded as accepted, even when the existing fail-soft helper lets BullMQ complete the job. Queue-add and worker-processing failures have separate stages/reasons. Provider acceptance does not establish delivery, inbox placement or reading.

Notification metadata is restricted to an allowlisted message type, stage (`queue`, `job`, `delivery`), channel (`none`, `email`, `sms`), attempt and enumerated failure/skip reason. Queue acknowledgements use attempt 0; worker events use the BullMQ attempt number starting at 1. Provider references/raw errors/destinations are deliberately omitted. Resolved moderation/legacy guest resource IDs are attached where available. Server request context uses AsyncLocalStorage to isolate concurrent requests/jobs.

External sends/queue writes cannot share the MySQL transaction. Their history is best effort through a separate two-connection pool, a bounded queue of 20 pending acquisitions, and two-second acquisition/connect/statement timeouts. A history write failure emits a sanitized process warning and must not cause a delivered message to be sent again or turn a successful enqueue into an enqueue failure. These events can be missing during a database outage; no durable outbox/replay or new provider retry policy is introduced. Database mutations remain strict/atomic with history. Cross-process queue and delivery events may be recorded in a different order; correlate by request/job IDs rather than assuming a strict timeline.

Slice 2 rollout (historical; slice 3 adds a migration): no additional schema migration was required beyond `create_activity_events.sql`; `actor_kind` already supports the guest value and notification metadata fits the existing JSON column. Apply that migration before deploying this API/worker code. Deploy both API and notification worker for complete coverage. `_activity` is an additive payload field, so older jobs/workers remain compatible. `DISABLE_NOTIFICATION_JOBS=true` records skipped new enqueues; it does not stop workers or cancel existing jobs. At the end of slice 2, ordinary account/authentication, module lifecycle and ticket events remained deferred; slice 3 adds those below. Delivery callbacks and all UI remain deferred.

Reproducible verification commands (run from `back_end/`; only use isolated test sockets):

```sh
npm test
ACTIVITY_TEST_SOCKET=/path/to/disposable/mysql.sock node script_testing/verifyJourneyActivityMysql.js
ACTIVITY_TEST_SOCKET=/path/to/disposable/mysql.sock ACTIVITY_TEST_REDIS_SOCKET=/path/to/disposable/redis.sock node script_testing/verifyNotificationActivityQueue.js
```

The journey verifier redirects every application MySQL pool to its uniquely named disposable database, exercises real HTTP routes and the real worker handler, and replaces providers and Redis queues with recording mocks. Its isolated rate-limit wrapper raises the request budget to exercise repeated/concurrent cases without changing production limits. The queue verifier uses actual BullMQ/Redis producer and worker with mocked providers. Both remove their fixture databases. No real email/SMS/payment is sent. Test fixture Redis must be disposable because repeatable jobs and queue records are retained there until the instance is stopped.

Second-slice validation completed: all 40 backend tests passed. Disposable MySQL 9.5 HTTP/worker integration passed for partial/full guest saves, invalid/missing proof, duplicate/concurrent saves and upgrades, rollback of account/answers/RSVP on history failure, earning/confirmation/unconfirmation/check-in idempotency, request/job correlation, stale guest skips, disabled enqueues, admin reads (including revoked admin role), and exclusion of addresses/answers/passwords/tokens from history. API `/health` passed as a startup/configuration check. Real Redis 8.4/BullMQ producer/consumer tests passed for queue acknowledgement, provider acceptance, provider failure without false success, and disabled/stale skips. Providers were mocked throughout. A burst test exposed immediate pool-exhaustion drops; the bounded acquisition queue fixes that, and a timeout test verifies late connections are released. MySQL 8 has not been tested directly. No application database migration, worker deployment, retention scheduling or frontend validation was performed in this slice; no frontend files were changed.


### Local audit migration follow-up

During notification case N-007, the real local guest-save route returned 500 because
`activity_events` was absent. After confirming `localhost/mtc3_dev` (MySQL 9.0.1),
applied the existing additive `create_activity_events.sql` migration. The full
partial-save/completion audit then passed without notification-history warnings.
This updates the earlier historical note that no populated application database
had been migrated: the local development database is now migrated. No production
database was changed and no actual provider delivery occurred.


## Third backend slice: accounts, lifecycle and tickets

Implemented ordinary `account.created` and `account.email_verified` as part of the same transaction as the account change. Verification records `confirmation_token` or `guest_proof`; reusing a verification link does not add another event. Guest upgrade continues to emit `guest.upgraded` and now also records the first verified-email transition. Anonymous guest placeholder creation is not ordinary account registration.

Password login records `auth.login_succeeded` or `auth.login_failed`; password-reset auto-login records success with method `password_reset`. Failed attempts use an anonymous actor, and a subject user ID only when the lookup found an account. No submitted email, password, token, IP or raw error is stored. Login history uses bounded best-effort writes, so a history outage does not prevent authentication. Repeated successful logins are separate actions. Rate-limit/middleware rejections are not login-attempt events.

`module.status_changed` records before/after phase, admin or scheduled source, actor, workshop/module and request/job references. Admin changes are workshop-scoped. The worker locks the module and matching cycle-job row; state, history and that cycle row's completion commit together. Repeated or stale scheduled jobs do not emit another transition or regress a module. A tracked job whose target phase has already been reached or passed is consumed without a transition. A job that arrives before its prerequisite phase remains pending and is delayed for 30 seconds, allowing the prerequisite job to recover without losing the later transition. Failed transactional writes leave the phase and cycle row unchanged for retry. Scheduling/cancelling jobs itself is not a module-transition event.

Shared transactional ticket helpers cover verified paid creation (authenticated/public confirmation and webhook), membership claim, admin/scheduled membership batches, and owner confirmation/unconfirmation/cancellation. `ticket.created` records paid/batch issuance; a direct membership claim emits `ticket.claimed`, including its `none` or previous-state origin. A replay or no-op adds no success event. Cancelled ticket slots are not recreated by paid confirmation or batches; existing membership reactivation behavior is preserved. Cancellation changes attendance state, not a Stripe refund.

Payment confirmation rejections record only an enumerated reason and API/public/webhook source, with safe resource references where known. Invalid webhook signatures remain rejected before history processing. Payment validation still checks provider success, amount, currency, showcase and owner; no provider payload/card data is recorded. A paid-ticket database/history failure returns HTTP 500 to the webhook so a retry can finish. Creation paths queue one ticket notice only when they insert a ticket, after commit; concurrent API/webhook confirmation does not create duplicate tickets, events or notices. Ticket notices carry showcase/ticket references through queue and provider outcomes; older jobs without those fields remain supported.

Login, payment-rejection and notification observations share the bounded best-effort recorder. Database mutations above require history to succeed atomically. There is still no durable outbox: a process crash or enqueue failure after commit can lose a notice, and a duplicate request intentionally does not resend it. Provider acceptance is not delivery; this slice does not claim exactly-once external delivery.

### Rollout and verification

Apply `add_activity_ticket_references.sql` once after `create_activity_events.sql`; it adds nullable showcase/ticket references and time indexes. The read API now accepts exact `showcaseId` and `ticketId` filters. Every writer uses the new columns, so apply the migration before restarting any API/worker on this revision. Admin-only access, cursor bounds and 90-day retention are unchanged. The original table was already applied to local `mtc3_dev` during N-007 (above); this slice applied the new migration only to disposable fixtures. At that point local/application deployment still needed the new migration; the subsequent local rollout verification below supersedes that status. No production deployment or cleanup schedule was performed.

The notification worker and its original table-creation SQL now quote the existing `year_month` identifier, which is a MySQL keyword; this does not rename the column or require another migration.

Validation: 46 backend tests; disposable MySQL 9.5 API/worker tests for registration, authentication, verification, manual/scheduled module transitions, paid/public/webhook confirmation races and retry, membership claims/batches, ticket ownership/status changes, rollback, filters and metadata privacy. API startup and `/health` passed. Real disposable Redis 8.4/BullMQ tests verify module state rollback, retry of the same failed job, matching cycle-row completion, request correlation and stale/repeated-job handling. Earlier response and guest/RSVP disposable MySQL regression checks and real Redis notification regression checks also passed. All payment and delivery providers are mocked, and no real charges/email/SMS are performed. MySQL 8 has not been tested directly. No frontend changes or frontend validation belong to this slice; the Activity UI remains deferred.

Reproduce against explicit disposable sockets from `back_end/`:

- `ACTIVITY_TEST_SOCKET=... node script_testing/verifyFinalActivityMysql.js`
- `ACTIVITY_TEST_SOCKET=... ACTIVITY_TEST_REDIS_SOCKET=... node script_testing/verifyLifecycleActivityQueue.js`
- The earlier `verifyActivityMysql.js`, `verifyJourneyActivityMysql.js` and `verifyNotificationActivityQueue.js` fixtures now also apply both activity migrations.

Use a fresh isolated Redis instance for each queue fixture; queued jobs are intentionally not sent to real providers. Each MySQL fixture creates and drops its own uniquely named database.


### N-008 local schema follow-up

After the third-slice writer began using showcase/ticket references, N-008 exposed
the missing columns in local `mtc3_dev`. Confirmed the local database and both
columns' absence, then applied existing `add_activity_ticket_references.sql`.
Partial guest save, account upgrade, login and final response/RSVP creation all
passed afterward. Both activity migrations are now applied locally; production
deployment remains separate. No actual email/SMS was sent.


## Local rollout verification (2026-12-31)

Verified the configured target is `localhost/mtc3_dev`, MySQL 9.0.1. The ticket-reference migration had already been applied during the concurrent notification audit: both nullable unsigned BIGINT columns and both `(resource_id, occurred_at, id)` indexes match the migration. No duplicate `ALTER TABLE` was run. Production rollout remains separate.

Added `script_testing/verifyLocalActivity.js` and explicit local fixture loaders. Run `node script_testing/verifyLocalActivity.js` from `back_end/`. It refuses a nonlocal host or database other than `mtc3_dev`, uses current API/worker handlers and the real local schema, and replaces Stripe, BullMQ/Redis, Postmark and Twilio with in-memory providers. It creates unique temporary accounts/workshop/showcases and removes their records, payment attempts, cycle jobs and history in cleanup. It does not change `.env`, restart existing processes, process existing Redis jobs, or contact real payment/delivery services. This command intentionally mutates temporary fixtures and advances local auto-increment sequences; it is a local verification command, not a production test.

Passed against local schema: registration and confirmation notice; successful/failed login; email verification replay; admin and scheduled module transitions; stale-job handling; concurrent authenticated payment-intent creation returning one mock intent; uncompleted payment rejection; authenticated/public paid-ticket confirmation; webhook replay/race without duplicate issuance/notice; membership claim; confirm/unconfirm/cancel; notification email/SMS acceptance, email failure and preference skip; request/showcase/ticket correlation; admin-only list reads and private-content exclusion. The final run produced 25 activity records, two mocked payment intents, three mock emails and three mock SMS calls; all owned fixtures/history were removed afterward. Notifications were executed through the real worker handler with mocked queue transport; real Redis transport was covered by the earlier disposable tests.

The local schema exposed an additional existing ticket state, `checked_in`. The activity metadata allowlist now accepts it as a prior state so cancelling that ticket keeps working and records `checked_in → cancelled`; this does not introduce a check-in route or change cancellation rules. That case passed through the local API. All 46 backend tests passed after the compatibility fix. `/health` and `git diff --check` also passed. UI, real Stripe sandbox/provider validation, production migration/deployment, retention scheduling and durable notification outbox remain outside this run.


## First admin UI implementation

`/admin/activity` now provides a simple support timeline using existing global CSS conventions: white cards, black 1px borders and offset shadows, rounded inputs, a tan Apply button and labelled outcome colors. The navigation menu adds Activity log only after the backend authorizes an activity read. Direct visitors see explicit signed-out/access-denied states; the existing API authenticates every request and checks the current database admin role. No new client-side secret or backend permission is introduced.

Default window is the last seven days. Admins can select 24 hours, 7/30/90 days or a custom local-time range, choose an exact event type/outcome, and filter participant ID. More filters exposes actor/workshop/showcase/ticket IDs and request/job references. Applying/resetting filters starts a fresh cursor sequence. Each page holds at most 50 events; Older/Newer navigation keeps the applied UTC window fixed. Form drafts do not change results until Apply. The list displays local timestamps and expanded details include the precise UTC timestamp, event/resource/request/job IDs and metadata rendered as plain text. Expansion uses the data already returned by the authorized list endpoint, avoiding a second request per row.

Empty results, loading, connection/server errors, rate limits and expired/denied sessions have dedicated states. Retention and provider-acceptance limitations appear below results. There are no charts, exports, mutation controls or automatic polling. Participant email/username lookup was added in the follow-up below. Filter selections are not persisted or shared in URLs in this first version. The date-window caption describes the loaded results; use Apply filters to refresh the window.

Validation: production frontend build passed (existing large-chunk warnings remain); all 10 frontend tests passed, including date conversion/range/reference validation. Focused ESLint for the activity page/utilities/tests, navigation and route file passed. Full repository lint was run and remains blocked by 116 existing errors in unrelated files (plus warnings); these were not changed as part of this feature. Browser checks using isolated fake activity responses passed for desktop/390px phone layouts, reference wrapping, expansion, older/newer navigation, outcome filtering, empty results, signed-out/403 and error/retry controls. The temporary browser fixture was removed. Backend authorization and cursor behavior are covered by the earlier API tests; this UI pass did not create real participant records or send payments/notifications. Charts remain a later decision after using the log for support investigations.


## Participant lookup

The activity filter now includes **Find a participant**. Search the start of an email or username (2–255 characters), select a matching account, then Apply filters. Results show username, email, ID and account type (including guests); selection uses only the ID in the history query. Clear participant edits the draft filter, and Reset clears the lookup and immediately reloads the default history window. Manual ID entry remains available under More filters. Search Enter submits only the lookup, not the surrounding filter form. No account details or query text are persisted in activity metadata, URLs for the activity page, or browser storage.

The new `GET /api/admin/activity/accounts?q=...` route is registered before the event-ID route and uses the existing current-admin authentication, `activity.read` permission, shared per-admin rate limit and `Cache-Control: no-store`. It returns only `id`, `username`, `email`, `userType` and a `hasMore` hint. Matching is prefix-based under the database collation; exact matches sort first, then username/ID. Values are parameterized and SQL wildcard characters are escaped literally. The database query returns at most 11 matches to the application, with 10 exposed in the response; the UI asks admins to narrow their query if more matches exist. This is a live account lookup, not historical email search. No migration is needed.

Pending searches are aborted when the term changes, on replacement searches and on unmount. Expired/denied access removes the lookup and loaded activity; a late list response cannot restore the authorized view after a lookup denial. Errors, empty results and search progress are explicit; selection buttons work with the keyboard and the mobile layout wraps long emails.

Validation: all 48 backend tests and 10 frontend tests passed. Backend tests cover malformed/oversized input, literal wildcard escaping, result caps/minimal fields, authenticated admin access, denied non-admin access and no-store headers. The local MySQL audit verified lookup by actual fixture email and username, followed by ID-filtered history; fixtures were removed. The frontend production build and focused lint passed; repository-wide lint still reports existing unrelated errors. Browser fixture checks passed for Enter-to-search, matching results, mobile wrapping, selection/apply, clearing, reset, empty results and revoked-access handling. No real payments, email or SMS were sent.
