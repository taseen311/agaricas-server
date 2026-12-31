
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

// Allowed frontend and gateway origins
const allowedOrigins = [
    "http://localhost:3000",
    "https://agaricas-clientagaricas-cloud-kitch.vercel.app",
    "https://sandbox.sslcommerz.com",

    ...(process.env.CLIENT_URL || "")
        .split(",")
        .map((origin) => origin.trim().replace(/\/+$/, ""))
        .filter(Boolean),
].filter((origin, index, origins) => origins.indexOf(origin) === index);

// CORS configuration
app.use(
    cors({
        origin(origin, callback) {
            // Allow requests without an Origin header
            if (!origin) {
                return callback(null, true);
            }

            const normalizedOrigin = origin.replace(/\/+$/, "");

            if (allowedOrigins.includes(normalizedOrigin)) {
                return callback(null, true);
            }

            console.error("Blocked CORS origin:", origin);

            return callback(
                new Error(`Origin ${origin} not allowed by CORS`)
            );
        },
        credentials: true,
    })
);

// Request body parsers
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check (does not require database connection)
app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Agaricas Cloud Kitchen Server is running!",
    });
});

// Connect MongoDB before handling API requests
app.use("/api", async (req, res, next) => {
    try {
        await connectToMongoDB();
        next();
    } catch (error) {
        console.error(
            "Database connection middleware error:",
            error.message
        );

        return res.status(500).json({
            success: false,
            message: "Database connection failed",
        });
    }
});

// API routes
app.use("/api/packages", packagesRoutes);
app.use("/api/bookings", bookingsRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/assistant", assistantRoutes);
app.use("/api/payments", paymentsRoutes);
app.use("/api/analytics", analyticsRoutes);

// Root route
app.get("/", (req, res) => {
    res.status(200).send("Agaricas Cloud Kitchen Server is running!");
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: `Route ${req.method} ${req.originalUrl} not found`,
    });
});

// Global error handler
app.use((err, req, res, next) => {
    console.error("Unhandled server error:", err.message);

    if (res.headersSent) {
        return next(err);
    }

    const status = err.message?.includes("CORS") ? 403 : 500;

    return res.status(status).json({
        success: false,
        message: err.message || "Internal server error",
    });
});

// Local development server
const PORT = process.env.PORT || 5000;

if (!process.env.VERCEL) {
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

    startServer();
}

// Vercel serverless entry point
export default app;




