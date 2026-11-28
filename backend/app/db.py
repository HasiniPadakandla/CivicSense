from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import JSON, DateTime, Float, ForeignKey, Integer, String, Text, create_engine, event
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=(".env", "../.env"), extra="ignore")
    demo_mode: bool = True
    demo_reviewer: bool = True
    demo_signing_key: str = ""
    database_url: str = "sqlite:///./.data/civic.db"
    data_dir: Path = Path(".data")
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    civic_model_path: Path = Path(__file__).resolve().parents[2] / "ml/models/civic-mobilenet.pt"
    sentence_model_directory: Path = Path(__file__).resolve().parents[2] / "ml/models/sentence"
    classifier_min_confidence: float = Field(default=0.70, ge=0, le=1)
    ml_threads: int = Field(default=2, ge=1, le=8)
    hotspot_radius_m: int = Field(default=260, ge=20, le=2000)
    hotspot_min_issues: int = Field(default=3, ge=2, le=20)
    duplicate_radius_m: int = Field(default=120, ge=10, le=1000)
    duplicate_threshold: float = Field(default=0.54, ge=0, le=1)


settings = Settings()
if not settings.database_url.startswith("sqlite:///"):
    raise RuntimeError("CivicSense uses a local SQLite database. Set DATABASE_URL to a sqlite:/// URL.")
if settings.database_url.startswith("sqlite"):
    Path(settings.database_url.removeprefix("sqlite:///")).parent.mkdir(parents=True, exist_ok=True)
engine = create_engine(settings.database_url, pool_pre_ping=True)
if engine.dialect.name == "sqlite":
    @event.listens_for(engine, "connect")
    def foreign_keys(connection, _):
        connection.execute("PRAGMA foreign_keys=ON")
        connection.execute("PRAGMA busy_timeout=5000")


Session = sessionmaker(engine, expire_on_commit=False)


def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def uid():
    return str(uuid4())


class Base(DeclarativeBase):
    pass


class Profile(Base):
    __tablename__ = "profiles"
    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    display_name: Mapped[str] = mapped_column(String(100))
    preferred_language: Mapped[str] = mapped_column(String(2), default="en")
    role: Mapped[str] = mapped_column(String(20), default="citizen")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class Credential(Base):
    __tablename__ = "local_credentials"
    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), primary_key=True)
    email: Mapped[str] = mapped_column(String(254), unique=True)
    password_hash: Mapped[str] = mapped_column(String(180))


class Neighborhood(Base):
    __tablename__ = "neighborhoods"
    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    description: Mapped[str] = mapped_column(Text)
    boundary: Mapped[list] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class Zone(Base):
    __tablename__ = "neighborhood_zones"
    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    neighborhood_id: Mapped[str] = mapped_column(ForeignKey("neighborhoods.id"), index=True)
    name: Mapped[str] = mapped_column(String(100))
    boundary: Mapped[list] = mapped_column(JSON)


class Issue(Base):
    __tablename__ = "civic_issues"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=uid)
    neighborhood_id: Mapped[str] = mapped_column(ForeignKey("neighborhoods.id"), index=True)
    zone_id: Mapped[str | None] = mapped_column(ForeignKey("neighborhood_zones.id"), index=True)
    category: Mapped[str] = mapped_column(String(40), index=True)
    title: Mapped[str] = mapped_column(String(140))
    description: Mapped[str] = mapped_column(Text)
    landmark: Mapped[str] = mapped_column(String(160), default="")
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    severity: Mapped[str] = mapped_column(String(10))
    status: Mapped[str] = mapped_column(String(30), default="Reported", index=True)
    priority_score: Mapped[float] = mapped_column(Float, default=0)
    embedding: Mapped[list | None] = mapped_column(JSON)
    context_risk: Mapped[bool] = mapped_column(default=False)
    synthetic: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=now, onupdate=now)


class Report(Base):
    __tablename__ = "issue_reports"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=uid)
    issue_id: Mapped[str] = mapped_column(ForeignKey("civic_issues.id"), index=True)
    reporter_id: Mapped[str | None] = mapped_column(ForeignKey("profiles.id", ondelete="SET NULL"), index=True)
    original_description: Mapped[str] = mapped_column(Text)
    image_path: Mapped[str | None] = mapped_column(String(200))
    ai_analysis_json: Mapped[dict | None] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class Support(Base):
    __tablename__ = "issue_supports"
    issue_id: Mapped[str] = mapped_column(ForeignKey("civic_issues.id"), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class Follow(Base):
    __tablename__ = "issue_follows"
    issue_id: Mapped[str] = mapped_column(ForeignKey("civic_issues.id"), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), primary_key=True)


class History(Base):
    __tablename__ = "issue_status_history"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=uid)
    issue_id: Mapped[str] = mapped_column(ForeignKey("civic_issues.id"), index=True)
    previous_status: Mapped[str | None] = mapped_column(String(30))
    new_status: Mapped[str] = mapped_column(String(30))
    changed_by: Mapped[str | None] = mapped_column(ForeignKey("profiles.id", ondelete="SET NULL"))
    change_reason: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class Evidence(Base):
    __tablename__ = "resolution_evidence"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=uid)
    issue_id: Mapped[str] = mapped_column(ForeignKey("civic_issues.id"), index=True)
    before_image_path: Mapped[str | None] = mapped_column(String(200))
    after_image_path: Mapped[str] = mapped_column(String(200))
    ai_assessment_json: Mapped[dict] = mapped_column(JSON)
    reviewer_id: Mapped[str | None] = mapped_column(ForeignKey("profiles.id", ondelete="SET NULL"))
    review_status: Mapped[str] = mapped_column(String(40), default="Pending Review")
    review_reason: Mapped[str | None] = mapped_column(Text)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class Scenario(Base):
    __tablename__ = "simulation_scenarios"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    neighborhood_id: Mapped[str] = mapped_column(ForeignKey("neighborhoods.id"))
    name: Mapped[str] = mapped_column(String(80))
    selected_issue_ids: Mapped[list] = mapped_column(JSON)
    assumed_costs_json: Mapped[dict] = mapped_column(JSON)
    baseline_score: Mapped[float] = mapped_column(Float)
    simulated_score: Mapped[float] = mapped_column(Float)
    assumptions_json: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class Snapshot(Base):
    __tablename__ = "health_score_snapshots"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=uid)
    zone_id: Mapped[str | None] = mapped_column(ForeignKey("neighborhood_zones.id"), index=True)
    neighborhood_id: Mapped[str] = mapped_column(ForeignKey("neighborhoods.id"), index=True)
    score: Mapped[float] = mapped_column(Float)
    scoring_version: Mapped[str] = mapped_column(String(15))
    coverage_indicator: Mapped[str] = mapped_column(String(30))
    calculated_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class Notification(Base):
    __tablename__ = "notifications"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    issue_id: Mapped[str] = mapped_column(ForeignKey("civic_issues.id"))
    message: Mapped[str] = mapped_column(Text)
    read_at: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class AnalysisJob(Base):
    __tablename__ = "analysis_jobs"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    image_path: Mapped[str] = mapped_column(String(200))
    result: Mapped[dict] = mapped_column(JSON)
    sha: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
