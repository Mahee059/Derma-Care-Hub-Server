import express from "express";
import { authMiddleware } from "../middlewares/auth.middleware";
import { getProductRecommendations } from "../controllers/AI.controller";
import {
  analyzeSkin,
  analyzeSkinBase64,
  getAnalysisHistory,
} from "../controllers/skinAnalysis.controller";
import { upload } from "../middlewares/file-uploader.middlwares";

const router = express.Router();

router.use(authMiddleware);

// Existing recommendations
router.get("/recommendations", getProductRecommendations);

// Skin analysis endpoints
router.post("/skin-analysis", upload.single("file"), analyzeSkin);
router.post("/skin-analysis/base64", analyzeSkinBase64);
router.get("/skin-analysis/history", getAnalysisHistory);

export default router;
