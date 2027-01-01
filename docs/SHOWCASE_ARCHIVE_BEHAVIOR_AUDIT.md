# Showcase & Archive Behavior Audit

Audit established: 2026-12-13  
Last execution update: 2026-12-18
Scope: Step 2 of [MVP Phase 1 Starter Plan](MVP_PHASE_1_STARTER_PLAN.md).

## Summary and resume point

- Static review: showcase/archive routes, public projections, exact-workshop previews, date gates and Stripe verification are largely implemented.
- Manual execution: **64/64 passed; 0 failed; 0 blocked; 0 not tested.**
- Step 2 signed off on 2026-12-18 after the live cutoff and later-open-workshop regressions passed. Continue with Step 3 access-policy checks.
- SC-001 passed on 2026-12-13, based on the user's manual confirmation of all expected results. No independent runtime execution or captured screenshots/API traces.
- Do not mark a case passed merely because static code implements it. Update actual results, status, and date after each confirmed run; record failures and link defects. Retain regression/retest history.

## Static code audit

| Acceptance area | Static assessment |
| --- | --- |
| Current/Archive showcase list | Implemented |
| Scoped Upcoming/Archive linked workshops | Implemented |
| URL query state and archive deep links | Implemented |
| Public list/detail without token | Implemented |
| Safe public projections | Implemented; workshop setting describes outdoors versus in studio, not access |
| Current-workshop response path | Retested with a later `open` module: exact future preview returned 404, public save returned 409, and response count stayed at zero. |
| Past workshop read-only and save rejection | Implemented |
| Homepage discovery CTA to showcases | Implemented |
| Past ticket sales and member claims closed | Implemented |
| Stripe succeeded intent, ownership, amount and currency checks | Implemented |
| Delayed fulfillment of valid payments | Implemented |
| Duplicate ticket purchase prevention | Retested: concurrent guest and signed-in purchase requests reuse one persisted Stripe PaymentIntent per user/showcase |

Reviewed source: `back_end/showcases.js`, `back_end/homepage.js`, `back_end/stripe.js`, `back_end/services/showcaseTicketPayment.js`, `front_end/my-app-vite/src/pages/ShowcasesPage.jsx`, `ShowcaseDetailPage.jsx`, `TicketPurchasePage.jsx`, `HomePage.jsx`, and `src/components/ArchiveViewToggle.jsx` (frontend paths relative to `front_end/my-app-vite` where appropriate). Static review is not a runtime sign-off.

## Findings / defect log

| ID | Priority | Finding | Status / related tests |
| --- | --- | --- | --- |
| DEF-01 | Medium | Cancelled ticket displays Get Ticket even though paid repurchase is rejected with 409. | Closed 2026-12-16: user confirmed the cancelled state and support guidance on both showcase detail and direct ticket page. Copy shortened on both pages; `support` links to `/contact` with the existing red tooltip-link style. Temporary fixture 28 removed. |
| DEF-02 | High | Two purchase initiations before a ticket row exists create separate PaymentIntents and allow duplicate charges despite ticket-row deduplication. | Fixed with a persisted per-user/showcase attempt, a MySQL lock, and a Stripe idempotency key. SC-064 API retest passed for guest and signed-in concurrency; original duplicate-charge evidence and refund remain in history. |
| DEF-03 | Medium | Date grouping memoized on fetched records may become stale if a page stays open across event closing. Frontend uses client clock; backend gates writes. | Closed 2026-12-18: user confirmed both workshop transitions and the showcase Current-to-Archive transition occurred without refreshing; past detail removed its ticket action. |
| DEF-04 | Medium | Batch membership issuance excluded cancelled tickets from its existing-ticket lookup, causing a duplicate-key error. | Fixed: batch issuance now skips every existing ticket status, preserving cancellations. SC-065 passed via the live local API on 2026-12-16. |
| DEF-05 | Misread field meaning | Public linked workshop and homepage queries do not filter `workshop_public`. | Closed: user clarified `0` means in studio and `1` means outdoors in public. It does not control discovery or participation. SC-028 passed. |
| DEF-06 | Medium | Public homepage feed and save paths currently permit a non-current upcoming workshop with an `open` module, contrary to the clarified current-only participation rule. | Closed 2026-12-18: later open module 105 in workshop 68 was hidden from public preview before it became current. With its date briefly moved to a later future date, live API returned 404 for exact feed and 409 for save; response count remained zero. Original date restored. |
| DEF-09 | Test fixture only | A past `open` module showed Preview during the cutoff test. | Withdrawn 2026-12-18: user confirmed past workshops will not retain open modules in the intended lifecycle. No product rule or code change was needed. |
| DEF-08 | High | UTC workshop/showcase DATETIME values were compared with MySQL's local `NOW()`, leaving response and ticket date gates open after the displayed event time. | Fixed with `UTC_TIMESTAMP()` comparisons; SC-034 retested 2026-12-14 |

Record reproduction, actual result, fix commit and retest result as applicable.

## Test fixtures

Use a development database and Stripe test mode, never real charges. Prepare past, nearest future and later future showcases; linked past completed/pending workshops, a current workshop with open/processing modules, later future workshops with pending modules, an in-studio workshop, and a same-day current workshop. Include registered non-member, active member, admin, guest and cancelled-ticket users. Verify database constraints and use designated test emails. Preserve fixture IDs and environment details as evidence when available.

DEF-01 browser fixture (2026-12-16, removed): cancelled one-off ticket 28, user 65 (`support+midpublictest3@machinetheatercollective.com`), upcoming showcase 10 (`A new one`). It had no Stripe PaymentIntent and `price_paid = 0`; removed after both browser checks passed.

DEF-03/DEF-06 cutoff fixture (2026-12-18, removed): showcase 16, `Cutoff Audit Test`, closed at **5:20:32 p.m. Eastern**; first workshop 67 closed at **5:12:32 p.m. Eastern** with a pending module; later workshop 68 closed at **5:16:32 p.m. Eastern** with open module 105 and one temporary prompt. No tickets, payments, responses, or RSVPs. Times were verified against the API's UTC serialization (`2026-12-18T22:12:32Z`, `22:16:32Z`, `22:20:32Z`); a one-off mysql2 probe without `timezone: 'Z'` misleadingly displayed them five hours later. Before the first cutoff, live local API returned `preview_available=0` and `respond_available=0` for later workshop 68; the default feed selected workshop 67 and an exact future feed for 68 returned 404. All fixture records were removed after retest.

Presentation note (2026-12-18): user confirmed that the singular Current Workshop heading above both the current and later cards is confusing. Added a distinct Upcoming heading above later cards after the live no-refresh cutoff observation; product memory and plan reflect the choice.

DEF-03 live checkpoint (2026-12-18, 5:12:32 p.m. Eastern): user confirmed without refreshing that later workshop 68 became the Current Workshop and gained Respond after first workshop 67 closed. The live public API projected `preview_available=1` and `respond_available=1` for workshop 68 after the cutoff. The second workshop and showcase cutoffs remain to observe.

DEF-03 live checkpoint (2026-12-18, 5:16:32 p.m. Eastern): user confirmed without refreshing that workshop 68 left Upcoming, disappeared as Current Workshop, and appeared in Archive without Respond. The live API projected `respond_available=0`. First workshop 67 correctly had no Preview because its module stayed pending. Workshop 68 still showed Preview because its temporary open module was not advanced to processing/completed; recorded DEF-09 for the misleading archived action.

DEF-03 live checkpoint (2026-12-18, 5:20:32 p.m. Eastern): user confirmed without refreshing that showcase 16 left Current, appeared in Archive, showed Archived on its detail page, and lost its ticket action. The live public API reported `showcase_status=completed`. User clarified the past-open-module observation was only an artificial fixture state, so DEF-09 was withdrawn.

DEF-06 API retest (2026-12-18): briefly moved temporary workshop 68, still with an open module, to a later future date. After restarting the local PM2 API, exact public feed returned HTTP 404 and public save returned HTTP 409; prompt response count remained 0 before and after. Restored the date, then deleted the prompt, both modules, both workshops, and showcase 16 in a guarded transaction. Backend tests passed 21/21; changed frontend file passed ESLint and production build passed.

## Manual execution log

Status values: PASS, FAIL, BLOCKED, NOT TESTED. Expected results are the test oracle; actual results are separate.

| ID | Scenario | Procedure | Expected result | Actual result / evidence | Status | Date |
| --- | --- | --- | --- | --- | --- | --- |
| SC-001 | Public showcase access | Logged out, open /showcases with an upcoming showcase | No login redirect; Showcases heading; Current selected; Archive available; nearest showcase and public logistics visible; no admin controls or authentication errors | User confirmed all expected results in manual browser test | PASS | 2026-12-13 |
| SC-002 | Current filtering | Select Current | Only future showcases appear; empty state if none | User confirmed expected behavior; no separate runtime evidence captured | PASS | 2026-12-13 |
| SC-003 | Current ordering | Review multiple future showcases | Nearest first; additional showcases under Upcoming in chronological order | User confirmed expected behavior; no separate runtime evidence captured | PASS | 2026-12-13 |
| SC-004 | Archive filtering | Select Archive | Only past showcases appear | User confirmed expected results | PASS | 2026-12-13 |
| SC-005 | Archive ordering | Review multiple past showcases | Most recent past showcase first | User confirmed expected results | PASS | 2026-12-13 |
| SC-006 | Archive refresh | Refresh while in Archive | Archive remains selected | User confirmed expected results | PASS | 2026-12-13 |
| SC-007 | Browser navigation | Toggle views, use Back and Forward | Correct view restored | User confirmed expected results | PASS | 2026-12-13 |
| SC-008 | Archive deep link | Open /showcases?view=archive | Archive opens immediately | User confirmed expected results | PASS | 2026-12-13 |
| SC-009 | Empty archive | Use dataset with no past showcases | No archived showcases message | User confirmed expected results | PASS | 2026-12-13 |
| SC-010 | Showcase card logistics | Inspect public cards | Name, description, date, time and location visible | User confirmed expected results | PASS | 2026-12-13 |
| SC-011 | Participant list | Repeat navigation as registered participant | Same filtering and navigation | User confirmed expected results | PASS | 2026-12-13 |
| SC-012 | Admin list | Repeat navigation as admin | Creation controls appear appropriately | User confirmed expected results | PASS | 2026-12-13 |
| SC-013 | Upcoming showcase detail | Open upcoming showcase | Upcoming linked workshops displayed | User confirmed expected results | PASS | 2026-12-13 |
| SC-014 | Workshop archive filtering | Select Archive on upcoming showcase detail | Only past linked workshops appear | User confirmed expected results | PASS | 2026-12-13 |
| SC-015 | Workshop archive refresh | Refresh detail archive view | Selected view persists | User confirmed expected results | PASS | 2026-12-13 |
| SC-016 | Past showcase detail | Open past showcase | Archive opens automatically | User confirmed expected results | PASS | 2026-12-13 |
| SC-017 | Past showcase toggle | Inspect past showcase detail | No redundant Upcoming/Archive toggle | User confirmed expected results | PASS | 2026-12-13 |
| SC-018 | Workshop location privacy | Inspect public workshop card | Locked without actual address | User confirmed expected results | PASS | 2026-12-13 |
| SC-019 | Location tooltip | Activate location lock tooltip | Registration guidance | User confirmed expected results | PASS | 2026-12-13 |
| SC-020 | Open module card | Inspect current workshop with open prompts | Respond and Sign Up available | User confirmed expected results | PASS | 2026-12-13 |
| SC-021 | Processing card | Inspect current processing-only workshop | Preview and Sign Up available | User confirmed expected results | PASS | 2026-12-13 |
| SC-022 | Pending card | Inspect upcoming pending-only workshop | Only Sign Up available | User confirmed expected results | PASS | 2026-12-13 |
| SC-023 | Past preview card | Inspect past workshop with preview | Only Preview available | User confirmed expected results | PASS | 2026-12-13 |
| SC-024 | Past pending card | Inspect past pending-only workshop | No public action | User confirmed expected results | PASS | 2026-12-13 |
| SC-025 | Participant archived workshop | As a registered non-admin user, open a past workshop card from a showcase detail archive (including a pending-only workshop if available), not the homepage preview | Authenticated module view opens | User confirmed expected results | PASS | 2026-12-13 |
| SC-026 | Admin archived workshop | As an admin, open a past workshop card from a showcase detail archive, not the homepage preview | Authenticated module view opens | User confirmed expected results | PASS | 2026-12-13 |
| SC-027 | Section headings | Inspect all views as guest and authenticated user | No redundant active archive heading | User confirmed expected results | PASS | 2026-12-13 |
| SC-028 | In-studio workshop visibility | Inspect an in-studio workshop as guest and request preview | Same public discovery and preview rules as outdoors; location stays account-gated | Prior guest inspection showed the location hidden and previous responses anonymized. User clarified on 2026-12-16 that `workshop_public = 0` means in studio, with no special access restriction. | PASS | 2026-12-16 |
| SC-029 | Exact workshop navigation | Click Respond on the current workshop from its showcase | Current workshop opens on homepage | User confirmed the selected workshop opened in the homepage guest/public flow | PASS | 2026-12-13 |
| SC-032 | Past direct submission | POST homepage responses for past workshop | Rejected without database changes | Local API returned HTTP 409 for past workshop 57, prompt 125 (intentional test data with an `open` module); test-email user count stayed 0 and prompt response count stayed 1 before/after | PASS | 2026-12-14 |
| SC-033 | Same-day current response | Save in the current workshop before its event time later today, with an `open` module | Allowed | User reported responding as guest; MySQL confirms guest user 73 saved response 1881 for prompt 136 in workshop 62, module 99 at 2026-12-14 21:20:59 UTC, before the 2026-12-15 04:00 UTC event time | PASS | 2026-12-14 |
| SC-034 | After-time response | Attempt save after scheduled workshop time | Rejected | Initial API probe returned 200 after workshop 66's displayed 4:44 p.m. Eastern cutoff (DEF-08). After UTC date-gate fix, API returned 409; prompt 140 response count stayed 0. Public showcase detail reported `respond_available: 0`, and exact-workshop feed returned no open modules. | PASS | 2026-12-14 |
| SC-035 | Preview isolation | As a logged-out visitor, submit a prompt locally in the current workshop without email save; open a different workshop's read-only archive preview, then return and refresh the current preview | The unsaved answer appears only in the current workshop and survives the return and refresh; it does not appear in the archived workshop preview | User confirmed expected results in manual UI test | PASS | 2026-12-14 |
| SC-036 | Homepage discovery CTA | Click workshop discovery link | Navigates to /showcases | User confirmed View Workshops opens /showcases in manual UI test | PASS | 2026-12-14 |
| SC-037 | Public list API | GET /api/showcases/public without token | 200 | Local API returned HTTP 200 with 13 showcase records and no token | PASS | 2026-12-14 |
| SC-038 | Public detail API | GET /api/showcases/public/:id without token | 200 | Local API returned HTTP 200 for showcase 12 with matching ID and no token | PASS | 2026-12-14 |
| SC-039 | Showcase JSON privacy | Inspect public list/detail JSON | No user-specific ticket records | Public list and showcase 11 detail exposed only showcase marketing fields and linked workshops; no ticket or user record fields | PASS | 2026-12-14 |
| SC-040 | Workshop JSON privacy | Inspect linked workshop JSON | No workshop addresses | Linked workshop in showcase 11 exposed ID, name, description, date, public flag, and preview/respond flags; no address/location field | PASS | 2026-12-14 |
| SC-041 | Preview JSON privacy | Inspect public preview JSON | No private participant identifiers | Public feed for archived workshop 58 contained text-only response snippets and archive response content/acceptance; recursive field-name scan found no participant identity or response ID fields | PASS | 2026-12-14 |
| SC-042 | Analysis privacy | Inspect completed preview JSON | No stored admin/AI analysis | Public feed for completed workshop 58 contained no stored admin/AI analysis field names | PASS | 2026-12-14 |
| SC-043 | Authenticated showcase API | Request authenticated showcase endpoint without token | Access denied | GET /api/showcases returned HTTP 401 without token | PASS | 2026-12-14 |
| SC-044 | Attendee and ticket privacy | Request private attendee/ticket endpoints without token | Access denied | Showcase 11 attendees, tickets, and my-ticket endpoints each returned HTTP 401 without token | PASS | 2026-12-14 |
| SC-045 | Missing showcase | Request nonexistent showcase detail | 404 | GET /api/showcases/public/999999999 returned HTTP 404 | PASS | 2026-12-14 |
| SC-046 | Pending-only preview | Request pending-only workshop preview directly | No public preview available | GET /api/homepage/feed?workshopId=65 returned HTTP 404 for pending-only workshop 65 | PASS | 2026-12-14 |
| SC-047 | Registered purchase | Buy ticket as registered non-member in Stripe test mode | One ticket created | User completed UI purchase for Happening Tonight (showcase 13). MySQL shows exactly one confirmed one-off ticket for user 65 at $30; linked Stripe PaymentIntent is succeeded, test mode, USD 3000 cents, with matching showcase/user metadata | PASS | 2026-12-14 |
| SC-048 | Guest purchase | Buy ticket logged out using test email | Guest ticket created correctly | User completed logged-out UI purchase for Happening Tonight (showcase 13). MySQL shows one confirmed one-off ticket for guest user 74 at $30; linked Stripe PaymentIntent is succeeded, test mode, USD 3000 cents, with matching showcase/user metadata | PASS | 2026-12-14 |
| SC-049 | Member claim | Claim ticket as active member | Membership ticket created | User confirmed claim for the support+admin account (supplied domain had a typo; unique stored account uses collective). MySQL shows an active subscription and exactly one confirmed membership ticket for Happening Tonight, showcase 13, at $0 | PASS | 2026-12-14 |
| SC-050 | Non-member claim | Attempt membership claim as non-member | Rejected | Local API returned HTTP 403, Active membership required, for user 65 with no active subscription; ticket count stayed 1 before/after | PASS | 2026-12-14 |
| SC-051 | Past showcase action | View past showcase | No purchase or claim button | User confirmed neither purchase nor membership-claim button appears on past showcase in manual UI test | PASS | 2026-12-14 |
| SC-052 | Past purchase URL | Navigate directly to past purchase page | Ticket sales closed | User confirmed Ticket sales have ended, no payment option, and a useful View Archive button in manual UI test | PASS | 2026-12-14 |
| SC-053 | Past purchase API | Call public and authenticated buy-ticket endpoints for past showcase | 410; no new intent | Both endpoints returned HTTP 410 for past showcase 9; reserved test-email user count and showcase ticket count stayed 0; recent Stripe test PaymentIntent IDs were unchanged | PASS | 2026-12-14 |
| SC-054 | Past membership claim | Attempt claim for past showcase | 410 | Active member 31 received HTTP 410 for showcase 9; ticket count stayed 0 | PASS | 2026-12-14 |
| SC-055 | Unpaid intent | Confirm unpaid PaymentIntent | Rejected; no ticket | Created unpaid Stripe test PaymentIntent (`requires_payment_method`) for registered user 71; confirmation returned HTTP 422, ticket count stayed 0, and unused test intent was cancelled | PASS | 2026-12-14 |
| SC-056 | Wrong user intent | Confirm payment belonging to another user | Rejected | Replayed succeeded Stripe test payment from ticket 17 as user 71; API returned HTTP 422 and user 71's ticket count stayed 0 | PASS | 2026-12-14 |
| SC-057 | Wrong showcase intent | Confirm payment for another showcase | Rejected | Replayed succeeded Stripe test payment from showcase 13 against showcase 12; API returned HTTP 422 | PASS | 2026-12-14 |
| SC-058 | Wrong amount/currency | Confirm intent with wrong amount or currency | Rejected | Two succeeded Stripe test payments with wrong amount (2999 cents USD) and wrong currency (3000 cents EUR) each returned HTTP 422 at confirmation; existing ticket count stayed 1; both test payments were refunded | PASS | 2026-12-14 |
| SC-059 | Confirmation replay | Repeat successful payment confirmation | No duplicate ticket | Replayed succeeded Stripe test payment for user 65 and showcase 13; API returned HTTP 200 with original ticket 17, and ticket count remained 1 | PASS | 2026-12-14 |
| SC-060 | Webhook replay | Replay successful Stripe webhook | No duplicate ticket or notification | Signed event for existing Stripe test payment replayed twice against temporary local API with test-only webhook secret; both returned HTTP 200, ticket count stayed 1, and matching notification job count stayed 0 | PASS | 2026-12-14 |
| SC-061 | Delayed fulfillment | Initiate payment before closing and complete afterward | Ticket fulfilled | New Stripe Test (showcase 15) cutoff 22:48 UTC; Stripe test PaymentIntent created 22:47:42, charge succeeded 22:49:09, and exactly one confirmed guest ticket 22 was created after cutoff | PASS | 2026-12-14 |
| SC-062 | Existing ticket purchase | Attempt purchase with existing ticket | 409 before charging | Registered user 65's second purchase attempt for showcase 13 returned HTTP 409; ticket count stayed 1 and recent Stripe test PaymentIntent IDs did not change | PASS | 2026-12-14 |
| SC-063 | Cancelled ticket purchase | Use a cancelled one-off ticket for a non-member on an upcoming showcase; inspect the showcase action, then attempt another purchase | API returns 409 before charging; record whether UI incorrectly offers Get Ticket | Isolated cancelled fixture ticket 23 for user 65/showcase 10: API returned HTTP 409 with no new Stripe test PaymentIntent. User confirmed UI offered Get Ticket, then explained a ticket already exists and directed them to support. Synthetic fixture removed after test. | PASS | 2026-12-14 |
| SC-064 | Concurrent purchase | Initiate purchases in two tabs using test mode only | No duplicate charges | Original UI run found two succeeded test payments for one ticket; extra payment refunded. After the fix, concurrent guest and signed-in local API requests each returned the same unpaid Stripe test intent, one attempt row, and no ticket. Repeated initiation reused it; cancelling an unpaid intent allowed a new one. No new charge was made in the retest. | PASS | 2026-12-14 |
| SC-065 | Batch cancelled membership | Batch-create tickets with cancelled membership records | No duplicate insertion or server error | Initial SQL reproduction failed with ER_DUP_ENTRY. After the fix, an isolated cancelled membership ticket for active member 31 on upcoming showcase 11 was retained unchanged; two live admin batch API calls each returned HTTP 200 with `ticketsCreated: 0`. Temporary ticket removed; no notification was queued. | PASS | 2026-12-16 |
| SC-066 | Guest email mismatch | Confirm guest payment using different email | Rejected | Existing guest Stripe test payment for ticket 18 submitted with a different reserved email; API returned HTTP 422, original ticket count stayed 1, and no account was created for the wrong email | PASS | 2026-12-14 |

## Execution groups

- A — Showcase list: SC-001–012
- B — Showcase detail and linked workshops: SC-013–028
- C — Workshop preview integration: SC-029, SC-032–036
- D — Public API and privacy: SC-037–046
- E — Showcase ticketing: SC-047–066

## Execution history

- 2026-12-13: SC-001 PASS (user confirmed all expected results). SC-002/003 presented for next execution.
- 2026-12-13: SC-002 and SC-003 PASS (user confirmed Current filtering and chronological ordering). Empty-state behavior was not separately reported. SC-004/005 next.
- 2026-12-13: SC-004–010 PASS (user explicitly confirmed all seven tests). SC-011/012 next.

- 2026-12-13: SC-011–024 PASS (user explicitly confirmed all fourteen tests). Clarified SC-025/026 use authenticated showcase detail archive cards, not the guest homepage viewer. SC-025/026 remain untested.
- 2026-12-13: SC-011–027 PASS. SC-028 BLOCKED pending private workshop policy decision. SC-029 next.
- 2026-12-13: SC-029 PASS (user confirmed exact workshop navigation in the guest/public flow). The non-current workshop response scenario was removed after the user clarified that only the current workshop has a public response runner.
- 2026-12-14: The past open-module preview scenario was removed after the user clarified that past workshops must never have `open` modules. SC-032 next.
- 2026-12-14: SC-032 PASS via local API and development MySQL. The rejected request wrote no test user or prompt response. Workshop 57's past `open` module is intentional test data. SC-033 next.
- 2026-12-14: SC-033 PASS based on the user's guest response and a read-only database check confirming the response belongs to the current workshop and predates its event time. SC-034 next.
- 2026-12-14: SC-034 initially FAIL: a no-write API probe returned 200 (`existing_user`) after workshop 66's displayed 4:44 p.m. Eastern cutoff because UTC DATETIME values were compared with the database's Eastern `NOW()`. Fixed the workshop/showcase date comparisons to use `UTC_TIMESTAMP()`. Retest PASS: HTTP 409, no new prompt response, and public projections read-only. Restarted the PM2 API and confirmed its live port 3036 also returns HTTP 409 with no new response. SC-035 next.
- 2026-12-14: SC-035 PASS (user confirmed local answer isolation and refresh persistence in the UI). SC-036 next.
- 2026-12-14: SC-036 PASS (user confirmed the homepage View Workshops link opens /showcases). SC-037 next.
- 2026-12-14: SC-037–046 PASS through read-only requests to the local PM2 API, public JSON field inspection, no-token access checks, and a pending-only workshop fixture. SC-047 next.
- 2026-12-14: SC-047 PASS after the user's registered non-member UI purchase. Verified one confirmed ticket in MySQL and a succeeded matching Stripe test PaymentIntent. SC-048 next.
- 2026-12-14: SC-048 PASS after the user's logged-out UI purchase. Verified one confirmed guest ticket in MySQL and a succeeded matching Stripe test PaymentIntent. SC-049 next.
- 2026-12-14: SC-049 PASS after the user's member UI claim. Verified active subscription and one confirmed membership ticket in MySQL. SC-050 next.
- 2026-12-14: SC-050 PASS via authenticated local API request as a non-member; claim rejected with HTTP 403 and no ticket change. SC-051 next.
- 2026-12-14: SC-051 PASS (user confirmed past showcase has no purchase or membership-claim button in UI). SC-052 next.
- 2026-12-14: SC-052 PASS (user confirmed direct past purchase URL closes sales and offers View Archive). SC-053 next.
- 2026-12-14: SC-053/054 PASS via local API and Stripe test mode. Past purchase and membership-claim paths returned HTTP 410 without creating users, tickets, or a recent Stripe intent. SC-055 next.
- 2026-12-14: SC-055–057 and SC-059 PASS using Stripe test intents and the local API. Unpaid and mismatched confirmations returned HTTP 422 without new tickets; a valid confirmation replay returned the original ticket. SC-058 next.
- 2026-12-14: SC-058 PASS via two succeeded, then refunded, Stripe test payments with wrong amount/currency; both confirmations returned HTTP 422. SC-060 PASS via two signed webhook replays in a temporary local API with a test-only signing secret; no duplicate ticket or notification job. The live API had no webhook secret configured, so it was not used for replay. SC-061 next.
- 2026-12-14: SC-061 PASS using the user's New Stripe Test guest purchase. Stripe creation preceded the showcase cutoff, payment succeeded afterward, and one confirmed ticket was fulfilled. SC-062 next.
- 2026-12-14: SC-062 PASS via local API: existing-ticket purchase returned HTTP 409 before creating another Stripe test PaymentIntent. SC-063 next; no cancelled ticket for an upcoming showcase is currently in the local fixtures.
- 2026-12-14: SC-063 PASS for the API rejection, with DEF-01 confirmed in the UI: cancelled one-off ticket showed Get Ticket before the clear support error. Removed isolated synthetic fixture ticket 23 after the user's observation. SC-064 next.
- 2026-12-14: SC-064 FAIL: concurrent test-mode checkouts produced two succeeded $30 payments but only one ticket. Refunded the unlinked extra test payment and cancelled two abandoned unpaid test intents. DEF-02 confirmed; SC-065 next.
- 2026-12-14: SC-065 FAIL via exact SQL path in a rolled-back transaction. Cancelled membership ticket remained eligible for batch insertion and the unique showcase/user key rejected the duplicate. No persistent fixture or notification. DEF-04 confirmed; SC-066 next.
- 2026-12-14: SC-066 PASS: guest payment confirmation with a mismatched email returned HTTP 422 with no new user or ticket. All executable cases complete; DEF-02, DEF-04, and SC-028 remained before sign-off.
- 2026-12-14: DEF-02 fixed and SC-064 API regression PASS. Concurrent guest and signed-in requests reused one Stripe test PaymentIntent each; unpaid intents were cancelled and temporary database fixtures removed. Backend test suite passed (21/21). A second paid UI checkout was not performed.
- 2026-12-16: DEF-04 fixed and SC-065 PASS through two live admin batch API calls using a temporary cancelled membership ticket. Both returned zero created tickets and left the cancellation unchanged. The fixture was removed; backend tests passed 21/21.
- 2026-12-16: User clarified that a "private" workshop means an in-studio workshop, not restricted access. Closed DEF-05 as a mistaken policy concern and marked SC-028 PASS using the previously observed guest visibility and the clarified expected behavior. Workshop creation choices now say Outdoors / In Studio.
- 2026-12-16: DEF-01, DEF-03, and DEF-06 code updates. On a separate local API at port 3037, the default public feed selected workshop 59 (2 open modules), an exact link to later workshop 60 returned HTTP 404, and a no-write save probe for workshop 60 returned HTTP 409. Backend tests passed 21/21, changed frontend files passed ESLint, and production build passed. Repository-wide lint still reports 117 errors across existing files. Cancelled-ticket UI, a live date cutoff, and a later `open` module need regression checks before closing these findings.
- 2026-12-16: User confirmed the cancelled-ticket state and contact-support guidance on showcase 10 with temporary ticket 28. Direct `/showcases/10/ticket` browser check remains before removing the fixture.
- 2026-12-16: User confirmed direct `/showcases/10/ticket` displayed the same cancelled-ticket guidance. Shortened both messages to "Ticket cancelled. Contact support for help." with `support` linked to `/contact` in the existing red tooltip style. Removed fixture ticket 28. Changed frontend files passed ESLint and the production build passed; `/contact` has no page yet by product choice.

## Completion / sign-off

Step 2 accepted on 2026-12-18. All 64 acceptance cases are PASS; the remaining cutoff and later-open-module regressions passed, and all temporary fixtures were removed. The cancelled-ticket support link points to `/contact`, which has no page yet by product choice. SC-064's concurrency regression used the API and Stripe test intents; no second paid UI checkout was performed. Continue with Step 3 access-policy checks.
