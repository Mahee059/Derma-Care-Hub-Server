import { Request, Response } from "express";
import { db } from "../lib/prisma";
import { SkinConcern } from "@prisma/client";
import fs from "fs";
import cloudinary from "../config/cloudinary.config";

interface AuthRequest extends Request {
  user?: any;
}

// ================= GET LOGS =================
export const getLogs = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user.id;

    const logs = await db.progressLog.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });

    res.status(200).json({
      success: true,
      logs,
    });
  } catch (error) {
    console.error("Get logs error:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

// ================= CREATE LOG =================
export const createLog = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const { notes, concerns, rating } = req.body;

    if (!concerns || !rating) {
      return res.status(400).json({
        success: false,
        message: "Concerns and rating are required",
      });
    }

    // ✅ FIX: Convert concerns to ENUM format
    const formattedConcern = concerns
      .trim()
      .toUpperCase()
      .replace(/ /g, "_");

    if (!Object.values(SkinConcern).includes(formattedConcern)) {
      return res.status(400).json({
        success: false,
        message: `Invalid concern. Allowed values: ${Object.values(
          SkinConcern
        ).join(", ")}`,
      });
    }

    let imageUrl: string | null = null;

    if (req.file) {
      try {
        const result = await cloudinary.uploader.upload(req.file.path);
        imageUrl = result.secure_url;

        // delete temp file
        fs.unlinkSync(req.file.path);
      } catch (uploadError) {
        console.error("Image upload error:", uploadError);

        if (req.file) {
          fs.unlinkSync(req.file.path);
        }

        return res.status(500).json({
          success: false,
          message: "Image upload failed",
        });
      }
    }

    const log = await db.progressLog.create({
      data: {
        userId,
        imageUrl,
        notes: notes || "",
        concerns: formattedConcern as SkinConcern, // ✅ FIXED
        rating: Number(rating),
      },
    });

    res.status(201).json({
      success: true,
      log,
    });
  } catch (error) {
    console.error("Create log error:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

// ================= DELETE LOG =================
export const deleteLog = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const log = await db.progressLog.findUnique({
      where: { id },
    });

    if (!log) {
      return res.status(404).json({
        success: false,
        message: "Log not found",
      });
    }

    if (log.userId !== userId) {
      return res.status(403).json({
        success: false,
        message: "Not authorized to delete this log",
      });
    }

    // delete image from cloudinary
    if (log.imageUrl) {
      try {
        const publicId = log.imageUrl.split("/").pop()?.split(".")[0];
        if (publicId) {
          await cloudinary.uploader.destroy(publicId);
        }
      } catch (deleteError) {
        console.error("Cloudinary delete error:", deleteError);
      }
    }

    await db.progressLog.delete({
      where: { id },
    });

    res.status(200).json({
      success: true,
      message: "Log deleted successfully",
    });
  } catch (error) {
    console.error("Delete log error:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

// ================= GET COMPARISON =================
export const getComparison = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user.id;
    const { fromDate, toDate } = req.query;

    if (!fromDate || !toDate) {
      return res.status(400).json({
        success: false,
        message: "From and to dates are required",
      });
    }

    const [beforeLog, afterLog] = await Promise.all([
      db.progressLog.findFirst({
        where: {
          userId,
          createdAt: {
            gte: new Date(fromDate as string),
          },
        },
        orderBy: { createdAt: "asc" },
      }),
      db.progressLog.findFirst({
        where: {
          userId,
          createdAt: {
            lte: new Date(toDate as string),
          },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    if (!beforeLog || !afterLog) {
      return res.status(404).json({
        success: false,
        message: "Not enough data for comparison",
      });
    }

    const improvementPercentage =
      ((afterLog.rating - beforeLog.rating) / beforeLog.rating) * 100;

    res.status(200).json({
      success: true,
      comparison: {
        before: beforeLog,
        after: afterLog,
        improvementPercentage,
      },
    });
  } catch (error) {
    console.error("Get comparison error:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};