from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

if __package__:
    from .workshop import DEFAULT_PROFILE, PROFILES
else:
    from workshop import DEFAULT_PROFILE, PROFILES


class EnergyCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, allow_inf_nan=False)

    value: float = Field(ge=0)
    device_name: str = Field(min_length=1)
    unit: Literal["kW"] = "kW"


class EnergyResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    timestamp: datetime
    device_name: str
    value: float
    unit: str

    threshold_kw: float
    warning_kw: float
    low_kw: float
    delta_kw: float


class Settings(BaseModel):
    model_config = ConfigDict(from_attributes=True, allow_inf_nan=False)

    low_kw: float = Field(ge=0)
    warning_kw: float = Field(gt=0)
    threshold_kw: float = Field(gt=0)
    delta_kw: float = Field(gt=0)
    interval_seconds: int = Field(default=60, ge=10, le=86400)

    @model_validator(mode="after")
    def validate_thresholds(self):
        if self.interval_seconds % (5 if self.interval_seconds <= 60 else 20):
            raise ValueError("Use 5-second increments up to 60 seconds and 20-second increments above 60.")
        if not self.low_kw < self.warning_kw < self.threshold_kw:
            raise ValueError("Limits must increase from low to warning to peak.")
        return self

    @classmethod
    def defaults(cls, device):
        profile = PROFILES.get(device, DEFAULT_PROFILE)
        return cls(low_kw=profile.low, warning_kw=round(profile.high * 0.9, 3),
                   threshold_kw=profile.high, delta_kw=profile.delta)


class ReportSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    device: str
    day: str
    created_at: datetime
    reading_count: int


class CaseUpdate(BaseModel):
    device: str
    timestamp: datetime
    reading_id: int
    report_id: int | None = None
    status: Literal["Reported", "Diagnosed", "Stop confirmed"]
    diagnosis: str = Field(default="", max_length=2000)
