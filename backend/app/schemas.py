from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
import re

Category = Literal["Road Damage", "Garbage Accumulation", "Streetlight Failure", "Water Leakage", "Other Infrastructure Issue"]
Severity = Literal["Low", "Medium", "High", "Critical"]
Language = Literal["en", "te", "hi"]
Status = Literal["Reported", "Under Review", "Confirmed", "Assigned", "In Progress", "Awaiting Verification", "Resolved", "Reopened"]
Coordinate = Annotated[float, Field(allow_inf_nan=False)]
ShortText = Annotated[str, Field(min_length=2, max_length=140)]
Description = Annotated[str, Field(min_length=3, max_length=2000)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Vision(Input):
    category: Category
    visible_evidence: str
    suggested_severity: Severity
    severity_reason: str
    complaint_title: str
    complaint_description: str
    suggested_department: str
    uncertainty: str
    requires_review: bool


class ConfidenceResult(BaseModel):
    category: Category
    confidence: float = Field(ge=0, le=1)


class Login(Input):
    model_config = ConfigDict(extra="forbid")
    email: str = Field(max_length=254)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalized_email(cls, value):
        value = value.strip().casefold()
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", value):
            raise ValueError("Enter a valid email address.")
        return value


class Registration(Login):
    name: Annotated[str, Field(min_length=2, max_length=100)]

    @field_validator("name", mode="before")
    @classmethod
    def trim_name(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator("password")
    @classmethod
    def minimum_length(cls, value):
        if len(value) < 10:
            raise ValueError("Use at least ten characters.")
        return value


class Complaint(Input):
    title: ShortText
    description: Description


class ComplaintInput(Input):
    category: Category
    description: Description
    landmark: str = Field(default="", max_length=160)
    language: Language = "en"
    severity: Severity = "Medium"
    observed_extent: Literal["unknown", "limited", "extensive"] = "unknown"
    access_blocked: bool = False


class NeighborhoodInput(Input):
    name: str = Field(min_length=2, max_length=100)
    latitude: Coordinate = Field(ge=-85, le=85)
    longitude: Coordinate = Field(ge=-179.99, le=179.99)


class DuplicateInput(Input):
    neighborhood_id: str
    category: Category
    latitude: Coordinate = Field(ge=-90, le=90)
    longitude: Coordinate = Field(ge=-180, le=180)
    description: Description


class ReportInput(DuplicateInput):
    title: ShortText
    original_description: Description
    landmark: str = Field(default="", max_length=160)
    severity: Severity
    analysis_id: str
    join_issue_id: str | None = None
    location_approved: Literal[True]


class Run(Input):
    neighborhood_id: str
    selected_issue_ids: list[str] = Field(max_length=100)
    budget: int | None = Field(default=None, ge=0, le=10_000_000)


class Save(Run):
    name: str = Field(min_length=1, max_length=80)


class PriorityWeights(Input):
    severity: int = Field(default=40, ge=0, le=100)
    age: int = Field(default=25, ge=0, le=100)
    reports: int = Field(default=15, ge=0, le=100)
    context: int = Field(default=15, ge=0, le=100)
    evidence: int = Field(default=5, ge=0, le=100)

    @model_validator(mode="after")
    def positive_total(self):
        if not sum(self.model_dump().values()):
            raise ValueError("At least one priority weight must be positive.")
        return self


class Budget(Input):
    neighborhood_id: str
    budget: int = Field(ge=0, le=10_000_000)
    categories: list[Category] = Field(default_factory=list, max_length=5)
    mandatory_ids: list[str] = Field(default_factory=list, max_length=100)
    weights: PriorityWeights | None = None


class Update(Input):
    status: Status
    reason: Description
    category: Category | None = None
    severity: Severity | None = None


class Assessment(Input):
    assessment: Literal["Appears Resolved", "Appears Unresolved", "Insufficient Evidence", "Possible Unresolved Issue", "Manual Review Required", "Visible Improvement Detected"]
    visible_changes: str
    uncertainty: str


class Review(Input):
    resolved: bool
    reason: Description


class ProfileUpdate(Input):
    display_name: str = Field(min_length=2, max_length=100)
    preferred_language: Language
