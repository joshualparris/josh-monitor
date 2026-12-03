# P1 analytical upgrade
Standalone Monitor remains local SVG/HTML pending a measured ECharts prototype. React JoshHub and its Recharts dependency are unchanged. The chart model remains typed timestamp/unit/point data, extended with optional measured lower/upper bounds and sample counts. No new public data, credentials, or private browser storage.
- 26–30: local range controls anchored to newest actual data, UTC date custom filters, coverage gating, point inspection, exact timestamp cursor, accessible tables, reset and expansion. No cross-granularity cursor guesses.
- 31: true hourly min/max and sample counts from Inkbird aggregates. Missing intervals remain gaps. Historical bins accumulated only as recorded.
- 32: existing Fitbit daily sleep/steps (bars), RHR and HRV, separate source data. Weight monthly history is taken from the Josh.AI historical export; Withings sleep mat uses recorded daily segments. Other source history requires producer-provided numeric points. No diagnosis.
- 33: monthly actual and planned series and signed zero-centred variance from the private historical budget CSV; not live banking.
- 34: validated task priority and state counts; no completed-work inference.
- 35–37: retained snapshot counters when numeric and dated. No invented uptime, alert trajectories, daily calendar or latency readings. Existing evidence remains accessible; unsupported series need further producer work.
- 25: isolated ECharts 6.0.0 modular SVG benchmark added. Compressed bytes and median render time must be checked before switching. No second production chart engine.

Follow-up: derive UTC daily climate ranges only from measured hourly bins and sample counts; sleep distributions require at least seven actual daily readings per source. Estate latency is median of distinct responding endpoints (including protected); status timeline displays discrete retained captures, not continuous uptime. Calendar scheduled-hours and API usage histories require numeric source values and retained captures. The isolated benchmark uses Ubuntu 24.04 for the pinned Playwright browser support.
