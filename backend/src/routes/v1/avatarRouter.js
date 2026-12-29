const express = require("express");
const {
  generateAvatar,
  validateAssets,
  listPersonas,
  injectTtsAudio,
  injectSttTranscript,
} = require("../../controllers/avatarController");

const router = express.Router();

router.get("/personas", listPersonas);
router.get("/validate/:persona", validateAssets);
router.post("/generate", generateAvatar);
router.post("/tts", injectTtsAudio);
router.post("/stt", injectSttTranscript);

module.exports = router;

