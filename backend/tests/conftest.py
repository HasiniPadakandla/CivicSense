from pathlib import Path
import os
from tempfile import TemporaryDirectory

from fastapi.testclient import TestClient
import pytest

test_dir = TemporaryDirectory(prefix="civicsense-test-")
os.environ["DATABASE_URL"] = "sqlite:///" + (Path(test_dir.name) / "test.db").as_posix()
os.environ["DATA_DIR"] = test_dir.name
os.environ["DEMO_MODE"] = "true"
os.environ["DEMO_REVIEWER"] = "true"

from app.main import app, engine, limits
from app.db import Base, settings


@pytest.fixture
def client(monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "civic_model_path", tmp_path / "missing-model.pt")
    monkeypatch.setattr(settings, "sentence_model_directory", tmp_path / "missing-encoder")
    Base.metadata.drop_all(engine)
    limits.clear()
    with TestClient(app) as instance:
        yield instance
    engine.dispose()


@pytest.fixture
def login(client):
    def authenticate(role="citizen"):
        data = client.post(f"/api/auth/demo?role={role}").json()
        return {"Authorization": f"Bearer {data['token']}"}
    return authenticate
