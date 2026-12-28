const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const fs = require("fs");

const {
  generateAvatar,
  validateAssets,
  listPersonas,
  injectTtsAudio,
  injectSttTranscript,
  processSpeechToTextSlot,
  processTextToSpeechSlot,
  validatePersonaAsset,
  PERSONA_REGISTRY,
} = require("../src/controllers/avatarController");

function createMockReqRes(options = {}) {
  const req = {
    body: options.body || {},
    params: options.params || {},
    query: options.query || {},
    headers: options.headers || {},
  };

  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
  };

  return { req, res };
}

test("Avatar Controller - Persona Registry Integrity", () => {
  assert.ok(PERSONA_REGISTRY.salman);
  assert.ok(PERSONA_REGISTRY.srk);
  assert.equal(PERSONA_REGISTRY.salman.displayName, "Salman Khan");
  assert.equal(PERSONA_REGISTRY.srk.displayName, "Shah Rukh Khan");
  assert.equal(PERSONA_REGISTRY.salman.imageFile, "salman.jpg");
  assert.equal(PERSONA_REGISTRY.srk.imageFile, "srk.jpg");
});

test("Avatar Controller - Strict Asset Validation on existing portrait", () => {
  const salmanCheck = validatePersonaAsset(PERSONA_REGISTRY.salman);
  assert.equal(salmanCheck.isValid, true);
  assert.ok(salmanCheck.filePath);
  assert.ok(salmanCheck.fileSize > 0);

  const srkCheck = validatePersonaAsset(PERSONA_REGISTRY.srk);
  assert.equal(srkCheck.isValid, true);
  assert.ok(srkCheck.filePath);
  assert.ok(srkCheck.fileSize > 0);
});

test("Avatar Controller - Strict Asset Validation rejects missing or malformed assets", () => {
  const missingCheck = validatePersonaAsset({
    id: "fictional",
    imageFile: "non_existent_avatar_portrait_12345.jpg",
  });
  assert.equal(missingCheck.isValid, false);
  assert.equal(missingCheck.code, "ASSET_NOT_FOUND");
  assert.ok(missingCheck.error.includes("not found"));

  const nullCheck = validatePersonaAsset(null);
  assert.equal(nullCheck.isValid, false);
  assert.equal(nullCheck.code, "INVALID_PERSONA_CONFIG");
});

test("Avatar Controller - Slot 1: Speech-to-Text (STT) Hook", async () => {
  const directTextResult = await processSpeechToTextSlot({
    text: "Explain HTML5 semantic structure",
  });
  assert.equal(directTextResult.transcript, "Explain HTML5 semantic structure");
  assert.equal(directTextResult.slot, "stt_direct");

  const sampleBuffer = Buffer.from("mock audio binary data");
  const bufferResult = await processSpeechToTextSlot(
    { audioBuffer: sampleBuffer },
    { mockTranscript: "Dynamic Kagana STT transcription output" }
  );
  assert.equal(bufferResult.transcript, "Dynamic Kagana STT transcription output");
  assert.equal(bufferResult.provider, "kagana_stt_pipeline");
  assert.equal(bufferResult.slot, "stt_buffer_transcription");
});

test("Avatar Controller - Slot 2: Text-to-Speech (TTS) Hook", async () => {
  const synthResult = await processTextToSpeechSlot(
    "Swagat nahi karoge hamara?",
    PERSONA_REGISTRY.salman
  );
  assert.ok(synthResult.audioPath);
  assert.ok(synthResult.audioUrl);
  assert.equal(synthResult.format, "wav");
  assert.ok(fs.existsSync(synthResult.audioPath));

  const customTtsBuffer = Buffer.from("custom audio buffer from dipmala");
  const bufferResult = await processTextToSpeechSlot(
    "Swagat nahi karoge hamara?",
    PERSONA_REGISTRY.salman,
    { audioBuffer: customTtsBuffer }
  );
  assert.equal(bufferResult.slot, "tts_buffer_injection");
  assert.equal(bufferResult.source, "dipmala_tts_buffer");
  assert.ok(fs.existsSync(bufferResult.audioPath));
});

test("Avatar Controller - generateAvatar endpoint with Salman Khan", async () => {
  const { req, res } = createMockReqRes({
    body: {
      persona: "salman",
      text: "How does the Node.js event loop work?",
    },
  });

  await generateAvatar(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.persona.id, "salman");
  assert.equal(res.body.data.persona.name, "Salman Khan");
  assert.ok(res.body.data.videoUrl.startsWith("/uploads/avatars/"));
  assert.ok(res.body.data.audioUrl.startsWith("/uploads/temp/"));
  assert.equal(res.body.data.transcript, "How does the Node.js event loop work?");
  assert.ok(res.body.data.pipelineSlots.speechToText);
  assert.ok(res.body.data.pipelineSlots.textToSpeech);
  assert.ok(res.body.data.pipelineSlots.lipSyncAnimation);
});

test("Avatar Controller - generateAvatar endpoint with Shah Rukh Khan", async () => {
  const { req, res } = createMockReqRes({
    body: {
      persona: "srk",
      text: "How does React Virtual DOM diffing work?",
    },
  });

  await generateAvatar(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.persona.id, "srk");
  assert.equal(res.body.data.persona.name, "Shah Rukh Khan");
  assert.ok(res.body.data.videoUrl.startsWith("/uploads/avatars/"));
});

test("Avatar Controller - Rejection of invalid persona", async () => {
  const { req, res } = createMockReqRes({
    body: {
      persona: "unknown_celebrity",
      text: "Hello",
    },
  });

  await generateAvatar(req, res);

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.success, false);
  assert.equal(res.body.code, "INVALID_PERSONA");
});

test("Avatar Controller - validateAssets endpoint", async () => {
  const { req: req1, res: res1 } = createMockReqRes({
    params: { persona: "salman" },
  });
  await validateAssets(req1, res1);
  assert.equal(res1.statusCode, 200);
  assert.equal(res1.body.data.status, "READY");

  const { req: req2, res: res2 } = createMockReqRes({
    params: { persona: "invalid_persona" },
  });
  await validateAssets(req2, res2);
  assert.equal(res2.statusCode, 400);
  assert.equal(res2.body.code, "INVALID_PERSONA");
});

test("Avatar Controller - listPersonas endpoint", async () => {
  const { req, res } = createMockReqRes();
  await listPersonas(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.length, 2);
  assert.ok(res.body.data.some((p) => p.id === "salman" && p.assetReady));
  assert.ok(res.body.data.some((p) => p.id === "srk" && p.assetReady));
});

