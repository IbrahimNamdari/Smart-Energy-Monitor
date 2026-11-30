from contextlib import asynccontextmanager
import json
import sqlite3
from datetime import datetime, timedelta, timezone

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

# Support both repository-root and backend-directory Uvicorn commands.
if __package__:
    from . import database, models, schemas, workshop, daily_reports
else:
    import database, models, schemas, workshop, daily_reports


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        database.Base.metadata.create_all(database.engine)
        with database.SessionLocal.begin() as db:
            db.execute(text("BEGIN IMMEDIATE"))
            columns = db.execute(text("PRAGMA table_info(device_settings)")).all()
            if any(col.name == "interval_minutes" for col in columns):
                db.execute(text("ALTER TABLE device_settings RENAME COLUMN interval_minutes TO interval_seconds"))
                db.execute(text("UPDATE device_settings SET interval_seconds = interval_seconds * 60"))
            daily_reports.upgrade_reports(db)
            if not db.query(models.EnergyData.id).first() and not db.query(models.Report.id).first():
                db.add_all(models.EnergyData(**row) for row in workshop.seed_readings())
        yield
    finally:
        database.engine.dispose()


app = FastAPI(title="Smart Energy API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(OperationalError)
async def handle_database_error(request: Request, exc: OperationalError):
    code = getattr(exc.orig, "sqlite_errorcode", 0)
    if code & 0xFF in (sqlite3.SQLITE_BUSY, sqlite3.SQLITE_LOCKED):
        return JSONResponse(status_code=503, content={"detail": "Database is busy. Please retry."})
    raise exc


@app.get("/")
def read_root():
    return {"message": "Welcome to Smart Energy Monitor API with Database"}


def settings_map(db):
    return {item.device: schemas.Settings.model_validate(item) for item in db.query(models.DeviceSettings)}


def reading(row, settings):
    limits = settings.get(row.device_name) or schemas.Settings.defaults(row.device_name)
    return schemas.EnergyResponse(id=row.id, timestamp=row.timestamp, device_name=row.device_name,
                                 unit=row.unit, value=row.value, **limits.model_dump(exclude={"interval_seconds"}))


@app.get("/device-settings", response_model=dict[str, schemas.Settings])
def get_device_settings(db: Session = Depends(database.get_db)):
    result = {name: schemas.Settings.defaults(name) for name in workshop.PROFILES}
    for (name,) in db.query(models.EnergyData.device_name).distinct():
        result.setdefault(name, schemas.Settings.defaults(name))
    result.update(settings_map(db))
    return result


@app.put("/device-settings", response_model=schemas.Settings)
def save_device_settings(device: str, values: schemas.Settings, db: Session = Depends(database.get_db)):
    db.execute(text("BEGIN IMMEDIATE"))
    item = db.get(models.DeviceSettings, device)
    if item is None:
        if device not in workshop.PROFILES and not db.query(models.EnergyData.id).filter_by(device_name=device).first():
            raise HTTPException(404, "Unknown device.")
        item = models.DeviceSettings(device=device)
        db.add(item)
    for field, value in values.model_dump().items():
        setattr(item, field, value)
    db.commit()
    return values


@app.get("/energy-status", response_model=schemas.EnergyResponse | dict[str, str])
def get_energy_status(db: Session = Depends(database.get_db)):
    latest = db.query(models.EnergyData).order_by(models.EnergyData.id.desc()).first()
    return reading(latest, settings_map(db)) if latest else {"message": "No data found in database yet."}


@app.get("/energy-history", response_model=list[schemas.EnergyResponse])
def get_all_history(db: Session = Depends(database.get_db)):
    settings = settings_map(db)
    return [reading(row, settings) for row in db.query(models.EnergyData).order_by(models.EnergyData.id)]


@app.post("/energy-data", response_model=schemas.EnergyResponse)
def create_energy_data(data: schemas.EnergyCreate, db: Session = Depends(database.get_db)):
    entry = models.EnergyData(**data.model_dump())
    db.add(entry)
    db.commit()
    return reading(entry, settings_map(db))


@app.post("/simulation", status_code=201)
def simulate_pulse(db: Session = Depends(database.get_db)):
    db.execute(text("BEGIN IMMEDIATE"))
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    saved = 0
    next_due = None
    for name in workshop.PROFILES:
        item = db.get(models.DeviceSettings, name)
        if item is None:
            item = models.DeviceSettings(device=name, **schemas.Settings.defaults(name).model_dump())
            db.add(item)
        interval = timedelta(seconds=item.interval_seconds)
        if item.last_simulated is None or now >= item.last_simulated + interval:
            db.add(models.EnergyData(**workshop.sample_device(name, now)))
            item.last_simulated = now
            saved += 1
        due = item.last_simulated + interval
        next_due = due if next_due is None else min(next_due, due)
    db.commit()
    return {"saved": saved, "next_ms": max(100, int((next_due - now).total_seconds() * 1000))}



@app.post("/reports", status_code=201)
def archive_live_readings(db: Session = Depends(database.get_db)):
    # Reserve the SQLite writer before reading so concurrent inserts survive the reset.
    db.execute(text("BEGIN IMMEDIATE"))
    settings = settings_map(db)
    readings = [reading(row, settings).model_dump(mode="json")
                for row in db.query(models.EnergyData).order_by(models.EnergyData.id)]
    if not readings:
        raise HTTPException(409, "There are no live readings to archive.")
    updated = daily_reports.merge_readings(db, readings)
    db.query(models.EnergyData).delete()
    db.commit()
    return {"reading_count": len(readings), "reports_updated": updated}


@app.get("/reports", response_model=list[schemas.ReportSummary])
def list_reports(db: Session = Depends(database.get_db)):
    return db.query(models.Report.id, models.Report.created_at, models.Report.reading_count, models.Report.device, models.Report.day).order_by(
        models.Report.day.desc(), models.Report.id.desc()
    ).all()


@app.get("/reports/{report_id}/readings")
def report_readings(report_id: int, db: Session = Depends(database.get_db)):
    report = db.get(models.Report, report_id)
    if report is None:
        raise HTTPException(404, "Report not found.")
    return [dict(row, report_id=report.id) for row in report.readings]


@app.get("/devices", response_model=list[str])
def workshop_devices():
    return list(workshop.PROFILES)


@app.get("/archived-devices", response_model=list[str])
def archived_devices(db: Session = Depends(database.get_db)):
    return db.execute(text("""
        SELECT DISTINCT reading.value ->> 'device_name' AS device
        FROM reports, json_each(reports.readings) AS reading
        ORDER BY device
    """)).scalars().all()


@app.get("/archived-readings")
def archived_readings(device: str, db: Session = Depends(database.get_db)):
    rows = db.execute(text("""
        SELECT reports.id, reading.value
        FROM reports, json_each(reports.readings) AS reading
        WHERE reading.value ->> 'device_name' = :device
        ORDER BY reading.value ->> 'timestamp', reports.id, reading.key
    """), {"device": device})
    return [dict(json.loads(value), report_id=report_id) for report_id, value in rows]


@app.get("/technician-cases")
def technician_cases(device: str, db: Session = Depends(database.get_db)):
    return db.query(models.TechnicianCase).filter_by(device=device).all()


@app.put("/technician-cases")
def update_case(data: schemas.CaseUpdate, db: Session = Depends(database.get_db)):
    db.execute(text("BEGIN IMMEDIATE"))
    stamp = data.timestamp.isoformat()
    key = (data.device, stamp, data.reading_id)
    case = db.get(models.TechnicianCase, key)
    if case is None:
        if data.report_id is None:
            exists = db.query(models.EnergyData.id).filter_by(
                id=data.reading_id, device_name=data.device, timestamp=data.timestamp
            ).first()
        else:
            report = db.get(models.Report, data.report_id)
            exists = report and any(r["id"] == data.reading_id and r["device_name"] == data.device
                                    and datetime.fromisoformat(r["timestamp"]) == data.timestamp
                                    for r in report.readings)
        if not exists:
            raise HTTPException(404, "Reading unavailable. Check the archive.")
        if data.status != "Reported":
            raise HTTPException(409, "Report the reading first.")
        case = models.TechnicianCase(device=data.device, timestamp=stamp, reading_id=data.reading_id)
        db.add(case)
    elif data.status != case.status and (case.status, data.status) not in (
        ("Reported", "Diagnosed"), ("Diagnosed", "Stop confirmed")
    ):
        raise HTTPException(409, "Refresh the case to see its current status.")
    if data.status != "Reported" and not data.diagnosis.strip():
        raise HTTPException(422, "Enter the diagnosis before confirming the status.")
    case.status = data.status
    case.diagnosis = data.diagnosis.strip()
    db.commit()
    return case


@app.delete("/reports/{report_id}", status_code=204)
def delete_report(report_id: int, created_at: datetime, db: Session = Depends(database.get_db), reading_count: int | None = None):
    db.execute(text("BEGIN IMMEDIATE"))
    report = db.get(models.Report, report_id)
    if report is None or report.created_at != created_at:
        raise HTTPException(404, "Report no longer available.")
    if reading_count is not None and report.reading_count != reading_count:
        raise HTTPException(409, "Report has changed. Refresh before deleting.")
    db.execute(text("""
        DELETE FROM technician_cases
        WHERE (device, timestamp, reading_id) IN (
            SELECT value ->> 'device_name', value ->> 'timestamp', value ->> 'id'
            FROM reports, json_each(reports.readings) WHERE reports.id = :report_id
        )
    """), {"report_id": report_id})
    db.delete(report)
    db.commit()
