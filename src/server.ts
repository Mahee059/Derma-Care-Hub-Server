// server.ts
import express from "express";
import cors from "cors";
import "dotenv/config";
import { Server } from "socket.io";
import { createServer } from "http";
import cookieParser from "cookie-parser";

// Import routes
import authRoutes from "./routes/auth.routes";
import userRoutes from "./routes/user.routes";
import skinProfileRoutes from "./routes/skinProfile.routes";
import productRoutes from "./routes/product.routes";
import appointmentRoutes from "./routes/appointment.routes";
import notificationsRoutes from "./routes/notification.routes";
import dermatologistRoutes from "./routes/dermatologist.routes";
import progressRoutes from "./routes/progress.routes";
import routineRoutes from "./routes/routine.routes";
import chatRoutes from "./routes/chat.routes";
import AIRoutes from "./routes/AI.routes";
import adminRoutes from "./routes/admin.routes";

// Import socket handler
import { setupSocketHandlers } from "./socket/socket.handler";

const app = express();
const httpServer = createServer(app);

// Socket.io setup
const io = new Server(httpServer, {
  cors: {
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    methods: ["GET", "POST"],
  },
});

// Middlewares
app.use(cors()); // Enable cross-origin requests
app.use(express.json()); // Parse JSON bodies
app.use(express.urlencoded({ extended: true })); // Parse URL-encoded bodies
app.use(cookieParser()); // Parse cookies

// Root route
app.get("/", (_req, res) => {
  res.send("DermaCare API is running 🚀");
});

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/user", userRoutes);
app.use("/api/skinProfile", skinProfileRoutes);
app.use("/api/products", productRoutes);
app.use("/api/appointments", appointmentRoutes);
app.use("/api/notifications", notificationsRoutes);
app.use("/api/dermatologist", dermatologistRoutes);
app.use("/api/progress", progressRoutes);
app.use("/api/routines", routineRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/ai", AIRoutes);
app.use("/api/admin", adminRoutes);

// 404 handler for unknown routes
app.use((_req, res) => {
  res.status(404).json({ message: "Route not found" });
});

// Setup socket.io handlers
setupSocketHandlers(io);

// Start server
const PORT = process.env.PORT || 5000;
httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});