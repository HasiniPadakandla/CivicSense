from collections import Counter, defaultdict, deque
from contextlib import asynccontextmanager
from hashlib import sha256
from pathlib import Path
from secrets import token_hex
from threading import Lock, Thread
from time import monotonic
from datetime import timedelta
from typing import Annotated

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException
from itsdangerous import BadSignature, URLSafeTimedSerializer
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError

from . import model, responses as out, services as svc
from .local_ml import warm_encoder
from .security import DUMMY_PASSWORD, password_hash, valid_password
from .db import (AnalysisJob, Base, Credential, Evidence, Follow, History, Issue, Neighborhood, Notification, Profile,
                 Report, Scenario, Session, Snapshot, Support, Zone, engine, now, settings, uid)
from .schemas import (Budget, Category, ComplaintInput, Login, NeighborhoodInput, Registration, DuplicateInput, ProfileUpdate, ReportInput,
                      Review, Run, Save, Severity, Status, Update)
from .seed import rectangle, seed

signer = URLSafeTimedSerializer(settings.demo_signing_key or token_hex(32), salt="civicsense-session")
limits = defaultdict(deque)
limit_lock = Lock()


@asynccontextmanager
async def lifespan(_app):
    Base.metadata.create_all(engine)
    if settings.demo_mode:
        with Session() as db:
            seed(db)
            for hood in db.scalars(select(Neighborhood)):
                if not db.scalar(select(Snapshot.id).where(Snapshot.neighborhood_id == hood.id).limit(1)):
                    snapshot(db, hood.id)
            db.commit()
    if settings.sentence_model_directory.is_dir():
        Thread(target=warm_encoder, daemon=True, name="local-sentence-encoder").start()
    yield


class RequestSizeLimit:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] not in {"POST", "PATCH"}:
            await self.app(scope, receive, send)
            return

        limit = svc.MAX_IMAGE + 65536
        length = dict(scope["headers"]).get(b"content-length", b"0")
        if not length.isdigit() or int(length) > limit:
            response = Response("Request body exceeds limit", status_code=413)
            await response(scope, receive, send)
            return

        received = 0

        async def bounded_receive():
            nonlocal received
            part = await receive()
            received += len(part.get("body", b""))
            if received > limit:
                raise HTTPException(413, "Request body exceeds limit.")
            return part

        await self.app(scope, bounded_receive, send)


app = FastAPI(title="CivicSense AI", version="1.0", lifespan=lifespan, docs_url=None, redoc_url=None)
app.add_middleware(RequestSizeLimit)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins.split(","), allow_credentials=False,
                   allow_methods=["GET", "POST", "PATCH", "DELETE"], allow_headers=["Authorization", "Content-Type"])


def rate(key, maximum):
    tick = monotonic()
    with limit_lock:
        if len(limits) >= 10000:
            for candidate in [name for name, times in limits.items() if not times or times[-1] < tick - 60]:
                del limits[candidate]
            if key not in limits and len(limits) >= 10000:
                raise HTTPException(429, "Please try again in a minute.")
        hits = limits[key]
        while hits and hits[0] < tick - 60:
            hits.popleft()
        if len(hits) >= maximum:
            raise HTTPException(429, "Please try again in a minute.")
        hits.append(tick)


def session():
    with Session() as db:
        yield db


Db = Annotated[Session.class_, Depends(session)]


def actor(db: Db, authorization: Annotated[str | None, Header()] = None):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Sign in to continue.")
    token = authorization[7:]
    try:
        user_id = signer.loads(token, max_age=86400)
    except BadSignature:
        raise HTTPException(401, "Session expired. Sign in again.") from None
    user = db.get(Profile, user_id)
    if not user:
        raise HTTPException(401, "Session expired. Sign in again.")
    rate(user.id, 160)
    return user


User = Annotated[Profile, Depends(actor)]


def reviewer(user: User):
    if user.role != "reviewer":
        raise HTTPException(403, "A municipal demo reviewer account is required.")
    return user


Reviewer = Annotated[Profile, Depends(reviewer)]


def row(obj, omit=()):
    return {col.key: getattr(obj, col.key) for col in obj.__table__.columns if col.key not in omit}


def get(db, cls, ident):
    result = db.get(cls, ident)
    if not result:
        raise HTTPException(404, "Record not found.")
    return result


def data_for(db, hood):
    get(db, Neighborhood, hood)
    issues = list(db.scalars(select(Issue).where(Issue.neighborhood_id == hood).order_by(Issue.created_at.desc(), Issue.id)))
    return issues, model.facts(db, issues)


def view(issue, counts):
    values = row(issue, ("embedding", "priority_score", "latitude", "longitude"))
    values.update(latitude=round(issue.latitude, 4), longitude=round(issue.longitude, 4),
                  report_count=counts[0].get(issue.id, 0), independent_reports=counts[1].get(issue.id, 0),
                  support_count=counts[2].get(issue.id, 0), cost=model.cost(issue))
    return values


def contains(boundary, lat, lng):
    inside = False
    for index, (a, b) in enumerate(boundary):
        c, d = boundary[index - 1]
        if (a > lat) != (c > lat) and lng < (d-b) * (lat-a) / (c-a) + b:
            inside = not inside
    return inside


def validate_location(db, data):
    neighborhood = get(db, Neighborhood, data.neighborhood_id)
    if not contains(neighborhood.boundary, data.latitude, data.longitude):
        raise HTTPException(422, "Place the pin within the selected neighborhood boundary.")
    return next((z.id for z in db.scalars(select(Zone).where(Zone.neighborhood_id == neighborhood.id))
                 if contains(z.boundary, data.latitude, data.longitude)), None)


def snapshot(db, hood):
    issues, (_, people, _) = data_for(db, hood)
    for zone_id in [None, *db.scalars(select(Zone.id).where(Zone.neighborhood_id == hood))]:
        result = model.health([i for i in issues if zone_id is None or i.zone_id == zone_id], people)
        db.add(Snapshot(zone_id=zone_id, neighborhood_id=hood, score=result["score"],
                        scoring_version=model.VERSION, coverage_indicator=result["coverage"]))


def event_status(db, issue, user, status, reason):
    prior = issue.status
    issue.status = status
    issue.updated_at = now()
    db.add(History(issue_id=issue.id, previous_status=prior, new_status=status, changed_by=user.id, change_reason=reason))
    if prior != status:
        subscribers = set(db.scalars(select(Follow.user_id).where(Follow.issue_id == issue.id)))
        subscribers.update(db.scalars(select(Report.reporter_id).where(Report.issue_id == issue.id, Report.reporter_id.is_not(None))))
        for user_id in subscribers - {user.id}:
            db.add(Notification(user_id=user_id, issue_id=issue.id, message=f"{issue.title} is now {status.lower()}."))


@app.get("/api/config", response_model=out.AppConfig)
def config():
    return {"demo": settings.demo_mode, "reviewer_demo": settings.demo_mode and settings.demo_reviewer,
            "ai": "local" if settings.civic_model_path.is_file() and settings.civic_model_path.with_suffix(".json").is_file() else "manual"}


@app.post("/api/auth/demo", response_model=out.DemoSession)
def demo_login(db: Db, request: Request, role: Annotated[str, Query(pattern="^(citizen|reviewer)$")] = "citizen"):
    if not settings.demo_mode or (role == "reviewer" and not settings.demo_reviewer):
        raise HTTPException(404, "Demo sessions are disabled.")
    rate("session:" + (request.client.host if request.client else "unknown"), 20)
    user = Profile(id=uid(), display_name="Demo reviewer" if role == "reviewer" else "Demo neighbor", role=role)
    db.add(user)
    db.commit()
    return {"token": signer.dumps(user.id), "profile": row(user)}


@app.post("/api/auth/register", response_model=out.DemoSession, status_code=201)
def register(data: Registration, db: Db, request: Request):
    rate("register:" + request.client.host if request.client else "register", 8)
    user = Profile(id=uid(), display_name=data.name, role="citizen")
    db.add(user)
    try:
        db.flush()
        db.add(Credential(profile_id=user.id, email=data.email, password_hash=password_hash(data.password)))
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "An account already uses this email.") from None
    return {"token": signer.dumps(user.id), "profile": row(user)}


@app.post("/api/auth/login", response_model=out.DemoSession)
def login(data: Login, db: Db, request: Request):
    rate("login:" + request.client.host if request.client else "login", 12)
    account = db.scalar(select(Credential).where(Credential.email == data.email))
    if not valid_password(data.password, account.password_hash if account else DUMMY_PASSWORD) or not account:
        raise HTTPException(401, "Email or password was incorrect.")
    user = db.get(Profile, account.profile_id)
    return {"token": signer.dumps(user.id), "profile": row(user)}


@app.get("/api/profile", response_model=out.ProfileResult)
def profile(user: User):
    return row(user)


@app.patch("/api/profile", response_model=out.ProfileResult)
def update_profile(data: ProfileUpdate, db: Db, user: User):
    user.display_name, user.preferred_language = data.display_name, data.preferred_language
    db.commit()
    return row(user)


@app.delete("/api/profile", status_code=204)
def delete_profile(db: Db, user: User):
    reports = list(db.scalars(select(Report).where(Report.reporter_id == user.id)))
    jobs = list(db.scalars(select(AnalysisJob).where(AnalysisJob.user_id == user.id)))
    paths = {item.image_path for item in [*reports, *jobs] if item.image_path}
    for path in paths:
        svc.remove_image(path)
        for evidence in db.scalars(select(Evidence).where(Evidence.before_image_path == path)):
            evidence.before_image_path = None
    for report in reports:
        report.image_path = report.ai_analysis_json = None
        report.original_description = "Removed by the reporter."
    db.delete(user)
    db.flush()
    for hood in db.scalars(select(Neighborhood.id)):
        snapshot(db, hood)
    db.commit()


@app.get("/api/neighborhoods", response_model=list[out.NeighborhoodResult])
def neighborhoods(db: Db, _user: User):
    return [row(n) for n in db.scalars(select(Neighborhood).order_by(Neighborhood.name))]


@app.post("/api/neighborhoods", response_model=out.NeighborhoodResult, status_code=201)
def create_neighborhood(data: NeighborhoodInput, db: Db, user: User):
    rate(f"neighborhood:{user.id}", 10)
    lat, lng = round(data.latitude, 3), round(data.longitude, 3)
    boundary = rectangle(lat - .007, lng - .009, lat + .007, lng + .009)
    ident = uid()
    neighborhood = Neighborhood(id=ident, name=data.name, boundary=boundary, description="User-defined neighborhood")
    db.add(neighborhood)
    db.flush()
    db.add(Zone(id=uid(), neighborhood_id=ident, name="Neighborhood area", boundary=boundary))
    snapshot(db, ident)
    db.commit()
    return row(neighborhood)


@app.get("/api/neighborhoods/{ident}", response_model=out.NeighborhoodResult)
def neighborhood(ident: str, db: Db, _user: User):
    return row(get(db, Neighborhood, ident))


@app.get("/api/neighborhoods/{ident}/zones", response_model=list[out.ZoneResult])
def zones(ident: str, db: Db, _user: User):
    get(db, Neighborhood, ident)
    return [row(z) for z in db.scalars(select(Zone).where(Zone.neighborhood_id == ident).order_by(Zone.id))]


@app.get("/api/neighborhoods/{ident}/health", response_model=out.NeighborhoodHealth)
def health(ident: str, db: Db, _user: User):
    issues, (_, people, _) = data_for(db, ident)
    zone_stats = {z.id: model.health([i for i in issues if i.zone_id == z.id], people)
                  for z in db.scalars(select(Zone).where(Zone.neighborhood_id == ident))}
    history = list(db.scalars(select(Snapshot).where(Snapshot.neighborhood_id == ident, Snapshot.zone_id.is_(None))
                              .order_by(Snapshot.calculated_at.desc()).limit(30)))
    return {**model.health(issues, people), "zones": zone_stats, "history": [row(s) for s in reversed(history)]}


@app.get("/api/neighborhoods/{ident}/hotspots", response_model=list[out.Hotspot])
def hotspots(ident: str, db: Db, _user: User):
    issues, _ = data_for(db, ident)
    return model.hotspots(issues)


@app.get("/api/issues", response_model=list[out.IssueResult])
def issues(db: Db, _user: User, neighborhood_id: str | None = None, category: Category | None = None,
           severity: Severity | None = None, status: Status | None = None):
    query = select(Issue).order_by(Issue.created_at.desc(), Issue.id)
    for column, value in [(Issue.neighborhood_id, neighborhood_id), (Issue.category, category),
                          (Issue.severity, severity), (Issue.status, status)]:
        if value:
            query = query.where(column == value)
    result = list(db.scalars(query))
    counts = model.facts(db, result)
    return [view(i, counts) for i in result]


def evidence_view(item):
    return row(item, ("reviewer_id",))


@app.get("/api/issues/{ident}", response_model=out.IssueDetail)
def issue_detail(ident: str, db: Db, user: User):
    issue = get(db, Issue, ident)
    reports = db.scalars(select(Report).where(Report.issue_id == ident).order_by(Report.created_at))
    evidence = db.scalars(select(Evidence).where(Evidence.issue_id == ident).order_by(Evidence.created_at.desc()))
    return {**view(issue, model.facts(db, [issue])),
            "photos": list(dict.fromkeys(r.image_path for r in reports if r.image_path)),
            "evidence": [evidence_view(e) for e in evidence],
            "supported": bool(db.get(Support, (ident, user.id))), "following": bool(db.get(Follow, (ident, user.id)))}


TRANSITIONS = {
    "Reported": {"Under Review", "Confirmed"}, "Under Review": {"Confirmed", "Reported"},
    "Confirmed": {"Assigned", "In Progress"}, "Assigned": {"In Progress", "Confirmed"},
    "In Progress": {"Awaiting Verification", "Assigned"}, "Awaiting Verification": {"In Progress"},
    "Resolved": {"Reopened"}, "Reopened": {"Under Review", "In Progress"},
}


@app.patch("/api/issues/{ident}", response_model=out.IssueResult)
def update_issue(ident: str, data: Update, db: Db, user: Reviewer):
    issue = db.get(Issue, ident, with_for_update=True)
    if not issue:
        raise HTTPException(404, "Record not found.")
    if data.status != issue.status and data.status not in TRANSITIONS[issue.status]:
        raise HTTPException(409, "This status change is not permitted. Resolution requires evidence review.")
    if data.category:
        issue.category = data.category
    if data.severity:
        issue.severity = data.severity
    event_status(db, issue, user, data.status, data.reason)
    snapshot(db, issue.neighborhood_id)
    db.commit()
    return view(issue, model.facts(db, [issue]))


@app.post("/api/issues/{ident}/reopen", response_model=out.IssueResult)
def reopen_issue(ident: str, db: Db, user: User, photo: Annotated[UploadFile, File()],
                 reason: Annotated[str, Form(min_length=3, max_length=500)]):
    issue = get(db, Issue, ident)
    if issue.status != "Resolved":
        raise HTTPException(409, "Only a resolved issue can be reopened with new evidence.")
    reason = reason.strip()
    if len(reason) < 3:
        raise HTTPException(422, "Explain why the issue should be reopened.")
    rate("reopen:" + user.id, 6)
    blob = svc.image_bytes(photo)
    path = svc.store_image(blob)
    try:
        db.add(Report(issue_id=ident, reporter_id=user.id, original_description=reason, image_path=path))
        event_status(db, issue, user, "Reopened", reason)
        snapshot(db, issue.neighborhood_id)
        db.commit()
    except Exception:
        db.rollback()
        svc.remove_image(path)
        raise
    return view(issue, model.facts(db, [issue]))


@app.get("/api/issues/{ident}/history", response_model=list[out.HistoryResult])
def history(ident: str, db: Db, _user: User):
    get(db, Issue, ident)
    return [row(h, ("changed_by",)) for h in db.scalars(select(History).where(History.issue_id == ident).order_by(History.created_at.desc()))]


def add_once(db, mapping, ident, user):
    get(db, Issue, ident)
    if not db.get(mapping, (ident, user.id)):
        db.add(mapping(issue_id=ident, user_id=user.id))
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            if not db.get(mapping, (ident, user.id)):
                raise
    return {"ok": True}


@app.post("/api/issues/{ident}/support", response_model=out.ActionResult)
def support(ident: str, db: Db, user: User):
    return add_once(db, Support, ident, user)


@app.post("/api/issues/{ident}/follow", response_model=out.ActionResult)
def follow(ident: str, db: Db, user: User):
    return add_once(db, Follow, ident, user)


@app.delete("/api/issues/{ident}/follow", response_model=out.ActionResult)
def unfollow(ident: str, db: Db, user: User):
    item = db.get(Follow, (ident, user.id))
    if item:
        db.delete(item)
        db.commit()
    return {"ok": True}


@app.get("/api/images/{path}")
def image(path: str, db: Db, user: User):
    is_report = db.scalar(select(Report.id).where(Report.image_path == path).limit(1))
    is_evidence = db.scalar(select(Evidence.id).where(or_(Evidence.before_image_path == path, Evidence.after_image_path == path)).limit(1))
    is_owner = db.scalar(select(AnalysisJob.id).where(AnalysisJob.image_path == path, AnalysisJob.user_id == user.id).limit(1))
    if not any((is_report, is_evidence, is_owner)) or not (blob := svc.retrieve_image(path)):
        raise HTTPException(404, "Photograph not found.")
    return Response(blob, media_type="image/jpeg", headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})


@app.post("/api/ai/classify-issue", response_model=out.AnalysisResult)
@app.post("/api/reports/analyze", response_model=out.AnalysisResult)
def analyze(db: Db, user: User, photo: Annotated[UploadFile, File()]):
    rate("ai:" + user.id, 12)
    blob = svc.image_bytes(photo)
    digest = sha256(blob).hexdigest()
    old = list(db.scalars(select(AnalysisJob).where(AnalysisJob.user_id == user.id,
                                                   AnalysisJob.created_at < now() - timedelta(days=1)).with_for_update()))
    for job in old:
        svc.remove_image(job.image_path)
        db.delete(job)
    existing = db.scalar(select(AnalysisJob).where(AnalysisJob.user_id == user.id,
                                                    AnalysisJob.sha == digest, AnalysisJob.result.is_not(None)).limit(1))
    if existing and existing.result.get("source") == "local":
        db.commit()
        return {"analysis_id": existing.id, **existing.result}
    result = svc.infer(blob)
    if existing:
        existing.result = result
        job = existing
    else:
        job = AnalysisJob(user_id=user.id, sha=digest, image_path=svc.store_image(blob), result=result)
        db.add(job)
    db.commit()
    return {"analysis_id": job.id, **result}


@app.post("/api/ai/generate-complaint", response_model=out.ComplaintDraft)
def complaint(data: ComplaintInput, user: User):
    rate("ai:" + user.id, 12)
    return svc.complaint(data)


@app.post("/api/ai/find-duplicates", response_model=list[out.DuplicateMatch])
def duplicates(data: DuplicateInput, db: Db, user: User):
    rate("ai:" + user.id, 12)
    validate_location(db, data)
    return model.matches(db, data, svc.embedding)


@app.get("/api/reports/duplicates", response_model=list[out.DuplicateMatch])
def query_duplicates(data: Annotated[DuplicateInput, Query()], db: Db, user: User):
    return duplicates(data, db, user)


@app.post("/api/reports", status_code=201, response_model=out.SubmittedReport)
def create_report(data: ReportInput, db: Db, user: User):
    zone = validate_location(db, data)
    job = db.get(AnalysisJob, data.analysis_id, with_for_update=True)
    if not job or job.user_id != user.id or job.created_at < now() - timedelta(days=1):
        raise HTTPException(422, "Analyze a photo from your account first.")
    if data.join_issue_id:
        issue = db.get(Issue, data.join_issue_id, with_for_update=True)
        if (not issue or issue.neighborhood_id != data.neighborhood_id or issue.category != data.category
                or issue.status == "Resolved" or model.distance(issue.latitude, issue.longitude, data.latitude,
                                                                data.longitude) > settings.duplicate_radius_m):
            raise HTTPException(422, "The selected issue is no longer eligible to join.")
    else:
        issue = Issue(neighborhood_id=data.neighborhood_id, zone_id=zone, category=data.category, title=data.title,
                      description=data.description, landmark=data.landmark, latitude=round(data.latitude, 4),
                      longitude=round(data.longitude, 4), severity=data.severity,
                      embedding=None)
        db.add(issue)
        db.flush()
        db.add(History(issue_id=issue.id, new_status=issue.status, changed_by=user.id, change_reason="Citizen report"))
    report = Report(id=job.id, issue_id=issue.id, reporter_id=user.id, original_description=data.original_description,
                    image_path=job.image_path, ai_analysis_json=job.result)
    db.add(report)
    db.delete(job)
    snapshot(db, data.neighborhood_id)
    db.commit()
    return {"id": report.id, "issue_id": issue.id, "joined": bool(data.join_issue_id)}


@app.get("/api/reports/my", response_model=list[out.OwnReport])
def my_reports(db: Db, user: User):
    query = select(Report, Issue).join(Issue).where(Report.reporter_id == user.id).order_by(Report.created_at.desc())
    return [{"id": r.id, "issue_id": i.id, "title": i.title, "status": i.status,
             "original_description": r.original_description, "image_path": r.image_path, "created_at": r.created_at}
            for r, i in db.execute(query)]


@app.post("/api/issues/{ident}/evidence", status_code=201, response_model=out.EvidenceResult)
def submit_evidence(ident: str, db: Db, user: Reviewer, photo: Annotated[UploadFile, File()]):
    issue = db.get(Issue, ident, with_for_update=True)
    if not issue:
        raise HTTPException(404, "Record not found.")
    if issue.status == "Resolved":
        raise HTTPException(409, "Reopen the issue before submitting additional repair evidence.")
    rate("ai:" + user.id, 12)
    after = svc.image_bytes(photo)
    before_path = db.scalar(select(Report.image_path).where(Report.issue_id == ident, Report.image_path.is_not(None))
                            .order_by(Report.created_at).limit(1))
    before = svc.retrieve_image(before_path) if before_path else None
    record = Evidence(issue_id=ident, before_image_path=before_path, after_image_path=svc.store_image(after),
                      ai_assessment_json=svc.verify(before, after))
    db.add(record)
    event_status(db, issue, user, "Awaiting Verification", "After-repair photo submitted for human review.")
    db.commit()
    return evidence_view(record)


@app.post("/api/ai/verify-resolution", status_code=201, response_model=out.EvidenceResult)
def compare(ident: str, db: Db, user: Reviewer, photo: Annotated[UploadFile, File()]):
    return submit_evidence(ident, db, user, photo)


@app.patch("/api/issues/{ident}/evidence/{evidence_id}", response_model=out.EvidenceResult)
def review(ident: str, evidence_id: str, data: Review, db: Db, user: Reviewer):
    issue = db.get(Issue, ident, with_for_update=True)
    evidence = get(db, Evidence, evidence_id)
    if not issue or evidence.issue_id != ident:
        raise HTTPException(404, "Evidence not found.")
    if issue.status != "Awaiting Verification" or evidence.review_status != "Pending Review":
        raise HTTPException(409, "This evidence is no longer awaiting review.")
    if data.resolved and not evidence.before_image_path:
        raise HTTPException(422, "A before photograph is required to verify a repair.")
    evidence.reviewer_id, evidence.reviewed_at, evidence.review_reason = user.id, now(), data.reason
    evidence.review_status = "Verified by Reviewer" if data.resolved else "Appears Unresolved"
    for superseded in db.scalars(select(Evidence).where(Evidence.issue_id == ident, Evidence.id != evidence_id,
                                                         Evidence.review_status == "Pending Review")):
        superseded.review_status = "Insufficient Evidence"
        superseded.review_reason = "Superseded by the reviewed evidence."
    event_status(db, issue, user, "Resolved" if data.resolved else "In Progress", data.reason)
    snapshot(db, issue.neighborhood_id)
    db.commit()
    return evidence_view(evidence)


@app.post("/api/simulations/run", response_model=out.SimulationResult)
def run(data: Run, db: Db, _user: User):
    issues, (_, people, _) = data_for(db, data.neighborhood_id)
    return model.simulate(issues, people, data.selected_issue_ids, data.budget)


@app.post("/api/simulations/save", status_code=201, response_model=out.SavedScenario)
def save(data: Save, db: Db, user: User):
    result = run(data, db, user)
    scenario = Scenario(user_id=user.id, neighborhood_id=data.neighborhood_id, name=data.name,
                        selected_issue_ids=[i["id"] for i in result["selected"]],
                        baseline_score=result["baseline"]["score"], simulated_score=result["simulated"]["score"],
                        assumed_costs_json={i["id"]: i["cost"] for i in result["selected"]}, assumptions_json=result)
    db.add(scenario)
    db.commit()
    return row(scenario, ("user_id",))


@app.get("/api/simulations", response_model=list[out.SavedScenario])
def scenarios(db: Db, user: User):
    return [row(s, ("user_id",)) for s in db.scalars(select(Scenario).where(Scenario.user_id == user.id).order_by(Scenario.created_at.desc()))]


@app.get("/api/simulations/{ident}", response_model=out.SavedScenario)
def scenario(ident: str, db: Db, user: User):
    item = get(db, Scenario, ident)
    if item.user_id != user.id:
        raise HTTPException(404, "Scenario not found.")
    return row(item, ("user_id",))


def priority_rows(issues, people, weights=None):
    return sorted([model.priority(i, people.get(i.id, 0), weights) for i in issues if i.status != "Resolved"],
                  key=lambda r: (-r["benefit"], r["cost"], r["id"]))


@app.get("/api/priorities", response_model=list[out.PriorityResult])
def priorities(neighborhood_id: str, db: Db, _user: Reviewer):
    issues, (_, people, _) = data_for(db, neighborhood_id)
    return priority_rows(issues, people)


@app.post("/api/planning/optimize", response_model=out.BudgetPlan)
def planning(data: Budget, db: Db, _user: Reviewer):
    issues, (_, people, _) = data_for(db, data.neighborhood_id)
    available = priority_rows(issues, people, data.weights.model_dump() if data.weights else None)
    required = set(data.mandatory_ids)
    eligible = [row for row in available if not data.categories or row["category"] in data.categories]
    mandatory = [row for row in eligible if row["id"] in required]
    if len(mandatory) != len(required):
        raise HTTPException(422, "Each mandatory repair must belong to an eligible unresolved issue.")
    spent = sum(row["cost"] for row in mandatory)
    if spent > data.budget:
        raise HTTPException(422, "The mandatory repairs exceed the available budget.")
    selected = mandatory + model.optimize([row for row in eligible if row["id"] not in required], data.budget - spent)
    cost = sum(row["cost"] for row in selected)
    selected_ids = {row["id"] for row in selected}
    changes = model.simulate(issues, people, sorted(selected_ids), data.budget)
    return {"selected": selected, "budget": data.budget, "total_cost": cost, "remaining_budget": data.budget - cost,
            "benefit": round(sum(row["benefit"] for row in selected), 3),
            "modeled_improvement": changes["improvement"],
            "excluded": [row for row in available if row["id"] not in selected_ids],
            "explanation": "0/1 knapsack maximizes weighted priority benefit after reserving the illustrative cost of mandatory repairs."}


@app.get("/api/dashboard/overview", response_model=out.DashboardResult)
def overview(neighborhood_id: str, db: Db, _user: Reviewer):
    issues, (reports, people, _) = data_for(db, neighborhood_id)
    stats = model.health(issues, people)
    resolutions = dict(db.execute(select(History.issue_id, History.created_at).join(Issue).where(
        Issue.neighborhood_id == neighborhood_id, History.new_status == "Resolved").order_by(History.created_at)).all())
    resolved = [issue for issue in issues if issue.status == "Resolved"]
    durations = [(resolutions[issue.id] - issue.created_at).total_seconds() / 86400
                 for issue in resolved if issue.id in resolutions]
    return {"total": len(issues), "open": stats["open_count"],
            "total_reports": sum(reports.values()),
            "critical": sum(i.severity == "Critical" and i.status != "Resolved" for i in issues),
            "average_resolution_days": round(sum(durations) / len(durations), 1) if durations else None,
            "illustrative_resolved_cost": sum(model.cost(i) for i in resolved), "resolved": len(issues) - stats["open_count"],
            "high_priority": sum(i.severity in {"High", "Critical"} and i.status != "Resolved" for i in issues),
            "grouped_reports": sum(max(v-1, 0) for v in reports.values()), "health": stats,
            "categories": dict(Counter(i.category for i in issues)),
            "most_reported_categories": dict(Counter({category: sum(reports.get(i.id, 0) for i in issues
                                                                     if i.category == category) for category in model.WEIGHTS})),
            "statuses": dict(Counter(i.status for i in issues)),
            "priorities": priority_rows(issues, people)[:5]}


@app.get("/api/dashboard/analytics", response_model=out.AnalyticsResult)
def analytics(neighborhood_id: str, db: Db, user: Reviewer):
    statistics = overview(neighborhood_id, db, user)
    counts = Counter(item.created_at.date().isoformat() for item in db.scalars(
        select(History).join(Issue).where(Issue.neighborhood_id == neighborhood_id, History.new_status == "Resolved")))
    return {**statistics, "resolution_trend": [{"date": d, "count": counts[d]} for d in sorted(counts)]}


@app.get("/api/notifications", response_model=list[out.NotificationResult])
def notifications(db: Db, user: User):
    return [row(n, ("user_id",)) for n in db.scalars(select(Notification).where(Notification.user_id == user.id)
                                                    .order_by(Notification.created_at.desc()))]


@app.patch("/api/notifications/{ident}/read", response_model=out.NotificationResult)
def mark_read(ident: str, db: Db, user: User):
    item = get(db, Notification, ident)
    if item.user_id != user.id:
        raise HTTPException(404, "Notification not found.")
    item.read_at = item.read_at or now()
    db.commit()
    return row(item, ("user_id",))


class OfflineFrontend(StaticFiles):
    async def get_response(self, path, scope):
        try:
            return await super().get_response(path, scope)
        except StarletteHTTPException as error:
            if error.status_code != 404 or path.startswith(("api/", "assets/")) or Path(path).suffix:
                raise
            return await super().get_response("index.html", scope)


FRONTEND = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if (FRONTEND / "index.html").is_file():
    app.mount("/", OfflineFrontend(directory=FRONTEND, html=True), name="offline-frontend")
