"""Build the Body and Sleep-history cards from the Health Connect export (SQLite) -> JSON on stdout.
Usage: python3 health_zip.py path/to/health_connect_export.db"""
import sqlite3, sys, json, datetime as dt, collections, statistics as st

from zoneinfo import ZoneInfo
TZ = ZoneInfo("Australia/Sydney")
db = sqlite3.connect(f"file:{sys.argv[1]}?mode=ro", uri=True)
today = dt.datetime.now(TZ).date()

def series(tbl, col, div=1, skip0=False):
    out = {}
    for t, v in db.execute(f"select time,{col} from {tbl} order by time"):
        v = v / div
        if skip0 and v <= 0: continue
        out[dt.datetime.fromtimestamp(t / 1000, TZ).date()] = v
    return sorted(out.items())

cards = []

# ---- Body (weight + body fat) ----
w = series("weight_record_table", "weight", 1000)
f = series("body_fat_record_table", "percentage", 1, True)
if w:
    (wd, wv) = w[-1]
    age = (today - wd).days
    cut = wd - dt.timedelta(days=90)
    prior = [x for x in w if x[0] <= cut]
    d90 = wv - prior[-1][1] if prior else None
    fat = f[-1] if f else None
    cards.append({"id": "body", "name": "Body (Eufy scale via Health Connect)", "group": "Personal",
        "status": "warn" if age > 30 else "ok",
        "summary": f"{wv:.1f} kg on {wd.strftime('%d %b')}" + (f" - no weigh-in for {age} days" if age > 30 else ""),
        "metrics": [
            {"label": "Latest weight", "value": f"{wv:.1f} kg ({wd.isoformat()})"},
            {"label": "Latest body fat", "value": f"{fat[1]:.1f}% ({fat[0].isoformat()})" if fat else "n/a"},
            {"label": "Change vs 90 days before", "value": f"{d90:+.1f} kg" if d90 is not None else "n/a"},
            {"label": "Lowest / highest on record", "value": f"{min(v for _, v in w):.1f} / {max(v for _, v in w):.1f} kg"},
            {"label": "Days since last weigh-in", "value": age},
            {"label": "Weigh-ins on record", "value": len(w)}], "ms": 0})

# ---- Sleep history: longest session per day (several apps record the same night) ----
days = {}
for s, e in db.execute("select start_time,end_time from sleep_session_record_table"):
    hrs = (e - s) / 3.6e6
    if hrs < 1 or hrs > 16: continue
    d = dt.datetime.fromtimestamp(e / 1000, TZ).date()
    days[d] = max(days.get(d, 0), hrs)
months = collections.defaultdict(list)
for d, h in days.items(): months[d.strftime("%Y-%m")].append(h)
keys = sorted(months)
recent = keys[-12:]
def avg(k): return sum(months[k]) / len(months[k])
dec = [(k, avg(k)) for k in keys if k.endswith("-12") and len(months[k]) >= 7]
last7 = sorted(days)[-7:]
under6 = lambda k: round(100 * sum(1 for h in months[k] if h < 6) / len(months[k]))
cards.append({"id": "sleephist", "name": "Sleep history (Health Connect)", "group": "Personal", "status": "ok",
    "summary": f"Last 7 nights avg {sum(days[d] for d in last7)/len(last7):.1f} h; "
               + ("; ".join(f"Dec {k[:4]} {v:.1f} h" for k, v in dec) if dec else "no December yet"),
    "metrics": [
        {"label": "Monthly average, last 12 months", "value": " · ".join(f"{k[2:]} {avg(k):.1f}" for k in recent), "series": {"label":"Monthly sleep average","unit":"h","kind":"monthly","points":[{"at":int(dt.datetime.fromisoformat(k+"-01T00:00:00+00:00").timestamp()*1000),"n":round(avg(k),2)} for k in recent]}},
        {"label": "Nights under 6 h (last 3 months)", "value": " · ".join(f"{k[2:]} {under6(k)}%" for k in recent[-3:]), "series":{"label":"Nights under 6 h","unit":"%","kind":"monthly","points":[{"at":int(dt.datetime.fromisoformat(k+"-01T00:00:00+00:00").timestamp()*1000),"n":under6(k)} for k in recent[-3:]]}},
        {"label": "December averages", "value": "; ".join(f"{k[:4]}: {v:.1f} h" for k, v in dec) or "n/a"},
        {"label": "Nights on record", "value": len(days)},
        {"label": "Latest night in export", "value": f"{max(days).isoformat()} ({days[max(days)]:.1f} h)"}], "ms": 0})

for c in cards: c["metrics"].append({"label": "Updated", "value": today.isoformat() + " (daily, from the Drive zip)"})
# ---- HRV + resting heart rate (daily means; Health Connect samples) ----
def daily_mean(tbl, col):
    acc = collections.defaultdict(list)
    for t, v in db.execute(f"select time,{col} from {tbl} where {col} > 0"):
        acc[dt.datetime.fromtimestamp(t / 1000, TZ).date()].append(v)
    return {d: sum(v) / len(v) for d, v in acc.items()}
hrv = daily_mean("heart_rate_variability_rmssd_record_table", "heart_rate_variability_millis")
rhr = daily_mean("resting_heart_rate_record_table", "beats_per_minute")
if hrv:
    ld = max(hrv); lag = (today - ld).days
    def win(m, a, b):
        xs = [v for d, v in m.items() if a <= (ld - d).days < b]
        return sum(xs) / len(xs) if xs else None
    h7, h30 = win(hrv, 0, 7), win(hrv, 7, 37)
    r7 = win(rhr, 0, 7) if rhr else None
    cards.append({"id": "hrv", "name": "HRV & resting heart rate (Health Connect)", "group": "Personal",
        "status": "warn" if lag > 3 else "ok",
        "summary": f"HRV {hrv[ld]:.0f} ms on {ld.strftime('%d %b')}" + (f" - export data is {lag} days old, not current" if lag > 3 else ""),
        "metrics": [
            {"label": "Latest day HRV (RMSSD)", "value": f"{hrv[ld]:.0f} ms ({ld.isoformat()})"},
            {"label": "Last 7 days avg HRV", "value": f"{h7:.0f} ms" if h7 else "n/a"},
            {"label": "Previous 30 days avg HRV", "value": f"{h30:.0f} ms" if h30 else "n/a"},
            {"label": "Resting heart rate, last 7 days", "value": f"{r7:.0f} bpm" if r7 else "n/a"},
            {"label": "Days of HRV on record", "value": len(hrv)},
            {"label": "Data ends", "value": f"{ld.isoformat()} ({lag} d before today)"},
            {"label": "Provenance", "value": "Health Connect export zip in Drive, rebuilt daily"}], "ms": 0})

# Preserve actual daily values from each source, not inferred or repeated snapshot values.
def history(label, unit, rows):
    return {"label": label, "unit": unit, "kind": "daily", "points": [
        {"at": int(dt.datetime.combine(d, dt.time(), dt.timezone.utc).timestamp()*1000), "n": round(v, 3)}
        for d, v in sorted(rows)[-2000:] if v is not None]}
for card in cards:
    if card["id"] == "body":
        card["historySeries"] = [history("Weight (Health Connect)", "kg", w), history("Body fat (Health Connect)", "%", f)]
    elif card["id"] == "sleephist":
        card["historySeries"] = [history("Sleep duration (Health Connect)", "h", days.items())]
    elif card["id"] == "hrv":
        card["historySeries"] = [history("HRV (Health Connect)", "ms", hrv.items()), history("Resting heart rate (Health Connect)", "bpm", rhr.items())]
print(json.dumps({"cards": cards}, separators=(",", ":")))
