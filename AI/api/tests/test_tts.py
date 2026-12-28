import asyncio
import sys
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

API_DIR = Path(__file__).resolve().parent.parent
if str(API_DIR) not in sys.path:
    sys.path.insert(0, str(API_DIR))

from app.api import tts as tts_router_module
from app.services import tts_service


@pytest.fixture
def tts_env(tmp_path, monkeypatch):
    audio_dir = tmp_path / "audio"
    audio_dir.mkdir(parents=True, exist_ok=True)
    monkeypatch.setattr(tts_service, "AUDIO_DIR", audio_dir)

    test_app = FastAPI()
    test_app.include_router(tts_router_module.router, prefix="/api")
    return TestClient(test_app), audio_dir


def test_tts_generate_and_serve_audio_success(tts_env, monkeypatch):
    client, audio_dir = tts_env

    class FakeCommunicate:
        def __init__(self, text, voice):
            self.text = text
            self.voice = voice

        async def save(self, filepath):
            Path(filepath).write_bytes(b"ID3fake-mp3-audio-content")

    monkeypatch.setattr(tts_service.edge_tts, "Communicate", FakeCommunicate)

    response = client.post(
        "/api/tts/generate",
        json={"text": "Hello from the AI Tutor TTS test."},
    )

    assert response.status_code == 200
    data = response.json()
    assert data["text"] == "Hello from the AI Tutor TTS test."
    assert data["message"] == "Audio generated successfully"
    assert data["audio_url"].startswith("/api/audio/")
    assert data["audio_url"].endswith(".mp3")

    audio_res = client.get(data["audio_url"])
    assert audio_res.status_code == 200
    assert audio_res.headers["content-type"] == "audio/mpeg"
    assert audio_res.content == b"ID3fake-mp3-audio-content"

    generated_files = list(audio_dir.glob("*.mp3"))
    assert len(generated_files) == 1


@pytest.mark.parametrize("bad_text", ["", "   ", "\n\t"])
def test_tts_generate_rejects_empty_text(tts_env, bad_text):
    client, _ = tts_env
    response = client.post("/api/tts/generate", json={"text": bad_text})
    assert response.status_code == 400
    assert response.json()["detail"] == "Text cannot be empty"


def test_tts_generate_rejects_too_long_text(tts_env):
    client, audio_dir = tts_env
    too_long = "a" * (tts_service.MAX_TEXT_LENGTH + 1)
    response = client.post("/api/tts/generate", json={"text": too_long})
    assert response.status_code == 400
    assert "maximum allowed length" in response.json()["detail"]
    assert list(audio_dir.glob("*.mp3")) == []


def test_tts_generate_handles_upstream_failure_and_cleans_partial_file(
    tts_env, monkeypatch
):
    client, audio_dir = tts_env

    class FailingCommunicate:
        def __init__(self, text, voice):
            pass

        async def save(self, filepath):
            Path(filepath).write_bytes(b"partial")
            raise RuntimeError("Edge TTS connection dropped")

    monkeypatch.setattr(tts_service.edge_tts, "Communicate", FailingCommunicate)

    response = client.post("/api/tts/generate", json={"text": "Test failure"})
    assert response.status_code == 502
    data = response.json()
    assert data["audio_url"] is None
    assert data["text"] == "Test failure"
    assert "failed" in data["message"].lower()
    assert "Edge TTS connection dropped" not in data["detail"]
    assert list(audio_dir.glob("*.mp3")) == []


def test_tts_generate_handles_empty_audio_file_and_cleans_up(
    tts_env, monkeypatch
):
    client, audio_dir = tts_env

    class EmptyCommunicate:
        def __init__(self, text, voice):
            pass

        async def save(self, filepath):
            Path(filepath).write_bytes(b"")

    monkeypatch.setattr(tts_service.edge_tts, "Communicate", EmptyCommunicate)

    response = client.post("/api/tts/generate", json={"text": "Empty audio test"})
    assert response.status_code == 502
    data = response.json()
    assert data["audio_url"] is None
    assert "empty" in data["detail"].lower()
    assert list(audio_dir.glob("*.mp3")) == []


def test_tts_generate_handles_timeout_and_cleans_up(tts_env, monkeypatch):
    client, audio_dir = tts_env
    monkeypatch.setattr(tts_service, "DEFAULT_TIMEOUT_SECONDS", 0.05)

    class SlowCommunicate:
        def __init__(self, text, voice):
            pass

        async def save(self, filepath):
            Path(filepath).write_bytes(b"partial")
            await asyncio.sleep(1.0)

    monkeypatch.setattr(tts_service.edge_tts, "Communicate", SlowCommunicate)

    response = client.post("/api/tts/generate", json={"text": "Timeout test"})
    assert response.status_code == 504
    data = response.json()
    assert data["audio_url"] is None
    assert "timed out" in data["message"].lower()
    assert list(audio_dir.glob("*.mp3")) == []


def test_tts_generate_rejects_invalid_service_response(tts_env, monkeypatch, tmp_path):
    client, _ = tts_env

    async def returns_none(_text):
        return None

    monkeypatch.setattr(tts_router_module, "generate_audio", returns_none)
    res_none = client.post("/api/tts/generate", json={"text": "Bad service return"})
    assert res_none.status_code == 502
    assert res_none.json()["audio_url"] is None

    outside_file = tmp_path / "outside.mp3"
    outside_file.write_bytes(b"audio")

    async def returns_outside(_text):
        return outside_file

    monkeypatch.setattr(tts_router_module, "generate_audio", returns_outside)
    res_outside = client.post("/api/tts/generate", json={"text": "Outside dir"})
    assert res_outside.status_code == 502
    assert res_outside.json()["audio_url"] is None


def test_tts_generate_handles_unexpected_exception(tts_env, monkeypatch):
    client, _ = tts_env

    async def boom(_text):
        raise KeyError("internal_secret")

    monkeypatch.setattr(tts_router_module, "generate_audio", boom)
    response = client.post("/api/tts/generate", json={"text": "Unexpected error"})
    assert response.status_code == 500
    data = response.json()
    assert data["audio_url"] is None
    assert "internal_secret" not in data["detail"]


def test_get_audio_rejects_missing_empty_and_traversal(tts_env):
    client, audio_dir = tts_env

    empty_file = audio_dir / "empty.mp3"
    empty_file.write_bytes(b"")

    assert client.get("/api/audio/nonexistent.mp3").status_code == 404
    assert client.get("/api/audio/empty.mp3").status_code == 404
    assert client.get("/api/audio/not-audio.txt").status_code == 404
    assert client.get("/api/audio/..%5Csecret.mp3").status_code == 404
    assert client.get("/api/audio/..%2Fsecret.mp3").status_code == 404


def test_generate_audio_service_validation(tts_env):
    _, audio_dir = tts_env

    with pytest.raises(ValueError, match="Text cannot be empty"):
        asyncio.run(tts_service.generate_audio("   "))

    with pytest.raises(ValueError, match="timeout"):
        asyncio.run(tts_service.generate_audio("Hello", timeout=0))

    assert list(audio_dir.glob("*.mp3")) == []

