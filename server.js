/* ============================================
   FabNStitch Backend Server
   ============================================ */

import express from "express";
import cors from "cors";
import dotenv from "dotenv";

// Routes
import authRoutes from "./routes/auth.js";
import customerRoutes from "./routes/customer.js";
import tailorRoutes from "./routes/tailor.js";
import orderRoutes from "./routes/orders.js";

import { initializeDatabase } from "./database/init.js";


// Load environment variables
dotenv.config();

// Create app
const app = express();

/* ============================================
   MIDDLEWARE
============================================ */

// CORS
app.use(
  cors({
    origin: true,
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// JSON parser
app.use(express.json());

// Logger
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} | ${req.method} ${req.path}`);
  next();
});

/* ============================================
   ROUTES
============================================ */

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    message: "FabNStitch API is running 🚀",
  });
});

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/customer", customerRoutes);
app.use("/api/tailor", tailorRoutes);
app.use("/api/orders", orderRoutes);

/* ============================================
   ERROR HANDLING
============================================ */

// 404
app.use((req, res) => {
  res.status(404).json({ error: "Route not found" });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error("Error:", err);
  res.status(500).json({ error: "Internal server error" });
});

/* ============================================
   START SERVER
============================================ */

const PORT = process.env.PORT;

initializeDatabase()
  .then(() => {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`
╔═══════════════════════════════════════════╗
║       FabNStitch Backend Server           ║
╠═══════════════════════════════════════════╣
║  🚀 Server running on port ${PORT}        ║
║  🔧 Environment: ${process.env.NODE_ENV || "development"} ║
╚═══════════════════════════════════════════╝
      `);
    });
  })
  .catch((err) => {
    console.error("Failed to initialize database:", err);
    process.exit(1);
  });
console.log("JWT:", process.env.JWT_SECRET);
