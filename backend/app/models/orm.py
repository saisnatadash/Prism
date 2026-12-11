"""
SQLAlchemy models for PRISM.

Schema mirrors the architecture in the pitch deck: datasets -> observations,
investigations -> hypotheses -> evidence_items, with every evidence item
pointing back at the dataset it came from so every claim stays traceable to
a source record.
"""
from sqlalchemy import Column, String, Integer, Float, ForeignKey, Text, DateTime
from sqlalchemy.orm import relationship
from datetime import datetime
from app.core.db import Base


class Dataset(Base):
    __tablename__ = "datasets"

    id = Column(String, primary_key=True)
    name = Column(String, nullable=False)
    publisher = Column(String, nullable=False)
    licence = Column(String, nullable=False)
    coverage = Column(String, nullable=False)
    cadence = Column(String, nullable=False)
    status = Column(String, nullable=False, default="planned")  # connected | planned
    record_count = Column(Integer, default=0)
    description = Column(Text, default="")
    is_synthetic = Column(Integer, default=1)  # 1 = demo/synthetic, 0 = real ingested data

    observations = relationship("Observation", back_populates="dataset")


class Observation(Base):
    """A single reading, shaped like a real CPCB/IMD/WRIS record."""

    __tablename__ = "observations"

    id = Column(Integer, primary_key=True, autoincrement=True)
    dataset_id = Column(String, ForeignKey("datasets.id"))
    station_id = Column(String, nullable=False)
    station_name = Column(String, nullable=False)
    parameter = Column(String, nullable=False)  # e.g. "AQI", "rainfall_mm", "discharge_cumecs"
    value = Column(Float, nullable=False)
    unit = Column(String, nullable=False)
    recorded_at = Column(DateTime, default=datetime.utcnow)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    is_synthetic = Column(Integer, default=1)

    dataset = relationship("Dataset", back_populates="observations")


class Investigation(Base):
    __tablename__ = "investigations"

    id = Column(String, primary_key=True)
    title = Column(String, nullable=False)
    location = Column(String, nullable=False)
    opened_from = Column(String, nullable=False)
    status_note = Column(String, nullable=False)

    hypotheses = relationship("Hypothesis", back_populates="investigation")


class Hypothesis(Base):
    __tablename__ = "hypotheses"

    id = Column(String, primary_key=True)
    investigation_id = Column(String, ForeignKey("investigations.id"))
    code = Column(String, nullable=False)
    name = Column(String, nullable=False)
    assumptions = Column(Text, default="[]")  # JSON-encoded list
    recommended_check = Column(Text, default="")

    investigation = relationship("Investigation", back_populates="hypotheses")
    evidence = relationship("EvidenceItem", back_populates="hypothesis")


class EvidenceItem(Base):
    __tablename__ = "evidence_items"

    id = Column(String, primary_key=True)
    hypothesis_id = Column(String, ForeignKey("hypotheses.id"))
    dataset_id = Column(String, ForeignKey("datasets.id"))
    text = Column(Text, nullable=False)
    stance = Column(String, nullable=False)  # supports | contradicts | gap

    hypothesis = relationship("Hypothesis", back_populates="evidence")


class FieldReport(Base):
    """A report submitted by a person, plus the structured signal extracted from it."""

    __tablename__ = "field_reports"

    id = Column(Integer, primary_key=True, autoincrement=True)
    text = Column(Text, nullable=False)
    place = Column(String, nullable=False)
    source = Column(String, nullable=False, default="citizen")  # citizen | sample
    reported_at = Column(DateTime, default=datetime.utcnow, index=True)
    # extracted structure
    language = Column(String, default="EN")           # EN | HI | OR | OTHER
    signal_type = Column(String, default="noise")     # smell | foam_discoloration | dead_fish | livestock_illness | noise
    severity = Column(Integer, default=1)             # 1 low .. 3 high
    summary_en = Column(Text, default="")
    extractor = Column(String, default="rules")       # openai | rules
    extractor_note = Column(String, default="")


class DataReading(Base):
    """A real reading loaded from a public API or an uploaded file (feature: real data loading)."""

    __tablename__ = "data_readings"

    id = Column(Integer, primary_key=True, autoincrement=True)
    source = Column(String, nullable=False, index=True)  # e.g. "open-meteo" or "upload:my_file.csv"
    station = Column(String, nullable=False, index=True)
    parameter = Column(String, nullable=False, index=True)
    value = Column(Float, nullable=False)
    unit = Column(String, default="")
    recorded_at = Column(DateTime, nullable=False, index=True)


class SensorReading(Base):
    """One reading pushed by a live sensor (or the labelled simulator) (feature: live sensor feed)."""

    __tablename__ = "sensor_readings"

    id = Column(Integer, primary_key=True, autoincrement=True)
    sensor_id = Column(String, nullable=False, index=True)
    place = Column(String, nullable=False, index=True)
    parameter = Column(String, nullable=False)
    value = Column(Float, nullable=False)
    unit = Column(String, default="")
    recorded_at = Column(DateTime, default=datetime.utcnow, index=True)
    source = Column(String, default="live")  # live | simulated
    status = Column(String, default="ok")  # ok | breach
