from datetime import datetime

from pydantic import AwareDatetime, BaseModel, BeforeValidator, Field
from typing import Annotated, Literal

from .schemas import Assessment, Category, Severity, Status, ConfidenceResult


def utc(value):
    if isinstance(value, datetime) and value.tzinfo is None:
        from datetime import timezone
        return value.replace(tzinfo=timezone.utc)
    return value


Timestamp = Annotated[AwareDatetime, BeforeValidator(utc)]
Coordinates = tuple[float, float]


class AnalysisResult(BaseModel):
    analysis_id: str
    source: Literal["local", "manual"]
    message: str
    result: ConfidenceResult | None


class ComplaintDraft(BaseModel):
    department: str
    suggested_severity: Severity
    severity_factors: list[str]
    title: str
    description: str
    source: Literal["template"]


class Hotspot(BaseModel):
    id: str
    category: Category | None
    latitude: float
    longitude: float
    radius_m: int
    issue_ids: list[str]


class DuplicateMatch(BaseModel):
    id: str
    title: str
    distance_m: int
    similarity: float
    explanation: str
    report_count: int
    support_count: int


class SubmittedReport(BaseModel):
    id: str
    issue_id: str
    joined: bool


class ZoneResult(BaseModel):
    id: str
    neighborhood_id: str
    name: str
    boundary: list[Coordinates]


class NeighborhoodResult(BaseModel):
    id: str
    name: str
    description: str
    boundary: list[Coordinates]
    created_at: Timestamp


class HealthResult(BaseModel):
    score: float = Field(ge=0, le=100)
    contributions: dict[str, float]
    category_scores: dict[str, float] = Field(default_factory=dict)
    explanation: str
    coverage: str
    covered_issues: int
    open_count: int
    main_issues: list[str]
    version: str


class SnapshotResult(BaseModel):
    id: str
    zone_id: str | None
    neighborhood_id: str
    score: float
    scoring_version: str
    coverage_indicator: str
    calculated_at: Timestamp


class NeighborhoodHealth(HealthResult):
    zones: dict[str, HealthResult]
    history: list[SnapshotResult]


class IssueResult(BaseModel):
    id: str
    neighborhood_id: str
    zone_id: str | None
    category: Category
    title: str
    description: str
    landmark: str
    latitude: float
    longitude: float
    severity: Severity
    status: Status
    context_risk: bool
    synthetic: bool
    created_at: Timestamp
    updated_at: Timestamp
    report_count: int
    independent_reports: int
    support_count: int
    cost: int


class PhotoAssessment(Assessment):
    source: Literal["local", "openai", "manual", "synthetic"]


class EvidenceResult(BaseModel):
    id: str
    issue_id: str
    before_image_path: str | None
    after_image_path: str
    ai_assessment_json: PhotoAssessment
    review_status: str
    review_reason: str | None
    reviewed_at: Timestamp | None
    created_at: Timestamp


class IssueDetail(IssueResult):
    photos: list[str]
    evidence: list[EvidenceResult]
    supported: bool
    following: bool


class SelectedRepair(BaseModel):
    id: str
    title: str
    category: Category
    cost: int


class SimulationResult(BaseModel):
    baseline: HealthResult
    simulated: HealthResult
    improvement: float
    selected: list[SelectedRepair]
    total_cost: int
    budget: int | None
    remaining_budget: int | None
    feasible: bool
    resolved_count: int
    category_changes: dict[str, float]
    assumptions: str


class SavedScenario(BaseModel):
    id: str
    neighborhood_id: str
    name: str
    selected_issue_ids: list[str]
    assumed_costs_json: dict[str, int]
    baseline_score: float
    simulated_score: float
    assumptions_json: SimulationResult
    created_at: Timestamp


class PriorityResult(SelectedRepair):
    landmark: str
    severity: Severity
    benefit: float
    confidence: str
    reason: str


class BudgetPlan(BaseModel):
    selected: list[PriorityResult]
    excluded: list[PriorityResult]
    modeled_improvement: float
    budget: int
    total_cost: int
    remaining_budget: int
    benefit: float
    explanation: str


class DashboardResult(BaseModel):
    total: int
    total_reports: int
    critical: int
    illustrative_resolved_cost: int
    average_resolution_days: float | None
    open: int
    resolved: int
    high_priority: int
    grouped_reports: int
    health: HealthResult
    categories: dict[str, int]
    most_reported_categories: dict[str, int]
    statuses: dict[str, int]
    priorities: list[PriorityResult]


class TrendPoint(BaseModel):
    date: str
    count: int


class AnalyticsResult(DashboardResult):
    resolution_trend: list[TrendPoint]


class ProfileResult(BaseModel):
    id: str
    display_name: str
    preferred_language: Literal["en", "te", "hi"]
    role: Literal["citizen", "reviewer"]
    created_at: Timestamp


class DemoSession(BaseModel):
    token: str
    profile: ProfileResult


class HistoryResult(BaseModel):
    id: str
    issue_id: str
    previous_status: Status | None
    new_status: Status
    change_reason: str
    created_at: Timestamp


class NotificationResult(BaseModel):
    id: str
    issue_id: str
    message: str
    read_at: Timestamp | None
    created_at: Timestamp


class OwnReport(BaseModel):
    id: str
    issue_id: str
    title: str
    status: Status
    original_description: str
    image_path: str | None
    created_at: Timestamp


class ActionResult(BaseModel):
    ok: bool


class AppConfig(BaseModel):
    demo: bool
    reviewer_demo: bool
    ai: Literal["local", "manual"]
