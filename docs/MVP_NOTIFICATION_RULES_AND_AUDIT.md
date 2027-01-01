# MVP notification rules and audit

Status: rule review and execution started. N-001 passed with recording delivery mocks; N-002 passed API and user-confirmed UI checks. No real inbox/SMS delivery has run. Remaining proposals are not signed off merely by being listed here.

Execution checklist: [Notification Behavior Audit](MVP_NOTIFICATION_BEHAVIOR_AUDIT.md) contains 64 numbered API, worker/mock, UI, inbox, and SMS tests and current results. N-001–005 have passed; next is N-006 fresh-link requests and rate limits, beginning with API/worker checks.

Sources: [Product memory](MVP_PRODUCT_MEMORY.md), [Email design plan](EMAIL_TEMPLATE_DESIGN_PLAN.md), `back_end/workers/notificationWorker.js`, `back_end/services/notificationService.js`, and the guest registration/save routes.

## Review order and inventory

“Email/SMS” below means the existing worker dispatches through the user's selected channel; it does not establish that consent, recipient eligibility, retries, or delivery have passed testing.

| Order | Notification | Current channels | Rules to establish and test |
| --- | --- | --- | --- |
| 1 | Guest has earned workshop RSVP; create account | Email | Email ownership proof, preserve responses/RSVP, prevent duplicate account and invitation, correct next action. |
| 2 | Guest saved partial workshop work | Email | Continue the same workshop, preserve answers, reflect current completion at send time, do not imply RSVP earned. |
| 3 | Ordinary account email confirmation | Email | Exact account/address, expiry, one-time redemption, resend limits, no verification from an on-site button alone. |
| 4 | Password reset | Email | Requested reset only, limited purpose and expiry, one-time completion, clear recovery path. |
| 5 | Module opened | Email/SMS | Module actually open at send time, eligible recipients, chosen event/channel settings, one notice per opening. |
| 6 | Last day to submit | Email/SMS | Still incomplete and open, accurate processing cutoff/timezone, suppress expired reminders. |
| 7 | Response declined | Email/SMS | Owner only, still declined, edit action only while open, known deadline, one notice per review transition. |
| 8 | Workshop RSVP earned/unconfirmed | Email/SMS | Existing earned RSVP, avoid duplicates with guest account invitation, distinguish earned from attendance confirmed. |
| 9 | Materials ready | Email/SMS | All workshop modules completed, materials exist, recipient can access them, one ready notice. |
| 10 | New showcase announcement | Email/SMS | Public details accurate, event still upcoming, announcement preferences respected, no duplicate campaign send. |
| 11 | Showcase RSVP/unconfirmed membership ticket | Email/SMS | Ticket exists and is still unconfirmed, correct membership entitlement and destination, no false purchase claim. |
| 12 | Showcase ticket confirmation | Email/SMS | Confirmed ticket backed by valid payment/claim; receipt policy must be decided separately from optional announcements. |
| 13 | Admin response needs review | Not implemented | Admin recipients only; pending initial/revised response; batching, deduplication, and review link. |
| 14 | Later reminder after partial guest save | Email, optional unchecked opt-in | One reminder 24 hours after first opted-in save; persist due time; suppress after cancellation, completion/account creation or when no unanswered prompt remains open in the current workshop. |

The monthly showcase check and showcase-created fallback are job producers, not separate customer notification types. Separate workshop announcements, event-day reminders, and showcase reminders also remain unimplemented ideas in the email design plan.

## Shared proposed reliability rules

1. Create a notification only after its triggering database change commits. Track durable delivery intent so a temporary queue outage does not silently lose an important notice.
2. Identify the logical event, recipient, and channel. Retried jobs must not knowingly resend a channel already accepted by its provider. A deliberately requested fresh link is a new event, subject to limits. Exact once-only external delivery cannot be assumed after an ambiguous provider timeout.
3. Check current eligibility and event state immediately before sending. Suppress obsolete reminders and update stale wording/actions where appropriate.
4. Treat channels (email/SMS/both/none) and event subscriptions separately. Decide which requested account or transaction messages are essential. Optional broadcasts require the user's relevant preferences; essential email must not imply permission to send SMS.
5. Record each channel outcome separately: queued, provider accepted, delivered when reported, failed, or suppressed with a reason. Provider acceptance is not inbox delivery. Retry temporary failures with a bounded policy; expose permanent failures for support.
6. Verify destination ownership where required. Email proof does not verify a phone number. Define phone verification and SMS opt-in/out behavior before enabling SMS delivery.
7. Use trustworthy site destinations, current permissions, and accurate timezone-aware deadlines. Opening a notification must not grant access beyond the action its credential authorizes.
8. Keep account-link credentials out of logs and analytics. Provide a safe expired-link recovery path. A link preview or email scanner must not create an account, set a password, or confirm attendance.
9. Test plain text, mobile email, blocked images, long names, and SMS length. Keep essential instructions in text and avoid confidential response content in messages.
10. Use mocked providers and isolated fixtures first. Actual inbox/SMS tests require an explicitly designated recipient and requested send.

## Flow 1: guest completes all prompts and creates an account

### Baseline observed before N-002 correction

- Public save persists responses and creates one unconfirmed guest RSVP when all required prompts are answered.
- It queues `guestRegistrationInvite` with an earned-RSVP branch; the worker emails account-creation and continuation links.
- The current guest credential is tied to guest user ID, email, workshop, and a `guest_workshop` purpose, and expires after seven days. It also supports returning to saved work; it is not currently a dedicated consumed-once registration record.
- Registration checks the credential and matching guest identity, upgrades the same user row, explicitly writes `email_verified = FALSE`, and queues another confirmation email.
- Thus, clicking the existing emailed link does not currently eliminate the second confirmation step.

### Implemented correction, N-002 UI confirmed

New guest credentials carry an email-ownership marker and are delivered only through email; guest decline SMS now uses a public workshop URL without that credential. Registration requires this marker and atomically upgrades only the matching guest/email, records email verification, and queues no redundant confirmation. The existing seven-day lifetime is retained. Successful upgrade consumes registration authority through the guest-to-user transition; repeat/concurrent requests cannot overwrite the account. Legacy tokens can continue saved work but registration requests a fresh emailed link. The account-created action leads to the earned RSVP or incomplete workshop. Ordinary signup still sends confirmation. API, negative-link, concurrent-upgrade, mocked channel, and N-002 UI checks passed; see execution evidence in the audit. Resend revocation policy remains to be settled for N-006; this change does not silently invalidate all older links whenever a new email is requested.

### Proposed user experience

1. Guest completes and saves all required answers with their email.
2. Server saves the answers, creates one unconfirmed RSVP, and emails: “You've earned an RSVP. Create your account to access it.”
3. The email's Create account action opens registration with the destination email fixed to the address that received the link.
4. Guest chooses their account details and password and explicitly submits registration.
5. Server validates the email-delivered proof and atomically upgrades that same guest record, records the email as verified, and consumes the registration authorization. Preserve the existing answers and RSVP. Do not send a redundant confirmation email for the unchanged address.
6. The authenticated participant proceeds to their earned RSVP. Email verification and confirming that they will attend remain distinct; the RSVP stays unconfirmed until their existing attendance-confirmation action.

### Preconditions for implementation

- Proof must be delivered to the address being verified, not returned to an unauthenticated requester merely for entering that address. An ordinary Create Account button is not ownership proof.
- Validate intended purpose, exact account/address, expiry, and unused registration authorization server-side. Select an explicit expiry and resend/revocation policy during implementation; do not silently treat every seven-day continuation link as a new general login credential.
- Consume registration authorization only on successful explicit registration, not on an initial page visit. Use an atomic guest-to-account transition so concurrent submissions cannot replace the newly chosen password or identity.
- Changing the email requires fresh verification of the new address. Existing full accounts route to login/recovery, not guest replacement.
- Old guest capabilities must stop authorizing changes after upgrade. Expired/used links need a clear login or fresh-link path.
- Keep ordinary registration's verification step. A guest who follows a valid emailed continuation link before finishing the workshop can use the same ownership principle for account creation, but this does not earn an RSVP early.

Security basis: OWASP describes email ownership verification using a limited-use credential sent to the email address, with expiry, account binding, and protection against account pre-hijacking. Using that proof during registration is a proposed application design, not a claim that the present flow already meets every prerequisite. [OWASP Email Validation and Verification](https://cheatsheetseries.owasp.org/cheatsheets/Email_Validation_and_Verification_Cheat_Sheet.html).

### Acceptance checks to run after implementation

- Valid emailed registration proof upgrades the same guest, marks the unchanged email verified, preserves answers/RSVP, and queues no second confirmation email.
- On-site registration without that proof still requires email verification.
- Invalid, expired, wrong-account, wrong-address, reused, and concurrent redemption cannot modify another account or overwrite an upgraded account.
- Link preview alone performs no account creation or RSVP confirmation.
- Partial-save guest can create a verified account but gets no premature RSVP.
- Registration succeeds without creating duplicate response/RSVP records or duplicate notices on retries.

## Initial findings for subsequent audit

These are code-review findings, not executed test results:

- `sendEmail`/`sendSms` currently catch provider failures and log them; callers may finish successfully despite delivery failure. Retry behavior needs explicit testing and correction.
- N-009 corrected stale guest invitations: the worker compares the job’s `rsvpEarned` snapshot with the current workshop RSVP and suppresses mismatches. Account upgrades also suppress guest invitations. Current-state duplicate/retry delivery remains separate reliability coverage.
- The worker checks some event preferences but the shared dispatcher handles only the channel. Define consistent per-event eligibility and essential-message policy.
- The baseline guest upgrade required a second confirmation. N-002's correction is implemented and passed API and user-confirmed UI checks.
