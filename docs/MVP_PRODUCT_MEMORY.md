# MVP Product Memory

This document captures current product decisions for the MTC3 portal MVP. Treat it as product memory: when implementation details conflict with this file, pause and clarify before changing the intended user experience.

## MVP north star

The MVP should support a complete public-to-member journey:

- Public visitors can discover the project, browse upcoming showcases, and preview workshop interactions.
- Visitors can create accounts and become participants.
- Participants can respond to workshop prompts, see community responses after responding or in a past workshop's completed modules, and earn workshop RSVPs by completing all required modules.
- Admins can author workshops/prompts/materials, review responses, approve/decline visibility, write admin analysis, and manually trigger AI analysis where appropriate.
- Members can claim included showcase tickets.
- Paid non-members can purchase showcase tickets through Stripe.
- Notifications should be polished enough for real users and real admins.

## Current product decisions

### Public homepage and no-account prompt preview

- Public visitors should be able to test the interaction model through current modules from the current workshop on the homepage.
- The default homepage selects the nearest upcoming workshop as the current workshop for public participation. Only the current workshop's modules are available in the interactive public preview: its `open` modules accept responses before the event time, and its processing/completed modules are read-only. Later future workshops remain `pending` until their cycle opens them and do not offer a public module preview or response path. Past workshops must not have `open` modules; their public archive previews are read-only. Visitors navigate between modules within the current workshop, not between workshops inside the runner.
- The current workshop should be selected by nearest upcoming workshop date, not simply latest workshop ID with open modules.
- Workshops must always have a real `workshop_date`; creation without a date is invalid, and migrations must not backfill placeholder dates.
- The preview should hold responses locally until the visitor offers an email.
- Preview responses should survive page refresh using browser storage, preferably `localStorage`, until submitted, cleared, or intentionally replaced.
- After email capture, those preview responses may be submitted to the database.
- The local-response holding behavior needs to be audited and tested.
- Current end-of-preview copy is misleading if it claims that entering an email immediately earns an RSVP. An RSVP requires completing all required modules for the workshop, not just the homepage preview module.
- Preferred copy direction: keep each runner state concise. Email capture should say that it saves responses and continues the visitor toward an RSVP; detailed eligibility rules do not need to be repeated in every save/result state.
- When every required workshop module is open and all its prompts have been answered locally, the guest preview should offer a single Get RSVP path to email capture. It should explain that email saves the answers and claims the RSVP, without claiming the RSVP is earned until the server confirms it. Hide Resume Saved Work and the pre-save Create Full Account shortcut in this state. If other required modules are unavailable, use cautious save/continue wording.
- Public/guest users may save responses midway through preview participation. After saving, the UI should offer both account creation and a path back to continue remaining modules/prompts.
- Guest invitation workers recheck account type and workshop RSVP state before sending. Suppress stale partial invitations after completion and all guest invitations after account creation; completion has its own earned invitation. Explicitly requested fresh links remain available while the guest is eligible.
- Guests may opt into one email reminder when saving unfinished work. The checkbox is unchecked by default and says “Want a reminder to finish? Email me in 24 hours.” Schedule it 24 hours after the first opted-in save for that workshop; repeat saves do not restart the clock. No SMS variant. Before sending, recheck consent, guest account status, current workshop/cutoff, no earned RSVP, and at least one unanswered open prompt. Skip after completion, account creation, cancellation, or closed/unavailable submissions. A guest can cancel through their emailed continuation link.
- A partial guest email save stores the responses but creates no workshop RSVP. The guest receives an email explaining that the remaining required modules must be completed to earn an RSVP; workshop location remains account-gated.
- The partial-save email's Continue link reopens the exact workshop being answered while it remains the current workshop, including when it has no linked showcase. A future workshop does not become eligible for public responses merely because an exact link names it. If the workshop is no longer current, the link must not accept new responses; past unlinked workshops do not gain a public archive preview.
- Guest email links carry a time-limited, signed workshop-specific continuation token. Following one restores that guest's saved answers and email, resumes at the next unanswered prompt, and allows later saves without asking for email again. The token is not a full login. Guest-record account upgrades require this emailed proof of ownership; email or guest ID alone is insufficient.
- The preview landing view shows prompts left per module; a finished module becomes a black completed row with a read-only answer-review action. Continue skips completed modules and starts at the first unanswered prompt. For a guest using an emailed continuation link, the final available answer saves automatically. Only a server-confirmed RSVP shows the congratulations state and its single `Join Workshop` account-creation action; an unsigned visitor still provides email before database save.
- Public account registration and guest upgrades always create a regular user account; browser-provided role values cannot grant admin access. A guest upgrade using fresh email-delivered ownership proof verifies the unchanged email in the same atomic account transition and does not send a second confirmation email. Ordinary registration still requires separate email verification. Legacy continuation tokens without the email-proof marker can continue saved work but must request a fresh emailed link to create an account.
- When a guest has saved responses to every required prompt in the current workshop, create one unconfirmed RSVP on the guest record. Send a distinct email explaining that it has been earned but account creation is required to access and confirm it. Admin check-in may still scan an unconfirmed RSVP.
- Upgrading that guest record to a full account must preserve the responses and reserved RSVP. The user must also verify their email before accessing the RSVP details or confirming it; an already-issued login token does not bypass verification. Admin access and scanning unconfirmed RSVPs remain allowed.
- The email-delivered guest registration proof satisfies that email-verification requirement during account creation. It is never delivered through SMS. Existing seven-day expiration is retained. Requesting a fresh guest link does not invalidate earlier links: each remains valid until its own expiry or account creation. Successfully upgrading the guest consumes all of its guest continuation and registration authority. The account-created action leads to the earned RSVP, or to remaining workshop modules when incomplete. RSVP attendance confirmation remains a separate user action.
- On an email-verification-locked RSVP, `Resend Confirmation Email` sends a fresh account-verification link to the signed-in user's email without navigating to an invalid confirmation URL or asking for the email again. Guest workshop continuation links and account-verification links serve different purposes.
- An expired guest-registration link's `Send Fresh Link` recovery sends the appropriate email for the current record: a guest continuation link before account upgrade, or an account-confirmation link after upgrade while email remains unverified. Its response must not reveal which state the email is in.
- Registration links from the verified preview and guest email carry the workshop ID and guest token, so the email step is skipped for an authenticated continuation. Importing locally held preview answers during registration checks workshop-wide RSVP eligibility after each saved answer, so finishing the last required prompt during import creates one RSVP without requiring a separate prompt-page visit.
- Public homepage snippets and public showcase browsing can be read-only without an account. Any CRUD or personalized access requires email/account context.
- Public guest users may see workshop date/time, but not workshop location. On public workshop cards show only the map-pin and lock icons, with a tooltip linking to login or signup; do not print the workshop address or a location label there. Reveal workshop location only after login. Showcase locations remain public.
- `workshop_public` describes where a workshop happens: `1` means outdoors in public, and `0` means in studio. It is not an access or visibility flag. Both kinds follow the same public discovery, current-workshop preview, and response rules; workshop addresses stay account-gated for both.
- Public guest users should have more flexible current-workshop preview access:
  - pending modules remain hidden;
  - open modules can be previewed/responded to through the public preview path;
  - processing/completed modules may show public-safe response previews, with names and private details hidden or locked; current processing previews omit analysis sections, while completed or archived previews show locked Admin Analysis and AI Analysis headings with a registration/login tooltip;
  - when no public-previewable module is available, use simple "New workshop coming soon" messaging with an email opt-in for module-open notifications.
- A first save may create a guest record from an email address. Later saves to that guest record require its signed, workshop-specific emailed continuation link; email alone cannot append answers. If the visitor has unsaved answers locally, keep them on the device and offer a fresh link. Existing prompt responses remain read-only to guests; account signup/login is required to revise them while the module is open.

### Public archive

- Archive is a scoped view inside the public showcase tree, not a separate top-level page or navigation item.
- `/showcases` should default to current/upcoming showcases and offer an explicit `Archive` view for past showcase cards.
- A showcase detail page should use the same current/archive pattern for its linked workshop cards, preserving the user's drill-down context.
- In showcase detail's Upcoming view, label only the nearest future workshop as Current Workshop. Put later future workshop cards under a separate Upcoming heading so the singular current heading does not imply they are current too.
- Past showcase detail pages are archive-only and should not repeat an Upcoming/Archive control.
- Public visitors may see safe workshop card metadata in both views: name, description, date/time, and whether a homepage preview is available. Workshop location and its display label stay behind login; public cards use the map-pin/lock tooltip already used by the homepage preview. Showcase locations remain public.
- For the current workshop, logged-out and guest users should see `Respond` when it has open modules before its event time, or `Preview` when its public modules are read-only, plus `Sign Up` for account creation. Both preview actions open that exact workshop. Later future workshops with pending modules offer `Sign Up` only; they have no public module preview until they become the current workshop and their cycle opens a module.
- Past workshop cards with non-pending modules should also offer `Preview`. Completed modules in past workshops show all approved responses and public-safe prompt analytics, without response author identity or response IDs. Admin Analysis and AI Analysis headings remain locked in the public preview. Private module detail, participant data, materials, unapproved responses, and analysis content remain account-gated.
- Past workshop cards do not offer `Sign Up` or `Respond`. If a public preview exists, its action says `Preview`; otherwise it has no public action.
- Showcase and linked-workshop archive views should not repeat the active tab label in a separate heading. Apply this equally to public and logged-in views.
- Public response snippets and archived approved responses omit participant names and response identifiers. The public feed never includes stored admin or AI analysis content, even after the workshop date has passed. Current completed and archived previews show an analysis lock and registration/login tooltip; current processing previews omit analysis sections.
- Public APIs must return a purpose-built safe projection. Do not send private content to the browser and conceal it with blur or CSS.
- Past showcase sales and membership claims close at the showcase time. A successful payment begun before closing may still be fulfilled afterward, but ticket-confirmation routes must verify the paid Stripe PaymentIntent, its amount, and its showcase and user ownership before writing a ticket.
- A cancelled ticket row currently blocks repurchase because the one-ticket-per-user/showcase constraint still owns that slot. Define refund/reissue behavior before allowing a second purchase attempt.
- The archive should create curiosity and confidence through real safe data, not sample/test records. Curated demo content is acceptable only when clearly labeled as a demonstration.

### Account and email requirements

- Email should be required for any database-changing user action except:
  - viewing public homepage snippets;
  - creating an account;
  - using the public homepage preview before submission.
- Users need an account/email context to:
  - RSVP to a workshop;
  - purchase tickets;
  - view responses;
  - view modules other than the selected public homepage preview;
  - view personal analytics;
  - access the private dashboard.
- If a visitor uses an email that belongs to an existing registered user during the guest/preview flow, keep the preview work local until login rather than attaching it automatically or rejecting it.

### Public vs private dashboard

- The logged-in dashboard should prioritize a "next action" card.
- Users should immediately understand what they can do right now, including when there are no currently open modules.
- If a module is processing and the user responded before it locked, the dashboard should surface that they can view relevant analysis/community output when available.
- The private dashboard should feel like the homepage plus personalized previews into the rest of the app:
  - next action;
  - current workshop/module status;
  - recent/community response previews;
  - personal analytics;
  - RSVP/ticket/membership state;
  - available materials;
  - admin shortcuts when applicable.
- The existing nav directory can help public users discover locked areas. Locked cards should use lock icons and tooltips that explain what login, participation, membership, or access level unlocks.
- App areas that increase curiosity about workshops or showcases should be prioritized in both public and logged-in states.

### Module lifecycle and role access

- Module lifecycle remains `pending → open → processing → completed`.
- `pending`: admins author prompts; workshop materials wait until every module reaches processing.
- `open`: eligible users can submit responses.
- `processing`: all prompt submission is locked immediately. Admins can approve/decline responses, write admin analysis, and manually request AI analysis. Admins should not submit their own prompt responses during processing.
- `completed`: users with appropriate access can view final analysis/community output and materials.
- When reviewing prompts in a processing or completed module, the final prompt's Next action returns to that workshop's module list. It does not show module-completion or RSVP messaging, since review cannot earn or change an RSVP.
- Read-only response fields in processing/completed prompts should signal that submissions are closed rather than inviting an answer, and should not animate like editable inputs on hover or focus.
- Materials remain workshop-level records without module ownership. No materials action appears while any module is pending or open. Once every module is at least processing, admins alone may prepare or edit materials. Only when every module is completed may participants and admins view materials and download the PDF. A blocked viewer says "Materials are being prepared, check back shortly."
- Workshops may contain multiple modules. RSVP eligibility requires completing all required modules in the workshop.
- RSVP must not be created after only one module in a multi-module workshop unless that workshop truly has only one required module.
- Guest RSVP records are reservations, not self-confirmed attendance; the account upgrade gates access and self-confirmation, but admin check-in can scan an unconfirmed RSVP.
- Implementation note: current MVP RSVP readiness checks all distinct prompts in a workshop against the user's distinct prompt responses for that same workshop. This should be revisited if a separate "required module/prompt" flag is added.

### Community responses and analytics visibility

- Before a workshop date has passed, participants see community responses and prompt analytics only after responding to that prompt themselves. Once the date has passed, completed modules expose approved responses to registered participants, guests, and public visitors, whether or not they answered. Public visitors and guests receive an anonymous response projection; registered participants may see response author names. Public-safe prompt analytics are available in the preview; authenticated prompt analytics and AI analysis require a registered account. Admin and AI analysis content remains locked in the public preview.
- Admins can see responses and analytics before responding because they need to review and approve responses.
- Normal users should only see approved responses in community views and analytics.
- Admin moderation is intentionally human-in-the-loop for MVP.
- Workshop responses persist an explicit `pending`, `approved`, or `declined` moderation state. New free-text responses start pending; structured responses that use automatic acceptance start approved. Only approved responses enter community views, formulaic analytics, and AI analysis. The existing acceptance flag remains synchronized with that state for these read paths.
- Legacy rows with acceptance `0` have no recorded review history, so the Step 4 migration classifies them as pending. Admins must review them intentionally; the migration cannot infer which were previously declined.
- Add an admin notification when a user response needs approval.
- Approval standards should be documented clearly enough that a trained AI agent could follow them in the future.
- Future direction: AI may assist with approval/rejection drafts and rationale, but human review remains the MVP standard.
- If a response is declined while the module is still `open`, users should be able to revise and resubmit before the module moves to `processing`.
- A revision changes the owner's existing declined response back to pending. Pending and approved responses cannot be revised through this flow.
- Decline/rejection notifications must warn users about the time-sensitive edit window and include a link/button back to the prompt when editing is still allowed.
- Once the module is `processing`, nobody should be able to submit or revise prompt responses, and rejected responses should not be included in analysis.
- If a response is declined, users should eventually have a clear path to ask the team for more context.

### Admin response moderation UI

- The current approval/decline UI needs refinement.
- Instead of showing both approve and decline buttons after a response has already been moderated, use a single dynamic moderation control.
- The dynamic button should make the current state clear and allow toggling/changing the moderation state intentionally, similar to the confirm/unconfirm RSVP and ticket patterns.
- States should clearly communicate approved, declined, and unreviewed/pending.

### AI analysis

- AI analysis is MVP-scoped to:
  - short response prompts;
  - script notation prompts;
  - drag-and-drop prompts.
- AI analysis should be manually triggered by an admin, not automatically queued for every prompt during module processing. Eligible admin prompt and materials-review views offer Request AI analysis and Refresh results, with approval required before requesting. A new request can retry a failed analysis job; concurrent requests share the same queued/running job.
- Formulaic analytics should remain available for structured prompt types where appropriate.
- AI output should be treated as analysis support, not automatic moderation authority for MVP.

### Support activity history

- Build structured activity history before its UI; keep command-line process logs for diagnostics.
- Use a MySQL event table with UTC timestamps, actor and affected participant IDs, resource references, request/job references, and small allowlisted metadata. Never duplicate answers, messages, credentials or proof-bearing URLs.
- Implemented instrumentation covers registered response submission/revision, admin moderation, guest saves/upgrades, workshop RSVP earning/confirmation/check-in, notification queue/skip/provider/failure outcomes, ordinary registration/login/email verification, manual/scheduled module transitions, and paid/membership ticket creation/claim/status changes. Account, module and ticket database changes commit atomically with history; login and payment-rejection observations are best effort. Replays/no-op state changes do not add success events. Ticket cancellation is not a refund. Notification acceptance is distinct from delivery; external-outcome logging is best effort and does not change provider retry policy. Missing events do not establish that an action never occurred.
- Activity reads are admin-only, independent of membership and merit tiers. Lists are date-bounded and cursor-paginated. No public write or ordinary edit/delete API.
- Retain activity for 90 days with bounded scheduled cleanup; target 7–14 days of rotated technical logs. Confirm deployed VM capacity and actual growth before increasing retention.
- The activity migrations are verified on local `mtc3_dev`; API/worker logging, mocked payment creation/confirmation and mocked delivery outcomes passed end-to-end with temporary fixtures removed afterward. Production rollout and real provider validation remain separate.
- The first admin Activity UI is implemented at `/admin/activity`: date/event/outcome and exact-reference filters, admin-only email/username prefix lookup to select a participant, cursor pagination and expandable event details. Use the site’s existing white cards, black borders/shadows and tan controls. Charts remain deferred. Follow [MVP Logging Plan](MVP_LOGGING_PLAN.md) for scope, event inventory, deployment and validation.

### Notifications

- Notifications are a major MVP workstream and are not considered done yet.
- Notification preferences are editable at the user level when accounts are created and later in settings.
- The product should clarify the difference between:
  - channels: email, SMS, both, or none;
  - event preferences: which kinds of messages the user wants to receive.
- Some transactional notifications may need to bypass optional marketing-style preferences, such as password reset, email confirmation, ticket receipts, and security/account messages.
- MVP notifications should include the previously identified core set:
  - email confirmation;
  - password reset;
  - guest registration invite / continue workshop;
  - module opened;
  - last day reminder;
  - materials ready;
  - workshop RSVP created/unconfirmed;
  - showcase created / upcoming showcase;
  - showcase RSVP unconfirmed;
  - showcase ticket confirmation;
  - admin response-needs-approval alert.
  - partial guest preview reminder, if the guest explicitly opts in or saves midway through the preview.

Potential reminder behavior for partial public preview saves:

- remind around 24 hours after partial save;
- or remind around 7 hours before the relevant module/workshop processing cutoff;
- final timing and opt-in semantics still need design.

### Showcases, membership, and tickets

- Showcases should be publicly browsable.
- Add a homepage/nav call-to-action for upcoming showcases.
- Public users may view showcase date, time, and location so they can judge travel feasibility before deciding whether to attend or buy a ticket.
- Workshop locations remain account-gated because workshops require an account and RSVP.
- Users must register or provide email/account context before buying a ticket because tickets need to be emailed and associated with a user.
- Public users may buy one-off showcase tickets by providing an email before Stripe checkout. Existing registered-user emails should be directed to login rather than silently attaching ticket purchases without authentication.
- Public showcase detail pages should expose safe linked-workshop cards. Any card with public-previewable modules offers `Preview`; account creation remains the path to RSVP and account-gated workshop data.
- Past showcase detail pages are read-only archives: do not show ticket purchase/claim actions, and reject new ticket purchases or membership claims at the backend once the showcase time has passed.
- Fixed paid ticket price for MVP: `$30`.
- Non-member ticket purchase flow should also present membership as an alternative option.
- Members have tickets included in membership. They claim/confirm an included ticket rather than paying per showcase.
- Current implementation may create tickets for every member when a showcase is created; preserve or intentionally redesign that behavior after auditing it.
- Capacity is not an MVP concern yet.
- Paid event tickets should be non-refundable for MVP; add a clear disclaimer on the payment page.
- Membership refunds should be handled automatically for MVP, likely prorated for unused remaining membership time. The exact policy/mechanics still need definition and Stripe audit.

### Workshops vs one-off events

- For MVP, a "workshop" should mean an event in the module/prompt/materials/RSVP/showcase contribution pipeline.
- One-off public events that do not contribute to that pipeline should become a separate event type/table later instead of overloading the workshop model.

### Access levels and merit tiers

The MVP should move beyond a single admin flag toward an access-level model, but implementation can start simple. Merit/access level and staff/admin authority should be separate concepts.

- "Observer" should not be implemented as a persisted user type for MVP. It is a public/logged-out or ticket-only product state, not a separate account category.
- Staff/admin permissions should not be automatically equivalent to merit tier. A user may have high merit without staff authority, and staff may need specific operational permissions independent of merit.

#### Four currencies of power

Every user can accumulate four kinds of standing:

- Participation: modules responded to, workshops attended, reflections submitted.
- Craft: prompt quality ratings, facilitation feedback, peer reviews.
- Service: helping run sessions, mentoring, admin support.
- Stewardship: long-term consistency, conflict handling, reliability.

These combine into an access level.

#### Recommended Year 1 access levels

Start with:

- Participant
- Member
- Analyst
- Designer, likely invite-only at first

Higher levels can be documented but implemented later unless required for MVP operations.

#### Full aspirational ladder

- Level 0 — Observer: audience/ticket buyer; can view public archive, donate/follow, buy tickets, limited RSVP; no internal tools.
- Level 1 — Participant: unlocked by early module/workshop participation; full responses, RSVP priority, profile, contribution stats.
- Level 2 — Member: deeper participation; attendance list, feedback circles, prompt comments, light polls, community insights, theme viewer, archive access.
- Level 3 — Analyst: tagging, theme suggestions, cluster review, pattern flagging, manual labeling, AI override, pattern board.
- Level 4 — Prompt Designer: draft prompts, propose modules, edit prompt flow, set constraints; cannot submit to own prompts.
- Level 5 — Facilitator: run workshops, moderate spaces, resolve conflicts, approve RSVPs, use session tools.
- Level 6 — Steward: approve programs, shape schedules, manage budgets, set policies, access governance tools.

#### Unlock transparency

- Locked tools should be visible but disabled/greyed out where motivationally useful.
- Tooltips should explain the unlock path.
- Example: "Unlocks after 6 workshops + analyst certification."
- "Why locked?" documentation should show the user's path, completed requirements, missing requirements, and next step.

#### Example tool unlocks

- Theme Mapper: Member
- Cluster Editor: Analyst
- Prompt Builder: Designer
- Schedule Editor: Facilitator
- Budget View: Steward

#### Promotion metrics

Candidate thresholds:

- Participant → Member:
  - `modules >= 5`
  - `workshops >= 4`
  - `active_months >= 2`
- Member → Analyst:
  - `modules >= 10`
  - `reflections >= 5`
  - `peer_score >= 4.0`
- Analyst → Designer:
  - `shadow_prompts >= 2`
  - `accepted_suggestions >= 5`
  - `steward_approval = true`
- Designer → Facilitator:
  - `co_led_sessions >= 3`
  - `attendance_rate >= 90%`
  - `feedback >= 4.5`

#### Decay and inactivity

- Use gentle "dormant privileges," not punishment.
- After 3 months inactive: tools become read-only.
- After 6 months inactive: downgrade one level.
- Returning users should have a fast reactivation path.

#### Accountability rules

- Prompt writers cannot submit to their own prompts.
- Facilitators cannot vote on their own sessions.
- Stewards should have public/internal audit logs for governance actions.

## MVP implementation priorities

1. Create a central access policy for roles, module phases, membership, ownership, and visibility. Enforce it in the backend first.
2. Audit and test homepage preview local response capture, email submission, guest handling, and copy.
3. Add scoped public archive views to the showcase and linked-workshop flow.
4. Build the logged-in "next action" dashboard.
5. Fix response moderation UX and backend state transitions, including rejected-response editing while still open.
6. Make AI analysis manual and limited to short response, notation, and drag-and-drop prompts.
7. Finish notification templates, preferences, and delivery events.
8. Make showcases publicly browsable with public date/time/location while keeping workshop locations account-gated.
9. Harden Stripe ticket/subscription flows and add payment disclaimers/refund policy handling.
10. Add a simple access-level foundation and expose locked tool states.
11. Add production readiness checks, smoke tests, and deployment validation.

## Open questions

- If a public visitor finishes the preview and logs in later, should the app offer to merge/import the held responses?
- Should archive community snippets be admin-curated, automatically pulled from approved responses, or both?
- What exact automatic membership refund formula should be implemented, and what Stripe events/actions should trigger it?
- What are the minimum MVP tiers in code: Participant/Member/Analyst/Designer only, with Observer remaining non-persisted?
- Should merit/access levels be computed nightly, computed on demand, or stored and updated when qualifying events occur?
- Who counts as staff/admin during MVP after tiers exist: legacy `is_admin`, a separate staff role table, specific permission flags, or some hybrid?
- Where should approval standards live: public docs, internal admin docs, or both?
