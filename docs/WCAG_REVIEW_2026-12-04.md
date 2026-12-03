# WCAG 2.2 AA engineering review — 4 December 2026

Scope: standalone Monitor, synthetic locked/unlocked fixtures only. This is a criteria-by-criteria engineering review, not a conformance claim. Owner data, actual screen readers and native zoom remain untested.

| Criteria | Review and evidence | Outstanding |
|---|---|---|
| 1.1.1, 1.3.1–1.3.3 | SVG chart names, semantic captions/tables, visible text states, labelled controls; axe fixture scans | Screen-reader verification of all chart/disclosure paths |
| 1.3.4–1.3.5 | Portrait and landscape reflow; passcode autocomplete; input labels | Actual devices and native zoom |
| 1.4.1, 1.4.3, 1.4.11 | Text accompanies status colours, theme token contrast checks, visible focus styles | Check all essential graphical parts and focus states manually |
| 1.4.4, 1.4.10, 1.4.12 | Seven viewport reflow tests, CSS 200/400% zoom; wide data tables isolated | Native browser zoom, text spacing override |
| 1.4.13 | Chart inspection via keyboard slider, explicit values and click/touch | Hover/focus content review with AT |
| 2.1.1–2.1.2 | Native controls, Escape collapse, keyboard interaction test | Manual keyboard traversal and actual AT |
| 2.2.1–2.2.2 | User-triggered refresh, no flashing or moving chart animation; no forced session timeout | Verify refresh and lock behavior in real sessions |
| 2.3.1 | No flashing content identified in app code | Manual visual review |
| 2.4.1–2.4.7, 2.4.11 | Skip link, landmarks, headings, visible focus, explicit relock/unlock focus handoff | Manual navigation and focus not obscured |
| 2.5.1–2.5.4, 2.5.7–2.5.8 | Native buttons and sliders provide single-pointer alternatives; enlarged disclosure targets and keyboard exact values | Physical touch and all target spacing |
| 3.1.1–3.1.2 | English page; source labels | Manual language changes if introduced |
| 3.2.1–3.2.4, 3.2.6 | User-triggered actions, consistent headings and controls | Manual predictable behavior/consistent help review |
| 3.3.1–3.3.4, 3.3.7–3.3.8 | Unlock error announced, labelled passcode, copy/paste permitted, no financial transactions submitted | Screen-reader status and recovery tests |
| 4.1.2–4.1.3 | Semantic controls, live status outputs and exact-value inspection | Actual NVDA/VoiceOver announcement order |

Time-based media criteria not applicable to the dashboard's own interface (external camera links are separate). No financial/legal submission is performed by the viewer. Reduced motion is supported. Remaining manual checks are in OWNER_ACCEPTANCE.md. Revisit each criterion against actual rendered data and owner review before any conformance claim.
