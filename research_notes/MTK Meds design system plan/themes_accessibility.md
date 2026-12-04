# MTK Meds: visual foundations and accessibility (2026)

## 1. What is the accessibility baseline for POS and marketplace?

### Takeaway
Make WCAG 2.2 AA the release baseline in both languages and every theme. Keep POS fast with keyboard access and adjustable density, not smaller hit areas on touch devices.

### Cited Findings
- **Contrast and color.** SC 1.4.3 requires **4.5:1** for ordinary text (including informative placeholder text) and **3:1** for large text (≥18 pt regular or ≥14 pt bold); inactive, incidental and logo text have exceptions. SC 1.4.11 requires **3:1** against adjacent colors for meaningful graphics and cues needed to identify active controls or states, including authored focus indicators; inactive and unmodified browser controls are excepted. Test an outer ring against the surrounding surface and an inner ring against the control. Supplemental hover fills need not differ 3:1 from default, but content, control and focus cues must still pass. Underline inline links; label stock, expiry and sync states with text, not color alone (1.4.1). — [WCAG 2.2](https://www.w3.org/TR/WCAG22/); [W3C non-text contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)
- **Targets.** SC 2.5.8 AA requires **24 × 24 CSS px**, apart from spacing (a centered 24 px diameter circle for each undersized target must not intersect any other target or undersized target’s circle), a compliant equivalent on the same page, inline/line-height-constrained targets, unmodified browser sizing, or essential/legally required presentation. Aim for **44–48 CSS px** on touch, especially checkout and quantity controls; 44 × 44 is also the WCAG AAA enhanced benchmark, with its own exceptions. — [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- **Keyboard, focus and zoom.** Verify keyboard operation without traps, logical focus order and visible focus; AA 2.4.11 requires that author-created content never *fully* hide the focused component. For MTK, keep it fully visible around sticky totals, banners and dialogs; use a visible 2–3 px outline with an offset or dual-color treatment. The separate Focus Appearance metric (2.4.13) is AAA. Verify 200% text resize, reflow at 320 CSS px width (1280 at 400% zoom), and spacing overrides where applicable without clipping or loss of function. Essential two-dimensional tables can scroll locally; the rest of the workflow should reflow. Use static defaults and honor reduced motion by removing nonessential motion. Interaction-triggered animation is addressed at AAA (2.3.3); A-level 2.2.2 independently applies to qualifying auto-starting motion lasting over five seconds. — [WCAG 2.2](https://www.w3.org/TR/WCAG22/); [W3C Media Queries 5](https://www.w3.org/TR/mediaqueries-5/)

### Inferences
- Use compact spacing and tabular numerals on keyboard-first POS; switch to comfortable rows and larger targets for touch. Stack secondary panes at narrow widths or high zoom without hiding pack strength, quantity, price or transaction actions.

### Gaps
- Validate scanner-to-payment and storefront checkout with keyboard, low vision, screen reader and real touch input. Token checks alone do not establish conformance.

## 2. How should Urdu and mixed-script data display?

### Takeaway
Design Urdu as its own typographic layout, not a mirrored English screenshot. Preserve pharmacy identifiers in their original order in both locales.

### Cited Findings
- **Direction and language are separate.** Declare both at document level, e.g. `ur-PK`/RTL and `en-PK`/LTR, and mark language changes where appropriate. Use logical start/end layout, not CSS to set text base direction. Tight isolation with explicit direction suits known runs; `bdi` or `dir="auto"` suits unknown names or free text, not digit-only strings. Arabic-script prose is RTL, but numbers and Latin runs are LTR. Where markup is unavailable, use Unicode directional isolates for display only. — [WCAG 2.2](https://www.w3.org/TR/WCAG22/); [W3C structural direction](https://www.w3.org/International/questions/qa-html-dir); [W3C inline bidi](https://www.w3.org/International/articles/inline-bidi-markup/); [W3C Arabic Script Resources](https://www.w3.org/TR/arab-lreq/)
- **Typeface.** Trial Noto Nastaliq Urdu as the native-style Urdu default and a system sans for English. Define Urdu-specific size, line height and minimum row height so cursive joins, dots and descenders survive wrapping and text enlargement. Avoid imposing Latin tracking or fixed line boxes. Bundle the approved Urdu font offline; prefer a tested Nastaliq fallback, then a verified readable Arabic-script system face as an emergency fallback, not as an assumed equivalent. — [Google Fonts specimen](https://fonts.google.com/noto/specimen/Noto+Nastaliq+Urdu); [W3C Arabic Script Resources](https://www.w3.org/TR/arab-lreq/)

### Inferences
- Isolate known LTR values as units: `AB-120/07`, barcode with leading zeros, `500 mg`, `+92 300 1234567`, and fixed-format `PKR 1,250.00`. Format localized prices and dates deliberately; keep stored and copied IDs unchanged. Mirror navigation chevrons, not medication codes or digits.
- Independently test actual Urdu, actual English, and mixed values in both directions: native reviewers should check label comprehension, glyphs, wraps, punctuation and numeral placement, plus caret movement, selection, copy/paste, speech and receipt rendering. Include narrow Android and Windows POS, enlarged text and a deliberately missing preferred font.

### Gaps
- Native-reader preferences for dense POS Urdu, digit convention and printer font coverage remain unverified.

## 3. What palette and visual treatment should MTK adopt?

### Takeaway
Use opaque work surfaces for POS and a warmer marketplace canvas. Put premium character in typography, spacing and imagery; blur must never carry meaning.

### Cited Findings
Calculated opaque sRGB examples use WCAG’s `(Llighter + .05)/(Ldarker + .05)`; figures are displayed to two decimals, not rounded for pass/fail. — [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

| Role | Light | Dark |
|---|---|---|
| Canvas / panel | `#FAF8F4` / `#FFFFFF` | `#101917` / `#182622` |
| Primary text on canvas / panel | `#172B29`: 14.00 / 14.85 | `#EDF7F4`: 16.37 / 14.35 |
| Muted text on panel | `#4A615D`: 6.65 | `#AAC0BA`: 8.18 |
| Control border on panel | `#758783`: 3.78 | `#718782`: 4.10 |
| Outer focus ring on panel | `#0F766E`: 5.47 | `#5EEAD4`: 10.60 |
| Action text on default / hover | `#FFFFFF` on `#0F766E` / `#115E59`: 5.47 / 7.58 | `#08231F` on `#5EEAD4` / `#99F6E4`: 11.17 / 13.11 |
| Warning text / fill | `#854D0E` / `#FEF3C7`: 6.15 | `#FCD34D` / `#382B16`: 9.55 |
| Error text / fill | `#991B1B` / `#FEE2E2`: 6.80 | `#FCA5A5` / `#3C252A`: 7.42 |

- White on original `#0D9488` is **3.74:1**, failing normal-text AA; reserve it for decorative brand use or verified pairs. `#071A18` on it is **4.79:1**. On dark row hover `#243833`, muted text is **6.49:1**, control border **3.25:1**, and outer focus **8.41:1**. High-contrast examples: black/white **21:1**, dark blue `#0000AA` on white **13.29:1**, or yellow `#FFFF00` focus on black **19.56:1**. — [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

### Inferences
- Layer raw palette → semantic pairs (surface, foreground, border, action, focus, status) → component/state mappings; define typography, spacing, density/targets, radius, elevation, icons, motion and layout separately. Keep system/light/dark, enhanced contrast, locale and density independent; preserve local settings offline. In forced colors, use system colors and real borders/outlines, not shadows alone. — [W3C Media Queries 5](https://www.w3.org/TR/mediaqueries-5/); [W3C CSS Color Adjustment](https://www.w3.org/TR/css-color-adjust-1/)
- Use bento grouping for storefront discovery only if tiles collapse in reading order. Limit optional glass to noncritical chrome with an opaque fallback; test worst-case composites. Keep checkout, prices and status opaque. Use static decorative skeletons hidden from assistive tech, plus accessible loading/offline messages; don't mask usable cached data. — [WCAG 2.2](https://www.w3.org/TR/WCAG22/); [W3C non-text contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)

### Gaps
- Test actual compositing, outlines and all states on counter displays and budget phones in glare; approve glass only after legibility and performance checks.
