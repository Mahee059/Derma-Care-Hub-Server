import express from "express";
import { authMiddleware } from "../middlewares/auth.middleware";
import {
  createNotificationManually,
  deleteNotification,
  getNotifications,
  getUnreadNotificationsCount,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from "../controllers/notification.controller";

const router = express.Router();

//  Protect all routes
router.use(authMiddleware);

// ROUTES 

// static routes
router.get("/unread-count", getUnreadNotificationsCount);
router.patch("/read-all", markAllNotificationsAsRead);

//  Normal routes
router.get("/", getNotifications);
router.post("/", createNotificationManually);

// Dynamic routes LAST
router.patch("/:id/read", markNotificationAsRead);
router.delete("/:id", deleteNotification);

export default router;