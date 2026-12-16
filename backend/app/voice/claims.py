"""Damage reports and farmer observations, shared by phone calls and chats."""
import uuid
from datetime import date, datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.db.models import DamageReport, FarmObservation

CLAIM_HOURS = 72
CAUSES = ("hail", "flood", "landslide", "cloudburst", "wild animal", "after harvest", "other")


def open_report(db: Session, farm_id: str) -> DamageReport | None:
    return (
        db.query(DamageReport).filter(DamageReport.farm_id == farm_id, DamageReport.docket_number.is_(None))
        .order_by(DamageReport.created_at.desc()).first()
    )


def report_damage(db: Session, farm_id: str, cause: str, hours_ago: float) -> int:
    """Saves the report and returns the hours left to tell the insurer."""
    now = datetime.now(timezone.utc)
    happened = now - timedelta(hours=hours_ago)
    deadline = happened + timedelta(hours=CLAIM_HOURS)
    # Repeating it later must not restart the clock.
    row = (
        db.query(DamageReport).filter(
            DamageReport.farm_id == farm_id, DamageReport.cause == cause,
            DamageReport.docket_number.is_(None), DamageReport.created_at >= now - timedelta(days=7),
        ).first()
    )
    if row is None:
        db.add(DamageReport(
            id=str(uuid.uuid4()), farm_id=farm_id, cause=cause, happened_at=happened, deadline_at=deadline,
        ))
        db.commit()
    else:
        deadline = row.deadline_at.replace(tzinfo=timezone.utc)
    return max(0, int((deadline - now).total_seconds() // 3600))


def save_docket(db: Session, farm_id: str, number: str) -> bool:
    row = open_report(db, farm_id)
    if row is None:
        return False
    row.docket_number = number
    db.commit()
    return True


def observe(db: Session, farm_id: str, kind: str, value: str, on: date) -> None:
    db.add(FarmObservation(id=str(uuid.uuid4()), farm_id=farm_id, kind=kind, value=value, observed_on=on))
    db.commit()
