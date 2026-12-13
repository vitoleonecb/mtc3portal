# Showcase & Archive Behavior Audit

Audit established: 2026-12-13  
Last execution update: 2026-12-13  
Scope: Step 2 of [MVP Phase 1 Starter Plan](MVP_PHASE_1_STARTER_PLAN.md).

## Summary and resume point

- Static review: showcase/archive routes, public projections, exact-workshop previews, date gates and Stripe verification are largely implemented.
- Manual execution: **24/66 passed; 0 failed; 0 blocked; 42 not tested.**
- Next: **SC-025 and SC-026 — Authenticated archived workshop navigation.**
- SC-001 passed on 2026-12-13, based on the user's manual confirmation of all expected results. No independent runtime execution or captured screenshots/API traces.
- Do not mark a case passed merely because static code implements it. Update actual results, status, and date after each confirmed run; record failures and link defects. Retain regression/retest history.

## Static code audit

| Acceptance area | Static assessment |
| --- | --- |
| Current/Archive showcase list | Implemented |
| Scoped Upcoming/Archive linked workshops | Implemented |
| URL query state and archive deep links | Implemented |
| Public list/detail without token | Implemented |
| Safe public projections | Implemented; verify payloads and private workshop policy |
| Exact-workshop preview and upcoming response path | Implemented |
| Past workshop read-only and save rejection | Implemented |
| Homepage discovery CTA to showcases | Implemented |
| Past ticket sales and member claims closed | Implemented |
| Stripe succeeded intent, ownership, amount and currency checks | Implemented |
| Delayed fulfillment of valid payments | Implemented |
| Duplicate ticket purchase prevention | Partial; concurrent payment risk |

Reviewed source: `back_end/showcases.js`, `back_end/homepage.js`, `back_end/stripe.js`, `back_end/services/showcaseTicketPayment.js`, `front_end/my-app-vite/src/pages/ShowcasesPage.jsx`, `ShowcaseDetailPage.jsx`, `TicketPurchasePage.jsx`, `HomePage.jsx`, and `src/components/ArchiveViewToggle.jsx` (frontend paths relative to `front_end/my-app-vite` where appropriate). Static review is not a runtime sign-off.

## Findings / defect log

| ID | Priority | Finding | Status / related tests |
| --- | --- | --- | --- |
| DEF-01 | Medium | Cancelled ticket may display Get Ticket even though paid repurchase is rejected with 409. | Open, verify SC-063 |
| DEF-02 | High | Two purchase initiations before a ticket row exists may create separate PaymentIntents and allow duplicate charges despite ticket-row deduplication. | Potential, verify SC-064 in test mode only |
| DEF-03 | Medium | Date grouping memoized on fetched records may become stale if a page stays open across event closing. Frontend uses client clock; backend gates writes. | Potential, verify across cutoff in SC-033/034/051/052 |
| DEF-04 | Medium | Batch membership issuance excludes cancelled tickets from existing-ticket lookup while individual claim can reactivate them; possible uniqueness conflict. | Potential, verify SC-065 |
| DEF-05 | Product decision | Public linked workshop and homepage selection queries do not filter workshop_public; clarify whether Private excludes public discovery/participation. | Open, SC-028 |

No fixes or runtime confirmations of these findings yet. Record reproduction, actual result, fix commit and retest result as applicable.

## Test fixtures

Use a development database and Stripe test mode, never real charges. Prepare past, nearest future and later future showcases; linked past open/completed/pending workshops and future open/processing/pending workshops, a private workshop, and a same-day future workshop. Include registered non-member, active member, admin, guest and cancelled-ticket users. Verify database constraints and use designated test emails. Preserve fixture IDs and environment details as evidence when available.

## Manual execution log

Status values: PASS, FAIL, BLOCKED, NOT TESTED. Expected results are the test oracle; actual results are separate. SC-028 requires a product decision before final sign-off.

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
| SC-020 | Open module card | Inspect upcoming workshop with open prompts | Respond and Sign Up available | User confirmed expected results | PASS | 2026-12-13 |
| SC-021 | Processing card | Inspect upcoming processing-only workshop | Preview and Sign Up available | User confirmed expected results | PASS | 2026-12-13 |
| SC-022 | Pending card | Inspect upcoming pending-only workshop | Only Sign Up available | User confirmed expected results | PASS | 2026-12-13 |
| SC-023 | Past preview card | Inspect past workshop with preview | Only Preview available | User confirmed expected results | PASS | 2026-12-13 |
| SC-024 | Past pending card | Inspect past pending-only workshop | No public action | User confirmed expected results | PASS | 2026-12-13 |
| SC-025 | Participant archived workshop | As a registered non-admin user, open a past workshop card from a showcase detail archive (including a pending-only workshop if available), not the homepage preview | Authenticated module view opens | — | NOT TESTED | — |
| SC-026 | Admin archived workshop | As an admin, open a past workshop card from a showcase detail archive, not the homepage preview | Authenticated module view opens | — | NOT TESTED | — |
| SC-027 | Section headings | Inspect all views as guest and authenticated user | No redundant active archive heading | — | NOT TESTED | — |
| SC-028 | Private workshop visibility | Inspect private workshop as guest and request preview | Record behavior; expected policy requires product decision | — | NOT TESTED | — |
| SC-029 | Exact workshop navigation | Click Respond from showcase | Correct workshop opens on homepage | — | NOT TESTED | — |
| SC-030 | Non-current workshop response | Save answers for selected non-current upcoming workshop | Responses persist against selected workshop | — | NOT TESTED | — |
| SC-031 | Past open-module preview | Preview past workshop with open modules | Read-only presentation | — | NOT TESTED | — |
| SC-032 | Past direct submission | POST homepage responses for past workshop | Rejected without database changes | — | NOT TESTED | — |
| SC-033 | Same-day future response | Save before workshop time later today | Allowed | — | NOT TESTED | — |
| SC-034 | After-time response | Attempt save after scheduled workshop time | Rejected | — | NOT TESTED | — |
| SC-035 | Preview isolation | Switch between two workshop previews | Local answers remain separated | — | NOT TESTED | — |
| SC-036 | Homepage discovery CTA | Click workshop discovery link | Navigates to /showcases | — | NOT TESTED | — |
| SC-037 | Public list API | GET /api/showcases/public without token | 200 | — | NOT TESTED | — |
| SC-038 | Public detail API | GET /api/showcases/public/:id without token | 200 | — | NOT TESTED | — |
| SC-039 | Showcase JSON privacy | Inspect public list/detail JSON | No user-specific ticket records | — | NOT TESTED | — |
| SC-040 | Workshop JSON privacy | Inspect linked workshop JSON | No workshop addresses | — | NOT TESTED | — |
| SC-041 | Preview JSON privacy | Inspect public preview JSON | No private participant identifiers | — | NOT TESTED | — |
| SC-042 | Analysis privacy | Inspect completed preview JSON | No stored admin/AI analysis | — | NOT TESTED | — |
| SC-043 | Authenticated showcase API | Request authenticated showcase endpoint without token | Access denied | — | NOT TESTED | — |
| SC-044 | Attendee and ticket privacy | Request private attendee/ticket endpoints without token | Access denied | — | NOT TESTED | — |
| SC-045 | Missing showcase | Request nonexistent showcase detail | 404 | — | NOT TESTED | — |
| SC-046 | Pending-only preview | Request pending-only workshop preview directly | No public preview available | — | NOT TESTED | — |
| SC-047 | Registered purchase | Buy ticket as registered non-member in Stripe test mode | One ticket created | — | NOT TESTED | — |
| SC-048 | Guest purchase | Buy ticket logged out using test email | Guest ticket created correctly | — | NOT TESTED | — |
| SC-049 | Member claim | Claim ticket as active member | Membership ticket created | — | NOT TESTED | — |
| SC-050 | Non-member claim | Attempt membership claim as non-member | Rejected | — | NOT TESTED | — |
| SC-051 | Past showcase action | View past showcase | No purchase or claim button | — | NOT TESTED | — |
| SC-052 | Past purchase URL | Navigate directly to past purchase page | Ticket sales closed | — | NOT TESTED | — |
| SC-053 | Past purchase API | Call public and authenticated buy-ticket endpoints for past showcase | 410; no new intent | — | NOT TESTED | — |
| SC-054 | Past membership claim | Attempt claim for past showcase | 410 | — | NOT TESTED | — |
| SC-055 | Unpaid intent | Confirm unpaid PaymentIntent | Rejected; no ticket | — | NOT TESTED | — |
| SC-056 | Wrong user intent | Confirm payment belonging to another user | Rejected | — | NOT TESTED | — |
| SC-057 | Wrong showcase intent | Confirm payment for another showcase | Rejected | — | NOT TESTED | — |
| SC-058 | Wrong amount/currency | Confirm intent with wrong amount or currency | Rejected | — | NOT TESTED | — |
| SC-059 | Confirmation replay | Repeat successful payment confirmation | No duplicate ticket | — | NOT TESTED | — |
| SC-060 | Webhook replay | Replay successful Stripe webhook | No duplicate ticket or notification | — | NOT TESTED | — |
| SC-061 | Delayed fulfillment | Initiate payment before closing and complete afterward | Ticket fulfilled | — | NOT TESTED | — |
| SC-062 | Existing ticket purchase | Attempt purchase with existing ticket | 409 before charging | — | NOT TESTED | — |
| SC-063 | Cancelled ticket purchase | Attempt purchase with cancelled ticket | 409 before charging; record UI behavior | — | NOT TESTED | — |
| SC-064 | Concurrent purchase | Initiate purchases in two tabs using test mode only | No duplicate charges | — | NOT TESTED | — |
| SC-065 | Batch cancelled membership | Batch-create tickets with cancelled membership records | No duplicate insertion or server error | — | NOT TESTED | — |
| SC-066 | Guest email mismatch | Confirm guest payment using different email | Rejected | — | NOT TESTED | — |

## Execution groups

- A — Showcase list: SC-001–012
- B — Showcase detail and linked workshops: SC-013–028
- C — Workshop preview integration: SC-029–036
- D — Public API and privacy: SC-037–046
- E — Showcase ticketing: SC-047–066

## Execution history

- 2026-12-13: SC-001 PASS (user confirmed all expected results). SC-002/003 presented for next execution.
- 2026-12-13: SC-002 and SC-003 PASS (user confirmed Current filtering and chronological ordering). Empty-state behavior was not separately reported. SC-004/005 next.
- 2026-12-13: SC-004–010 PASS (user explicitly confirmed all seven tests). SC-011/012 next.
- 2026-12-13: SC-011–024 PASS (user explicitly confirmed all fourteen tests). Clarified SC-025/026 use authenticated showcase detail archive cards, not the guest homepage viewer. SC-025/026 remain untested.

## Completion / sign-off

Pending. Complete acceptance tests, resolve or explicitly accept findings, clarify private workshop policy and cancelled ticket lifecycle, and record any regression/retest results before signing off Step 2 and moving to Step 3. Update the starter plan when Step 2 is accepted.
