from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.core.db import get_db
from app.core.extract import extract_signal
from app.core.patterns import PLACES, WINDOW_HOURS, detect
from app.core.explain import build_evidence, explain as explain_place
from app.core.realdata import find_anomalies
from app.models.orm import DataReading, FieldReport, SensorReading

router = APIRouter(prefix="/api/field", tags=["field"])


class ReportIn(BaseModel):
    text: str = Field(min_length=3, max_length=1000)
    place: str = Field(min_length=2, max_length=60)


def _out(r: FieldReport) -> dict:
    return {
        "id": r.id, "text": r.text, "place": r.place, "source": r.source,
        "reported_at": r.reported_at.isoformat() + "Z",
        "language": r.language, "signal_type": r.signal_type, "severity": r.severity,
        "summary_en": r.summary_en, "extractor": r.extractor, "extractor_note": r.extractor_note,
    }


def _save(db: Session, text: str, place: str, source: str, at: datetime | None = None) -> FieldReport:
    ex = extract_signal(text.strip())
    r = FieldReport(text=text.strip(), place=place.strip(), source=source,
                    reported_at=at or datetime.utcnow(), **ex)
    db.add(r)
    db.commit()
    db.refresh(r)
    return r


@router.post("/reports")
def submit_report(body: ReportIn, db: Session = Depends(get_db)):
    return _out(_save(db, body.text, body.place, "citizen"))


@router.get("/reports")
def list_reports(limit: int = 50, db: Session = Depends(get_db)):
    rows = db.query(FieldReport).order_by(FieldReport.reported_at.desc()).limit(min(limit, 200)).all()
    return [_out(r) for r in rows]


@router.get("/patterns")
def patterns(db: Session = Depends(get_db)):
    rows = db.query(FieldReport).all()
    since = datetime.utcnow() - timedelta(hours=float(__import__("os").getenv("PATTERN_WINDOW_HOURS", "6")))
    chans: dict = {}
    for s in db.query(SensorReading).filter(SensorReading.recorded_at >= since, SensorReading.status == "breach").all():
        chans.setdefault(s.place, set()).add((s.sensor_id, s.parameter))
    out = detect(rows, sensor_breaches={k: len(v) for k, v in chans.items()})
    out["extractor_available"] = {"openai": bool(__import__("os").getenv("OPENAI_API_KEY"))}
    return out


SAMPLE = [
    (290, "Sector 4", "Tap water ran slightly cloudy this morning, cleared in a few minutes."),
    (270, "Ward 7", "आज सुबह नल में पानी का दबाव थोड़ा कम था।"),
    (240, "Sector 4", "Strange chemical smell near the river bank this morning, much stronger than usual."),
    (215, "Sector 4", "ନଦୀ ପାଣିରୁ ଖରାପ ଗନ୍ଧ ଆସୁଛି।"),
    (150, "Sector 4", "Fishermen at the ghat say the water looks grey and foamy today."),
    (120, "Sector 4", "नदी के किनारे का पानी आज काला और झागदार दिख रहा है।"),
    (80, "Sector 4", "Found dozens of dead fish floating near the downstream bank."),
    (45, "Sector 4", "ଆମ ଗାଁରେ ଗାଈମାନେ ନଦୀ ପାଣି ପିଇ ଅସୁସ୍ଥ ହୋଇଛନ୍ତି।"),
    (30, "Sector 2", "Roadworks near the market cut our water supply for a couple of hours."),
]


@router.post("/sample")
def load_sample(db: Session = Depends(get_db)):
    """Insert clearly-marked sample reports (source='sample') run through the real extractor."""
    db.query(FieldReport).filter(FieldReport.source == "sample").delete()
    now = datetime.utcnow()
    n = 0
    for mins, place, text in SAMPLE:
        _save(db, text, place, "sample", now - timedelta(minutes=mins))
        n += 1
    return {"inserted": n}


@router.delete("/sample")
def clear_sample(db: Session = Depends(get_db)):
    n = db.query(FieldReport).filter(FieldReport.source == "sample").delete()
    db.commit()
    return {"deleted": n}


@router.get("/places")
def places():
    return PLACES


@router.get("/explain")
def explain(place: str, db: Session = Depends(get_db)):
    """Possible causes for one area, with evidence for and against each."""
    since = datetime.utcnow() - timedelta(hours=WINDOW_HOURS)
    reports = db.query(FieldReport).filter(FieldReport.place == place, FieldReport.reported_at >= since).all()
    reports = [r for r in reports if r.signal_type != "noise"]
    breaches, seen = [], set()
    for s in db.query(SensorReading).filter(SensorReading.place == place, SensorReading.recorded_at >= since,
                                            SensorReading.status == "breach").order_by(SensorReading.recorded_at.desc()).all():
        if (s.sensor_id, s.parameter) not in seen:
            seen.add((s.sensor_id, s.parameter))
            breaches.append({"sensor": s.sensor_id, "parameter": s.parameter, "value": s.value, "unit": s.unit})
    anomalies = []
    groups: dict = {}
    for d in db.query(DataReading).filter(DataReading.recorded_at >= datetime.utcnow() - timedelta(days=7)).order_by(DataReading.recorded_at).all():
        groups.setdefault((d.station, d.parameter), []).append((d.recorded_at, d.value, d.unit))
    cutoff = datetime.utcnow() - timedelta(hours=72)
    for (station, parameter), pts in groups.items():
        for f in find_anomalies([(t, v) for t, v, _ in pts]):
            if datetime.fromisoformat(f["at"].rstrip("Z")) >= cutoff:
                anomalies.append({"station": station, "parameter": parameter, "value": f["value"], "unit": pts[-1][2]})
    ev = build_evidence(place, reports, breaches, anomalies)
    out = explain_place(ev)
    out["place"] = place
    out["evidence_counts"] = {"reports": len(reports), "sensor_breaches": len(breaches), "unusual_readings": len(anomalies)}
    return out
