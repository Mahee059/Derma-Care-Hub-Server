import express from "express";
import { authMiddleware, authorize } from "../middlewares/auth.middleware";
import {
  approveDermatologist,
  deleteUser,
  getAdminStats,
  getAllUsers,
  getPendingDermatologists,
  updateUserRole
} from "../controllers/admin.controller";

const router = express.Router();

// Protect all admin routes
router.use(authMiddleware);                 
router.use(authorize("ADMIN"));             

// User management
router.get("/users", getAllUsers);
router.delete("/users/:id", deleteUser);
router.patch("/users/:id/role", updateUserRole);

// Admin dashboard
router.get("/stats", getAdminStats);

// Dermatologist approval system
router.get("/pending-dermatologists", getPendingDermatologists);

// Correct PATCH route for approval
router.patch("/dermatologists/:id/approve", approveDermatologist);

export default router;