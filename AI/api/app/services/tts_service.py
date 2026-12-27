import asyncio
import logging
import os
import uuid
from pathlib import Path
from typing import Optional

import edge_tts

logger = logging.getLogger(__name__)

AUDIO_DIR = Path(__file__).resolve().parents[2] / "data" / "audio"
AUDIO_DIR.mkdir(parents=True, exist_ok=True)

DEFAULT_VOICE = os.getenv("TTS_VOICE", "en-US-AriaNeural")
DEFAULT_TIMEOUT_SECONDS = float(os.getenv("TTS_TIMEOUT_SECONDS", "30"))
MAX_TEXT_LENGTH = int(os.getenv("TTS_MAX_TEXT_LENGTH", "5000"))


class TTSServiceError(Exception):
    """Raised when the TTS service fails to generate valid audio."""


class TTSTimeoutError(TTSServiceError):
    """Raised when the TTS service times out during audio generation."""


def _cleanup_file(filepath: Path) -> None:
    try:
        if filepath.exists():
            filepath.unlink()
    except OSError:
        logger.warning("Failed to remove incomplete TTS file: %s", filepath.name)


async def generate_audio(
    text: str,
    voice: Optional[str] = None,
    timeout: Optional[float] = None,
) -> Path:
    if not isinstance(text, str) or not text.strip():
        raise ValueError("Text cannot be empty")

    cleaned_text = text.strip()
    if len(cleaned_text) > MAX_TEXT_LENGTH:
        raise ValueError(
            f"Text exceeds maximum allowed length of {MAX_TEXT_LENGTH} characters"
        )

    effective_voice = (voice or DEFAULT_VOICE).strip() or DEFAULT_VOICE
    effective_timeout = DEFAULT_TIMEOUT_SECONDS if timeout is None else timeout
    if effective_timeout <= 0:
        raise ValueError("TTS timeout must be greater than zero")

    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4()}.mp3"
    filepath = AUDIO_DIR / filename

    try:
        communicate = edge_tts.Communicate(
            cleaned_text,
            voice=effective_voice,
        )
        await asyncio.wait_for(
            communicate.save(str(filepath)),
            timeout=effective_timeout,
        )
    except asyncio.TimeoutError as exc:
        _cleanup_file(filepath)
        logger.warning(
            "Edge TTS timed out after %.1fs for voice '%s'",
            effective_timeout,
            effective_voice,
        )
        raise TTSTimeoutError(
            "TTS service timed out while generating audio"
        ) from exc
    except Exception as exc:
        _cleanup_file(filepath)
        logger.exception("Edge TTS failed for voice '%s'", effective_voice)
        raise TTSServiceError("TTS service failed to generate audio") from exc

    if not filepath.is_file() or filepath.stat().st_size == 0:
        _cleanup_file(filepath)
        logger.error("Edge TTS produced an empty or missing file: %s", filename)
        raise TTSServiceError("TTS service returned empty audio")

    return filepath
