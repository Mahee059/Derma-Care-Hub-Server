import { Request, Response } from "express";
import { db } from "../lib/prisma";
import bcrypt from "bcrypt";
import type { Prisma } from "@prisma/client";
import { sendRegistrationConfirmationEmail } from "../config/email";
import generateToken from "../utils/jwt";
import { v4 as uuidv4 } from "uuid";

interface AuthRequest extends Request {
  user?: any;
}

// REGISTER USER
export const registerUser = async (req: Request, res: Response) => {
  const { name, email, password, phone, role, image } = req.body;

  if (!name || !email || !password || !phone || !role) {
    return res.status(400).json({ success: false, message: "Missing details" });
  }

  const allowedRoles = ["USER", "DERMATOLOGISTS", "ADMIN"];
  if (!allowedRoles.includes(role)) {
    return res.status(400).json({ success: false, message: "Invalid role" });
  }

  try {
    // Check existing email
    if (await db.user.findUnique({ where: { email } })) {
      return res
        .status(401)
        .json({ success: false, message: "Email already exists" });
    }

    // Check existing phone
    if (await db.user.findUnique({ where: { phone } })) {
      return res
        .status(401)
        .json({ success: false, message: "Phone number already exists" });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Generate dermatologistId only if role is DERMATOLOGISTS
    const dermatologistId = role === "DERMATOLOGISTS" ? uuidv4() : null;

    // Create user (all dermatologists auto-approved for testing/demo)
    const userData: Prisma.UserCreateInput = {
      name,
      email,
      password: hashedPassword,
      phone,
      role,
      ...(image && { image }),
      ...(dermatologistId && { dermatologistId }),
      status: "APPROVED", // ✅ all users including dermatologists approved
    };

    const createdUser = await db.user.create({ data: userData });

    // Notify admin if dermatologist (optional, can keep for logs/notifications)
    if (role === "DERMATOLOGISTS" && dermatologistId) {
      await sendRegistrationConfirmationEmail(
        createdUser.email,
        createdUser.name,
        dermatologistId,
      );

      const admins = await db.user.findMany({ where: { role: "ADMIN" } });
      for (const admin of admins) {
        await db.notification.create({
          data: {
            userId: admin.id,
            type: "SYSTEM",
            title: "New Dermatologist Registration",
            message: `Dr. ${createdUser.name} (ID: ${dermatologistId}) has registered.`,
          },
        });
      }
    }

    // Generate token
    const token = generateToken(createdUser.id);

    return res.status(201).json({
      success: true,
      message: "Registration successful",
      user: {
        id: createdUser.id,
        name: createdUser.name,
        email: createdUser.email,
        phone: createdUser.phone,
        role: createdUser.role,
        image: createdUser.image,
        dermatologistId: createdUser.dermatologistId,
        status: createdUser.status,
      },
      token,
    });
  } catch (error) {
    console.error("Register user error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

// LOGIN USER
export const loginUser = async (req: Request, res: Response) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ success: false, message: "Missing details" });
  }

  try {
    const existingUser = await db.user.findUnique({ where: { email } });
    if (!existingUser)
      return res
        .status(401)
        .json({ success: false, message: "Invalid email or password" });

    // ✅ Auto-approve dermatologists if status is PENDING
    if (
      existingUser.role === "DERMATOLOGISTS" &&
      existingUser.status === "PENDING"
    ) {
      await db.user.update({
        where: { id: existingUser.id },
        data: { status: "APPROVED" },
      });
      existingUser.status = "APPROVED";
    }

    const isMatch = await bcrypt.compare(password, existingUser.password);
    if (!isMatch)
      return res
        .status(401)
        .json({ success: false, message: "Invalid email or password" });

    const token = generateToken(existingUser.id);

    return res.status(200).json({
      success: true,
      message: "Login successful",
      user: {
        id: existingUser.id,
        name: existingUser.name,
        email: existingUser.email,
        phone: existingUser.phone,
        role: existingUser.role,
        image: existingUser.image,
        dermatologistId: existingUser.dermatologistId,
        status: existingUser.status,
      },
      token,
    });
  } catch (error) {
    console.error("Login error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

// GET CURRENT USER
export const getCurrentUser = async (req: AuthRequest, res: Response) => {
  const userId = req.user?.id;
  if (!userId)
    return res.status(401).json({ success: false, message: "Unauthorized" });

  try {
    const user = await db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        image: true,
        dermatologistId: true,
        status: true,
      },
    });

    if (!user)
      return res
        .status(404)
        .json({ success: false, message: "User not found" });

    return res.json({ success: true, user });
  } catch (error) {
    console.error("Get current user error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};
