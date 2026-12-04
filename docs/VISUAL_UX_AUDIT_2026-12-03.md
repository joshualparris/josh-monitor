# Josh Monitor visual and graph UX audit — 2026-12-03

## Scope and evidence

Research and roadmap only; this audit does not implement the proposed redesign. Baseline reviewed: 52222999184175556adb194d592a8f525b777bff (site/index.html, site/cards.mjs, scripts/snapshot.ts, scripts/check-cards-browser.mjs, docs/DASHBOARD_READABILITY.md). The owner's earlier screenshot predates the readability changes and is evidence of the original problems, not proof of current rendering. [Readability browser test](https://github.com/joshualparris/josh-monitor/actions/runs/47019772336) passed with a small synthetic encrypted fixture at 320/390/768/1280 px; [baseline snapshot/deployment](https://github.com/joshualparris/josh-monitor/actions/runs/47020616955) passed. Public URL could not be retrieved in the research browser; actual private rendering, screen-reader experience, contrast and performance are not independently measured here.

## Research and design direction

* [Dashboard Design Patterns, IEEE TVCG](https://pubmed.ncbi.nlm.nih.gov/36155447/) — review of 144 dashboards; choose patterns for monitoring vs analysis.
* [Cooperative dashboard heuristics, IEEE VIS 2024 / MIT](https://vis.mit.edu/pubs/cooperative-dashboards/) — 39 heuristics covering context, visual consistency, interaction, repair and takeaway.
* [Experimental dashboard visualization study, 2024](https://doi.org/10.1016/j.im.2024.104011) — 524 participants; format, currency and completeness matter to decision quality.
* [Heer & Bostock, CHI 2010](https://doi.org/10.1145/1753326.1753357) and [NN/g preattentive visualization](https://www.nngroup.com/articles/dashboards-preattentive/) — prefer common-scale position and length for comparison; meaningful colour for attention.
* [Grafana best practices](https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/best-practices/) and [visualizations](https://grafana.com/docs/grafana/latest/visualizations/panels-visualizations/visualizations/) — hierarchical monitoring, focused panels, sensible time ranges, drilldown.
* [Home Assistant sections](https://www.home-assistant.io/dashboards/sections/) — grouped, resizeable cards and approachable household UI.
* [Netdata charts](https://learn.netdata.cloud/docs/dashboards-and-charts/charts) — time zoom, related metrics, investigation.
* [NSW Digital Design System charts](https://designsystem.nsw.gov.au/methods/charts-and-graphs.html), [ONS chart types](https://service-manual.ons.gov.uk/data-visualisation/chart-types/choosing-a-chart-type), [axes](https://service-manual.ons.gov.uk/data-visualisation/guidance/axes-and-gridlines), [colour](https://service-manual.ons.gov.uk/data-visualisation/colours/using-colours-in-charts) — appropriate encoding, honest axes, labels and consistent units.
* [UK Government dashboard testing](https://analysisfunction.civilservice.gov.uk/policy-store/data-visualisation-testing-dashboards-for-design-and-accessibility/) and [WCAG 2.2](https://www.w3.org/TR/WCAG22/) — keyboard, responsive/reflow, contrast, equivalents and usability validation.

## Baseline score (heuristic, not measured user-study result)

Each dimension is equally weighted, 0–10 (0 absent, 5 functional but important limitations, 10 demonstrated exemplary performance). Total 67/120 = 55.8%, rounded 56/100. Target 90/100 after acceptance testing, not a predicted score.

| Dimension | /10 | Evidence and limitations |
|---|---:|---|
| Typography | 7 | clear headlines, numerical alignment, wrapping; repeated metrics and inconsistent special cards |
| Spacing/layout | 7 | responsive start-aligned grid; unbounded long cards and row gaps remain |
| Mobile | 7 | synthetic 320–1280 px checks; full real card estate and touch interactions untested |
| Visual hierarchy | 6 | KPI values and warning sorting within each group; no global attention-first overview |
| Visual consistency | 6 | shared renderer, but Fitbit, historical trends and evidence have separate markup |
| Chart selection | 6 | hourly/monthly lines and counts bars; only narrow hard-coded metric recognizers |
| Accessibility | 6 | text statuses, focus styles, details and chart tables; full WCAG audit not performed |
| QA | 6 | tests for encryption, parsing, disclosure, overflow; no visual regression, a11y or task-based study |
| Chart honesty/axes | 5 | timestamp spacing and gap breaks in new chart; unlabeled numeric grid, old spark bridges missing points and uses array index |
| Freshness/context | 5 | Inkbird age and provenance; browser fetches once, snapshot vs observation dates inconsistent, expired connector cards disappear |
| Navigation | 3 | categories and deployed-only filter; long page, no global search, section navigation or favorites |
| Interactive exploration | 3 | details and link; no shared range, synchronized cursor, zoom, comparison or chart point inspection |

Specific source defects: public header status counts only public results; private group renderer excludes Edge/Voice even though some successful provider counters are copied into the encrypted snapshot; Fitbit 'Steps today' is based on last available day regardless of date; Fitbit latest RHR/HRV/SpO2 do not show measurement dates; historical public sparkline uses array indices and joins across nulls; public history parsing strips non-numeric characters; static initial fetch means an open tab can age silently. These are presentation/data-contract issues, not evidence of new security incidents. Review whether the existing publicly served Fitbit feed remains deliberately authorized; do not expand public data.

## Proposed design

JoshHub remains the canonical super app; Josh Monitor remains the monitoring producer and lightweight viewer, not a second app registry. Home = calm attention overview, then Health & home, Personal organisation, Infrastructure, Code & security, Hosting & services, and Estate evidence. Only show measured values with unit, observation time, status and source. Keep private data in existing encrypted path. No new paid service.

### P0 — reliable at-a-glance monitoring (1–12)

**Implementation status (2026-12-03): 11 complete, 1 partial.** [Merged implementation](https://github.com/joshualparris/josh-monitor/commit/8304e8c3bd7b41fcfba88d2cfea1fb4c835fdef4), [passing unit and synthetic Chromium checks](https://github.com/joshualparris/josh-monitor/actions/runs/47023826842), [successful production build and Pages deployment](https://github.com/joshualparris/josh-monitor/actions/runs/47023968309). See [implementation notes](P0_MONITORING.md). Unknown source timestamps are labelled not reported; old text-only chart sources remain readable until their next successful structured import; last values are retained where available from the encrypted source, not fabricated when the source is unreachable. Production publication is verified by Actions; actual owner-passcode browser session has not been independently tested. Checkboxes indicate implemented scope with available evidence, not full accessibility or live-data certification.

- [x] 01. Above-fold overview: snapshot timestamp, failed checks, actionable warnings, stale/unavailable sources; distinguish public vs unlocked scope.
- [x] 02. Global attention queue, actionable plain-language cause, source link; distinguish failed, protected, delayed, stale, unknown, disabled and healthy; never count warnings twice.
- [x] 03. Explicit observation, collection and publication timestamps, Sydney display with UTC on detail.
- [x] 04. Live age labels; manual refresh and visible next-refresh indicator; fetch on sensible cadence while visible; do not store passcode; re-unlock if required or retain key only in memory with explicit lock.
- [x] 05. Replace disappearing expired connector cards with unavailable/stale state and last verified observation where securely retained.
- [x] 06. Fix misleading 'today' and 'live' labels; render latest recorded day, not today if old; display per-metric dates and incomplete coverage.
- [x] 07. Replace old sparkline with timestamp-aware missing-data-aware charts; gap on missing samples; never interpolate unobserved points.
- [x] 08. Label numeric Y axes, units and time range, use zero baseline for bars and disclose truncated line scales; comparable scales where meaningful.
- [x] 09. Move all card sources/technical data to a consistent details drawer; preserve raw and exact values.
- [x] 10. Ensure every encrypted card group is navigable; dedupe by stable ID/scope; public and private totals must not mislead.
- [x] 11. Validate chart values, timestamp order, ranges and denominators in a typed contract; null and zero are distinct; no string scraping as authoritative chart data.
- [ ] 12. Privacy review of public feeds and client-rendering; never send private data to third-party chart services, never publish decrypted screenshots; keep current encryption/lock and no extra secrets. **Partial:** Authenticated private Fitbit reader and fail-closed DadLAN migration command implemented; Linux and Intel macOS tests passed. Current collector is not migrated because the Mac runner is still queued. Historic public Fitbit copies require coordinated cleanup. Intentional public Inkbird station remains authorised; no private health values in Monitor public output.

### P1 — coherent navigation and design system (13–24)

**Implementation status (2026-12-03): 11 complete, 1 partial.** The P0 follow-up and P1 presentation changes are [merged](https://github.com/joshualparris/josh-monitor/commit/b5b7615eb622410e3ee615d398d3794fb6d41cdb), [unit and synthetic browser tested](https://github.com/joshualparris/josh-monitor/actions/runs/47025683706) and [production snapshot and Pages deployment passed](https://github.com/joshualparris/josh-monitor/actions/runs/47025791194). See [presentation implementation notes](P1_PRESENTATION.md). Private links, search and preferences remain session-local; public card deep links and safe public preferences are supported. Actual owner-passcode rendering and assistive-technology conformance are not independently certified.

- [x] 13. Sticky desktop navigation and compact mobile section selector with clear current view and skip-to-content link.
- [x] 14. Overview + Health & home + Personal organisation + Fleet + Code & security + Hosting + Estate; retain canonical registry links.
- [x] 15. Global local-only search (name/metric/provider); status/source/freshness filters and result counts; clear all filters.
- [x] 16. Favorites/pins, hide low-priority cards without deleting source; store only benign preference IDs.
- [x] 17. Compact and comfortable display density; desktop 12-column responsive grid, intentional card widths, no inaccessible masonry reorder.
- [x] 18. One reusable card grammar (title, scope, KPI, change, visual, context, action, details); remove repetitive summary numbers.
- [x] 19. Single typography/spacing/radius/border design token system; tabular figures, sensible truncation only with full accessible text.
- [x] 20. Calm light/dark palettes with semantic status tokens, user theme choice, no rainbow decorative charts.
- [ ] 21. Unify Fitbit/public trends/private cards/evidence styling; reuse primitives across JoshHub without duplicating data sources. **Partial:** JoshHub consumes the same vendored validated numeric schema from Monitor, including missing bins, measured ranges and counts; full JoshHub CI passed. Native canonical deployment/owner session and complete shared presentation adoption still need verification.
- [x] 22. Standard icon set used only for meaning; accessible names and consistent action placement.
- [x] 23. Skeleton/loading, empty, missing, timeout and locked states; keyboard unlock with error feedback and busy indicator.
- [x] 24. Accessible detail panel with close/focus return and deep links; export safe preferences but not private values.

### P1 — analytical graph upgrade (25–37)

**Implementation status (2026-12-03): 10 complete, 3 partial.** [Analytical implementation](https://github.com/joshualparris/josh-monitor/commit/9efd79f4cc5e455bea58ff6fdca84da34922593b), [production build, deploy and hosted verification](https://github.com/joshualparris/josh-monitor/actions/runs/47039809269), [passing synthetic Chromium interaction and responsive checks](https://github.com/joshualparris/josh-monitor/actions/runs/47039895749), [measured ECharts benchmark](https://github.com/joshualparris/josh-monitor/actions/runs/47039809264). The existing renderer is retained (10,188 vs 190,946 compressed bytes; median 5.6 vs 21.3 ms for a 720-point synthetic fixture); no second engine is loaded in production, and JoshHub Recharts is unchanged. Checked items indicate implemented scope, not guaranteed historical availability or independent verification of the owner's unlocked data. See [implementation notes](P1_ANALYTICS.md).

- [x] 25. Trial Apache ECharts (Apache-2.0) modular local bundle for plain JS Monitor; keep existing Recharts (MIT) in React JoshHub. Use same semantic chart schema; decide after measured prototype, do not load multiple engines without need.
- [x] 26. Common chart palette, axes, labels, tooltips, units, empty states and descriptions; render accessible data table alongside each chart. **Evidence:** shared charts and exact-value tables for categorical, finance and time-series comparisons; synthetic gate passed. Full accessibility review remains separately tracked in 43–44.
- [x] 27. Time selector 24h/7d/30d/90d/custom, constrained by actual data coverage; disable unavailable periods.
- [x] 28. Interactive chart hover, touch and keyboard point inspection; accessible exact values; zoom/reset and expand to full detail.
- [x] 29. Shared time cursor for aligned climate/sleep/heart rate and infrastructure series only when real aligned data exists.
- [x] 30. Use small multiples rather than mixing incompatible units; separate °C, RH, BPM and HRV.
- [x] 31. Inkbird: temperature/humidity trends, min/max band from actual aggregates, sample counts, gaps, age, daily ranges; optional battery/dew point only if supplied.
- [x] 32. Health: source-separated sleep bars, RHR and HRV lines, weight trend, sleep duration distribution, steps and source coverage; no diagnosis or unsupported causal claim.
- [x] 33. Finance: monthly grouped bars actual vs planned, variance with diverging zero baseline, scope/date labels; historical snapshot vs live banking distinct.
- [x] 34. Projects/tasks: sorted horizontal priority bars, status partition and explicit denominator/other; avoid false backlog completion claims.
- [ ] 35. Fleet/hosting: availability status timeline, latency trends and endpoint state table; distinguish protected response from outage and suspended from down. **Partial:** Encrypted per-HTTP endpoint, Action1 and Vercel entity histories deployed; local ForgeGrid/AutoPatch aggregate series included. Retained observations are bounded, not continuous uptime; full fleet coverage and old histories remain unverified.
- [ ] 36. GitHub/security: actionable severity bars, filtered issue table, dated history when retained; no inferred alert trajectory. **Partial:** Removed fixed 40-repository restriction; canonical inventory and real next-link pagination deployed. Inaccessible repositories, incomplete responses and display cap explicitly reported. Complete token-authorised live coverage and earlier historical records remain unverified.
- [ ] 37. Add calendar load bars, inbox counts, API usage and provider counters with dates; distributions/heatmaps only when source samples warrant them. **Partial:** Connected-source coverage and fresh/stale/unknown distinctions deployed. Production encrypted snapshot contract passed; daily calendar aggregates exist. Latest hourly aggregate refresh did not reach a verified write, leaving most source observations stale; verify successful full refresh and live coverage.

### P2 — quality, customisation and sustained monitoring (38–48)

**Implementation status: 5 complete, 6 partial.** [Latest quality evidence](QUALITY_EVIDENCE_2026-12-03.md). [Passing interaction tests](https://github.com/joshualparris/josh-monitor/actions/runs/47042264169); [versioned design specification](DESIGN_SPEC_V1.md). No owner-device or screen-reader certification implied.

- [x] 38. Persist bounded private historical series under encryption with timestamps, retention and source IDs; separate public history allowlist, no new personal-data exposure.
- [x] 39. Compare prior equivalent intervals, show delta and sample coverage only if supported; configurable meaningful targets with source/meaning.
- [x] 40. Annotations for source outages/updates and chart gaps; correlations labelled descriptive, not causal.
- [x] 41. Searchable/sortable deployment evidence table with filters, pagination, direct links, check date and status explanation.
- [ ] 42. Responsive testing across all card classes with realistic synthetic long texts, 320/390/768/1280/1920 widths, 200%/400% zoom, portrait/landscape. **Partial:** Chromium and Firefox synthetic reflow passed at seven sizes and 200/400% CSS zoom. WebKit 400% reflow passed after measured-width fallback; final WebKit gate passed; native browser zoom and physical testing remain.
- [ ] 43. WCAG 2.2 AA review: 4.5:1 normal text, 3:1 large text/essential visual contrast where applicable, no colour-only status, 24 CSS px minimum target or spacing exception, keyboard, screen reader, reduced motion. **Partial:** Criteria review documented in WCAG_REVIEW_2026-12-04.md; focus handoff improved, automated axe scans and synthetic keyboard checks passed. Complete manual review and real AT remain.
- [ ] 44. Automated axe checks plus manual keyboard, NVDA/VoiceOver and touch testing; automated success alone is not conformance. **Partial:** four axe states passed, keyboard interaction and emulated Android touch passed; actual NVDA/VoiceOver and human touch checks outstanding.
- [x] 45. Screenshot visual regression in light/dark, locked/unlocked, empty/stale/error; synthetic fixture only. **Evidence:** eight synthetic states captured, baseline committed, repeat regression matched all eight hashes. Human visual review remains part of 47–48. The intentional container-width layout change updates two synthetic hashes; recheck new baseline in CI.
- [ ] 46. Measure load/interaction responsiveness on older laptop and Android; lazy render offscreen charts, dispose listeners, limit datasets; locally bundle pinned dependencies, verify license notices and CSP. **Partial:** Large chart drawing deferred with IntersectionObserver and explicit keyboard-accessible load control; detached elements unobserved; unit and Chromium quality checks passed. Actual physical laptop/Android profiling and full performance acceptance remain.
- [ ] 47. Task-based usability benchmark: locate critical issue within proposed 5 seconds, latest room reading within 10 seconds, compare a week of sleep within 30 seconds; repeat with owner, record completion/errors, adjust targets. **Partial:** Automated task timing harness and owner review protocol added. Actual human timing and feedback remain outstanding.
- [ ] 48. Versioned design spec and regression gate; score again against the same rubric after real user review. No claim of 90/100 before evidence. **Partial:** Versioned design spec and automated gate added. Owner review and evidence-based re-score remain outstanding.

## Software comparison (fit judgments, not measured benchmarks)

Apache ECharts — strongest candidate for Monitor interactive explorer: dataset, zoom, brush, tooltip, multiple chart types, vanilla JS, Apache-2.0. [Features](https://echarts.apache.org/en/feature.html) [license](https://echarts.apache.org/en/download.html). Recharts — keep JoshHub's existing React engine, MIT; [docs](https://recharts.github.io/) [license](https://github.com/recharts/recharts/blob/main/LICENSE). Chart.js — MIT, good simple Canvas charts but requires explicit accessible alternatives ([accessibility](https://www.chartjs.org/docs/latest/general/accessibility.html)). Vega-Lite — BSD-3-Clause declarative analytical charts and linked selections ([project](https://github.com/vega/vega-lite)); heavier conceptual integration. uPlot — MIT, lightweight high-volume time-series specialist ([project](https://github.com/leeoniya/uPlot)); less broad chart catalogue. Grafana, Netdata and Home Assistant are design references, not proposals to deploy competing dashboards.

## 4 December engineering follow-up

[Implementation evidence](ENGINEERING_FOLLOWUP_2026-12-04.md) · [WCAG review](WCAG_REVIEW_2026-12-04.md). [Latest successful Monitor deployment](https://github.com/joshualparris/josh-monitor/actions/runs/47225595496), [Chromium quality gate](https://github.com/joshualparris/josh-monitor/actions/runs/47225595454), [cross-browser gate](https://github.com/joshualparris/josh-monitor/actions/runs/47225595508), [JoshHub CI](https://github.com/Parris-Tech-Services/JoshHub/actions/runs/47225278063), [DadLAN Fitbit tests](https://github.com/Parris-Tech-Services/DadlanControlCentre/actions/runs/47225342411). The eight engineering items have advanced, but complete coverage, real device and privacy transition evidence is still required. No checkboxes are promoted based on unverified live integration.

## Acceptance and next step

First implement P0 with tests, then navigation/design tokens, then an ECharts prototype and typed series contract, then card-by-card domain redesign. Do not change unrelated data collectors or duplicate JoshHub registry. Document decisions and measure baseline before claiming improvement. The original baseline above remains a historical research checkpoint. P0 and navigation/design P1 record 22 of 24 complete. Analytical P1 records 10 of 13 complete. P2 records 5 of 11 complete; overall 37 of 48 complete and 11 partial. Partial requirements remain open until their stated gaps are resolved.


## Owner correction — 2026-12-03

The Inkbird measures the office, not the bedroom. All card titles, overview mockups and future climate analysis must say office temperature / office humidity. Do not treat office climate as the sleeping environment or correlate it as bedroom exposure. The sensor feed itself is unchanged.

## Follow-up presentation audit (4 December)

[Updated standards-based UX audit](VISUAL_UX_REAUDIT_2026-12-04.md): provisional 78/100 on the original rubric, not owner acceptance. Consolidation of repeated historical guidance accompanies the audit; further refinements remain within this checklist. No checkboxes are changed by this heuristic score.
