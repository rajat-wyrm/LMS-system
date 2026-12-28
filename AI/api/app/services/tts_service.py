import asyncio
import logging
import os
import time
import uuid
from pathlib import Path
from typing import Optional
import edge_tts

logger = logging.getLogger(__name__)

AUDIO_DIR = Path(__file__).resolve().parents[2] / "data" / "audio"
AUDIO_DIR.mkdir(parents=True, exist_ok=True)

PERSONA_PROSODY = {
    "salman": {"voice": "ur-IN-SalmanNeural", "pitch": "-6Hz", "rate": "-5%"},
    "bhaijaan": {"voice": "ur-IN-SalmanNeural", "pitch": "-6Hz", "rate": "-5%"},
    "srk": {"voice": "en-IN-PrabhatNeural", "pitch": "+3Hz", "rate": "+1%"},
    "shahrukh": {"voice": "en-IN-PrabhatNeural", "pitch": "+3Hz", "rate": "+1%"},
    "feynman": {"voice": "en-US-ChristopherNeural", "pitch": "+0Hz", "rate": "+0%"},
    "lovelace": {"voice": "en-US-JennyNeural", "pitch": "+0Hz", "rate": "+0%"},
    "default": {"voice": "en-IN-PrabhatNeural", "pitch": "+0Hz", "rate": "+0%"},
}


def _prune_old_audio(max_age_seconds: int = 7200) -> None:
    """Remove temporary generated MP3 files older than max_age_seconds."""
    now = time.time()
    try:
        for entry in AUDIO_DIR.iterdir():
            if not entry.is_file() or entry.suffix.lower() != ".mp3":
                continue
            if entry.name == "salman_voice_sample.mp3":
                continue
            if now - entry.stat().st_mtime > max_age_seconds:
                entry.unlink(missing_ok=True)
    except Exception as exc:
        logger.debug("Audio pruning skipped: %s", exc)


async def _try_elevenlabs_clone(text: str, persona_key: str, filepath: Path) -> bool:
    api_key = os.getenv("ELEVENLABS_API_KEY", "").strip()
    if not api_key:
        return False
    voice_env = {
        "salman": os.getenv("ELEVENLABS_SALMAN_VOICE_ID", "").strip(),
        "bhaijaan": os.getenv("ELEVENLABS_SALMAN_VOICE_ID", "").strip(),
        "srk": os.getenv("ELEVENLABS_SRK_VOICE_ID", "").strip(),
        "shahrukh": os.getenv("ELEVENLABS_SRK_VOICE_ID", "").strip(),
    }.get(persona_key, "")
    if not voice_env:
        return False
    try:
        import httpx
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                f"https://api.elevenlabs.io/v1/text-to-speech/{voice_env}",
                headers={"xi-api-key": api_key, "Content-Type": "application/json"},
                json={"text": text, "model_id": "eleven_multilingual_v2"},
            )
            if resp.status_code == 200 and len(resp.content) > 500:
                filepath.write_bytes(resp.content)
                return True
    except Exception as exc:
        logger.warning("ElevenLabs voice synthesis fallback: %s", exc)
    return False


async def generate_audio(
    text: str,
    voice_id: Optional[str] = None,
    persona: str = "default",
) -> Path:
    """Synthesize speech MP3/WAV file using ElevenLabs/RVC cloning when available, else Edge-TTS."""
    if not text or not text.strip():
        raise ValueError("Text cannot be empty")

    _prune_old_audio()

    persona_key = (persona or "default").lower()
    profile = PERSONA_PROSODY.get(persona_key, PERSONA_PROSODY["default"])
    resolved_voice = voice_id or profile["voice"]
    filename = f"tutor_{uuid.uuid4().hex[:12]}.mp3"
    filepath = AUDIO_DIR / filename

    clean_text = text.strip()
    if await _try_elevenlabs_clone(clean_text, persona_key, filepath):
        return filepath

    communicate = edge_tts.Communicate(
        clean_text,
        voice=resolved_voice,
        pitch=profile["pitch"],
        rate=profile["rate"],
    )
    await communicate.save(str(filepath))

    try:
        import importlib.util
        if importlib.util.find_spec("rvc_python") is not None:
            from app.services.rvc_service import rvc_service
            if rvc_service.is_model_available(persona_key):
                rvc_out = AUDIO_DIR / f"rvc_{filename}.wav"
                converted = await rvc_service.convert_voice(str(filepath), str(rvc_out), persona_key)
                if converted and rvc_out.exists() and rvc_out.stat().st_size > 1000:
                    filepath.unlink(missing_ok=True)
                    return rvc_out
    except Exception as exc:
        logger.debug("Local RVC conversion skipped: %s", exc)

    return filepath


class TTSService:
    """Wrapper providing relative API audio URLs for tutor endpoints."""

    async def generate_audio(
        self,
        text: str,
        voice_id: Optional[str] = None,
        persona: str = "default",
    ) -> Optional[str]:
        try:
            filepath = await generate_audio(text, voice_id=voice_id, persona=persona)
            return f"/api/audio/{filepath.name}"
        except Exception as exc:
            logger.warning("TTS audio generation failed: %s", exc)
            return None

    def generate_audio_sync(
        self,
        text: str,
        voice_id: Optional[str] = None,
        persona: str = "default",
    ) -> Optional[str]:
        try:
            return asyncio.run(self.generate_audio(text, voice_id=voice_id, persona=persona))
        except RuntimeError:
            return None


tts_service = TTSService()
