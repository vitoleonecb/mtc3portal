# Local guest notification audit

Run from `back_end/` with Node 20.6+ and the local development database:

```sh
node script_testing/notificationAudit/runGuestAudit.js
```

The script requires an empty current workshop and creates a labeled open module,
two prompts, and disposable `.invalid` guests. It starts the real API on port 3037
and invokes the real notification worker handler with jobs captured from that API.
An ESM loader replaces BullMQ/Redis with in-memory doubles and Postmark/Twilio
with recording mocks. It neither connects to real Redis nor calls either delivery
provider. Existing API/worker processes are not reconfigured.

Checks cover N-001, the API portion of N-002, invalid/expired/legacy link and
concurrency variants for N-003/004, unchanged ordinary signup verification, and
guest account credentials staying out of decline SMS. Real Redis retries,
inbox/handset delivery, and browser behavior are outside this script's coverage.

Normal runs remove the disposable user/RSVP/response/prompt/module rows in a
`finally` block. A forced process kill can interrupt cleanup; use the labeled
fixture IDs in the output to inspect and remove only that run's records.

For the manual N-002 browser handoff:

```sh
node script_testing/notificationAudit/runGuestAudit.js --prepare-ui
```

This runs N-001 and leaves the guest unregistered. Its captured email is written
to `/tmp/mtc-notification-audit-guest.html`; fixture IDs and registration URL are
in `/tmp/mtc-notification-audit-fixture.json`. These files contain a usable test
account link and must stay local. Remove the listed fixture rows and both files
after the UI check. Do not create another fixture while that module remains.

For N-003, `--prepare-expired-ui` prepares an expired registration link and tests
the fresh-link request through the API and mocked worker. The local manifest
contains `expiredUrl` and a working replacement `registrationUrl`. No real email
arrives when testing the ordinary UI's fresh-link button while local notification
creation is disabled; worker delivery is checked separately with the mocks.

After a UI test, run `node script_testing/notificationAudit/cleanupUiFixture.js`.
It validates the manifest against the labeled module, user email, prompt list,
responses and RSVP before deleting only those records and the temporary files.
It stops if unexpected data is attached to the fixture.

`--reuse-ui-fixture` allows the API regression run to create a separate disposable
guest on the existing manifest's labeled prompts. It checks the current workshop,
module name/status, and exact prompt list first, then removes only its own new
users/responses/RSVPs. The existing UI guest, module, prompts, and manifest remain.

The historical `--baseline` option asserts the pre-fix redundant-confirmation
behavior and is expected to fail against the corrected implementation.

For N-006, retain the UI fixture and run these separately from `back_end/`:

```sh
node script_testing/notificationAudit/runFreshLinkAudit.js
node script_testing/notificationAudit/runFreshLinkAudit.js --ineligible
```

Each uses the same isolated API/queue/provider setup on port 3037. The main run
checks generic replies, guest/account mail eligibility, explicit repeated sends,
five-per-IP/hour throttling, old/new link usability, and unchanged DB state.
The second run checks guests with no saved work, unrelated workshops, and invalid
input. Both remove only their disposable accounts and retain the UI guest.
No actual inbox delivery or durable notification-history persistence is claimed.

For N-007, while the original fixture's workshop remains current:

```sh
node script_testing/notificationAudit/runPartialGuestAudit.js
node script_testing/notificationAudit/runPartialGuestAudit.js --prepare-ui
```

The first checks partial-save/continuation/completion and replay behavior, then
removes only its disposable guest and response/RSVP rows. The second retains a
new guest with one saved answer and no RSVP. Its captured email and private
manifest use `/tmp/mtc-notification-partial-email.html` and
`/tmp/mtc-notification-partial-fixture.json`; it does not overwrite the original
fixture manifest. Remove this partial guest's rows and files after UI sign-off
before running the original module cleanup. Activity history remains as designed.
The existing `create_activity_events.sql` migration is a prerequisite for the
current API's transactional guest save logging.

For N-008, use `runPartialGuestAudit.js --upgrade-partial` to verify a partial
guest upgrades with preserved answers and verified email but no RSVP, then earns
one after authenticated completion. Add `--prepare-ui` to retain a fresh partial
guest for manual registration instead. This mode uses separate
`/tmp/mtc-notification-partial-upgrade-fixture.json` and
`/tmp/mtc-notification-partial-upgrade-email.html` files. The current activity
writer also requires `add_activity_ticket_references.sql` after the base migration.

N-009 runs with `node script_testing/notificationAudit/runDelayedGuestAudit.js`.
It guards/reuses the original current workshop fixture, creates three disposable
guests via the real API, delays/reorders real captured worker jobs, checks partial
and earned eligibility, account upgrades, missing records, legacy payloads and
explicit fresh-link requests, then cleans its accounts/responses/RSVPs. Activity
history remains. Queue/Redis and delivery providers are mocked; retained UI
fixtures are preserved. It does not claim deduplication of still-current job
retries or atomic external delivery, covered separately in N-040–045.

For N-010, start a dedicated temporary MySQL server with an insecure root account
and networking disabled, plus an optional private Redis Unix socket. Do not use
production sockets. Run from `back_end/`:

```sh
N010_MYSQL_SOCKET=/path/to/disposable/mysql.sock node script_testing/notificationAudit/runReminderAudit.js
N010_MYSQL_SOCKET=/path/to/disposable/mysql.sock N010_REDIS_SOCKET=/path/to/private/redis.sock node script_testing/notificationAudit/runReminderAudit.js --real-queue
```

The runner reads local schema and labeled workshop/prompts, creates its own
`n010_audit_*` database on the disposable server, and removes that database on
completion. It never writes into the source database. The first mode checks
real routes/worker with queue/provider mocks; the second uses real BullMQ/Redis
and only mocked providers. Test due times are accelerated only in the isolated
fixtures; production scheduling remains 24 hours. All runtime pools are redirected
through `reminderMysql.js`. Shut down the private servers after testing.
