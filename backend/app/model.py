from collections import Counter
from math import asin, cos, radians, sin, sqrt
import re

from fastapi import HTTPException
from sqlalchemy import select

from .db import Issue, Report, Support, now, settings

WEIGHTS = {"Road Damage": 1.25, "Garbage Accumulation": 1.1, "Streetlight Failure": 0.85,
           "Water Leakage": 1.2, "Other Infrastructure Issue": 1.0}
COST = dict(zip(WEIGHTS, [18000, 6500, 8000, 12500, 10000]))
SEVERITY = {"Low": 1, "Medium": 2, "High": 3, "Critical": 4}
VERSION = "1.1"


def counts(db, issues, model, column):
    from sqlalchemy import func
    return dict(db.execute(select(model.issue_id, column).where(
        model.issue_id.in_([i.id for i in issues])).group_by(model.issue_id)).all())


def facts(db, issues):
    from sqlalchemy import distinct, func
    return (counts(db, issues, Report, func.count(Report.id)),
            counts(db, issues, Report, func.count(distinct(Report.reporter_id))),
            counts(db, issues, Support, func.count(Support.user_id)))


def age(issue):
    return max(0, (now() - issue.created_at).days)


def cost(issue):
    return COST[issue.category] * SEVERITY[issue.severity]


def burden(issue, contributors):
    return (1.25 * SEVERITY[issue.severity] * WEIGHTS[issue.category]
            * (1 + min(age(issue), 90) / 180 + min(max(contributors - 1, 0), 4) * .12
               + .12 * issue.context_risk))


def health(issues, contributors, excluded=()):
    categories = Counter()
    relevant = [i for i in issues if i.status != "Resolved" and i.id not in excluded]
    for issue in relevant:
        categories[issue.category] += burden(issue, contributors.get(issue.id, 0))
    covered = sum(contributors.get(i.id, 0) > 0 for i in issues)
    return {"score": round(max(0, 100 - sum(categories.values())), 1),
            "contributions": {k: round(v, 2) for k, v in categories.items()},
            "category_scores": {key: round(max(0, 100 - categories[key]), 1) for key in WEIGHTS},
            "coverage": "Limited coverage" if covered < 5 else "Reported coverage",
            "covered_issues": covered, "open_count": len(relevant), "version": VERSION,
            "main_issues": [i.title for i in sorted(relevant, key=lambda i: (-burden(i, contributors.get(i.id, 0)), i.id))[:3]],
            "explanation": "Weighted burden from unresolved reports, adjusted for severity, category, age, independent evidence and recorded context."}


DEFAULT_PRIORITY_WEIGHTS = {"severity": 40, "age": 25, "reports": 15, "context": 15, "evidence": 5}


def priority(issue, contributors, weights=None):
    factors = {"severity": SEVERITY[issue.severity] / 4,
               "age": min(age(issue), 90) / 90,
               "reports": min(contributors, 5) / 5,
               "context": int(issue.context_risk),
               "evidence": min(contributors, 2) / 2}
    weights = weights or DEFAULT_PRIORITY_WEIGHTS
    score = 100 * sum(weights[k] * factor for k, factor in factors.items()) / sum(weights.values())
    return {"id": issue.id, "title": issue.title, "category": issue.category, "landmark": issue.landmark,
            "severity": issue.severity, "cost": cost(issue), "benefit": round(score, 3),
            "confidence": "Multiple independent reports" if contributors >= 2 else "Limited corroboration",
            "reason": f"{issue.severity} severity · {age(issue)} days reported · {contributors} independent reporters"
                      + (" · documented sensitive location" if issue.context_risk else "")}


def optimize(rows, budget):
    # Costs are multiples of ₹500, so scaling preserves the exact feasible set.
    cap = min(budget, sum(row["cost"] for row in rows)) // 500
    states = [(0, ())] * (cap + 1)
    for index, row in enumerate(rows):
        weight = row["cost"] // 500
        value = round(row["benefit"] * 1000)
        for capacity in range(cap, weight - 1, -1):
            score, indices = states[capacity - weight]
            if score + value > states[capacity][0]:
                states[capacity] = (score + value, indices + (index,))
    best_capacity = max(range(cap + 1), key=lambda capacity: states[capacity][0])
    return [rows[index] for index in states[best_capacity][1]]


def simulate(issues, contributors, selected_ids, budget):
    active = {i.id: i for i in issues if i.status != "Resolved"}
    selected = list(dict.fromkeys(selected_ids))
    if set(selected) - active.keys():
        raise HTTPException(422, "Only unresolved issues in the selected neighborhood can be modeled.")
    chosen = [active[i] for i in selected]
    total = sum(map(cost, chosen))
    before = health(issues, contributors)
    after = health(issues, contributors, set(selected))
    return {"baseline": before, "simulated": after, "improvement": round(after["score"] - before["score"], 1),
            "selected": [{"id": i.id, "title": i.title, "category": i.category, "cost": cost(i)} for i in chosen],
            "total_cost": total, "budget": budget, "remaining_budget": None if budget is None else budget - total,
            "feasible": budget is None or total <= budget, "resolved_count": len(chosen),
            "category_changes": {k: round(v - after["contributions"].get(k, 0), 2) for k, v in before["contributions"].items()},
            "assumptions": "Selections remove their modeled burden only. Repair costs are illustrative estimates in INR."}


def distance(lat, lng, other_lat, other_lng):
    a, b, dlat, dlng = map(radians, (lat, other_lat, other_lat - lat, other_lng - lng))
    return 12_742_000 * asin(sqrt(min(1, sin(dlat / 2)**2 + cos(a) * cos(b) * sin(dlng / 2)**2)))


def candidates(db, data):
    query = select(Issue).where(Issue.neighborhood_id == data.neighborhood_id, Issue.category == data.category,
                                Issue.status != "Resolved")
    radius = settings.duplicate_radius_m
    query = query.where(Issue.latitude.between(data.latitude - radius/110000, data.latitude + radius/110000))
    return [(i, d) for i in db.scalars(query)
            if (d := distance(i.latitude, i.longitude, data.latitude, data.longitude)) <= radius]


def similarity(left, right):
    denominator = sqrt(sum(v*v for v in left) * sum(v*v for v in right))
    return max(0, min(1, sum(a*b for a, b in zip(left, right)) / denominator)) if denominator else 0


def tokens(value):
    synonyms = {"potholes": "pothole", "damaged": "damage", "outside": "near", "entrance": "gate", "garbage": "waste"}
    return {synonyms.get(t, t) for t in re.findall(r"\w+", value.lower())
            if t not in {"the", "a", "at", "is", "of", "and", "in", "to", "near", "on", "very"}}


def word_overlap(left, right):
    a, b = tokens(left), tokens(right)
    return len(a & b) / max(1, min(len(a), len(b)))


def duplicate_score(semantic, meters, days):
    return .55 * semantic + .30 * (1 - meters / settings.duplicate_radius_m) + .10 + .05 * (1 - min(days, 90)/90)


def matches(db, data, embed):
    nearby = candidates(db, data)
    vector = embed(data.description) if nearby else None
    reports, _, supports = facts(db, [i for i, _ in nearby])
    results = []
    for issue, meters in nearby:
        existing = embed(issue.description) if vector else None
        using_embedding = bool(vector and existing and len(vector) == len(existing))
        semantic = (similarity(vector, existing) if using_embedding else
                    word_overlap(data.description, issue.title + " " + issue.description))
        score = duplicate_score(semantic, meters, age(issue))
        if score >= settings.duplicate_threshold:
            signal = "embedding similarity" if using_embedding else "keyword overlap"
            results.append({"id": issue.id, "title": issue.title, "distance_m": round(meters),
                            "similarity": round(score, 2), "report_count": reports.get(issue.id, 0),
                            "support_count": supports.get(issue.id, 0),
                            "explanation": f"Same category · nearby · {semantic:.0%} {signal}"})
    return sorted(results, key=lambda r: (-r["similarity"], r["distance_m"]))[:5]


def hotspots(issues):
    """Group distinct, unresolved issue records with DBSCAN on great-circle distances."""
    from hashlib import sha256
    import numpy as np
    from sklearn.cluster import DBSCAN

    active = sorted((issue for issue in issues if issue.status != "Resolved"), key=lambda item: item.id)
    if len(active) < settings.hotspot_min_issues:
        return []
    groups = [(None, active)]
    groups.extend((category, [issue for issue in active if issue.category == category])
                  for category in WEIGHTS)
    output = []
    for category, members in groups:
        if len(members) < settings.hotspot_min_issues:
            continue
        coords = np.radians([(issue.latitude, issue.longitude) for issue in members])
        labels = DBSCAN(eps=settings.hotspot_radius_m / 6_371_000, min_samples=settings.hotspot_min_issues,
                        metric="haversine").fit_predict(coords)
        for label in sorted(set(labels) - {-1}):
            points = [issue for issue, group in zip(members, labels) if group == label]
            count = len(points)
            ids = [issue.id for issue in points]
            lat = sum(issue.latitude for issue in points) / count
            lng = sum(issue.longitude for issue in points) / count
            key = sha256((str(category) + ":" + ",".join(ids)).encode()).hexdigest()[:16]
            output.append({"id": key, "category": category, "latitude": round(lat, 4),
                           "longitude": round(lng, 4),
                           "radius_m": max(35, round(max(distance(lat, lng, i.latitude, i.longitude) for i in points))),
                           "issue_ids": ids})
    return output
