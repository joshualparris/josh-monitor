# Dashboard readability

2026-12-03 — shared card renderer, progressive disclosure, self-sizing grids, local-time climate freshness, chart data tables and labelled status. Personal data remains encrypted; no additional feed or tracking. Missing or malformed series remain raw detail instead of fabricated lines. Time gaps break line segments. Bars for task priority / registry counts are validated against source totals. Dashboard evidence categories collapse by default. No source record is deleted.

Design references: [Nielsen Norman Group](https://www.nngroup.com/articles/dashboards-preattentive/), [Microsoft dashboard design](https://learn.microsoft.com/en-us/power-bi/create-reports/service-dashboards-design-tips), [UK Government Analysis Function](https://analysisfunction.civilservice.gov.uk/policy-store/data-visualisation-testing-dashboards-for-design-and-accessibility/), [ONS visualisation principles](https://service-manual.ons.gov.uk/data-visualisation/guidance/principles).

Tests: node --test scripts/cards.test.mjs; synthetic encrypted Chromium fixture at desktop/tablet/mobile widths. Actual private session not accessed.
