# Quality evidence — 3 December 2026

[Successful synthetic quality gate](https://github.com/joshualparris/josh-monitor/actions/runs/47043366834) · [Screenshots and report](https://github.com/joshualparris/josh-monitor/actions/runs/47043366834/artifacts/15690226254).

Eight synthetic screenshots captured; baseline hashes recorded from successful run. No production health or finance data included. Baseline machine-generated; human visual acceptance outstanding. Four automated axe scans returned zero violations; not WCAG certification. Seven viewport cases passed, including portrait and landscape. CSS zoom 200% passed, 400% failed. Native browser zoom/reflow still needs manual confirmation.

Automated task-path times: critical issue 35.0 ms; office reading 15.2 ms; weekly sleep comparison 64.5 ms. These are scripted timings, not owner usability results. Locked load 157.4 ms; unlock 233.6 ms; emulated Pixel 7 / 4x CPU throttle locked load 386.9 ms. Not physical hardware measurements.

Manual acceptance still required: actual 200/400% browser zoom; screen-reader NVDA and VoiceOver; physical older laptop and Android; owner task trials with elapsed time and errors. Do not represent these as automated successes or claim 90/100.

## Repeat regression
[Passing second quality-gate run](https://github.com/joshualparris/josh-monitor/actions/runs/47043630770) reproduced all eight baseline hashes exactly, all seven viewport checks, all four axe scans, and emulated touch. CSS zoom 200% passed; 400% still failed. Human visual approval and native zoom remain outstanding.
