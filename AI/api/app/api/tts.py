import logging
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel

from app.services import tts_service
from app.services.tts_service import (
    TTSServiceError,
    TTSTimeoutError,
    generate_audio,
)

logger = logging.getLogger(__name__)

router = APIRouter()


class TTSRequest(BaseModel):
    text: str


def _validate_generated_audio(audio_path: object) -> Path:
    if not isinstance(audio_path, Path):
        raise TTSServiceError("TTS service returned an invalid audio response")

    audio_dir = tts_service.AUDIO_DIR.resolve()
    resolved_path = audio_path.resolve()

    if (
        resolved_path.parent != audio_dir
        or resolved_path.suffix.lower() != ".mp3"
        or not resolved_path.is_file()
        or resolved_path.stat().st_size == 0
    ):
        raise TTSServiceError("TTS service returned an invalid or empty audio file")

    return resolved_path


@router.post("/tts/generate")
async def create_audio(request: TTSRequest):
    if not request.text or not request.text.strip():
        raise HTTPException(status_code=400, detail="Text cannot be empty")

    try:
        audio_path = _validate_generated_audio(await generate_audio(request.text))

        return {
            "audio_url": f"/api/audio/{audio_path.name}",
            "text": request.text,
            "message": "Audio generated successfully",
        }

    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    except TTSTimeoutError as exc:
        logger.warning("TTS generation timed out: %s", exc)
        return JSONResponse(
            status_code=504,
            content={
                "audio_url": None,
                "text": request.text,
                "message": "Audio generation timed out. Please use the text response.",
                "detail": str(exc),
            },
        )

    except TTSServiceError as exc:
        logger.error("TTS service error: %s", exc)
        return JSONResponse(
            status_code=502,
            content={
                "audio_url": None,
                "text": request.text,
                "message": "Audio generation failed. Please use the text response.",
                "detail": str(exc),
            },
        )

    except Exception:
        logger.exception("Unexpected error during TTS generation")
        return JSONResponse(
            status_code=500,
            content={
                "audio_url": None,
                "text": request.text,
                "message": "Audio generation failed. Please use the text response.",
                "detail": "Unexpected error during audio generation",
            },
        )


@router.get("/audio/{filename}")
async def get_audio(filename: str):
    if (
        not filename
        or Path(filename).name != filename
        or "/" in filename
        or "\\" in filename
        or Path(filename).suffix.lower() != ".mp3"
    ):
        raise HTTPException(status_code=404, detail="Audio file not found")

    audio_dir = tts_service.AUDIO_DIR.resolve()
    audio_path = (audio_dir / filename).resolve()

    if (
        audio_path.parent != audio_dir
        or not audio_path.is_file()
        or audio_path.stat().st_size == 0
    ):
        raise HTTPException(status_code=404, detail="Audio file not found")

    return FileResponse(
        audio_path,
        media_type="audio/mpeg",
        filename=filename,
    )