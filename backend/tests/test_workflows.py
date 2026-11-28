from pathlib import Path

from app import model, services
from app.db import Issue, now

PHOTOS = Path(__file__).parents[1] / "app" / "assets"
HOOD = "nava-nagar"
POINT = {"latitude": 17.4413, "longitude": 78.373}
OBSERVED = "Large pothole near the school entrance by the main school gate."


def photo(name="before"):
    return {"photo": ("evidence.jpg", (PHOTOS / f"seed-{name}.jpg").read_bytes(), "image/jpeg")}


def details(client, headers, ident="demo-01"):
    return client.get(f"/api/issues/{ident}", headers=headers).json()


def test_report_and_duplicate_workflow(client, login):
    headers = login()
    assert client.post("/api/reports/analyze", headers=headers, files={"photo": ("fake.jpg", b"bad", "image/jpeg")}).status_code == 422
    analysis = client.post("/api/reports/analyze", headers=headers, files=photo())
    assert analysis.status_code == 200, analysis.text
    assert analysis.json()["source"] == "manual"
    fields = {"category": "Road Damage", "description": OBSERVED, "landmark": "School gate"}
    for lang, word in [("en", "Road damage"), ("te", "రహదారి"), ("hi", "सड़क")]:
        complaint = client.post("/api/ai/generate-complaint", headers=headers, json={**fields, "language": lang})
        assert word in complaint.json()["title"]
        assert complaint.json()["source"] == "template"
    assert client.post("/api/ai/generate-complaint", headers=headers, json={**fields, "category": "Wrong"}).status_code == 422
    query = {"neighborhood_id": HOOD, "category": "Road Damage", "description": OBSERVED, **POINT}
    matches = client.post("/api/ai/find-duplicates", headers=headers, json=query)
    assert matches.status_code == 200
    assert matches.json()[0]["id"] == "demo-01"
    assert client.get("/api/reports/duplicates", headers=headers, params=query).json() == matches.json()
    assert client.post("/api/ai/find-duplicates", headers=headers, json={**query, "latitude": 17.445}).json() == []
    body = {**query, "title": "School gate road damage", "original_description": OBSERVED,
            "analysis_id": analysis.json()["analysis_id"], "severity": "High", "location_approved": True}
    assert client.post("/api/reports", headers=login(), json=body).status_code == 422
    assert client.post("/api/reports", headers=headers, json={**body, "location_approved": False}).status_code == 422
    assert client.post("/api/reports", headers=headers, json={**body, "join_issue_id": "demo-01"}).status_code == 201
    assert details(client, headers)["report_count"] == 4
    assert client.get("/api/reports/my", headers=headers).json()[0]["issue_id"] == "demo-01"
    anonymous_image = client.get("/api/images/seed-before.jpg")
    assert anonymous_image.status_code == 401
    assert client.get("/api/images/seed-before.jpg", headers=headers).status_code == 200
    analysis = client.post("/api/reports/analyze", headers=headers, files=photo()).json()
    separate = client.post("/api/reports", headers=headers, json={**body, "analysis_id": analysis["analysis_id"]})
    assert separate.status_code == 201, separate.text
    assert details(client, headers, separate.json()["issue_id"])["status"] == "Reported"


def test_support_follow_review_and_audit(client, login):
    citizen, reviewer = login(), login("reviewer")
    for _ in range(2):
        assert client.post("/api/issues/demo-01/support", headers=citizen).status_code == 200
    assert details(client, citizen)["support_count"] == 1
    assert client.post("/api/issues/demo-01/follow", headers=citizen).status_code == 200
    update = {"status":"Assigned","reason":"Crew assigned to review"}
    assert client.patch("/api/issues/demo-01", headers=citizen, json=update).status_code == 403
    assert client.patch("/api/issues/demo-01", headers=reviewer, json={**update,"status":"Resolved"}).status_code == 409
    assert client.patch("/api/issues/demo-01", headers=reviewer, json=update).status_code == 200
    notice = client.get("/api/notifications", headers=citizen).json()[0]
    assert client.patch("/api/notifications/"+notice["id"]+"/read",headers=reviewer).status_code == 404
    assert client.patch("/api/notifications/"+notice["id"]+"/read",headers=citizen).json()["read_at"]
    assert client.post("/api/issues/demo-01/evidence", headers=citizen, files=photo("after")).status_code == 403
    created = client.post("/api/issues/demo-01/evidence", headers=reviewer, files=photo("after"))
    assert created.status_code == 201, created.text
    item = created.json()
    assert item["review_status"] == "Pending Review"
    assert item["ai_assessment_json"]["source"] == "local"
    assert details(client, citizen)["status"] == "Awaiting Verification"
    path = "/api/issues/demo-01/evidence/" + item["id"]
    review = {"resolved":True,"reason":"Human compared the two synthetic photographs."}
    assert client.patch(path, headers=citizen, json=review).status_code == 403
    assert client.patch(path, headers=reviewer, json=review).status_code == 200
    assert details(client, citizen)["status"] == "Resolved"
    assert client.patch(path, headers=reviewer, json=review).status_code == 409
    assert client.get("/api/issues/demo-01/history", headers=citizen).json()[0]["new_status"] == "Resolved"


def test_users_share_a_new_neighborhood_but_reports_stay_in_their_area(client, login):
    location = {"name": "Test neighborhood", "latitude": 12.97542, "longitude": 77.58937}
    url = "/api/neighborhoods"
    assert client.post(url, json=location).status_code == 401
    creator, other_user = login(), login()
    assert client.post(url, headers=creator, json={**location, "longitude": 180}).status_code == 422
    result = client.post(url, headers=creator, json=location)
    assert result.status_code == 201, result.text
    created = result.json()
    ident = created["id"]
    shared = client.get(url, headers=other_user).json()
    assert {hood["id"] for hood in shared} == {HOOD, ident}
    lat = sum(vertex[0] for vertex in created["boundary"]) / 4
    lng = sum(vertex[1] for vertex in created["boundary"]) / 4
    assert (round(lat, 6), round(lng, 6)) == (12.975, 77.589)
    health = client.get(f"{url}/{ident}/health", headers=other_user).json()
    zone_id, = health["zones"]
    assert health["history"][0]["score"] == 100

    analysis = client.post("/api/reports/analyze", headers=other_user, files=photo()).json()
    report = {"neighborhood_id": ident, "category": "Road Damage", "description": OBSERVED,
              "title": "Test report", "original_description": OBSERVED, "severity": "High",
              "analysis_id": analysis["analysis_id"], "location_approved": True}
    assert client.post("/api/reports", headers=other_user, json={**report, **POINT}).status_code == 422
    saved = client.post("/api/reports", headers=other_user, json={**report, "latitude": lat, "longitude": lng})
    assert saved.status_code == 201, saved.text
    new_issues = client.get("/api/issues", headers=creator, params={"neighborhood_id": ident}).json()
    assert [(issue["id"], issue["zone_id"]) for issue in new_issues] == [(saved.json()["issue_id"], zone_id)]
    demo_issues = client.get("/api/issues", headers=creator, params={"neighborhood_id": HOOD}).json()
    assert all(issue["id"] != saved.json()["issue_id"] for issue in demo_issues)


def test_health_simulation_budget_and_private_saves(client, login):
    citizen, reviewer = login(), login("reviewer")
    health_url = f"/api/neighborhoods/{HOOD}/health"
    before = client.get(health_url, headers=citizen).json()
    assert 0 < before["score"] < 100
    assert len(before["zones"]) == 4
    base = {"neighborhood_id": HOOD, "selected_issue_ids": ["demo-01"], "budget": 1000}
    result = client.post("/api/simulations/run", headers=citizen, json=base).json()
    assert result["baseline"]["score"] == before["score"]
    assert result["simulated"]["score"] > before["score"]
    assert result["remaining_budget"] < 0 and not result["feasible"]
    assert details(client, citizen)["status"] == "Confirmed"
    save = client.post("/api/simulations/save", headers=citizen, json={**base, "name": "School repair"})
    assert save.status_code == 201
    assert client.get("/api/simulations/"+save.json()["id"], headers=reviewer).status_code == 404
    assert client.post("/api/simulations/run", headers=citizen, json={**base, "selected_issue_ids":["demo-04"]}).status_code == 422
    plan = client.post("/api/planning/optimize", headers=reviewer, json={"neighborhood_id": HOOD,"budget": 50000}).json()
    assert plan["total_cost"] <= 50000 and plan["selected"]
    stats = client.get(f"/api/dashboard/overview?neighborhood_id={HOOD}",headers=reviewer).json()
    assert stats["total"] == 28 and stats["open"] == before["open_count"]


def test_deterministic_boundaries_and_optimizer():
    assert model.health([], {})["coverage"] == "Limited coverage"
    assert model.health([], {})["score"] == 100
    issues = [Issue(id=str(i),category="Road Damage",severity="High",status="Reported",context_risk=False,created_at=now(),title="Test") for i in range(30)]
    assert model.health(issues, {})["score"] == 0
    assert model.burden(issues[0], 5) == model.burden(issues[0], 100)
    fixtures = [{"cost":4000,"benefit":8}, {"cost":3000,"benefit":7}, {"cost":3000,"benefit":7}]
    assert model.optimize(fixtures, 6000) == fixtures[1:]
    assert model.similarity([1,0],[1,0]) == 1
    assert model.similarity([1,0],[0,1]) == 0


def test_local_prediction_and_existing_image_fallback(client, login, monkeypatch):
    monkeypatch.setattr(services, "classify", lambda blob: ({"category": "Road Damage", "confidence": 0.84}, "Review prediction."))
    result = client.post("/api/reports/analyze", headers=login(), files=photo()).json()
    assert result["source"] == "local" and result["result"]["confidence"] == 0.84
    monkeypatch.setattr(services, "classify", lambda blob: (None, "Weights unavailable."))
    result = client.post("/api/reports/analyze", headers=login(), files=photo()).json()
    assert result["result"] is None


def test_local_accounts_and_hotspots(client):
    data = {"name": "Nava Resident", "email": "NAVA@example.com", "password": "local-test-passphrase"}
    registered = client.post("/api/auth/register", json=data)
    assert registered.status_code == 201
    assert "password" not in registered.text
    assert client.post("/api/auth/register", json=data).status_code == 409
    assert client.post("/api/auth/login", json={"email": data["email"], "password": "bad"}).status_code == 401
    logged = client.post("/api/auth/login", json={"email": "nava@example.com", "password": data["password"]})
    assert logged.status_code == 200
    headers = {"Authorization": "Bearer " + logged.json()["token"]}
    assert client.get("/api/profile", headers=headers).json()["role"] == "citizen"
    hotspots = client.get("/api/neighborhoods/nava-nagar/hotspots", headers=headers)
    assert hotspots.status_code == 200 and hotspots.json()
    for group in hotspots.json():
        assert len(group["issue_ids"]) == len(set(group["issue_ids"])) >= 3
    assert client.get("/api/priorities", params={"neighborhood_id":"nava-nagar"}, headers=headers).status_code == 403


def test_photo_comparison_measures_structure():
    result = services.verify(photo()["photo"][1], photo()["photo"][1])
    assert result["source"] == "local"
    assert "100%" in result["visible_changes"]
    assert result["assessment"] == "Possible Unresolved Issue"


def test_mandatory_repairs_and_citizen_reopening(client, login):
    reviewer = login("reviewer")
    url = "/api/planning/optimize"
    options = {"neighborhood_id": HOOD, "budget": 54000, "categories": ["Road Damage"],
               "mandatory_ids": ["demo-01"], "weights": {"severity": 100, "age": 0, "reports": 0,
                                                           "context": 0, "evidence": 0}}
    result = client.post(url, headers=reviewer, json=options)
    assert result.status_code == 200, result.text
    plan = result.json()
    assert [item["id"] for item in plan["selected"]] == ["demo-01"]
    assert plan["total_cost"] == 54000 and plan["remaining_budget"] == 0
    assert plan["modeled_improvement"] > 0
    assert client.post(url, headers=reviewer, json={**options, "budget": 53999}).status_code == 422

    citizen = login()
    body = {"reason": "New evidence shows the issue has returned."}
    reopened = client.post("/api/issues/demo-04/reopen", data=body, files=photo(), headers=citizen)
    assert reopened.status_code == 200, reopened.text
    assert reopened.json()["status"] == "Reopened"
    assert client.get("/api/issues/demo-04/history", headers=citizen).json()[0]["change_reason"] == body["reason"]
    assert client.post("/api/issues/demo-04/reopen", data=body, files=photo(), headers=citizen).status_code == 409
