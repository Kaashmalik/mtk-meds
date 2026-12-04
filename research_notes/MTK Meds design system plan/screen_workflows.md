# MTK Meds: split-speed screen workflows and handoff

## 1. POS: fast input, deliberate payment

### Takeaway
Optimize the register for repeat work without speeding past product ambiguity or payment uncertainty. Keyboard, scanner, and touch should reach the same review and payment states.

### Cited findings
- Linear documents `Cmd+K` for its searchable command menu and a shortcut list. Borrow discoverability, not the exact keymap; F2 below is an MTK proposal, not a Linear invention. — [Linear Docs](https://linear.app/docs/joining-your-team-on-linear)
- Shopify POS documents touch Checkout → Card → reader prompts for tap or insert, plus external/HID and camera scanning as distinct input paths. — [Shopify payments](https://help.shopify.com/en/manual/sell-in-person/shopify-pos/payment-management/card-payments), [Shopify scanners](https://help.shopify.com/en/manual/sell-in-person/hardware/barcode-scanners)
- Square distinguishes connection and service disruptions; supported offline card payments are pending, can later decline, and depend on hardware, tender and settings. Do not import its eligibility rules or deadlines. — [Square offline payments](https://squareup.com/help/us/en/article/7777-process-card-payments-with-offline-mode)

### Inferences
- **Workflow 1 — scan → review → tender → reconcile.** Desktop keeps dense search/results beside a persistent cart and total; tablet uses larger controls, a few frequent-action tiles, visible Scan/Search and a cart review step. Scan a unique eligible SKU to add; prompt to verify ambiguous matches (name, strength, form, pack); offer manual search on failure. Show cart feedback visually, not by beep alone. Review quantities and total before handing off to the reader; show Processing, Declined or Confirmed based on the result.
- Prototype F2 to focus product search only in the register's non-editing context. Provide a labeled Search control, searchable command menu and shortcut help. Do not intercept typing, input-method composition, scanner input or modal controls. Preserve native editing; Escape cancels an uncommitted edit and restores focus. No shortcut bypasses payment review.
- Keep connectivity, payment and sync separate. Persistent banner: what's unavailable, freshness/last sync, allowed tender, queue count and recovery action. If permitted, record cash as “Cash received · sale awaiting sync”; only pilot offline cards after processor and policy approval, marked “Pending authorization,” never “Paid.” For an interrupted payment with unknown outcome, verify before retrying or taking another tender. Show syncing, reconciled or needs review after reconnect; route declines and conflicts to an owner queue.

### Gaps
- Confirm supported hardware, cash-only fallback, transaction retention and what must stop offline (especially Rx, restricted items and stale data).

## 2. Marketplace: quick discovery, careful purchase and Rx handling

### Takeaway
Help customers identify the exact item and store quickly; slow down when consent, price, stock or pickup needs confirmation.

### Cited findings
- GoodRx distinguishes price types, labels cash prices as estimates and recommends checking with the pharmacy. Borrow price clarity, not endorsement, savings or stock claims. — [GoodRx price labels](https://support.goodrx.com/hc/en-us/articles/115005191523-Types-of-prices-pharmacy-membership-prices-cash-prices-and-online-retail-pharmacy-prices)
- Apple Health lets users select recipients and topics, review sharing and stop it. Borrow explicit, scoped sharing, not any claim about MTK privacy or compliance. — [Apple Health sharing](https://support.apple.com/guide/iphone/share-your-health-data-iph5ede58c3d/ios)
- Blinkit documents locality-dependent service hours and delay handling. Borrow location context and the next action when plans change, not instant-delivery promises. — [Blinkit FAQ](https://blinkit.com/faq)

### Inferences
- **Workflow 2 — search → choose store → request pickup.** Mobile tabs: Home, Search, Orders, Account. Keep “Request Rx quote” a separate labeled action, not a tab or cart item. Anchor the cart action above the nav/system safe area without obscuring content or focus when the keyboard opens. Use restrained Bento tiles for discovery only; results and detail need legible name, strength, dosage form, pack size, restrictions and price qualifiers. Use neutral copy and imagery for sensitive categories, without hiding exact attributes.
- Separate product eligibility, store hours and store-specific stock. Distinguish “Availability not confirmed,” “Unavailable,” and “Confirmed for your order”; flag stale data with a timestamp. “Pickup requested” is not “Ready for pickup.” Offer a pickup window only with a reliable store estimate and tell customers to wait for confirmation.
- **Rx branch:** in a private, authenticated flow, name the intended recipient(s), what will be shared and why; require explicit confirmation before sending. Show “Submitted,” “Under review,” “More info needed,” “Quote available,” or “Closed.” Quote is not an order or approval to dispense. Keep notifications generic; no public radar, gamified countdowns, or open broadcasts. Keep “Get order help” in Orders; direct medical emergencies to local emergency services, not chat or order support.

### Gaps
- Pharmacy/privacy leads must confirm quote scope, access, consent and retention, store verification criteria, stock freshness and pickup commitments.

## 3. Owner/admin screens, handoff and release gates

### Takeaway
Use overview cards for exceptions; use queues, tables and drill-downs to resolve them.

### Cited findings
- WCAG 2.2 covers keyboard operation, character-only shortcut safeguards (disable, remap or limit to component focus), visible/unobscured focus, status messages and minimum target sizing. — [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/)

### Inferences
- **Owner/register:** show store, shift, register, report freshness, expected vs counted cash and pending/failed tenders separately from settled totals; drill through to attributed transactions and variance reasons. **Admin/catalog:** filter review queue by issue/store/status; compare current vs proposed attributes and evidence; document approval/rejection reason, role and audit trail. Redact Rx data by default; avoid bulk approval of safety-sensitive edits.
- **Handoff:** prototype desktop register, touch tablet and phone marketplace first, with desktop owner/admin; add handheld staff lookups and approvals after pilot evidence. Keep actions and states consistent, adapting layout by space and input rather than shrinking it. Version semantic tokens for contrast, focus, status, typography, spacing, density, targets and motion; support light/dark, comfortable/compact and reduced motion independently. Map screen IDs to components and a state matrix: trigger/source, label/announcement, allowed role/action, focus/recovery and responsive behavior. Include loading, empty, stale, offline, pending, conflict and permission-denied examples.
- **Proposed gates (not measured results):** on nominated register hardware and realistic catalog, time at least 100 scans per supported configuration; aim for p95 ≤200 ms from completed scan input to visible result for cached exact matches, and measure network lookup and payment separately. Compare median/p95 three-item task times and errors by keyboard/scanner and touch against pilot baseline. QA both workflows with keyboard-only, screen reader, touch, zoom and both themes; target 44×44 CSS px for primary touch actions. Require zero duplicate charges or lost queued sales in scripted disconnect/restart/reconnect cases, no false “Paid”/“Ready” or Rx detail in notifications, and correct role blocking and audit records. Design, QA, store operations and pharmacy/privacy owners sign off on their gates.

### Gaps
- Baseline timings, hardware and browsers, role permissions and accountable reviewers remain to be validated in pilot.
