# Environmental archive sources

CAMS global via Open-Meteo: hourly AQI/PM2.5/PM10 for about 60 days, complete Sydney-day means and incremental older chunks (one per local publication day, up to four years and no earlier than August 2022). Model estimates, ~45 km grid, not station measurements. https://open-meteo.com/en/docs/air-quality-api

BOM Water Data Online daily mean storage volume, publicdata.au mirror (station 421078 Burrendong and 421148 Windamere), request five years, reject wrong stations, nonnumeric and unsuitable quality codes, retain actual ML rather than converting to a potentially incompatible percentage. Attribution: Bureau of Meteorology © Commonwealth of Australia, Water Data Online, CC BY 3.0 AU, https://www.bom.gov.au/waterdata/; serialised by National Digital https://publicdata.au/d/au-water-storage-levels/. Mirror availability and recent coverage require runtime verification. Monthly accessible percentage via existing WaterNSW read-only token, one extra request per snapshot, exact month rather than fabricated day; https://api.nsw.gov.au/Documentation/GenerateHar/26.

RFS archive contains 88 Sydney dates from 23 December 2019 to 19 March 2020. The latest recorded feed snapshot that day supplies statewide and Narromine LGA listed-incident counts. Counts describe the feed at capture time. Monitor continues sampling the current source. The gap between sources remains unfilled. NSW RFS feed data © State of NSW (NSW Rural Fire Service), CC BY 4.0. https://github.com/beyondtracks/nsw-rfs-majorincidents-archive.

Adzuna current 50km count is not an archived daily count; historical salary endpoint differs; JSA regional monthly Internet Vacancy Index is available at https://www.jobsandskills.gov.au/data/internet-vacancy-index. A separate monthly IVI series is shown on the dashboard. Source notes link these archives; missing periods stay missing. No additional credentials, paid subscriptions, private data or third-party browser requests. All provider retrieval in existing server-side pipeline; on unavailable source keep previous data.

## Long-run dam storage

The BOM archive contains monthly mean storage in ML for Burrendong (from March 1965) and Windamere (from July 1985), based on 22,496 and 14,762 accepted daily readings respectively. Months include the count of accepted daily readings. The existing daily chart and WaterNSW accessible storage percentages retain their original units. Scheduled snapshots extend the monthly means using the daily feed and preserve previously published months. Reproduce the baseline with `node scripts/import-bom-storage.mjs <directory>`. The directory contains station-number-prefixed API JSON responses. Use station filters for 421078 and 421148, two date filters (`gte` and `lt`) in five-year windows and a 2,000-row limit. Retain BOM and publicdata.au attribution above.

NSW NPWS fire perimeters can be useful as a separate burned-area layer. The Dubbo indicative air station measures PM2.5 and PM10, with rural data available via Air Quality NSW and DustWatch. BOM Climate Data Online offers a separate weather station archive. These source observations need their own validated import and labels.

- https://www.data.nsw.gov.au/data/dataset/fire-history-wildfires-and-prescribed-burns-1e8b6
- https://www.airquality.nsw.gov.au/air-quality-data-services/data-explorer
- https://www.bom.gov.au/climate/data/

## Dubbo observations

- NSW Government Climate and Atmospheric Science Branch, Air Quality NSW, DustWatch station 9830, hourly PM2.5 and PM10 observations in AEST. Each daily mean requires at least 18 distinct valid hourly readings. The monthly chart averages available daily means and reports the number of days. NSW Crown Copyright, CC BY 4.0. Recent observations may be provisional. https://www.airquality.nsw.gov.au/data-licence-statement
- NOAA NCEI GHCN-Daily, Dubbo Airport station ASN00065070. Daily minima, maxima and precipitation use accepted provider rows and convert source tenths to °C or mm. Monthly values average available days. The rainfall average is mm per observed day. https://www.ncei.noaa.gov/products/land-based-station/global-historical-climatology-network-daily
- Each source refreshes through the scheduled Pages snapshot. Valid previous observations survive provider errors. The daily chart retains at most 1,830 points per series and the monthly chart preserves longer coverage. There is no model filling in the measured series.

## Dubbo & Western NSW Internet Vacancy Index

Jobs and Skills Australia publishes a three-month moving average of online advertisements for this IVI region and a companion index rebased to May 2010 = 100. The imported all-occupations total covers 198 months from May 2010 to October 2026. The live Adzuna search uses a different geography and remains a separate metric. © Commonwealth of Australia, CC BY 4.0. https://www.jobsandskills.gov.au/data/internet-vacancy-index

The Pages snapshot checks the official release page once per Sydney day and imports a complete, non-regressing workbook when available. On HTTP errors or an unrecognised workbook, the previous verified series is retained. To reproduce the seed from the original workbook, run `python3 scripts/import-ivi.py path/to/workbook.xlsx > scripts/ivi-seed.json`.
