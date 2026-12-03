# Quality evidence — 3 December 2026

[Successful synthetic quality gate](https://github.com/joshualparris/josh-monitor/actions/runs/47043366834) · [Screenshots and report](https://github.com/joshualparris/josh-monitor/actions/runs/47043366834/artifacts/15690226254).

Eight synthetic screenshots captured; baseline hashes recorded from successful run. No production health or finance data included. Baseline machine-generated; human visual acceptance outstanding. Four automated axe scans returned zero violations; not WCAG certification. Seven viewport cases passed, including portrait and landscape. CSS zoom 200% passed, 400% failed. Native browser zoom/reflow still needs manual confirmation.

Automated task-path times: critical issue 35.0 ms; office reading 15.2 ms; weekly sleep comparison 64.5 ms. These are scripted timings, not owner usability results. Locked load 157.4 ms; unlock 233.6 ms; emulated Pixel 7 / 4x CPU throttle locked load 386.9 ms. Not physical hardware measurements.

Manual acceptance still required: actual 200/400% browser zoom; screen-reader NVDA and VoiceOver; physical older laptop and Android; owner task trials with elapsed time and errors. Do not represent these as automated successes or claim 90/100.

## Repeat regression
[Passing second quality-gate run](https://github.com/joshualparris/josh-monitor/actions/runs/47043630770) reproduced all eight baseline hashes exactly, all seven viewport checks, all four axe scans, and emulated touch. CSS zoom 200% passed; 400% still failed. Human visual approval and native zoom remain outstanding.

## Container-width fix and integration follow-up
[Production deployment and hosted verification passed](https://github.com/joshualparris/josh-monitor/actions/runs/47045511754). [Quality run](https://github.com/joshualparris/josh-monitor/actions/runs/47045511752) verified seven viewports, 200% and 400% CSS zoom, four zero-violation axe scans, and emulated Android touch. It failed two visual baseline expectations after intentional layout changes (dark-empty and android-touch); updated machine-generated hashes only for those two states. Human review is still required. Actual native zoom and real-device/AT tests remain open. Private endpoint histories and returned alert links were added; no backfill invented. Daily calendar aggregates stay on the existing private branch, with no event content or identities; future schedule is not archived as measured historical activity.
