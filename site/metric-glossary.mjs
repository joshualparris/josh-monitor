// Source-aware, static definitions shared by Josh Monitor and JoshHub.
// Never derive the meaning of a score from the numeric value alone.
const estate = {
  "dominance score": "Source-reported concentration score out of 100. The accompanying largest-source share suggests it reflects how much one source dominates the collected data. The exact formula is not documented. Higher is not necessarily better; this is not a completion percentage.",
  "diversity score": "Source-reported data diversity score out of 100. It describes the variety of collected data; the precise weighting and formula are not documented. It is not a percentage of work completed.",
  "data completeness": "Source-reported completeness score out of 100. It describes coverage of the collected data, not a guarantee that every record or source was imported. The exact weighting is not documented.",
  "largest source": "The source contributing the largest share of the recorded data volume. A large share can reflect differences in export size, rather than how much time you spent using a service.",
  "activity rows": "Number of activity records in the processed data export. Multiple records can represent one session or event.",
  "documents": "Number of document records in the processed data export, not necessarily unique documents across all systems.",
  "sources partial/missing": "Sources whose latest reported coverage or health is not complete. This is why the data-estate card can show a warning."
};
const common = [
  [/^hrv comparisons$|^(?:latest day|last 7 days avg|previous 30 days avg) hrv|^hrv\b|heart rate variability|rmssd/i, "Heart rate variability is the variation in time between heartbeats, measured in milliseconds. RMSSD is one measure of that variation. Compare like-for-like recordings; this is not a diagnosis."],
  [/resting heart rate|^rhr\b|resting_hr_bpm/i, "Heartbeats per minute while resting, as estimated by the source. Trends are more useful than a single value; devices and recording periods can differ."],
  [/^temperature$|(?:office|room|indoor|outdoor|air) temperature|temperature ·|^temp(?:erature)?_c$/i, "Temperature in degrees Celsius (°C), measured or reported by the named source. Check its timestamp and whether the source is a sensor or weather model."],
  [/humidity|% rh/i, "Relative humidity: the amount of water vapour in the air compared with the maximum it can hold at that temperature. 100% means saturation, not that the air is entirely water."],
  [/^dew point/i, "Temperature at which air would become saturated if cooled without changing its water vapour content. It is different from relative humidity."],
  [/sleep duration|nightly sleep|average sleep|sleep mat.*duration|monthly sleep|^last night \(/i, "Duration of sleep recorded or estimated by the named device or export. Missing recordings and time spent outside the device's coverage may affect totals."],
  [/^deep sleep share$/i, "Estimated proportion of recorded sleep classified as deep sleep by the device. Sleep stages are estimates, not clinical measurements."],
  [/nights under 6 h|nights under six hours/i, "Recorded nights with less than six hours of sleep. The percentage uses the recorded nights in the stated period, not all calendar nights."],
  [/nights 7-9 h/i, "Recorded nights with seven to nine hours of sleep, as grouped by the source. This is a duration category, not an individual clinical assessment."],
  [/^steps$|average steps|daily steps|fitbit.*steps/i, "Steps recorded by the named tracker or source over the stated period. Unworn devices and differences in tracking can affect totals."],
  [/^weight\b|monthly weight|recorded weight range/i, "Recorded body weight in kilograms. Historical ranges and averages refer to available measurements, not continuous readings."],
  [/dependabot alerts|dependabot severity/i, "Open dependency vulnerability alerts returned by GitHub for the monitored repositories. Unauthorised or incomplete responses are not evidence of zero alerts."],
  [/website reachability|^reachable$|^protected$|^failed$|^unverified$/i, "HTTP probe status for the reported endpoints: reachable returned an eligible response; protected requires access; failed is an unsuccessful check; unverified lacks conclusive evidence. Reachability is not an interaction or quality test."],
  [/http.*(?:response|latency)|^latency/i, "Time taken for a recorded HTTP response, in milliseconds. It measures a probe, not full page loading or continuous uptime."],
  [/^endpoint connectivity$|^connected endpoints$|^disconnected endpoints$|^online$/i, "Endpoint connectivity as reported by the named inventory at capture time. A disconnected endpoint may be offline or otherwise not communicating; it is not proof of hardware failure."],
  [/vercel project readiness|^live \(ready\)$/i, "Deployment readiness reported by Vercel. READY means a deployment is available according to the provider, not that every application feature works."],
  [/scheduled hours|scheduled calendar hours/i, "Hours covered by recorded timed calendar events. Overlapping intervals count once in the daily breakdown; all-day events are excluded. This is planned time, not observed activity."],
  [/inbox unread|unread inbox|unread messages/i, "Messages marked unread in the named mail source and scope at the time of collection. This is not the number of unanswered messages."],
  [/^p[012]$|registered tasks by priority/i, "Counts of tasks assigned the reported priority in the project register. P0 is highest priority, followed by P1 and P2; these counts do not establish completed work."],
  [/budget benchmark|actual vs budget|monthly variance|latest recorded month vs budget/i, "Comparison of recorded spending against the budget benchmark for the stated month. Variance is actual minus budget. This is a historical snapshot, not live bank data."],
  [/^cursor position$|bot work queue/i, "Position in the current queue, not a verified count of successfully completed jobs."],
  [/^feed age$|^sample age$|^reading age$/i, "Elapsed time since the timestamp reported by the source. Capture or publication time may be newer than the actual measurement."],
  [/^sample count$|^samples$|^recorded points$/i, "Number of actual observations or aggregate bins supplied by the source; these may represent different sampling intervals."],
  [/^aqi$|air quality index/i, "An air-quality index reported by the named source. Interpretation depends on the provider's scale and pollutant averaging period; check the source before comparing different indices."],
  [/^api credits used|^credits used/i, "Credits or usage costs reported by the named API provider for its stated accounting period. Not necessarily the final invoice."],
];
export function metricExplanation(sourceId, label, supplied) {
  const name = String(label ?? "").trim().toLowerCase();
  if (sourceId === "jd2-estate" && Object.hasOwn(estate, name)) return estate[name];
  const match = common.find(([pattern]) => pattern.test(name));
  if (match) return match[1];
  if (typeof supplied === "string" && supplied.trim() && !/^reported percentage or producer-normalised score/i.test(supplied)) return supplied.trim().slice(0, 500);
  return "The source reports this reading, but no verified metric definition is available yet. Check the source details for scope and timestamp.";
}
export function isEstateScore(sourceId, label) {
  return sourceId === "jd2-estate" && /^(dominance score|diversity score|data completeness)$/i.test(String(label).trim());
}
