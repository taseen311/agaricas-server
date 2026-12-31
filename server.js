import express from "express";
import cors from "cors";

if (!process.env.VERCEL) {
    const dotenv = await import("dotenv");
    dotenv.config();
}

import { connectToMongoDB } from "./config/db.js";

import packagesRoutes from "./routes/packages.routes.js";
import bookingsRoutes from "./routes/bookings.routes.js";
import usersRoutes from "./routes/users.routes.js";
import assistantRoutes from "./routes/assistant.routes.js";
import paymentsRoutes from "./routes/payments.routes.js";
import analyticsRoutes from "./routes/analytics.routes.js";

const app = express();

// Allow comma-separated origins from CLIENT_URL plus local dev
const allowedOrigins = [
    "https://agaricas-clientagaricas-cloud-kitch.vercel.app",
    ...(process.env.CLIENT_URL || "")
        .split(",")
        .map((origin) => origin.trim().replace(/\/+$/, ""))
        .filter(Boolean),
];

app.use(
    cors({
        origin(origin, callback) {
            // Allow non-browser requests (SSLCOMMERZ callbacks, curl, health checks)
            if (!origin) return callback(null, true);
            const normalized = origin.replace(/\/+$/, "");
            if (allowedOrigins.includes(normalized)) {
                return callback(null, true);
            }
            return callback(new Error(`Origin ${origin} not allowed by CORS`));
        },
        credentials: true,
    })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Agaricas Cloud Kitchen Server is running!",
    });
});

// Ensure MongoDB is connected before handling API requests (needed for serverless cold starts)
app.use("/api", async (req, res, next) => {
    try {
        await connectToMongoDB();
        next();
    } catch (error) {
        console.error("Database connection middleware error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Database connection failed",
        });
    }
});

app.use("/api/packages", packagesRoutes);
app.use("/api/bookings", bookingsRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/assistant", assistantRoutes);
app.use("/api/payments", paymentsRoutes);
app.use("/api/analytics", analyticsRoutes);

app.get("/", (req, res) => {
    res.send("Agaricas Cloud Kitchen Server is running!");
});

// 404 handler for unknown routes
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: `Route ${req.method} ${req.originalUrl} not found`,
    });
});

// Global error handler
app.use((err, req, res, next) => {
    console.error("Unhandled server error:", err.message);
    if (res.headersSent) return next(err);
    const status = err.message?.includes("CORS") ? 403 : 500;
    return res.status(status).json({
        success: false,
        message: err.message || "Internal server error",
    });
});

const PORT = process.env.PORT || 5000;

async function startServer() {
    try {
        await connectToMongoDB();

        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });
    } catch (error) {
        console.error("Server startup failed:", error);
        process.exit(1);
    }
}

// Only listen locally; Vercel invokes the exported Express app as a serverless function
if (!process.env.VERCEL) {
    startServer();
}

export default app;



