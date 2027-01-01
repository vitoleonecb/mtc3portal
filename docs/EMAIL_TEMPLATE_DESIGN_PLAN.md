# Email notification design plan

Status: first-pass templates and local previews are implemented from the 11 supplied Figma exports. Email-client screenshots and copy approval are still needed before production sending.

Preview gallery: [email-previews/index.html](email-previews/index.html). Regenerate it with `node back_end/script_testing/renderEmailPreviews.js` from the repository root. The gallery uses sample data and example links; it sends no email.

Direct inbox test: `node back_end/script_testing/sendTestEmail.js --to address@example.com` validates a sample module-open message without sending. Add `--send` to deliver one explicitly requested test through Postmark. It attaches the selected PNG artwork with CID references so localhost assets are available in the inbox, uses an example button destination, and neither imports BullMQ nor changes `DISABLE_NOTIFICATION_JOBS`. CID background-image rendering still depends on the receiving client. Successful output reports Postmark acceptance and the message ID, not confirmed inbox delivery.

## Current inventory

| Message | Template | Current state | Main action |
| --- | --- | --- | --- |
| Confirm email | `confirmEmail.js` | First visual draft | Confirm email |
| Reset password | `resetPassword.js` | First visual draft | Reset password |
| Guest workshop incomplete | `guestRegistrationInvite.js` | First visual draft, partial-save branch | Continue workshop; create account is secondary |
| Guest workshop RSVP earned | `guestRegistrationInvite.js` | First visual draft, earned-RSVP branch | Create account |
| Module open | `moduleOpen.js` | First visual draft | Open workshop modules |
| Last day to submit | `lastDayToSubmit.js` | First visual draft | Submit responses |
| Materials ready | `materialsReady.js` | First visual draft | View materials |
| Workshop RSVP unconfirmed | `workshopRsvpUnconfirmed.js` | First visual draft | View and confirm RSVP |
| Response declined | `responseDeclined.js` | First visual draft; local template and queue checks passed | Edit response while open; otherwise view workshop |
| Showcase announcement | `newShowcase.js` | First visual draft | View showcase |
| Showcase RSVP unconfirmed | `showcaseRsvpUnconfirmed.js` | First visual draft | View showcase |
| Showcase ticket | `showcaseTicket.js` | First visual draft | View ticket |

The product memory also calls for an admin response-needs-approval alert; that alert has no template or worker case yet. The declined-response notice now has a template and worker case. It links to the exact prompt while editing remains open and includes the processing deadline when a scheduled cycle job is available. The local Step 4 audit verified one queued job per changed decline and tested open/closed copy without sending a real message. Inbox rendering and delivery remain to be checked. The later partial-preview reminder is now implemented as guestWorkshopReminder.js: optional email opt-in, sent after 24 hours if still eligible. Its API/worker/queue checks use recording mocks; real inbox rendering/delivery is not yet checked. The immediate guest incomplete email remains separate.

## Figma reference mapping

| Supplied frame | Draft use |
| --- | --- |
| `Email - Authentication.png` | Account confirmation and password reset visual family. The active confirmation flow uses a signed link, so no code appears. |
| `Email - New Workshop.png` | Workshop announcement art direction. There is no new-workshop email event in the current worker. |
| `Email - RSVP Confirmation.png` | Workshop RSVP visual family. Current email is unconfirmed, so it has no QR pass. |
| `Email - Show Reminder.png` | Showcase reminder art direction. There is no show-reminder email event in the current worker. |
| `Email - Ticket Confirmation.png` | Showcase ticket template. A QR pass is available only in the portal with the current template inputs. |
| `Email - Ticket Sale.png` | New showcase announcement template. |
| `Email - Workshop Reminder.png` | Last-day workshop response reminder. A separate event-day reminder is not implemented. |
| Four `Email Open Module` frames | Module-open template; they inform the restrained artwork variation. |

## Shared visual system

- Use a 600 px maximum-width table shell with a narrow mobile layout, inline styles, and readable text when images are blocked.
- Carry the site's white, black, tan (`#D2A478`), green (`#57A15E`), and muted red palette into cards, status accents, and buttons. Test whether borders, rounded corners, and shadows survive target email clients; the content must still read well when shadows disappear.
- Keep event name, date, location, status, and action as live text. Render only decorative figures and background shapes as images, with explicit dimensions and empty alt text. A meaningful illustration needs descriptive alt text.
- Export approved Figma SVG artwork to PNG (or another broadly supported raster format) at 2× display size. Host it at a stable HTTPS URL or attach it as an email inline image. Do not depend on inline SVG, CSS background images, absolute positioning, or transforms for essential content.
- Build a common header, body card, CTA, fallback text link, and footer; allow each event type to supply its own message and fields. Transactional messages should stay direct and recognizable.
- Escape names and other database text before inserting them into HTML, and encode URLs in attributes. Avoid displaying internal user IDs in production messages.
- Give each message a useful subject and preheader. Remove `[TEST]` subjects only when the design and copy are ready to send.

## Variation approach

Each message selects two unique characters with 50% probability, three with 25%, or four with 25%. Independently, 25% of messages give exactly one character an unusual size, split evenly between large (132 px wide) and small (30 px wide); ordinary figures retain 68–78 px widths. Table rows keep the cast within its column, with seeded horizontal and vertical placement. The seed combines user, message type, and event context, so retries remain visually stable while separate messages may vary. A future job ID could make repeat notices for the same event vary as well. The existing `svgAssets.js` remains unused.

The artwork PNGs in `front_end/my-app-vite/public/email-art/` were rasterized from the repository's existing troupe SVGs at 320 px high. The HTML references them through `APP_BASE_URL`. Ensure that URL serves `/email-art/*.png` publicly in the target deployment. If images are blocked, all essential content remains text. The Figma frames were used as references; they are not embedded as full images.

The message area now also selects one of eight lightly blurred, low-contrast square backgrounds using the same palette, seeded randomness, and edge-biased placement as the website's `RandomBackgroundLayer`. The current raster blur setting is `0x0.7`, leaving the square edges nearly crisp. Each pale square face is opaque, with its offset shadow rendered behind it, matching the website's layer order. Regenerate the PNG bank with `node back_end/script_testing/generateEmailBackgrounds.js` (ImageMagick required at design time). The HTML uses the selected PNG as a table-cell background with solid white fallback. Background images are decorative and may be omitted by some email clients; no live text or action depends on them.

## Design review order

Inbox shadow fix: message cards and primary CTAs use a black outer table cell with 4 px left/bottom padding behind the white inner cell. The offset shadow no longer depends on CSS `box-shadow`, which was absent in the inbox tests. Rounded corners remain a client-dependent enhancement.

Inbox follow-up: both relative positioning and inline-block margins collapsed character pairs in the receiving client. Each character now occupies a separate presentation-table row in its side column, with a 12 px gap between figures and staggered left/right placement. This may make a dense or oversized cast taller than the message, but prevents coincident figures without relying on CSS offsets. The revised layout still needs an inbox check.

Character placement uses separate rows within the side columns. There are no full-width character rows above or below the message. Narrow layouts continue to hide decorative artwork. The existing cast-count and unusual-size probabilities remain in effect.

Character stills now include all 15 current troupe figures, refreshed with `node back_end/script_testing/generateEmailCharacters.js`. The exporter flattens the resting SVG paths into transparent PNGs and preserves their outlines and limbs. It renders beyond the original viewBox, trims to the painted bounds, and fits each complete figure into a 156×364 canvas with at least 8 px of transparent padding. This prevents enlarged poses such as Fern and Tally from being clipped. Each email selects its figures from its message-family cast.

1. Compare the local drafts with the supplied Figma frames, especially card proportions and artwork placement.
2. Inspect desktop and narrow-screen screenshots in actual target email clients. The local HTML gallery alone does not establish Outlook or Gmail compatibility.
3. Refine copy and artwork variants. The authentication mockup shows a code, but the current product sends signed links; the RSVP mockups show confirmed QR passes, while the current worker sends unconfirmed notices. Preserve those functional differences until the underlying flows change.
4. Check image-off and plain-text reading, long names, missing optional fields, and escaped characters before sending live messages.

## Delivery details to verify while implementing

- The module-open draft no longer claims a two-day deadline; the worker does not provide a reliable deadline for that message.
- The footer omits the Figma account/contact/unsubscribe links because the current code does not provide working destinations for all three.
- The showcase announcement now links to `/showcases/:id`, and the ticket notice links to `/showcases/:id/ticket/view`. The showcase RSVP notice links to the showcase detail because there is no direct showcase RSVP confirmation route in the current route map.
- The worker now passes the templates' plain-text bodies to Postmark. The templates still need client previews and a real send test with safe credentials before release.
