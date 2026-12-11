"""
Real data loading.

Two ways real numbers get into PRISM:
  1. fetch_open_meteo(): pulls the last 7 days of hourly rainfall, temperature and PM2.5 for Odisha
     locations from the free Open-Meteo API (no key needed). Rainfall and temperature are weather
     analyses; PM2.5 is a MODELLED value (CAMS), not a ground station. The UI says so.
  2. parse_csv(): reads a file the user downloads from CPCB / OSPCB / India-WRIS with the columns
     station, parameter, value, unit, recorded_at.

find_anomalies() flags unusual points with a robust z-score (median and MAD, so one spike
does not hide itself by inflating the average).
"""
import csv
import io
import json
import statistics
import urllib.parse
import urllib.request
from datetime import datetime

LOCATIONS = {
    "Bhubaneswar": (20.2961, 85.8245),
    "Cuttack": (20.4625, 85.8830),
    "Sambalpur (Mahanadi)": (21.4669, 83.9812),
    "Bhawanipatna (Kalahandi)": (19.9070, 83.1670),
}

TEMPLATE = (
    "station,parameter,value,unit,recorded_at\n"
    "Mahanadi at Cuttack,pH,7.4,pH,2026-12-01T06:00:00\n"
    "Mahanadi at Cuttack,dissolved_oxygen,6.1,mg/L,2026-12-01T06:00:00\n"
    "Mahanadi at Cuttack,BOD,2.8,mg/L,2026-12-01T06:00:00\n"
)


def _get_json(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": "prism-app/1.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode())


def _parse_time(s: str) -> datetime:
    s = s.strip().replace("Z", "")
    for fmt in ("%Y-%m-%dT%H:%M:%S", "%Y-%m-%dT%H:%M", "%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M", "%Y-%m-%d", "%d-%m-%Y %H:%M", "%d-%m-%Y", "%d/%m/%Y %H:%M", "%d/%m/%Y"):
        try:
            return datetime.strptime(s, fmt)
        except ValueError:
            continue
    raise ValueError(f"unrecognised date '{s}'")


def fetch_open_meteo() -> list[dict]:
    rows: list[dict] = []
    for name, (lat, lon) in LOCATIONS.items():
        q = urllib.parse.urlencode({"latitude": lat, "longitude": lon, "hourly": "precipitation,temperature_2m",
                                    "past_days": 7, "forecast_days": 1, "timezone": "UTC"})
        w = _get_json(f"https://api.open-meteo.com/v1/forecast?{q}")["hourly"]
        now = datetime.utcnow()
        for t, p, tmp in zip(w["time"], w["precipitation"], w["temperature_2m"]):
            at = _parse_time(t)
            if at > now:
                continue
            if p is not None:
                rows.append({"source": "open-meteo", "station": name, "parameter": "rainfall_mm", "value": float(p), "unit": "mm", "recorded_at": at})
            if tmp is not None:
                rows.append({"source": "open-meteo", "station": name, "parameter": "temperature_c", "value": float(tmp), "unit": "°C", "recorded_at": at})
        q = urllib.parse.urlencode({"latitude": lat, "longitude": lon, "hourly": "pm2_5",
                                    "past_days": 7, "forecast_days": 1, "timezone": "UTC"})
        try:
            a = _get_json(f"https://air-quality-api.open-meteo.com/v1/air-quality?{q}")["hourly"]
            for t, v in zip(a["time"], a["pm2_5"]):
                at = _parse_time(t)
                if v is not None and at <= now:
                    rows.append({"source": "open-meteo", "station": name, "parameter": "pm2_5_modelled", "value": float(v), "unit": "µg/m³", "recorded_at": at})
        except Exception:
            pass  # air quality is optional; weather already loaded
    return rows


def parse_csv(text: str, source: str, max_rows: int = 5000) -> tuple[list[dict], list[str]]:
    reader = csv.DictReader(io.StringIO(text.strip()))
    if not reader.fieldnames:
        raise ValueError("The file is empty.")
    cols = {c.strip().lower(): c for c in reader.fieldnames}
    missing = [c for c in ("station", "parameter", "value", "recorded_at") if c not in cols]
    if missing:
        raise ValueError(f"Missing column(s): {', '.join(missing)}. Needed: station, parameter, value, unit, recorded_at.")
    rows, errors = [], []
    for i, rec in enumerate(reader, start=2):
        if len(rows) >= max_rows:
            errors.append(f"Stopped at {max_rows} rows.")
            break
        try:
            rows.append({
                "source": source,
                "station": rec[cols["station"]].strip(),
                "parameter": rec[cols["parameter"]].strip(),
                "value": float(rec[cols["value"]]),
                "unit": (rec.get(cols.get("unit", ""), "") or "").strip(),
                "recorded_at": _parse_time(rec[cols["recorded_at"]]),
            })
        except Exception as e:  # skip a bad row, tell the user which
            if len(errors) < 5:
                errors.append(f"Row {i} skipped: {e}")
    if not rows:
        raise ValueError("No usable rows found. " + " ".join(errors))
    return rows, errors


def find_anomalies(points: list[tuple[datetime, float]], z_limit: float = 3.5) -> list[dict]:
    """points sorted by time. Robust z-score; falls back to standard deviation when MAD is zero."""
    if len(points) < 12:
        return []
    vals = [v for _, v in points]
    med = statistics.median(vals)
    mad = statistics.median([abs(v - med) for v in vals])
    if mad > 0:
        scale = 1.4826 * mad
    else:
        scale = statistics.pstdev(vals)
    if scale == 0:
        return []
    out = []
    for at, v in points:
        z = (v - med) / scale
        if abs(z) >= z_limit:
            out.append({"at": at.isoformat() + "Z", "value": round(v, 2), "z": round(z, 1)})
    return out[-5:]
