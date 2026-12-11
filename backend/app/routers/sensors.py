import os
from collections import defaultdict
from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.core.db import get_db
from app.core.sensors import LIMITS, simulate, status_for
from app.models.orm import SensorReading

router = APIRouter(prefix="/api/sensors", tags=["sensors"])
ONLINE_SECONDS = 180


class IngestIn(BaseModel):
    sensor_id: str = Field(min_length=2, max_length=40)
    place: str = Field(min_length=2, max_length=60)
    parameter: str = Field(min_length=1, max_length=40)
    value: float
    unit: str = Field(default="", max_length=20)


@router.post("/ingest")
def ingest(body: IngestIn, db: Session = Depends(get_db), x_sensor_key: str | None = Header(default=None)):
    key = os.getenv("SENSOR_KEY")
    if key and x_sensor_key != key:
        raise HTTPException(401, "Wrong or missing X-Sensor-Key header.")
    unit = body.unit or LIMITS.get(body.parameter, {}).get("unit", "")
    r = SensorReading(sensor_id=body.sensor_id.strip(), place=body.place.strip(), parameter=body.parameter.strip(),
                      value=body.value, unit=unit, recorded_at=datetime.utcnow(), source="live",
                      status=status_for(body.parameter.strip(), body.value))
    db.add(r)
    db.commit()
    return {"ok": True, "status": r.status}


@router.get("/limits")
def limits():
    return LIMITS


@router.get("/latest")
def latest(db: Session = Depends(get_db)):
    since = datetime.utcnow() - timedelta(hours=6)
    rows = db.query(SensorReading).filter(SensorReading.recorded_at >= since).order_by(SensorReading.recorded_at).all()
    groups = defaultdict(list)
    for r in rows:
        groups[(r.sensor_id, r.place, r.source, r.parameter)].append(r)
    now = datetime.utcnow()
    sensors: dict = {}
    for (sid, place, source, parameter), rs in groups.items():
        s = sensors.setdefault(sid, {"sensor_id": sid, "place": place, "source": source, "last_seen": None, "channels": []})
        last = rs[-1]
        if s["last_seen"] is None or last.recorded_at.isoformat() > s["last_seen"]:
            s["last_seen"] = last.recorded_at.isoformat()
        s["channels"].append({
            "parameter": parameter, "unit": last.unit, "value": last.value, "status": last.status,
            "limit": LIMITS.get(parameter), "spark": [x.value for x in rs[-40:]],
            "breaches_6h": sum(1 for x in rs if x.status == "breach"),
        })
    out = []
    for s in sensors.values():
        seen = datetime.fromisoformat(s["last_seen"])
        s["online"] = (now - seen).total_seconds() <= ONLINE_SECONDS
        s["last_seen"] = s["last_seen"] + "Z"
        s["channels"].sort(key=lambda c: c["parameter"])
        out.append(s)
    out.sort(key=lambda s: (s["source"] != "live", s["sensor_id"]))
    return {"sensors": out, "limits": LIMITS,
            "ingest_key_required": bool(os.getenv("SENSOR_KEY"))}


@router.post("/simulate")
def simulate_feed(mode: str = "normal", db: Session = Depends(get_db)):
    if mode not in ("normal", "spill"):
        raise HTTPException(400, "mode must be normal or spill")
    db.query(SensorReading).filter(SensorReading.source == "simulated").delete()
    rows = simulate(mode)
    for r in rows:
        db.add(SensorReading(**r, status=status_for(r["parameter"], r["value"])))
    db.commit()
    return {"inserted": len(rows), "mode": mode, "note": "Simulated readings, labelled as such."}


@router.delete("/simulated")
def clear_simulated(db: Session = Depends(get_db)):
    n = db.query(SensorReading).filter(SensorReading.source == "simulated").delete()
    db.commit()
    return {"deleted": n}
