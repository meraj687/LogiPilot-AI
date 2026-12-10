
import dotenv from "dotenv";
dotenv.config();

import express from "express";
import cors from "cors";
import mongoose from "mongoose";

import { connectDatabase } from "./config/database.js";
import shipmentRoutes from "./routes/shipmentRoutes.js";
import incidentRoutes from "./routes/incidentRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";

const app = express();
const PORT = Number(process.env.PORT) || 5000;

app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
  })
);

app.use(express.json({ limit: "1mb" }));

// Root API
app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to LogiPilot AI API",
    status: "running",
    version: "1.0.0",
  });
});

// Backend health check
app.get("/api/health", (_req, res) => {
  res.status(200).json({
    success: true,
    service: "LogiPilot AI Backend",
    status: "healthy",
    database:
      mongoose.connection.readyState === 1
        ? "connected"
        : "disconnected",
    databaseName: mongoose.connection.name || null,
    timestamp: new Date().toISOString(),
  });
});

// Application routes
app.use("/api/shipments", shipmentRoutes);
app.use("/api/incidents", incidentRoutes);
app.use("/api/ai", aiRoutes);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found",
  });
});

// Start server
async function startServer() {
  try {
    await connectDatabase();

    app.listen(PORT, () => {
      console.log("--------------------------------");
      console.log("LogiPilot AI Backend Started");
      console.log(`Server: http://localhost:${PORT}`);
      console.log(`Health: http://localhost:${PORT}/api/health`);
      console.log(`Shipments: http://localhost:${PORT}/api/shipments`);
      console.log(`Incidents: http://localhost:${PORT}/api/incidents`);
      console.log(`AI: http://localhost:${PORT}/api/ai/investigate`);
      console.log("--------------------------------");
    });
  } catch (error) {
    console.error("Unable to start LogiPilot AI:", error);
    process.exit(1);
  }
}

startServer();
