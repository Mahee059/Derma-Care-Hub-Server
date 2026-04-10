import express from "express";
import {
  getPatients,
  getPatientDetails,
  getDermatologistStats,
  getRecentActivity,
} from "../controllers/dermatologist.controller";
import { authMiddleware, authorize } from "../middlewares/auth.middleware";

const router = express.Router();

// All routes require authentication and dermatologist role
router.use(authMiddleware);                 
router.use(authorize("DERMATOLOGISTS"));     

// Routes
router.get("/patients", getPatients);                 
router.get("/patients/:id", getPatientDetails);      
router.get("/stats", getDermatologistStats);         
router.get("/activity", getRecentActivity); 

export default router;