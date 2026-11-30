from collections import defaultdict
from datetime import datetime, timedelta, timezone

from sqlalchemy import inspect, text

if __package__:
    from .models import Report
else:
    from models import Report


WORKSHOP_TIME = timezone(timedelta(hours=3, minutes=30))


def merge_readings(db, readings):
    groups = defaultdict(list)
    for row in readings:
        stamp = datetime.fromisoformat(row["timestamp"])
        if stamp.tzinfo is None:
            stamp = stamp.replace(tzinfo=timezone.utc)
        day = stamp.astimezone(WORKSHOP_TIME).date().isoformat()
        groups[row["device_name"], day].append(row)

    for (device, day), rows in groups.items():
        report = db.query(Report).filter_by(device=device, day=day).one_or_none()
        if report is None:
            report = Report(device=device, day=day, readings=[])
            db.add(report)
        report.readings = sorted(report.readings + rows, key=lambda r: (r["timestamp"], r["id"]))
        report.reading_count = len(report.readings)
        db.flush()
    return len(groups)


def upgrade_reports(db):
    columns = {c["name"] for c in inspect(db.connection()).get_columns("reports")}
    if "device" not in columns:
        db.execute(text("ALTER TABLE reports ADD COLUMN device VARCHAR"))
    if "day" not in columns:
        db.execute(text("ALTER TABLE reports ADD COLUMN day VARCHAR"))
    db.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS report_device_day ON reports(device, day)"))
    for old in db.query(Report).filter(Report.day.is_(None)).order_by(Report.id).all():
        merge_readings(db, old.readings)
        db.delete(old)
