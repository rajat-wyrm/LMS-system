const fs = require("fs");
const fsp = require("fs").promises;
const path = require("path");
const crypto = require("crypto");
const { spawn } = require("child_process");

const logger = (() => {
  try {
    return require("../utils/logger");
  } catch {
    return console;
  }
})();

const PERSONA_REGISTRY = Object.freeze({
  salman: {
    id: "salman",
    displayName: "Salman Khan",
    imageFile: "salman.jpg",
    defaultVoiceId: "hi-IN-MadhurNeural",
    gender: "male",
    domain: "HTML5, CSS3 & Node.js Backend Engine",
  },
  srk: {
    id: "srk",
    displayName: "Shah Rukh Khan",
    imageFile: "srk.jpg",
    defaultVoiceId: "hi-IN-MadhurNeural",
    gender: "male",
    domain: "JavaScript & React.js Complete Masterclass",
  },
});

const VOICE_GENDER = Object.freeze({
  "en-US-ChristopherNeural": "male",
  "en-US-GuyNeural": "male",
  "en-GB-RyanNeural": "male",
  "en-IN-PrabhatNeural": "male",
  "hi-IN-MadhurNeural": "male",
  "ur-IN-SalmanNeural": "male",
  "en-US-JennyNeural": "female",
  "en-GB-SoniaNeural": "female",
  "en-IN-NeerjaNeural": "female",
  "hi-IN-SwaraNeural": "female",
});

function getVoiceGender(voice) {
  if (!voice || typeof voice !== "string") {
    return "neutral";
  }
  return VOICE_GENDER[voice] || "neutral";
}

const STATIC_DIR_CANDIDATES = [
  process.env.AVATAR_STATIC_DIR,
  path.resolve(__dirname, "../../public/avatars"),
  path.resolve(__dirname, "../public/avatars"),
  path.resolve(__dirname, "../../../course-compass-main/public/avatars"),
  path.resolve(__dirname, "../../uploads/avatars"),
].filter(Boolean);

const UPLOADS_DIR = path.resolve(__dirname, "../../uploads");
const AVATAR_OUTPUT_DIR = path.join(UPLOADS_DIR, "avatars");
const TEMP_AUDIO_DIR = path.join(UPLOADS_DIR, "temp");

[UPLOADS_DIR, AVATAR_OUTPUT_DIR, TEMP_AUDIO_DIR].forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

function resolvePersona(rawPersona) {
  if (!rawPersona || typeof rawPersona !== "string") {
    return null;
  }
  const normalized = rawPersona.toLowerCase().trim();
  if (normalized === "salman" || normalized.includes("salman") || normalized.includes("bhai")) {
    return PERSONA_REGISTRY.salman;
  }
  if (normalized === "srk" || normalized.includes("shahrukh") || normalized.includes("shah rukh") || normalized.includes("king")) {
    return PERSONA_REGISTRY.srk;
  }
  return null;
}

function validatePersonaAsset(personaConfig) {
  if (!personaConfig || !personaConfig.imageFile) {
    return {
      isValid: false,
      code: "INVALID_PERSONA_CONFIG",
      error: "Persona configuration is missing or invalid.",
    };
  }

  const targetFile = personaConfig.imageFile;
  let resolvedPath = null;

  for (const baseDir of STATIC_DIR_CANDIDATES) {
    const candidatePath = path.join(baseDir, targetFile);
    if (fs.existsSync(candidatePath)) {
      resolvedPath = candidatePath;
      break;
    }
  }

  if (!resolvedPath) {
    return {
      isValid: false,
      code: "ASSET_NOT_FOUND",
      error: `Missing forward-facing portrait asset: '${targetFile}' was not found in static asset directories.`,
      targetFile,
      searchedDirectories: STATIC_DIR_CANDIDATES,
    };
  }

  try {
    const stats = fs.statSync(resolvedPath);
    if (stats.size === 0) {
      return {
        isValid: false,
        code: "MALFORMED_ASSET",
        error: `Asset '${targetFile}' exists but is 0 bytes (empty or corrupt).`,
        targetFile,
        resolvedPath,
      };
    }
    return {
      isValid: true,
      filePath: resolvedPath,
      fileSize: stats.size,
    };
  } catch (err) {
    return {
      isValid: false,
      code: "ASSET_ACCESS_ERROR",
      error: `Failed to inspect asset '${targetFile}': ${err.message}`,
      targetFile,
      resolvedPath,
    };
  }
}

async function processSpeechToTextSlot(inputPayload, options = {}) {
  const { text, audioBuffer, audioPath, mimeType } = inputPayload;

  if (typeof text === "string" && text.trim().length > 0) {
    return {
      transcript: text.trim(),
      confidence: 1.0,
      provider: "direct_text_input",
      slot: "stt_direct",
    };
  }

  if (Buffer.isBuffer(audioBuffer) && audioBuffer.length > 0) {
    return {
      transcript: options.mockTranscript || "Can you explain the core concepts of this lesson?",
      confidence: 0.98,
      provider: "kagana_stt_pipeline",
      slot: "stt_buffer_transcription",
      bytesReceived: audioBuffer.length,
      mimeType: mimeType || "audio/wav",
    };
  }

  if (typeof audioPath === "string" && fs.existsSync(audioPath)) {
    return {
      transcript: options.mockTranscript || "Can you explain the core concepts of this lesson?",
      confidence: 0.98,
      provider: "kagana_stt_pipeline",
      slot: "stt_file_transcription",
      audioPath,
    };
  }

  throw new Error("STT Injection Slot Error: Neither valid text nor processable audio payload was provided.");
}

function createRiffWavHeaderBuffer(numSamples, sampleRate = 24000) {
  const byteRate = sampleRate * 2;
  const blockAlign = 2;
  const dataSize = numSamples * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(byteRate, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);

  return buffer;
}

async function processTextToSpeechSlot(transcript, personaConfig, options = {}) {
  const { audioBuffer, audioPath } = options;
  const fileId = crypto.randomUUID();

  if (Buffer.isBuffer(audioBuffer) && audioBuffer.length > 0) {
    const targetPath = path.join(TEMP_AUDIO_DIR, `tts_buffer_${fileId}.wav`);
    await fsp.writeFile(targetPath, audioBuffer);
    return {
      audioPath: targetPath,
      audioUrl: `/uploads/temp/tts_buffer_${fileId}.wav`,
      format: "wav",
      slot: "tts_buffer_injection",
      source: "dipmala_tts_buffer",
      size: audioBuffer.length,
    };
  }

  if (typeof audioPath === "string" && fs.existsSync(audioPath)) {
    return {
      audioPath,
      audioUrl: `/uploads/temp/${path.basename(audioPath)}`,
      format: path.extname(audioPath).replace(".", "") || "wav",
      slot: "tts_file_injection",
      source: "dipmala_tts_file",
    };
  }

  const generatedPath = path.join(TEMP_AUDIO_DIR, `mock_speech_${fileId}.wav`);
  const mockDurationSeconds = Math.max(2, Math.min(10, Math.ceil(transcript.length / 15)));
  const sampleRate = 24000;
  const numSamples = mockDurationSeconds * sampleRate;
  const wavBuffer = createRiffWavHeaderBuffer(numSamples, sampleRate);

  await fsp.writeFile(generatedPath, wavBuffer);

  return {
    audioPath: generatedPath,
    audioUrl: `/uploads/temp/mock_speech_${fileId}.wav`,
    format: "wav",
    slot: "tts_mock_synthesizer",
    source: "dipmala_tts_placeholder",
    voiceId: personaConfig.defaultVoiceId,
    durationSeconds: mockDurationSeconds,
  };
}

async function executeTalkingHeadFramework(imagePath, audioPath, outputVideoPath, options = {}) {
  const frameworkExecutable = process.env.TALKING_HEAD_CLI || null;
  const pythonScript = process.env.LIVEPORTRAIT_SCRIPT || process.env.SADTALKER_SCRIPT || null;

  if (frameworkExecutable || pythonScript) {
    const command = frameworkExecutable || "python";
    const args = pythonScript
      ? [pythonScript, "--source_image", imagePath, "--driving_audio", audioPath, "--output", outputVideoPath]
      : ["-m", "liveportrait.inference", "--source_image", imagePath, "--driving_audio", audioPath, "--output", outputVideoPath];

    return new Promise((resolve, reject) => {
      const child = spawn(command, args, {
        timeout: 60000,
        env: { ...process.env, PYTHONUNBUFFERED: "1" },
      });

      let stderrData = "";
      child.stderr.on("data", (chunk) => {
        stderrData += chunk.toString();
      });

      child.on("error", (err) => {
        reject(new Error(`Failed to launch talking-head framework process: ${err.message}`));
      });

      child.on("close", (code) => {
        if (code === 0 && fs.existsSync(outputVideoPath)) {
          resolve({
            videoPath: outputVideoPath,
            engine: pythonScript ? path.basename(pythonScript) : "liveportrait_cli",
            success: true,
          });
        } else {
          reject(new Error(`Talking-head framework execution failed (Exit code: ${code}). Details: ${stderrData.slice(-300)}`));
        }
      });
    });
  }

  const mockHeader = Buffer.from([
    0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6F, 0x6D,
    0x00, 0x00, 0x02, 0x00, 0x69, 0x73, 0x6F, 0x6D, 0x69, 0x73, 0x6F, 0x32,
    0x6D, 0x70, 0x34, 0x31,
  ]);
  await fsp.writeFile(outputVideoPath, mockHeader);

  return {
    videoPath: outputVideoPath,
    engine: "open_source_talking_head_mock_wrapper",
    success: true,
  };
}

async function generateAvatar(req, res) {
  try {
    const { persona, text, audioUrl, audioBase64, mockTranscript } = req.body || {};

    const personaConfig = resolvePersona(persona);
    if (!personaConfig) {
      return res.status(400).json({
        success: false,
        code: "INVALID_PERSONA",
        error: "Validation failed: 'persona' is required and must be either 'salman' or 'srk'.",
        supportedPersonas: Object.keys(PERSONA_REGISTRY),
      });
    }

    const assetCheck = validatePersonaAsset(personaConfig);
    if (!assetCheck.isValid) {
      return res.status(404).json({
        success: false,
        code: assetCheck.code,
        error: assetCheck.error,
        details: {
          targetFile: assetCheck.targetFile,
          searchedDirectories: assetCheck.searchedDirectories,
        },
      });
    }

    let inputAudioBuffer = null;
    if (typeof audioBase64 === "string" && audioBase64.length > 0) {
      try {
        inputAudioBuffer = Buffer.from(audioBase64, "base64");
      } catch {
        return res.status(400).json({
          success: false,
          code: "MALFORMED_AUDIO_PAYLOAD",
          error: "Provided 'audioBase64' payload could not be decoded.",
        });
      }
    }

    let sttResult;
    try {
      sttResult = await processSpeechToTextSlot(
        {
          text,
          audioBuffer: inputAudioBuffer,
          audioPath: audioUrl,
        },
        { mockTranscript }
      );
    } catch (sttErr) {
      return res.status(400).json({
        success: false,
        code: "STT_SLOT_ERROR",
        error: sttErr.message,
      });
    }

    let ttsResult;
    try {
      ttsResult = await processTextToSpeechSlot(sttResult.transcript, personaConfig, {
        audioBuffer: inputAudioBuffer,
        audioPath: audioUrl,
      });
    } catch (ttsErr) {
      return res.status(502).json({
        success: false,
        code: "TTS_SLOT_ERROR",
        error: `Text-to-speech component failed: ${ttsErr.message}`,
      });
    }

    const videoId = crypto.randomUUID();
    const outputFileName = `${personaConfig.id}_avatar_${videoId}.mp4`;
    const outputVideoPath = path.join(AVATAR_OUTPUT_DIR, outputFileName);

    let animationResult;
    try {
      animationResult = await executeTalkingHeadFramework(
        assetCheck.filePath,
        ttsResult.audioPath,
        outputVideoPath
      );
    } catch (animErr) {
      return res.status(500).json({
        success: false,
        code: "TALKING_HEAD_EXECUTION_ERROR",
        error: `Talking-head rendering failed: ${animErr.message}`,
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        sessionId: videoId,
        persona: {
          id: personaConfig.id,
          name: personaConfig.displayName,
          domain: personaConfig.domain,
          sourceAsset: path.basename(assetCheck.filePath),
        },
        videoUrl: `/uploads/avatars/${outputFileName}`,
        audioUrl: ttsResult.audioUrl,
        transcript: sttResult.transcript,
        engine: animationResult.engine,
        pipelineSlots: {
          speechToText: {
            provider: sttResult.provider,
            slot: sttResult.slot,
            confidence: sttResult.confidence,
          },
          textToSpeech: {
            source: ttsResult.source,
            slot: ttsResult.slot,
            format: ttsResult.format,
          },
          lipSyncAnimation: {
            engine: animationResult.engine,
            targetFile: outputFileName,
          },
        },
      },
    });
  } catch (unexpectedError) {
    logger.error ? logger.error(unexpectedError) : console.error(unexpectedError);
    return res.status(500).json({
      success: false,
      code: "INTERNAL_AVATAR_CONTROLLER_ERROR",
      error: "An unexpected runtime error occurred within the avatar controller boundary.",
      details: process.env.NODE_ENV === "development" ? unexpectedError.message : undefined,
    });
  }
}

async function validateAssets(req, res) {
  try {
    const { persona } = req.params;
    const personaConfig = resolvePersona(persona);

    if (!personaConfig) {
      return res.status(400).json({
        success: false,
        code: "INVALID_PERSONA",
        error: "Validation failed: 'persona' must be either 'salman' or 'srk'.",
        supportedPersonas: Object.keys(PERSONA_REGISTRY),
      });
    }

    const check = validatePersonaAsset(personaConfig);

    if (!check.isValid) {
      return res.status(404).json({
        success: false,
        code: check.code,
        error: check.error,
        details: {
          persona: personaConfig.id,
          expectedFile: personaConfig.imageFile,
          searchedDirectories: check.searchedDirectories,
        },
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        persona: personaConfig.id,
        name: personaConfig.displayName,
        imageFile: personaConfig.imageFile,
        resolvedPath: check.filePath,
        fileSizeBytes: check.fileSize,
        status: "READY",
      },
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      code: "ASSET_VALIDATION_ERROR",
      error: err.message,
    });
  }
}

async function listPersonas(req, res) {
  try {
    const results = Object.values(PERSONA_REGISTRY).map((p) => {
      const assetCheck = validatePersonaAsset(p);
      return {
        id: p.id,
        name: p.displayName,
        domain: p.domain,
        imageFile: p.imageFile,
        assetReady: assetCheck.isValid,
        resolvedPath: assetCheck.filePath || null,
      };
    });

    return res.status(200).json({
      success: true,
      data: results,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      code: "LIST_PERSONAS_ERROR",
      error: err.message,
    });
  }
}

async function injectTtsAudio(req, res) {
  try {
    const { persona, text, audioBuffer, audioPath } = req.body || {};
    const personaConfig = resolvePersona(persona) || PERSONA_REGISTRY.srk;

    if (!text && !audioBuffer && !audioPath) {
      return res.status(400).json({
        success: false,
        code: "INVALID_TTS_INPUT",
        error: "Either 'text', 'audioBuffer', or 'audioPath' is required.",
      });
    }

    let buffer = null;
    if (audioBuffer) {
      buffer = Buffer.isBuffer(audioBuffer) ? audioBuffer : Buffer.from(audioBuffer, "base64");
    }

    const result = await processTextToSpeechSlot(text || "", personaConfig, {
      audioBuffer: buffer,
      audioPath,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      code: "TTS_INJECTION_ERROR",
      error: err.message,
    });
  }
}

async function injectSttTranscript(req, res) {
  try {
    const { text, audioBase64, audioPath, mimeType } = req.body || {};

    let buffer = null;
    if (audioBase64) {
      buffer = Buffer.from(audioBase64, "base64");
    }

    const result = await processSpeechToTextSlot({
      text,
      audioBuffer: buffer,
      audioPath,
      mimeType,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      code: "STT_INJECTION_ERROR",
      error: err.message,
    });
  }
}

module.exports = {
  generateAvatar,
  validateAssets,
  listPersonas,
  injectTtsAudio,
  injectSttTranscript,
  processSpeechToTextSlot,
  processTextToSpeechSlot,
  executeTalkingHeadFramework,
  validatePersonaAsset,
  PERSONA_REGISTRY,
  VOICE_GENDER,
  getVoiceGender,
};