import { Request, Response } from "express";
import fetch from "node-fetch";
import FormData from "form-data";
import fs from "fs";
import { db } from "../lib/prisma";
import { SkinConcern } from "@prisma/client";

interface AuthRequest extends Request {
  user?: any;
}

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "http://localhost:8000";

/**
 * Map AI condition names to Prisma SkinConcern enum values.
 * Conditions that don't map directly are stored as-is in the summary.
 */
const CONDITION_TO_CONCERN: Record<string, SkinConcern> = {
  atopic_dermatitis: "SENSITIVITY",
  psoriasis: "REDNESS",
  fungal_infections: "ACNE",
  seborrheic_keratoses: "AGING",
  benign_keratosis: "PIGMENTATION",
  melanocytic_nevi: "PIGMENTATION",
  melanoma: "PIGMENTATION",
  basal_cell_carcinoma: "SENSITIVITY",
  warts_viral: "UNEVEN_TEXTURE",
};

/**
 * POST /api/ai/skin-analysis
 * Accepts image upload, forwards to Python AI service,
 * saves results to DB, returns combined response.
 */
export const analyzeSkin = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user.id;

    if (!req.file) {
      res.status(400).json({ success: false, message: "No image provided" });
      return;
    }

    const includeHeatmap = req.query.heatmap === "true";

    // Forward image to Python AI microservice
    const form = new FormData();
    form.append("file", fs.createReadStream(req.file.path), {
      filename: req.file.originalname,
      contentType: req.file.mimetype,
    });

    const aiUrl = `${AI_SERVICE_URL}/analyze${includeHeatmap ? "?heatmap=true" : ""}`;
    const aiResponse = await fetch(aiUrl, {
      method: "POST",
      body: form,
      headers: form.getHeaders(),
    });

    // Clean up uploaded file
    fs.unlink(req.file.path, () => {});

    if (!aiResponse.ok) {
      const errorText = await aiResponse.text();
      console.error("AI service error:", errorText);
      res.status(502).json({
        success: false,
        message: "AI analysis service unavailable",
      });
      return;
    }

    const analysis = (await aiResponse.json()) as {
      scores: Record<string, number>;
      detected: Record<string, boolean>;
      heatmap?: string;
    };

    // Determine detected concerns as array
    const detectedConcerns = Object.entries(analysis.detected)
      .filter(([, detected]) => detected)
      .map(([condition]) => condition);

    // Map to SkinConcern enum values
    const concernEnums = detectedConcerns
      .map((c) => CONDITION_TO_CONCERN[c])
      .filter((c): c is SkinConcern => c !== undefined);

    // Determine dominant skin condition for summary
    const topCondition = Object.entries(analysis.scores).reduce(
      (max, [key, val]) =>
        val > max.score ? { condition: key, score: val } : max,
      { condition: "none", score: 0 },
    );

    // Save analysis to database
    const savedAnalysis = await db.skinAnalysis.create({
      data: {
        userId,
        imageUrl: "",
        skinType: "NORMAL",
        summary: `AI detected: ${detectedConcerns.length > 0 ? detectedConcerns.join(", ") : "no conditions"} (top: ${topCondition.condition} at ${Math.round(topCondition.score * 100)}%)`,
        confidence: topCondition.score,
        concerns: {
          create: concernEnums.map((concern) => ({ concern })),
        },
      },
      include: { concerns: true },
    });

    res.json({
      success: true,
      analysis: {
        id: savedAnalysis.id,
        scores: analysis.scores,
        detected: analysis.detected,
        heatmap: analysis.heatmap || null,
        summary: savedAnalysis.summary,
        createdAt: savedAnalysis.createdAt,
      },
    });
  } catch (error) {
    console.error("Skin analysis error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to analyze skin image",
    });
  }
};

/**
 * POST /api/ai/skin-analysis/base64
 * Accepts base64 image from webcam, forwards to Python AI service.
 */
export const analyzeSkinBase64 = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user.id;
    const { image, includeHeatmap } = req.body;

    if (!image) {
      res.status(400).json({ success: false, message: "No image provided" });
      return;
    }

    // Forward base64 to Python AI service
    const aiResponse = await fetch(`${AI_SERVICE_URL}/analyze/base64`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        image,
        include_heatmap: includeHeatmap || false,
      }),
    });

    if (!aiResponse.ok) {
      res.status(502).json({
        success: false,
        message: "AI analysis service unavailable",
      });
      return;
    }

    const analysis = (await aiResponse.json()) as {
      scores: Record<string, number>;
      detected: Record<string, boolean>;
      heatmap?: string;
    };

    const detectedConcerns = Object.entries(analysis.detected)
      .filter(([, detected]) => detected)
      .map(([condition]) => condition);

    const concernEnums = detectedConcerns
      .map((c) => CONDITION_TO_CONCERN[c])
      .filter((c): c is SkinConcern => c !== undefined);

    const topCondition = Object.entries(analysis.scores).reduce(
      (max, [key, val]) =>
        val > max.score ? { condition: key, score: val } : max,
      { condition: "none", score: 0 },
    );

    // Save to DB
    const savedAnalysis = await db.skinAnalysis.create({
      data: {
        userId,
        imageUrl: "",
        skinType: "NORMAL",
        summary: `AI detected: ${detectedConcerns.length > 0 ? detectedConcerns.join(", ") : "no conditions"} (top: ${topCondition.condition} at ${Math.round(topCondition.score * 100)}%)`,
        confidence: topCondition.score,
        concerns: {
          create: concernEnums.map((concern) => ({ concern })),
        },
      },
      include: { concerns: true },
    });

    res.json({
      success: true,
      analysis: {
        id: savedAnalysis.id,
        scores: analysis.scores,
        detected: analysis.detected,
        heatmap: analysis.heatmap || null,
        summary: savedAnalysis.summary,
        createdAt: savedAnalysis.createdAt,
      },
    });
  } catch (error) {
    console.error("Skin analysis base64 error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to analyze skin image",
    });
  }
};

/**
 * GET /api/ai/skin-analysis/history
 * Get user's skin analysis history for progress tracking.
 */
export const getAnalysisHistory = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user.id;
    const limit = parseInt(req.query.limit as string) || 20;

    const analyses = await db.skinAnalysis.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: limit,
      include: { concerns: true },
    });

    const mapped = analyses.map((a) => ({
      ...a,
      concerns: a.concerns.map((c) => c.concern),
    }));

    res.json({
      success: true,
      analyses: mapped,
    });
  } catch (error) {
    console.error("Get analysis history error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch analysis history",
    });
  }
};
