# MTK Meds: installable devices, peripherals, and safe offline architecture

Research date: **4 December 2026**. Scope: Pakistan-first pharmacy POS plus customer marketplace; architecture recommendations, not implementation or hardware certification. Browser compatibility was checked against current MDN documentation and its underlying browser-compat-data. Recommendations and deductions are explicitly separated from documented platform facts.

## 1. Which devices can realistically install MTK, and what does “offline” mean?

### Takeaway

Use a responsive, installable PWA as the shared baseline. Add **one** desktop wrapper or a small print bridge only where certified till hardware requires it; add Capacitor mobile apps only when measured mobile requirements justify their release/support cost. Installation does not itself provide offline billing, reliable background execution, or native peripheral access.

### Cited Findings

1. **PWA installation is browser/OS dependent.** Chrome/Edge desktop offer installation; Android supports browser installation; iPhone/iPad support Add to Home Screen, including supporting third-party browsers since iOS/iPadOS 16.4. Safari installation on Mac requires macOS Sonoma 14 or newer. Separate browser installations do not share local data. Do not treat a bookmark as proof of offline readiness. — [MDN: installing web apps](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Installing)
2. **iOS push is not an offline synchronization daemon.** Apple documents Web Push for Home Screen web apps on iOS 16.4+, with permission requested from a user gesture. Safari does not support invisible push: failing to present the required visible notification can revoke permission. Notifications therefore cannot be used as a hidden, guaranteed inventory-sync mechanism. — [Apple: sending web push](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers)
3. **Background Sync is not cross-browser.** MDN labels it limited availability; its compatibility data shows Chromium support but no Safari/iOS Safari or Firefox support. A Chromium browser feature is also not automatically available in an Android WebView. Foreground/reopen/manual synchronization must work independently of Background Sync. — [MDN: Background Synchronization API](https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API)
4. **Browser storage is best-effort by default.** IndexedDB/Cache/OPFS have browser-managed quotas; persistent storage must be requested and may be denied. Storage pressure, user deletion, private browsing, and browser-specific inactivity policies matter. Quota exhaustion throws errors; browser eviction can remove an origin’s databases and caches together. Installed status is not a backup or a universal persistence guarantee. Do not simplistically claim that every installed iOS PWA is deleted after exactly seven days: Safari inactivity rules and installation/persistence treatment require version-specific testing. — [MDN: storage quotas and eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)
5. **Service workers provide scoped request handling, not a local server implementation.** They require HTTPS, with localhost a development exception; registration is same-origin and has a path scope. Offline behavior must deliberately cache required assets and provide local data/logic. Their update lifecycle normally waits for old clients to close; forcing activation changes that safety boundary. — [MDN: using service workers](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers)
6. **Tauri is an optional native distribution route.** It uses the system webview rather than shipping a browser engine and supports desktop installers/packages plus mobile targets. Its distribution documentation covers Windows, macOS, Linux, Android, and iOS; signing, macOS notarization, build pipelines, and platform-specific packaging remain work. Tauri mobile availability means Capacitor is an alternative, not automatically another mandatory layer. — [Tauri overview](https://tauri.app/start/); [Tauri distribution](https://tauri.app/distribute/)
7. **Capacitor is an optional mobile runtime.** It targets iOS/Android and the web, exposes native SDK functionality through plugins, and permits custom native integrations. It does not automatically supply an inventory synchronization protocol, certified printer integration, or durable SQLite storage merely by wrapping a website. — [Capacitor official overview](https://capacitorjs.com/)

### Inferences

#### One shared platform, purpose-built experiences

- **One shared platform does not mean identical feature parity on every OS.** Share tenant accounts, catalog identities, stock ledger, permissions, business rules, and synchronization contracts; publish a capability/support matrix for each client. A mobile owner companion can belong to the same platform without supporting drawer control, silent receipts, or full offline counter billing.
- **Counter UX:** prioritize a dense, keyboard-first sales workspace on certified laptops/desktops: scanner focus, predictable shortcuts, fast product search, batch/expiry visibility, pack/strip/tablet entry, editable cart rows, clear totals, and minimal modal interruptions. Make shortcuts discoverable and retain accessible pointer controls.
- **Mobile/tablet UX:** use touch-sized controls, camera scanning, simplified stock counts/lookups, owner dashboards, alerts, and approval workflows. Label dashboard freshness and pending actions explicitly. Do not shrink the desktop grid onto a phone or imply a touch owner companion is already certified as a primary till.
- Let a sufficiently large tablet offer a tested counter layout where useful, but qualify its printer/scanner/offline capabilities separately. Layout responsiveness is not hardware or workflow certification.

#### Proposed installation/capability matrix

This is a **delivery/support proposal**, based on findings 1–7, not a statement that all combinations have passed tests. “Offline billing” means provisioned local billing workflows described below, not fresh installation without connectivity.

| Device family | PWA route | Optional native route | Recommended offline/hardware support boundary |
| --- | --- | --- | --- |
| Supported Windows laptops/desktops | Install using current supported Edge/Chrome | Choose Tauri **or** Electron; alternatively PWA plus tightly scoped print bridge | First certified cash till; USB keyboard scanner and 80 mm printer; local billing/outbox; silent printing only through validated native/managed integration |
| Supported macOS laptops/desktops | Chrome/Edge install; Safari Add to Dock on Sonoma+ | Signed/notarized Tauri or Electron if actual demand warrants | PWA for administration initially; promote to full offline till only after driver, scanning, print, storage, and update tests |
| Selected supported Linux distributions | Chromium/Chrome/Edge where supplied and supported | Tauri/Electron packages for explicitly selected distributions | Browser access first; do not promise every distro, architecture, printer driver, or Bluetooth stack |
| Android phones/tablets | Chrome/browser installation | Capacitor app if native scanning, vendor printer SDK, kiosk deployment, or store distribution warrants | Mobile inventory and supplementary billing first; camera/manual scan; USB OTG and Bluetooth printer support model-specific, not blanket Android support |
| iPhone/iPad | Safari Share → Add to Home Screen; supporting browsers may also expose installation | Capacitor via approved iOS distribution if needed | Marketplace/admin/mobile workflows; foreground sync baseline; camera/manual scan; no universal USB/Bluetooth receipt printer promise |
| Other browsers, in-app browsers, private mode | Normal web access where compatible; install experience varies | None assumed | Online/fallback access only until tested; no critical unsynced sales in private/ephemeral browsing |

#### Wrapper tradeoffs and selection

- **PWA:** lowest deployment friction and one web release stream; suitable for marketplace, administration, stock lookup, and constrained offline billing. Browser-managed storage and native hardware limitations require explicit safeguards. A PWA plus certified print bridge may be enough: no reason to ship a full wrapper solely to obtain an icon.
- **Tauri desktop:** candidate when smaller downloads and native integration matter. System-webview differences add a Windows/macOS/Linux test burden; hardware adapters and print support still need implementation and certification. Benchmark on the low-end Windows machines actually used by pilot pharmacies.
- **Electron desktop:** candidate when a stable bundled Chromium runtime and its documented silent-print API reduce till integration risk. Account for the bundled runtime’s download/resource footprint and regular security updates; do not assume its larger footprint is acceptable without measurement. Prefer it if it gets reliable certified tills delivered materially sooner.
- **Capacitor mobile:** use when native camera/scanner UX, vendor printer SDKs, OS key storage, device management, or store distribution materially improve the product. It introduces native project/plugin maintenance and app-store release obligations. A browser/WebView storage cache alone is not a stronger database architecture.
- **Native wrapping does not automatically remove mobile background execution restrictions.** Treat iOS/Android background work as OS-controlled and subject to suspension, scheduling, permissions, and lifecycle constraints. A native background integration needs its own supported use case and device testing; neither Capacitor nor Tauri mobile makes always-running synchronization a default. Keep durable queues and foreground/reopen/manual sync as correctness requirements, including after app termination.
- Keep UI, catalog rules, sale calculation, and synchronization contracts shared where sensible; keep persistence, scanning, printing, and secure-key access behind platform adapters. Do not maintain Tauri **and** Electron desktop products without a concrete reason.

#### Honest offline service boundary

| Designed to work offline after successful provisioning | Internet/server dependent; do not claim offline completion |
| --- | --- |
| Cached product/barcode search, permitted batch/expiry selection, cached price/tax calculations, cash sale receipt, local returns under restrictive policy, shift activity, durable pending-sale queue | Marketplace discovery with current availability, submitting/accepting live online orders, cross-branch stock truth, centralized customer balances, payment-gateway authorization/verification, external prescription checks, cloud backups, cloud AI |
| Cached inventory estimate and previously downloaded reports, clearly dated | Real-time stock reservations, synchronized analytics, remote user/device revocation, new catalog or recall information |
| A saved marketplace basket or order draft, clearly marked **not submitted** | Order acceptance, promised stock, delivery dispatch, online payment confirmation |

- Never equate displaying a QR/payment reference or seeing a customer screenshot with verified settlement. Cash/COD can be recorded locally; electronic payment stays pending until the authoritative provider confirms it. Any separate payment-terminal offline facility would need its own provider-approved risk policy.
- No dependency on cloud AI for totaling a sale, finding a cached medicine, or printing a bill. Cache approved static assistance if useful; do not market cloud clinical/AI functions as offline.
- First-time login/enrollment, catalog download, permission setup, and an actual offline readiness test should occur online. Show “ready for offline billing” only after shell, database, permitted-user policy, and hardware checks succeed.

#### Installation and first-online activation wizard

Require **first-online activation before offline use**, even when an installer already contains application assets. Recommend a resumable wizard that records completion per installation:

1. **Choose the role and supported route:** counter till, owner/staff companion, or customer marketplace; identify OS/browser/app version, show the applicable capability tier, and guide PWA installation or the approved signed installer. Explain that installing in another browser creates a separate local instance.
2. **Enroll while online:** authenticate, select authorized tenant/branch, name/register the device, assign permitted operators, and apply offline grace/risk/allocation policies. Detect replacement/restored devices rather than duplicating an existing offline stock grant.
3. **Prepare offline storage:** initialize the transactional database; check storage/persistence status; download and verify the required application shell, branch catalog, barcode index, prices/tax rules, stock snapshot, and any offline allocations. Display snapshot age and download progress.
4. **Select a certified kit:** offer only the currently published device/printer shortlist for that client tier; confirm exact connection, driver/firmware, paper width, and optional bridge/wrapper setup. Permit companion onboarding without a printer, but do not mark it as a printer-certified till.
5. **Run guided checks:** scan representative medicines, verify unit/batch handling, print a clearly marked test receipt, and test drawer/labels only if included in the kit. Keep test transactions separate from live financial and stock records.
6. **Prove readiness:** after online provisioning, guide an actual disconnect, app close/reopen, local test transaction, reconnect, and idempotent sync check. Confirm backup/export recovery instructions and teach pending-sale warnings. Failed checks must leave the device in an explicit restricted/online-only tier.
7. **Complete activation:** show the certified capability summary, last sync, permitted offline window, support/recovery instructions, and operator acknowledgment. Mark “ready for offline billing” only for the workflows that passed; request optional camera/notification permissions contextually, not as unexplained mandatory prompts.

### Gaps

- No hands-on device, browser, printer, battery, storage-pressure, app-store approval, or background-resume tests were performed. Device minimums must follow the selected runtime’s supported versions and a published MTK support policy; old unsupported Windows installations are not an automatic launch target.
- Pakistan-specific customer hardware prevalence, acceptable installer size, and native-app demand need pilot evidence. This research does not establish an OS market-share distribution.

## 2. Which scanners, printers, drawers, and Bluetooth combinations should MTK promise?

### Takeaway

Certify concrete **device + OS/browser/app + connection + driver/firmware** combinations. For the initial pharmacy till, favor a USB keyboard-wedge barcode scanner and a locally connected 80 mm thermal printer; reserve silent printing, drawer kicks, and advanced labels for an explicitly validated integration.

### Cited Findings

8. **Electron has a native silent-print option.** Its `webContents.print` exposes `silent`, system printer `deviceName`, page sizing, margins, and a callback. This is a native wrapper API, not a capability acquired by installing an ordinary PWA. Electron itself targets Windows/macOS/Linux by embedding Chromium and Node.js. — [Electron print API](https://www.electronjs.org/docs/latest/api/web-contents#contentsprintoptions-callback); [Electron overview](https://www.electronjs.org/docs/latest/)
9. **WebUSB is not a portable hardware abstraction.** MDN describes non-standard USB services and distinguishes these from keyboard/mouse classes handled by OS drivers. Current compatibility data supports Chromium desktop/Android but not Safari or Firefox; Android WebView does not implement working WebUSB merely because an interface appears. — [MDN: WebUSB](https://developer.mozilla.org/en-US/docs/Web/API/WebUSB_API)
10. **Web Bluetooth exposes BLE/GATT, not every Bluetooth profile.** It requires a secure context, explicit permission, and user activation for device requests; it is not available in Web Workers. MDN compatibility data has no Safari/iOS Safari or Firefox implementation; Chromium Linux support is not enabled by default. BLE web support does not establish support for a classic Bluetooth serial/SPP printer. — [MDN: Web Bluetooth](https://developer.mozilla.org/en-US/docs/Web/API/Web_Bluetooth_API)
11. **Camera permission and barcode decoding are separate capabilities.** `getUserMedia` provides a permissioned camera stream in a secure context. Native `BarcodeDetector` is limited/experimental: current MDN data has Android Chrome support, desktop Chromium OS restrictions, and Safari support behind a preference rather than a safe default. Feature-detect both the API and required symbologies; provide a bundled decoder/native plugin/manual fallback. — [MDN: camera access](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia); [MDN: Barcode Detection API](https://developer.mozilla.org/en-US/docs/Web/API/Barcode_Detection_API)
12. **Printer/peripheral SDK support is model-specific.** Epson’s API lists drawer-kick `addPulse`, cut, layout, status, and job-related operations, with explicit warnings that supported functions depend on printer/peripheral models. Epson also documents a JavaScript route to supported network/ePOS printers and native iOS/Android SDKs. This is an exception to “all browser printing must use a bridge,” but not evidence that arbitrary cheap USB/Bluetooth printers work from every browser. — [Epson ePOS JavaScript API](https://download4.epson.biz/sec_pubs/pos/reference_en/epos_js/index.html); [Epson SDK transport overview](https://download4.epson.biz/sec_pubs/pos/reference_en/technology/epson_epos_sdk.html)

### Inferences

#### Recommended hardware certification matrix

The following is the **test/offer plan**, not a list of already certified products.

| Hardware/workflow | Browser/PWA baseline | Optional integration and limits | Launch decision |
| --- | --- | --- | --- |
| USB scanner in keyboard-wedge/HID-keyboard mode | Reads as typed input once OS recognizes it; no WebUSB requirement | Validate scanner suffix, focus recovery, keyboard layout, fast repeated scans, leading zeroes, and duplicate handling | First-line scanner on certified desktop tills |
| Bluetooth keyboard-mode scanner | Same keyboard-input model after successful OS pairing | Distinguish keyboard profile from BLE GATT and serial modes; test tablet pairing, sleep, reconnect, and soft-keyboard behavior | Selected models only |
| Phone/tablet camera scan | Permissioned camera plus bundled decoder fallback; manual code entry always available | Native scanner plugin may improve autofocus/torch/continuous scan; certify medicine EAN/UPC/Code128/DataMatrix samples actually encountered | Useful on mobile; not equivalent to laser/imager till throughput |
| Raw USB/serial scanner | No universal browser promise | WebUSB/WebHID/Web Serial are distinct restricted APIs; native adapter where justified | Exclude from generic support unless specifically certified |
| 80 mm receipt printer through OS driver | Browser print flow with user dialog/preview is the safe unmanaged-browser baseline | Wrapper/bridge for controlled printer selection and silent jobs; vendor network SDK only on its supported models | One or two locally procurable Windows models first |
| Network receipt printer | Browser print via installed driver, or a supported vendor web SDK | HTTPS trust, CORS, local-network access permissions, IP changes, VLANs, and printer firmware must be tested | Add after successful local printer baseline |
| Cash drawer attached to printer | No generic JavaScript drawer API | Validated driver setting or raw/vendor drawer pulse; check connector pinout/voltage and permissions | Pair certification with printer; manual key fallback |
| Shelf/medicine label printer | Printable label layout through correct OS driver, with dialog | Exact label size, DPI, gap calibration, code language, cut behavior, and native/vendor adapter where necessary | Separate label-printer certification, not “all thermal printers” |
| Bluetooth receipt/label printer | No cross-device browser guarantee; BLE and classic SPP are different | Native/vendor integration often needed; iOS accessory/SDK compatibility must be checked per model | Defer except a proven mobile kit |
| iOS system printing | Only devices reachable through the supported OS print workflow | A USB or Bluetooth logo does not establish iOS/AirPrint compatibility | Offer only tested routes |

- **Browser printing:** ordinary unmanaged browser printing should be treated as dialog-based, not guaranteed silent. Managed kiosk/browser enterprise policies are deployment-specific exceptions, not a consumer PWA feature. CSS for 80 mm is necessary but does not guarantee driver paper size, usable width, margins, or cutter behavior.
- **Bridge versus wrapper:** a small, signed, authenticated local print service can preserve PWA simplicity. Restrict origins, enforce per-device enrollment, authorize commands, validate payloads, and do not expose arbitrary shell execution or an unauthenticated LAN print endpoint. Loopback access/security behavior must be tested on supported browsers.
- **Print state is not sale state:** commit the sale before printing. Keep a separate job queue and stable receipt ID; a printer timeout must not create a second sale. A spooler/API success is not proof paper physically emerged. Handle paper-out, cable loss, partial receipts, and marked reprints; avoid automatically reopening the drawer on every retry.
- **Pakistan-specific acceptance tests:** long medicine names, Urdu shaping/font rendering if offered, PKR decimal rounding, tax identifiers where applicable, barcode scannability, batch/expiry labels, receipt speed, cutter, drawer pulse, power interruption, reinstall, and local driver availability. Rasterizing Urdu may avoid printer code-page limitations but needs physical quality/speed tests.
- Maintain a public hardware list with exact model/revision, interface, firmware, OS build, browser/wrapper version, driver version, supported functions, known restrictions, last test date, and pass/fail evidence. “ESC/POS compatible” or “80 mm” alone is not certification.

#### Shortlist to certify and expose in onboarding

Keep the launch shortlist small; these are **procurement/test slots, not already-certified makes or models**:

| Kit | Narrow shortlist | Intended support |
| --- | --- | --- |
| Counter A: initial launch | One supported Windows laptop/desktop configuration; one USB keyboard-wedge scanner; one locally stocked 80 mm USB receipt printer with supported driver | Keyboard-first cash billing, explicit offline tier, dialog-based printing initially |
| Counter B: professional option | Same device baseline; at most one alternative 80 mm printer; chosen bridge/wrapper; one electrically compatible drawer | Silent printing/cut/drawer only after end-to-end tests |
| Label add-on | One label-printer model, fixed label sizes/DPI, known driver and consumables | Tested shelf/medicine labels; no implied receipt-printer equivalence |
| Android companion | One lower-cost phone and one tablet configuration with tested camera scanning | Touch inventory/owner workflows; printer optional and separately certified |
| Apple companion | One supported iPhone and one iPad configuration | Touch owner/staff workflows, foreground sync, camera/manual entry; no default Bluetooth/USB printer commitment |

Before commercial release, replace each slot with an exact tested SKU/configuration and publish its certification record. Source at least one reliable local supplier and validate spare consumables, warranty, replacement availability, and driver access. Keep untested hardware under an explicit best-effort/online-only policy rather than presenting this provisional shortlist as certification.

### Gaps

- No particular Pakistan-available receipt/label printer or scanner is certified here. Obtain loan units and supplier driver/firmware packages before advertising support.
- Epson’s API page was available in indexed official content but direct retrieval returned HTTP 403; its SDK transport overview was retrieved directly. An older overview says USB is Android-only, while newer indexed iOS SDK release notes list specific USB capability. Do **not** use that overview to claim that all iOS USB printing is impossible: resolve against the exact printer and current SDK before certification.
- MDN’s rendered compatibility tables were not present in text fetches, so underlying official MDN browser-compat-data was checked directly for USB, Bluetooth, SyncManager, and BarcodeDetector. These compatibility findings are planning inputs, not a substitute for production-device tests.

## 3. How can offline tills, shared stock, online orders, security, and upgrades coexist safely?

### Takeaway

**Disconnected devices cannot maintain strict, globally current shared-stock consistency while all remain free to sell the same units.** Choose either bounded oversell risk with visible reconciliation, or non-overlapping offline stock allocations that limit availability. A wrapper does not solve this distributed-state problem.

### Cited Findings

- The platform evidence constraining this design is browser-local storage/persistence and possible deletion (finding 4), scoped offline caching and service-worker lifecycle (finding 5), and unavailable/unreliable cross-browser background synchronization (findings 2–3). — [MDN storage](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria); [MDN service-worker lifecycle](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers); [MDN Background Sync](https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API)
- The following protocol, inventory policy, security controls, and release phases are **architecture recommendations/deductions**, not capabilities claimed by those platform documents or a proof of distributed exactly-once execution.

### Inferences

#### The stock impossibility and the policy decision

- Example: stock is one pack; offline till A, offline till B, and the marketplace each have a cached view of one. If all three may sell it independently, software cannot discover the others’ new decisions without communication. “Sync later” cannot undo medicines already physically handed over.
- **Risk-tolerant mode:** locally available billing with stale-stock warnings, a minimum safety buffer, maximum offline age/value/quantity limits, and manager approval. Explain that buffers reduce, not eliminate, overselling. Hide or downgrade marketplace availability for disconnected branches; server stock can be stale even while the server itself is healthy.
- **Allocation/escrow mode:** centrally grant bounded, non-overlapping quantities per branch/till/SKU/batch; remove granted units from marketplace available-to-promise and other tills. A till may sell only inside its remaining local grant. Unallocated or newly discovered stock requires connectivity/manager procedure.
- Preserve the invariant that central sellable stock, active online reservations, and outstanding offline allocations do not spend the same units. Local grant counters and sales must update atomically, and grants must not be duplicated by cloned databases.
- **Do not automatically reclaim an offline allocation just because a lease timer expires.** Unless the old device is reliably prevented from spending it, a disconnected till can still sell from that grant. Reassignment requires reconciled usage, effective fencing, or an explicit risk policy; do not assume clock-based expiry defeats tampering.
- Online orders require a server-side atomic reservation, expiry/cancellation/release rules, and verified payment state. Once allocated offline, stock is not also available online. Treat the reservation system as online-only unless a local authority has explicitly exclusive control.
- For rare/controlled/high-value medicines, consider disallowing offline sales or allowing only pre-allocated units rather than accepting a generic negative-stock policy.

#### Local durable sale and synchronization contract

1. **Provision identity:** register tenant, branch, device, and authorized operator; use device-scoped credentials and an installation epoch. Generate collision-resistant operation IDs, device sequence numbers, and local receipt references. Tenant identity must be enforced by the server, not trusted from editable client fields.
2. **Use a real local transaction:** IndexedDB for the PWA, or a deliberately selected transactional native database such as SQLite for a wrapper/mobile app. Atomically save sale header/lines, batch and unit conversions, tender status, local stock/grant consumption, and outbox entry. Do not use localStorage or in-memory queues as the sale system of record.
3. **Commit before success:** acknowledge “sale saved on this device” only after transaction completion, then print. Storage failure/full disk must stop completion with an actionable warning. Local transaction success is not immunity to disk loss, browser data clearing, or all sudden-power-loss scenarios; certify durability and preserve recovery paths.
4. **Use an application outbox, not blind HTTP replay:** immutable operation ID, schema version, device/operator attribution, branch, payload hash, local sequence, monetary/batch facts, created-at value, retry metadata, and status. Client timestamps are audit hints, not conflict-order authority.
5. **Retry safely:** reconnect/reopen/manual and foreground timers drive synchronization; Background Sync is optional acceleration. Use bounded batches/backoff, visible pending count/oldest age, and explicit server acknowledgments. A network timeout after server commit must be safely retried.
6. **Idempotent server transaction:** unique tenant+operation identity and stored payload hash/result. In one database transaction, validate authorization/schema, register the operation, apply sale/tender/stock-ledger effects, and store the response. Same ID/same payload returns the previous result; same ID/different payload is an integrity error. Use at-least-once transport with idempotent effects, not an unsupported “exactly once over the network” claim.
7. **Append-only stock ledger:** sale, purchase receipt, return, transfer, adjustment, reservation, allocation, and release events with reason/actor/source operation; maintain authoritative balances/projections transactionally. Track branch, SKU, base units, batch/expiry, and pack-to-strip/tablet conversions. Never replace central stock with the latest client’s cached absolute quantity.
8. **Reconcile explicitly:** use server cursors/versions and missing-sequence detection rather than device-clock last-write-wins. Duplicate submissions are no-ops; batch mismatches, insufficient allocations, stale prices/tax rules, recalled/expired items, customer-credit limits, and unauthorized operations create visible exceptions.
9. **Preserve physical/accounting reality:** do not silently erase a completed offline cash sale because central stock is insufficient. In risk-tolerant mode, account for it as an exception/negative balance and investigate; in strict allocation mode, local authorization should have blocked it before handover. Any override remains auditable. Correct with compensating events, not destructive history edits.
10. **Safe acknowledgment and retention:** mark outbox entries acknowledged only after durable server acceptance; retain local receipts/audit data per policy. Quarantine rejected operations for review, with retry/correction controls, rather than silently dropping them. Server-side payment/webhook effects also need stable idempotency identities.

#### Security, data loss, backup, and operator workflows

- Cache the minimum data needed for that branch and operator: product facts, allowed price lists, bounded stock snapshot, and needed customer references. Do not indiscriminately cache prescription images, diagnoses, complete patient history, or marketplace customers on every till. Separate the POS app’s sensitive storage from public marketplace caching where practical.
- Enforce local role restrictions and short, explicitly bounded offline authorization/grace policies. Existing signed grants can authorize limited offline work; immediate server revocation is impossible while the device is disconnected. Record that residual risk and limit offline refunds, credit changes, price overrides, user management, and exports.
- Encrypt sensitive local data/backups with a deliberate key/recovery design; native OS key stores and device disk encryption are useful where available. A key left next to plaintext-equivalent data in browser storage is not meaningful protection against a stolen profile or same-origin XSS. Browser application encryption does not by itself neutralize malicious code executing within the app.
- Harden against XSS, restrict third-party scripts, use least-privilege native IPC/bridge commands, tenant isolation, signed native updates, and redacted logs. Do not embed service-role database keys or payment secrets in any client package.
- Never let logout, user switching, device retirement, cache reset, support instructions, or app uninstall silently destroy unsynced sales. Preserve a protected per-tenant queue and require a sync/export/recovery workflow before destructive actions; do not show one tenant’s data to the next user. A browser user can still clear storage externally: communicate that limitation.
- Provide a **versioned, encrypted recovery export** containing operation IDs, sale payloads, schema version, integrity metadata, and sync checkpoints. Separate it from human-readable CSV reports, which are not sufficient for reliable replay. Restrict export permission, audit it, and document retention/secure transfer.
- Restore by replaying preserved operation identities idempotently, then reconcile with server acknowledgments. Register a new device epoch for new sales after device replacement; prevent two restored/cloned tills from independently spending the same offline grant. Test recovering a backup that includes operations already accepted by the server.
- Cloud backups protect only synchronized data. Recovery of never-uploaded sales needs an accessible local/recovery copy or a manual continuity procedure. No system can reconstruct an unexported unsynced queue from a physically destroyed/cleared device.
- Display offline status, last successful sync, pending/rejected count, oldest unsynced sale, storage/persistence warning, allocation remaining, and catalog/price freshness. Provide a safe “sync now” and an operator troubleshooting screen without exposing health data.

#### Updating without losing unsynced sales

- Separate versioned static asset caches from the transactional sale/outbox database. Clearing obsolete application assets must never mean deleting pending transactions.
- Stage/download new assets while the old client continues working. Activate/reload at a safe point, not midway through a sale or local database transaction. Avoid blanket `skipWaiting`/forced reload behavior.
- Use tested transactional, forward-compatible schema migrations, preserved backups, and explicit migration-failure recovery. Retain the prior usable app path until the new version can read the queue; rollout/rollback must not silently downgrade an incompatible database.
- Maintain server acceptance of supported older operation schemas for a defined offline window. An urgent minimum-version policy must still allow safe upload/export of already recorded sales.
- Sync before planned restart where possible, but do not require throwing away the queue when connectivity is absent. Signed wrapper updates, restart coordination, and printer reconnection are additional tests, not benefits automatically supplied by packaging.

#### Phased delivery recommendation

1. **Baseline/pilot:** responsive marketplace/admin PWA on all named device families; offline pilot on a deliberately narrow set of supported Windows Chrome/Edge tills. Start with cached catalog, cash billing, transactional outbox, idempotency, stock ledger, one-till or explicit allocation/risk rules, manual sync, visible exceptions, and recovery export. Certify a USB keyboard scanner and one or two 80 mm printer kits. Marketplace checkout/payment/AI remain online.
2. **Reliable professional till:** introduce **either** a signed print bridge **or** one Tauri/Electron desktop wrapper if silent printing, local database guarantees, backups, drawer control, or kiosk needs justify it. Select using measured startup/memory/update size and hardware pass rates, not framework preference. Add multi-till allocation/reconciliation tests before marketing multi-till offline capability.
3. **Broader certified mobility:** improve Android/iPad camera workflows; add Capacitor Android/iOS apps only where native SDKs, device management, or proven customer demand justify them. Certify specific Bluetooth/network printer kits; then qualify macOS and selected Linux till environments if demand exists.
4. **LAN hub only for demonstrated need:** consider a UPS-backed local branch server when many tills must transact against one local authority through long internet outages. It can coordinate stock while that LAN/hub is reachable, but the cloud marketplace remains partitioned and needs its own disjoint stock allocation. Hub outage, broken LAN, backups, certificates, enrollment, updates, and support become new operational burdens. If a till loses the hub, explicitly stop shared-stock selling or fall back to its own bounded allocation; do not pretend LAN eliminates partitioning.

#### Release gates for any “offline supported” tier

- Airplane-mode cold launch after successful provisioning; restart during sale; kill process after commit/before acknowledgment; duplicate upload; server commit with lost response; out-of-order batch; several offline tills selling the last pack; online order racing a reconnecting till.
- Full disk/quota denied, persistence denied, storage clearing, expired offline authorization, clock skew, recalled batch discovered on reconnect, catalog/schema version mismatch, and unsynced tenant/device retirement.
- Upgrade with pending sales; failed migration; rollback; encrypted restore on a replacement device; cloned restore attempting to spend the same grant; printer timeout/paper-out/reprint without duplicate sale/drawer pulse.
- Record supported offline duration and transaction volume from real tests. Promise **specified offline cash-billing workflows on certified combinations**, not “100% offline, all features, all devices.”

### Gaps

- The strictness/risk policy, allocation granularity, maximum offline duration, retention rules, backup custody, Pakistan pharmacy/regulatory constraints, and minimum supported OS versions require product/security/compliance decisions.
- No formal distributed protocol proof, production load test, financial settlement integration, or assessment of Pakistan health-data law is claimed. These notes identify architecture requirements and acceptance tests, not legal approval or operational certification.
