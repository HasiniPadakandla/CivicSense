"""Optionally exercise a real locally trained artifact."""
import os
import socket

import pytest

from app import services
from app.db import settings

MODEL_PATH = settings.civic_model_path


@pytest.mark.skipif(os.getenv("RUN_LOCAL_CLASSIFIER") != "1", reason="Requires locally trained civic weights.")
def test_local_trained_photo_classifier(client, login, monkeypatch):
    assert MODEL_PATH.is_file()
    monkeypatch.setattr(settings, "civic_model_path", MODEL_PATH)

    connect = socket.socket.connect

    def reject_network(sock, address):
        if isinstance(address, tuple) and address[0] not in {"127.0.0.1", "::1", "localhost"}:
            pytest.fail("Offline inference attempted to open an external network connection.")
        return connect(sock, address)

    monkeypatch.setattr(socket.socket, "connect", reject_network)
    blob = services.retrieve_image("seed-before.jpg")
    response = client.post("/api/reports/analyze", headers=login(),
                           files={"photo": ("demo-pothole.jpg", blob, "image/jpeg")})
    assert response.status_code == 200, response.text
    result = response.json()
    assert result["source"] == "local", result["message"]
    assert result["result"]["category"] == "Road Damage"
