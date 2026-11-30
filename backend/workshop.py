from datetime import datetime, timedelta, timezone
from random import random, uniform
from typing import NamedTuple


class LoadProfile(NamedTuple):
    normal_min: float
    normal_max: float
    low: float
    high: float
    delta: float


PROFILES = {
    "Hydraulic Lift #1": LoadProfile(1.6, 3.5, 0.7, 4, 1.5),
    "CNC Milling Center": LoadProfile(8, 15, 4, 18, 5),
    "Air Compressor": LoadProfile(6, 10, 3, 12, 3),
    "Paint Booth Exhaust": LoadProfile(3.4, 5, 2, 6, 1.3),
    "Welding Station": LoadProfile(4, 8, 1.5, 10, 3),
    "Dust Collector": LoadProfile(2.4, 4, 1.2, 5, 1.4),
}
DEFAULT_PROFILE = LoadProfile(3, 8, 2, 10, 3)


def sample_device(name, timestamp):
    profile = PROFILES[name]
    chance = random()
    if chance < 0.05:
        value = profile.high * uniform(1.04, 1.25)
    elif chance < 0.08:
        value = profile.low * uniform(0.6, 0.95)
    else:
        value = uniform(profile.normal_min, profile.normal_max)
    return dict(device_name=name, unit="kW", timestamp=timestamp, value=round(value, 2))


def seed_readings():
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    for step in range(6):
        timestamp = now - timedelta(minutes=5 - step)
        for name in PROFILES:
            yield sample_device(name, timestamp)
