# Follow-up dashboard UX audit — 4 December 2026

**Scope:** source inspection at fd50ca23dd60c034b0827fd4301a1ac67f842b8f, prior passing synthetic Chromium/Firefox/WebKit quality evidence and hosted verification. No live unlocked owner session, physical devices, or independently reviewed screenshot images in this audit. Scores are provisional expert heuristics, not human acceptance or formal WCAG conformance. Keep the original 48-item checklist canonical.

## Standards and findings

- [Grafana dashboard best practices](https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/best-practices/): overview-to-detail navigation and focused panels. Partial: every card currently exposes numerous analytical controls; group related charts and show a few decision-critical metrics first.
- [Cooperative dashboard heuristics (MIT / IEEE VIS)](https://vis.mit.edu/pubs/cooperative-dashboards/): relevant context, clear analytical flow, meaningful summaries and interactions. Partial: generic historical disclaimer repeated on each historical card, multiple labels for the same chart scope, and per-card navigation duplicated by global time navigator. Fix shared explanation once; keep exact capture and measurement timestamps and source-specific warnings.
- [ONS chart text](https://service-manual.ons.gov.uk/data-visualisation/guidance/chart-text) and [accessible charts checklist](https://analysisfunction.civilservice.gov.uk/policy-store/charts-a-checklist/): short labels, appropriate encoding, meaningful alternatives. Partial: compact SVG text can become too small, charts with different series can use incompatible local axes, repeated coverage text, tables always include min/max and samples even when unavailable. Use appropriate shared scales only for like units, readable tick text and conditional table columns.
- [UK Government dashboard design/accessibility testing](https://analysisfunction.civilservice.gov.uk/policy-store/data-visualisation-testing-dashboards-for-design-and-accessibility/): reduce clutter, test with users and on devices. Partial: responsive automation passes but owner testing absent. Avoid dense all-cards default; measure task outcomes.
- [WCAG 2.2](https://www.w3.org/TR/WCAG22/): synthetic axe and reflow evidence supports some criteria; full manual review remains open. Verify native zoom, physical touch, screen readers, focus visibility, text spacing and essential graphic contrast. Do not claim AA conformance.

## Same 12-dimension rubric (provisional, before this change)

| Dimension | Original | Follow-up | Evidence / remaining weakness |
|---|---:|---:|---|
| Typography | 7 | 8 | Clear KPI hierarchy and tabular numbers; small SVG labels and dense explanatory text |
| Spacing/layout | 7 | 7 | Responsive grid but long multi-chart cards and repeated controls |
| Mobile | 7 | 8 | Synthetic reflow and touch pass; actual hardware pending |
| Visual hierarchy | 6 | 8 | Attention overview; high volume of controls competes with primary values |
| Visual consistency | 6 | 7 | Shared standalone card grammar; special cards and canonical JoshHub still differ |
| Chart selection | 6 | 8 | Typed lines, bars, distributions and comparisons; too many charts can be shown at once |
| Accessibility | 6 | 7 | Semantic alternatives, axe, keyboard, reflow; actual AT/manual review missing |
| QA | 6 | 9 | Synthetic screenshot baseline, unit and cross-browser CI; manual acceptance outstanding |
| Chart honesty/axes | 5 | 8 | Real gaps and explicit scales; need review comparable-scale choices and labels |
| Freshness/context | 5 | 7 | Explicit timestamp distinctions; source freshness still incomplete and explanations repetitive |
| Navigation | 3 | 8 | Section navigation, search, filters and pins; duplicated history controls |
| Interactive exploration | 3 | 8 | Time range, exact inspection, targets, comparisons; density and discoverability need user testing |

Original 67/120 = 56/100. Follow-up 93/120 = 77.5/100 (rounded 78). This is a provisional audit, not the final score required by item 48.

## Prioritised refinements (within existing checklist, not a new roadmap)

1. Consolidate universal history explanation in the global navigator; preserve per-card source timestamp and source-specific caveats. This change accompanies this audit, test it before calling deployed.
2. Make overview truly glanceable: a small actionable attention summary and top KPIs; put detailed charts behind clear expansion, avoid duplicate values and generic status prose.
3. In chart detail, consolidate date selection, coverage, point inspection, target and gap explanations; use a common interval selector for related small multiples. Retain keyboard access, exact values and ability to inspect each source independently.
4. Improve chart typography, zero baselines for bars, comparable axes for related series, clear units, conditional min/max/sample columns, and temporal labels. Avoid applying same scale across unlike units.
5. Review consistent spacing, concise labels and presentation in canonical JoshHub and Monitor; verify actual deployed owner views, with no additional data collector.
6. Complete real physical-device, AT and owner task acceptance using OWNER_ACCEPTANCE.md; revise score using observed evidence. Privacy and source coverage remain independent gates.

Do not use a blanket rule to remove warnings: keep stale, unavailable, partial coverage, estimates, privacy scope, and source-specific measurement definitions visible as needed.
