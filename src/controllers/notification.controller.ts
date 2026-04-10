import { Request, Response } from "express";
import { db } from "../lib/prisma";
import { NotificationType } from "@prisma/client";

interface AuthRequest extends Request {
  user?: { id: string };
}

// ------------------- GET NOTIFICATIONS -------------------
export const getNotifications = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const userId = req.user.id;

    const notifications = await db.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });

    return res.json({
      success: true,
      notifications,
    });
  } catch (error: any) {
    console.error("Get notifications error 👉", error);
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ------------------- CREATE NOTIFICATION (POST) -------------------
export const createNotificationManually = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const { userId, type, title, message } = req.body;

    if (!userId || !type || !title || !message) {
      return res.status(400).json({
        success: false,
        message: "All fields are required",
      });
    }

    // ✅ Check user exists
    const user = await db.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const notification = await db.notification.create({
      data: {
        userId,
        type,
        title,
        message,
      },
    });

    return res.status(201).json({
      success: true,
      notification,
    });
  } catch (error: any) {
    console.error("Create notification error 👉", error);
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ------------------- MARK ONE AS READ -------------------
export const markNotificationAsRead = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const { id } = req.params;
    const userId = req.user.id;

    const notification = await db.notification.findFirst({
      where: { id, userId },
    });

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Notification not found",
      });
    }

    await db.notification.update({
      where: { id },
      data: { read: true },
    });

    return res.json({
      success: true,
      message: "Notification marked as read",
    });
  } catch (error: any) {
    console.error("Mark read error 👉", error);
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ------------------- MARK ALL AS READ -------------------
export const markAllNotificationsAsRead = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const userId = req.user.id;

    await db.notification.updateMany({
      where: { userId, read: false },
      data: { read: true },
    });

    return res.json({
      success: true,
      message: "All notifications marked as read",
    });
  } catch (error: any) {
    console.error("Mark all error 👉", error);
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ------------------- DELETE -------------------
export const deleteNotification = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const { id } = req.params;
    const userId = req.user.id;

    const notification = await db.notification.findFirst({
      where: { id, userId },
    });

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Notification not found",
      });
    }

    await db.notification.delete({
      where: { id },
    });

    return res.json({
      success: true,
      message: "Notification deleted successfully",
    });
  } catch (error: any) {
    console.error("Delete error 👉", error);
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ------------------- UNREAD COUNT -------------------
export const getUnreadNotificationsCount = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const userId = req.user.id;

    const count = await db.notification.count({
      where: { userId, read: false },
    });

    return res.json({
      success: true,
      count,
    });
  } catch (error: any) {
    console.error("Count error 👉", error);
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// INTERNAL FUNCTION 
export const createNotification = async (
  userId: string,
  type: NotificationType,
  title: string,
  message: string
) => {
  try {
    await db.notification.create({
      data: {
        userId,
        type,
        title,
        message,
      },
    });
  } catch (error) {
    console.error("Auto create notification error 👉", error);
  }
};