import argparse
from datetime import timedelta

from sqlalchemy import select

from .services import remove_image

from .db import AnalysisJob, Credential, Profile, Session, now
from .seed import seed


def main():
    parser = argparse.ArgumentParser(description="Provision a CivicSense workspace.")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--demo-data", action="store_true")
    group.add_argument("--reviewer", metavar="EMAIL")
    group.add_argument("--expire-uploads", action="store_true")
    args = parser.parse_args()
    with Session() as db:
        if args.demo_data:
            seed(db)
        elif args.expire_uploads:
            jobs = select(AnalysisJob).where(AnalysisJob.created_at < now() - timedelta(days=1)).with_for_update()
            for job in db.scalars(jobs):
                remove_image(job.image_path)
                db.delete(job)
            db.commit()
        else:
            account = db.scalar(select(Credential).where(Credential.email == args.reviewer.strip().casefold()))
            user = db.get(Profile, account.profile_id) if account else None
            if not user:
                parser.error("Register the local account before assigning a reviewer role.")
            user.role = "reviewer"
            db.commit()


if __name__ == "__main__":
    main()
