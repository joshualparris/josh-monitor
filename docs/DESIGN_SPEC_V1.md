# Josh Monitor design spec v1.0 — 3 Dec 2026
Status: implementation contract; not WCAG certification or owner acceptance.

## System
Monitor is the lightweight viewer and monitoring producer. JoshHub owns the canonical registry. Read-only snapshots; private data remains AES-GCM encrypted, targets and filters containing private values are session-only. No chart/CDN network requests. Office Inkbird is not bedroom climate. No causal interpretation of aligned data.

## Visual contract
Use existing theme tokens, common card hierarchy, 12-column desktop and single-column mobile grid. Minimum 24 CSS px action target or adequate spacing; strong focus indicator, meaningful text alongside status colour, reduced motion. Use native semantic controls, table captions/headers, data table disclosure and accessible chart alternatives. WCAG 2.2 AA target: normal text 4.5:1, large text/essential visual cues 3:1, keyboard and AT verification. No certification without manual review.

## Analytical contract
Compare only equal fully covered hourly/daily bins, retain sample counts and weighted means when supplied; do not infer missing values or delta from incomplete intervals. User-labelled targets have no implied medical/source authority. Annotations show observed changes, not exact outage start/end. All times Sydney unless explicitly labelled UTC calendar bins.

## Quality gate and acceptance
Synthetic encrypted fixtures only. Run unit tests, production build, Chromium responsive checks, axe in locked/unlocked light/dark, screenshot state matrix, emulated touch and throttled CPU. Screenshot hashes require a reviewed baseline; never generate screenshots from real private data. Physical older laptop/Android, NVDA/VoiceOver and real owner task testing remain manual.
Owner tasks: locate critical issue <=5s, latest office reading <=10s, compare a week of sleep <=30s. Record elapsed time, errors, device, and feedback; repeat after changes. Automated locator timings are not human usability times. Re-score the original 12-dimension audit rubric after owner review; never claim 90/100 from automation alone.

The initial CSS content-visibility experiment was removed after offscreen chart labels and viewport measurements became unreliable. Full chart DOM stays available; true lazy-rendering optimisation remains pending. Wide evidence tables scroll inside their own bounded region.
