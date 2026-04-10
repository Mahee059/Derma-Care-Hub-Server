import express from "express";
import { authMiddleware } from "../middlewares/auth.middleware";
import { createAppointment, deleteAppointment, getAppointments, updateAppointmentStatus } from "../controllers/appointment.controller";


const router = express.Router();

router.use(authMiddleware);

router.get("/", getAppointments);
router.post("/", createAppointment);
router.patch("/:id/status", updateAppointmentStatus);
router.delete("/:id", deleteAppointment);

export default router;