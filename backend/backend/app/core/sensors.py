"""
Live sensor feed: alert limits and the labelled simulator.

LIMITS are typical surface-water alert limits and can be edited here. A reading outside its limit
is marked 'breach'. The pattern engine treats a breach as one more independent kind of sign next
to citizen reports.
"""
import random
from datetime import datetime, timedelta

LIMITS = {
    "pH": {"min": 6.5, "max": 8.5, "unit": "pH"},
    "dissolved_oxygen": {"min": 4.0, "max": None, "unit": "mg/L"},
    "turbidity": {"min": None, "max": 25.0, "unit": "NTU"},
    "conductivity": {"min": None, "max": 2000.0, "unit": "µS/cm"},
    "temperature": {"min": None, "max": 40.0, "unit": "°C"},
}


def status_for(parameter: str, value: float) -> str:
    lim = LIMITS.get(parameter)
    if not lim:
        return "ok"
    if lim["min"] is not None and value < lim["min"]:
        return "breach"
    if lim["max"] is not None and value > lim["max"]:
        return "breach"
    return "ok"


def simulate(mode: str, now: datetime | None = None) -> list[dict]:
    """Labelled simulated readings for sensor SIM-S4-01 at Sector 4, one every 2 minutes over 30 minutes.
    mode 'normal' stays in range; 'spill' drifts out of range in the last 10 minutes."""
    now = now or datetime.utcnow()
    rows = []
    for i in range(15):
        t = now - timedelta(minutes=(14 - i) * 2)
        drift = max(0, i - 9) / 5 if mode == "spill" else 0
        vals = {
            "pH": 7.4 - 1.7 * drift + random.uniform(-0.05, 0.05),
            "dissolved_oxygen": 6.4 - 3.4 * drift + random.uniform(-0.1, 0.1),
            "turbidity": 9 + 38 * drift + random.uniform(-1, 1),
            "conductivity": 820 + 1500 * drift + random.uniform(-20, 20),
        }
        for p, v in vals.items():
            rows.append({"sensor_id": "SIM-S4-01", "place": "Sector 4", "parameter": p, "value": round(v, 2),
                         "unit": LIMITS[p]["unit"], "recorded_at": t, "source": "simulated"})
    return rows
