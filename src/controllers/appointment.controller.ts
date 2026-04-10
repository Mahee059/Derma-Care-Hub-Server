import { Request, Response } from "express";
import { db } from "../lib/prisma";
import { AppointmentStatus } from "@prisma/client";
import { createNotification } from "./notification.controller";


interface AuthRequest extends Request {
  user?: { id: string; role: string };
}

//  GET APPOINTMENTS 
export const getAppointments = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const userId = req.user.id;
    const role = req.user.role;

    const appointments = await db.appointment.findMany({
      where: role === "DERMATOLOGIST" ? { dermatologistId: userId } : { userId },
      include: {
        user: { select: { id: true, name: true, email: true } },
        dermatologist: { select: { id: true, name: true, email: true } },
      },
      orderBy: { date: "asc" },
    });

    return res.json({ success: true, appointments });
  } catch (error: any) {
    console.error("Get appointments error 👉", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// CREATE APPOINTMENT 
export const createAppointment = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const userId = req.user.id;
    const { dermatologistId, date, notes } = req.body;

    if (!dermatologistId || !date) {
      return res.status(400).json({ success: false, message: "Dermatologist ID and date are required" });
    }

    // Check dermatologist exists
    const dermatologist = await db.user.findUnique({ where: { id: dermatologistId } });
    if (!dermatologist) {
      return res.status(400).json({ success: false, message: "Invalid dermatologist ID" });
    }

    const appointment = await db.appointment.create({
      data: { userId, dermatologistId, date: new Date(date), notes: notes || "" },
      include: { dermatologist: true },
    });

    //  Send notification to dermatologist
    await createNotification(
      dermatologistId,
      "APPOINTMENT",
      "New Appointment Request",
      `You have a new appointment on ${new Date(date).toLocaleDateString()}`
    );

    return res.status(201).json({ success: true, appointment });
  } catch (error: any) {
    console.error("Create appointment error 👉", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// UPDATE APPOINTMENT STATUS 
export const updateAppointmentStatus = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const { id } = req.params;
    const { status } = req.body;
    const userId = req.user.id;

    if (!Object.values(AppointmentStatus).includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Valid values: ${Object.values(AppointmentStatus).join(", ")}`,
      });
    }

    const appointment = await db.appointment.findFirst({
      where: { id, OR: [{ userId }, { dermatologistId: userId }] },
      include: { user: true, dermatologist: true },
    });

    if (!appointment) {
      return res.status(404).json({ success: false, message: "Appointment not found" });
    }

    const updated = await db.appointment.update({ where: { id }, data: { status } });

    // 🔔 Notifications
    if (appointment.user) {
      await createNotification(
        appointment.user.id,
        "APPOINTMENT",
        `Appointment ${status}`,
        `Your appointment with Dr. ${appointment.dermatologist?.name || "N/A"} has been ${status}`
      );
    }
    if (appointment.dermatologist) {
      await createNotification(
        appointment.dermatologist.id,
        "APPOINTMENT",
        `Appointment ${status}`,
        `Appointment with ${appointment.user?.name || "a user"} has been ${status}`
      );
    }

    return res.json({ success: true, appointment: updated });
  } catch (error: any) {
    console.error("Update appointment error 👉", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// DELETE APPOINTMENT 
export const deleteAppointment = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const { id } = req.params;
    const userId = req.user.id;

    const appointment = await db.appointment.findFirst({
      where: { id, OR: [{ userId }, { dermatologistId: userId }] },
      include: { user: true, dermatologist: true },
    });

    if (!appointment) {
      return res.status(404).json({ success: false, message: "Appointment not found" });
    }

    await db.appointment.delete({ where: { id } });

    // Send cancellation notifications
    if (appointment.user) {
      await createNotification(
        appointment.user.id,
        "APPOINTMENT",
        "Appointment Cancelled",
        `Your appointment on ${appointment.date.toLocaleDateString()} has been cancelled`
      );
    }
    if (appointment.dermatologist) {
      await createNotification(
        appointment.dermatologist.id,
        "APPOINTMENT",
        "Appointment Cancelled",
        `Appointment with ${appointment.user?.name || "a user"} has been cancelled`
      );
    }

    return res.json({ success: true, message: "Appointment deleted successfully" });
  } catch (error: any) {
    console.error("Delete appointment error 👉", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};