from collections import defaultdict
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.core.db import get_db
from app.core.realdata import TEMPLATE, fetch_open_meteo, find_anomalies, parse_csv
from app.models.orm import DataReading

router = APIRouter(prefix="/api/data", tags=["real data"])


class UploadIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    csv: str = Field(min_length=10, max_length=2_000_000)


def _store(db: Session, rows: list[dict], source: str) -> int:
    db.query(DataReading).filter(DataReading.source == source).delete()
    db.bulk_insert_mappings(DataReading, rows)
    db.commit()
    return len(rows)


@router.post("/load-real")
def load_real(db: Session = Depends(get_db)):
    try:
        rows = fetch_open_meteo()
    except Exception as e:
        raise HTTPException(502, f"Could not reach the Open-Meteo service: {e}")
    if not rows:
        raise HTTPException(502, "Open-Meteo returned no data.")
    return {"inserted": _store(db, rows, "open-meteo"), "source": "open-meteo"}


@router.post("/upload")
def upload(body: UploadIn, db: Session = Depends(get_db)):
    source = f"upload:{body.name}"
    try:
        rows, errors = parse_csv(body.csv, source)
    except ValueError as e:
        raise HTTPException(400, str(e))
    return {"inserted": _store(db, rows, source), "source": source, "warnings": errors}


@router.get("/template")
def template():
    return {"csv": TEMPLATE}


@router.get("/summary")
def summary(db: Session = Depends(get_db)):
    rows = db.query(DataReading).order_by(DataReading.recorded_at).all()
    groups = defaultdict(list)
    for r in rows:
        groups[(r.source, r.station, r.parameter)].append(r)
    series = []
    for (source, station, parameter), rs in groups.items():
        vals = [r.value for r in rs]
        pts = [(r.recorded_at, r.value) for r in rs]
        series.append({
            "source": source, "station": station, "parameter": parameter, "unit": rs[-1].unit,
            "n": len(rs), "min": round(min(vals), 2), "max": round(max(vals), 2),
            "mean": round(sum(vals) / len(vals), 2), "last": round(vals[-1], 2),
            "last_at": rs[-1].recorded_at.isoformat() + "Z",
            "anomalies": find_anomalies(pts),
            "spark": [round(v, 2) for v in vals[-48:]],
        })
    series.sort(key=lambda s: (-len(s["anomalies"]), s["station"], s["parameter"]))
    sources = sorted({s["source"] for s in series})
    return {"total_readings": len(rows), "sources": sources, "series": series,
            "method": "Robust z-score (median and MAD) over the loaded history; flagged when |z| is 3.5 or more."}


@router.delete("")
def clear(source: str | None = None, db: Session = Depends(get_db)):
    q = db.query(DataReading)
    if source:
        q = q.filter(DataReading.source == source)
    n = q.delete()
    db.commit()
    return {"deleted": n}
