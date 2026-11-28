from datetime import timedelta

from .db import Evidence, History, Issue, Neighborhood, Profile, Report, Zone, now
from .model import COST

NEIGHBORHOOD = "nava-nagar"
CENTER = (17.440, 78.380)
ZONE_NAMES = ["Lakeview", "Market District", "Greenfield", "Sunrise Ward"]
GROUPS = [
    ["Pothole near the school gate", "Broken pavement on Lake Road", "Loose manhole cover", "Cracked crossing by the park", "Road surface damage near the lake", "Pothole beside the service lane"],
    ["Overflowing bins at the market", "Waste beside the bus stop", "Uncollected waste near the loading bay", "Broken light on Bazaar Lane", "Pothole on the market approach", "Water pooling near the shops"],
    ["Streetlight out near Greenfield Park", "Broken light on Garden Street", "Dim streetlights near the playground", "Garbage on the garden path", "Road depression near west crossing", "Leak near the community garden"],
    ["Water leak on Sunrise Avenue", "Leaking pipe near the community hall", "Pothole by Sunrise Junction", "Overflowing bin on Cedar Road", "Streetlight out near the clinic", "Leak along the east walkway"],
]
CATEGORIES = [
    [0, 0, 0, 0, 0, 0], [1, 1, 1, 2, 0, 3], [2, 2, 2, 1, 0, 3], [3, 3, 0, 1, 2, 3],
]


def rectangle(south, west, north, east):
    return [[south, west], [south, east], [north, east], [north, west]]


def seed(db):
    if db.get(Neighborhood, NEIGHBORHOOD):
        seed_expansion(db)
        return
    lat, lng = CENTER
    db.add(Neighborhood(id=NEIGHBORHOOD, name="Nava Nagar", description="Fictional Indian neighborhood · synthetic demonstration records",
                        boundary=rectangle(lat-.007, lng-.009, lat+.007, lng+.009)))
    db.add_all(Profile(id=f"seed-user-{i}", display_name=f"Synthetic resident {i}") for i in range(1, 5))
    db.flush()
    categories = list(COST)
    for zone_index, name in enumerate(ZONE_NAMES):
        north = zone_index < 2
        east = zone_index % 2
        south = lat if north else lat-.007
        west = lng if east else lng-.009
        zone_id = f"zone-{zone_index+1}"
        db.add(Zone(id=zone_id, neighborhood_id=NEIGHBORHOOD, name=name,
                    boundary=rectangle(south, west, south+.007, west+.009)))
        db.flush()
        for item, title in enumerate(GROUPS[zone_index]):
            ident = f"demo-{zone_index * 6 + item + 1:02}"
            created = now() - timedelta(days=6 + item*5 + zone_index*3)
            status = ["Confirmed", "Reported", "In Progress", "Resolved", "Assigned", "Under Review"][item]
            issue = Issue(id=ident, neighborhood_id=NEIGHBORHOOD, zone_id=zone_id, category=categories[CATEGORIES[zone_index][item]],
                          title=title, description=("Large pothole near the school entrance damages the road by the main school gate."
                                                    if ident == "demo-01" else f"{title}. A resident requested an inspection."),
                          landmark=name, latitude=south+.0013+(item//3)*.003 + (item%3)*.0003,
                          longitude=west+.002+(item%3)*.0024+(item//3)*.0004, severity=["High", "Medium", "High", "Low", "Medium", "Low"][item],
                          status=status, context_risk=item == 0 and zone_index in (0, 2), synthetic=True,
                          created_at=created, updated_at=created)
            db.add(issue)
            db.flush()
            for index in range(1, 4 if ident == "demo-01" else 2):
                db.add(Report(issue_id=ident, reporter_id=f"seed-user-{index}", original_description=issue.description,
                              image_path="seed-before.jpg" if ident in ("demo-01", "demo-04") else None, created_at=created))
            db.add(History(issue_id=ident, new_status="Reported", change_reason="Synthetic resident report", created_at=created))
            if status != "Reported":
                db.add(History(issue_id=ident, previous_status="Reported", new_status=status,
                               change_reason="Synthetic workflow event", created_at=created + timedelta(days=4)))
            if ident == "demo-04":
                db.add(Evidence(issue_id=ident, before_image_path="seed-before.jpg", after_image_path="seed-after.jpg",
                                ai_assessment_json={"source": "synthetic", "assessment": "Appears Resolved",
                                                    "visible_changes": "Illustrative resurfaced road sample.",
                                                    "uncertainty": "Synthetic evidence for demonstration."},
                                review_status="Verified by Reviewer", review_reason="Synthetic example", reviewed_at=created + timedelta(days=4)))
    seed_expansion(db)

def seed_expansion(db):
    rows = [
        ("Broken drain grate near Lakeview Park", "Other Infrastructure Issue", "Critical", 17.4431, 78.3764),
        ("Uncollected market-side waste", "Garbage Accumulation", "Medium", 17.4418, 78.3847),
        ("Dark crossing in Greenfield", "Streetlight Failure", "Medium", 17.4350, 78.3751),
        ("Water running along Sunrise footpath", "Water Leakage", "Medium", 17.4354, 78.3845),
    ]
    for i, (title, category, severity, latitude, longitude) in enumerate(rows):
        ident = f"demo-{25+i:02}"
        if db.get(Issue, ident):
            continue
        db.add(Issue(id=ident, neighborhood_id=NEIGHBORHOOD, zone_id=f"zone-{i+1}",
                     title=title, description="Fictional resident report requesting an inspection.",
                     landmark=ZONE_NAMES[i], category=category, severity=severity, latitude=latitude,
                     longitude=longitude, synthetic=True))
        db.flush()
        db.add_all([Report(issue_id=ident, reporter_id="seed-user-4", original_description="Synthetic observation."),
                    History(issue_id=ident, new_status="Reported", change_reason="Synthetic example")])
    db.commit()
