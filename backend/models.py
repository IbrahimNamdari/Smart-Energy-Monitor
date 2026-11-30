from datetime import datetime, timezone

from sqlalchemy import JSON, Column, DateTime, Float, Integer, String

if __package__:
    from .database import Base
else:
    from database import Base


class EnergyData(Base):
    __tablename__ = "energy_logs"

    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None))
    value = Column(Float)
    unit = Column(String, default="kW")
    device_name = Column(String)

class Report(Base):
    __tablename__ = "reports"

    id = Column(Integer, primary_key=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None))
    device = Column(String, nullable=False)
    day = Column(String, nullable=False)
    reading_count = Column(Integer, nullable=False)
    readings = Column(JSON, nullable=False)


class TechnicianCase(Base):
    __tablename__ = "technician_cases"

    device = Column(String, primary_key=True)
    timestamp = Column(String, primary_key=True)
    reading_id = Column(Integer, primary_key=True)
    status = Column(String, nullable=False)
    diagnosis = Column(String, nullable=False, default="")


class DeviceSettings(Base):
    __tablename__ = "device_settings"

    device = Column(String, primary_key=True)
    low_kw = Column(Float, nullable=False)
    warning_kw = Column(Float, nullable=False)
    threshold_kw = Column(Float, nullable=False)
    delta_kw = Column(Float, nullable=False)
    interval_seconds = Column(Integer, nullable=False, default=60)
    last_simulated = Column(DateTime)
