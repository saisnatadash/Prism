"""
Pattern detection over stored reports. Plain statistics, no language model.

For each place we count the *relevant* reports (everything except routine noise)
inside a rolling window and ask: if this place normally produced only a small
background number of such reports, how unlikely is this count? That is a
Poisson tail probability. The smaller it is, the more surprising the cluster.

The background rate is an ASSUMED baseline (BASELINE_RELEVANT_PER_DAY, default
0.5 relevant reports per place per day) until it can be measured from real
history. The response says so.
"""
import math
import os
from collections import defaultdict
from datetime import datetime, timedelta

PLACES = ["Sector 4", "Sector 2", "Ward 12", "Ward 7", "Ward 9", "Kharavela Nagar"]
WINDOW_HOURS = float(os.getenv("PATTERN_WINDOW_HOURS", "6"))
BASELINE_PER_DAY = float(os.getenv("BASELINE_RELEVANT_PER_DAY", "0.5"))


def poisson_tail(k: int, lam: float) -> float:
    """P(X >= k) for X ~ Poisson(lam)."""
    if k <= 0:
        return 1.0
    cdf = sum(math.exp(-lam) * lam**i / math.factorial(i) for i in range(k))
    return max(0.0, 1.0 - cdf)


def next_check(types: set[str]) -> str:
    if "sensor_breach" in types and not (types & {"dead_fish", "livestock_illness"}):
        return ("A sensor is reading out of range. Check the sensor's calibration and take a manual reading "
                "at the same spot before treating it as a real change.")
    if types & {"dead_fish", "livestock_illness"}:
        return ("Collect an independent water sample at the river bank and send it to an accredited lab. "
                "People are reporting physical harm, so do not wait on sensor data alone.")
    if types & {"smell", "foam_discoloration"}:
        return ("Check the nearest monitoring station's latest reading and calibration log, "
                "and inspect upstream discharge points before escalating.")
    return "No action needed. Keep monitoring."


MIN_HISTORY_DAYS = float(os.getenv("MIN_HISTORY_DAYS", "3"))
MAX_HISTORY_DAYS = 14.0
MIN_RATE = 0.1  # never assume an area is perfectly quiet


def measure_baseline(reports: list, start: datetime, now: datetime) -> dict:
    """Normal rate of related reports per place per day, measured from real citizen reports that are
    older than the current window. Sample reports are excluded. Needs at least MIN_HISTORY_DAYS of history;
    otherwise the assumed rate is used and the result says so."""
    hist = [r for r in reports
            if r.reported_at and r.reported_at < start and getattr(r, "source", "citizen") != "sample"
            and r.reported_at >= now - timedelta(days=MAX_HISTORY_DAYS)]
    if not hist:
        return {"kind": "assumed", "pooled": BASELINE_PER_DAY, "per_place": {}, "days": 0.0}
    days = min(MAX_HISTORY_DAYS, (start - min(r.reported_at for r in hist)).total_seconds() / 86400)
    if days < MIN_HISTORY_DAYS:
        return {"kind": "assumed", "pooled": BASELINE_PER_DAY, "per_place": {}, "days": round(days, 1)}
    relevant = [r for r in hist if r.signal_type != "noise"]
    places = set(PLACES) | {r.place for r in hist}
    pooled = max(MIN_RATE, len(relevant) / days / max(1, len(places)))
    per_place = {}
    for pl in places:
        n = sum(1 for r in relevant if r.place == pl)
        # blend: a place with little history leans on the pooled rate
        per_place[pl] = max(MIN_RATE, (n + pooled * 2) / (days + 2))
    return {"kind": "measured", "pooled": round(pooled, 3), "per_place": per_place, "days": round(days, 1)}


def detect(reports: list, now: datetime | None = None, sensor_breaches: dict | None = None) -> dict:
    now = now or datetime.utcnow()
    start = now - timedelta(hours=WINDOW_HOURS)
    base = measure_baseline(reports, start, now)

    by_place = defaultdict(list)
    for r in reports:
        if r.reported_at and start <= r.reported_at <= now:
            by_place[r.place].append(r)

    places = []
    for name in sorted(set(PLACES) | set(by_place), key=lambda n: (n not in PLACES, PLACES.index(n) if n in PLACES else 0, n)):
        rs = by_place.get(name, [])
        relevant = [r for r in rs if r.signal_type != "noise"]
        types = {r.signal_type for r in relevant}
        breaches = (sensor_breaches or {}).get(name, 0)  # distinct sensor channels out of range
        if breaches:
            types.add("sensor_breach")
        k = len(relevant) + breaches
        rate = base["per_place"].get(name, base["pooled"])
        lam = rate * WINDOW_HOURS / 24.0
        p = poisson_tail(k, lam)
        surprise = round(-math.log10(p), 2) if 0 < p < 1 else (0.0 if p >= 1 else 99.0)
        if k == 0:
            state = "none" if not rs else "normal"
        elif p < 0.001 and len(types) >= 2:
            state = "high"
        elif p < 0.05:
            state = "emerging"
        else:
            state = "normal"
        places.append({
            "place": name,
            "sensor_breaches": breaches,
            "normal_rate_per_day": round(rate, 2),
            "total_reports": len(rs),
            "relevant_reports": k,
            "signal_types": sorted(types),
            "chance_probability": round(p, 6),
            "surprise_score": surprise,
            "state": state,
            "next_check": next_check(types) if state in ("emerging", "high") else None,
        })

    lead = max(places, key=lambda x: x["surprise_score"]) if places else None
    return {
        "window_hours": WINDOW_HOURS,
        "baseline_relevant_per_place_per_day": round(base["pooled"], 2),
        "baseline_kind": base["kind"],
        "baseline_note": (f"Normal rate measured from {base['days']} days of real citizen reports (samples excluded)."
                          if base["kind"] == "measured" else
                          f"Assumed normal rate. Not enough real history yet (have {base['days']} days, need {MIN_HISTORY_DAYS:g}). "
                          "It switches to a measured rate automatically."),
        "method": "Poisson tail probability of the observed count of relevant reports per place in the window.",
        "lead_place": lead["place"] if lead and lead["state"] in ("emerging", "high") else None,
        "places": places,
    }
