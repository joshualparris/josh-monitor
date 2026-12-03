# Engineering follow-up — 4 December 2026

GitHub coverage now uses the canonical estate registry, intersects the authenticated token's paginated repository inventory, and follows the provider's actual next links for Dependabot. Limits and partial failures remain explicit. Archived repositories are excluded; 1,000 displayed alert rows remains a bounded UI limit with omitted count. No permission expansion or client account access.

The connector coverage card reports aggregate source freshness separately from historical availability. No private provider payloads are exposed in public output.

Private Fitbit reader uses the same authenticated private branch for both pipeline and charts; public legacy source is read only while the migration file is missing. Collector migration is separate and requires actual Mac authenticated CLI access. Intentional public Inkbird station unchanged. Large chart SVG/table construction is deferred until nearby or explicitly requested, small series remain eager; removed nodes are unobserved to avoid retaining decrypted models. Local ForgeGrid/AutoPatch numeric histories now render in the same analytics path. Firefox and WebKit synthetic gate added; this is not physical Safari or native screen-reader certification.

Action1 and Vercel now retain bounded entity-level status observations privately; absent devices are not inferred offline and paused deployments are not failed. The existing Action1 organisation scope and Vercel returned-project scope are unchanged; no additional work/client accounts queried. Added generated-snapshot contract verification inside CI without logging plaintext. Cross-browser WebKit showed a 400% CSS zoom issue; width-based fallback added and re-test required.

## Verification
- Monitor production snapshot, deploy and hosted check: https://github.com/joshualparris/josh-monitor/actions/runs/47225595496 (passed).
- Chromium quality gate: https://github.com/joshualparris/josh-monitor/actions/runs/47225595454 (passed).
- Firefox/WebKit: https://github.com/joshualparris/josh-monitor/actions/runs/47225595508 (check (webkit): success; check (firefox): success).
- JoshHub CI: https://github.com/Parris-Tech-Services/JoshHub/actions/runs/47225278063 (passed).
- DadLAN Fitbit self-tests: https://github.com/Parris-Tech-Services/DadlanControlCentre/actions/runs/47225342411 (passed both OS). Mac runner recovery still queued; no local mode change verified.
- Private connector schema and daily schedule records present, but last hourly job reports no verified write; stale timestamps retained rather than falsified. Current full provider coverage remains open.
