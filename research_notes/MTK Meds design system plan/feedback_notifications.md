# MTK Meds: notification and feedback plan (December 2026)

## What can each platform reliably do?

### Takeaway
Design the branded sounds for an active customer app or POS session. Treat background Web Push as an optional system alert, not as a way to play the MTK sound palette.

### Cited Findings
- Audible media and Web Audio can be blocked before a qualifying interaction; exact autoplay rules vary, and attempted playback can still fail. Installation is not a portable audio unlock. — [MDN autoplay guide](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay)
- On iOS/iPadOS, Web Push has been available to **Home Screen web apps** since 16.4, not to ordinary Safari tabs or browser bookmarks. Permission must be requested in direct response to a gesture in the installed app. Alerts can appear on the Lock Screen, in Notification Center or on a paired Apple Watch; Home Screen web app notifications integrate with OS Focus, including Do Not Disturb. — [WebKit: Web Push on iOS/iPadOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
- On supported browsers, the secure-context service-worker Notifications API exposes a device default and a silence request, not a custom sound file or volume level. Apple’s **native** UserNotifications framework separately allows a bundled custom sound for local or remote alerts, played by the system. — [MDN notification options](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/showNotification); [Apple UserNotifications](https://developer.apple.com/documentation/usernotifications/unnotificationsound)
- Foreground web vibration requires prior interaction and compatible hardware and browser support. Safari/iOS does not expose it; Firefox Android can report success without vibrating, and Silent/DND can suppress vibration. OS notification vibration is separate and not portable. — [MDN vibration and compatibility](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/vibrate)

### Inferences
- **Active browser or installed PWA:** offer a keyboard-accessible **Enable & test sounds** button; try the preview during that click, tap or keyboard activation. Re-offer it if playback is blocked after reopening. Never rely on the first scanned barcode to unlock sound. With the POS already set up offline, use local cues with preloaded sound assets; do not rely on background, closed or locked web playback.
- **Web Push:** explain the benefit before a separate opt-in. Let the OS handle sound, routing and Focus. **Optional native app:** evaluate later if a platform-supported branded system alert or richer foreground haptics justifies it. No path should promise control of system mix-volume, hardware beeps, or cross-device mute/Focus overrides. Haptics are optional, never required.

### Gaps
- Verify on physical iPhone/iPad (browser vs installed), Android and managed Windows POS hardware; include muted output, reconnect, permission denial, lock screen and paired-device routing.

## What should the experience sound and feel like?

### Takeaway
Use a small family of recognizable earcons (short nonverbal sounds). Increase urgency through rhythm and contrast, not loudness or repetition. Text remains the source of meaning.

### Cited Findings
- WCAG 2.2 covers non-sensory instructions, keyboard access and programmatically identifiable status messages that assistive technology can announce without moving focus. Its audio-control criterion applies to automatic audio lasting more than three seconds; disabling nonessential interaction animation is an AAA criterion. — [W3C WCAG 2.2, criteria 1.3.3, 1.4.2, 2.1.1, 2.3.3 and 4.1.3](https://www.w3.org/TR/WCAG22/)

### Inferences
- **Informational:** silent by default; routine sync and low-priority activity update the status or inbox. **Confirmed:** a soft, warm resolving interval for a committed customer milestone or durable POS save. **Attention:** a dry single tap for an actionable retry. **Blocking:** distinguish payment review with a low, rounded double tap and batch hold with a short descending motif; always say what is blocked and how to proceed. No voice, sirens, overlapping cues, reminders that chirp repeatedly, or replay of old sounds after reconnect. Prototype roughly **120–350 ms** per cue and **100–180 ms** for a subtle visual transition; these are proposed starting points, not standards or platform timings.
- Offer preview by severity, in-app volume, quick mute, and per-workspace/device profiles: **Customer quiet** (foreground audio opt-in), **POS counter** (opt-in save and blocking cues; scanner feedback unchanged), and **Silent**. Match perceived loudness on actual counter speakers and phones; app controls apply only to MTK foreground playback.
- Pair every meaningful cue with readable text and icon, not color alone. Keep ordinary updates polite and non-focus-stealing; reserve assertive screen-reader announcements for genuine blockers, once per transition. Keep blockers visible until resolved, with keyboard-accessible actions. Honor `prefers-reduced-motion`: replace slides, bounces and pulses with an immediate, static state change.

### Gaps
- Test sound recognition against scanner noise, conversation and screen-reader speech; verify the full workflow with sound, vibration and motion disabled.

## What does an alert prove, and what may it reveal?

### Takeaway
Separate local save, payment authorization, server sync, notification delivery and staff acknowledgement. A notification is not proof of any other state.

### Cited Findings
- Browser storage is best-effort by default, subject to quotas and eviction. Persistence can reduce eviction risk but does not prevent user deletion or create a backup. Push messages can expire before delivery; a protocol receipt concerns the user agent, not a human. — [MDN storage and eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria); [IETF Web Push, RFC 8030](https://www.rfc-editor.org/rfc/rfc8030.html)

### Inferences
- **POS:** a physical scanner beep means barcode decoded, not line accepted or bill saved. Show the accepted line in the app; avoid an echo beep. Play the save cue once, after the bill and its pending-sync entry are durably committed locally, never on Enter, printing or a failed write. Show **“Saved on this device · Sync pending”**, never “backed up”; mark **“Synced”** only after server confirmation, silently. Show pending count and oldest item. A declined or unconfirmed payment is distinct from a batch hold; keep each blocker explicit and never imply payment approval or stock clearance with a save cue.
- **Offline:** new signals are local only. For **Add ticket**, if local save is permitted and succeeds, show **“Saved on this device · Pending submission”**; show “Submitted” only after server confirmation. Deduplicate by stable event ID and state transition across retries, tabs, push and foreground; update the existing record rather than replaying its cue. Keep delivery best effort and use an authenticated notification center for history, ownership, acknowledgement and resolution. Escalate an unacknowledged high-severity item to the designated backup role or approved channel, not with repeat chirps. Define windows with pharmacy operations; for an immediate safety risk, use the approved human contact procedure, not push alone.
- **Lock screen:** use generic text such as **“You have an update. Open the app to view it.”** Include only an opaque reference, no patient, medication, prescription, order, payment, batch or ticket details in push text, data, URLs or telemetry. Where supported, a linked action only opens the relevant authenticated screen; recheck current workspace and role before revealing details or allowing acknowledgement. Keep the same action in the notification center if OS buttons are unavailable.

### Gaps
- Confirm local persistence/recovery behavior, payment rules and acknowledgement owners and windows before rollout; validate preview privacy on shared terminals, phones and watches.
