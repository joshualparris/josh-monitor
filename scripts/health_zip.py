"""Build the Body and Sleep-history cards from the Health Connect export (SQLite) -> JSON on stdout.
Usage: python3 health_zip.py path/to/health_connect_export.db"""
import sqlite3, sys, json, datetime as dt, collections, statistics as st

TZ = dt.timezone(dt.timedelta(hours=11))   # Sydney daylight time; close enough for day bucketing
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
        {"label": "Monthly average, last 12 months", "value": " · ".join(f"{k[2:]} {avg(k):.1f}" for k in recent)},
        {"label": "Nights under 6 h (last 3 months)", "value": " · ".join(f"{k[2:]} {under6(k)}%" for k in recent[-3:])},
        {"label": "December averages", "value": "; ".join(f"{k[:4]}: {v:.1f} h" for k, v in dec) or "n/a"},
        {"label": "Nights on record", "value": len(days)},
        {"label": "Latest night in export", "value": f"{max(days).isoformat()} ({days[max(days)]:.1f} h)"}], "ms": 0})

for c in cards: c["metrics"].append({"label": "Updated", "value": today.isoformat() + " (daily, from the Drive zip)"})
print(json.dumps({"cards": cards}))
