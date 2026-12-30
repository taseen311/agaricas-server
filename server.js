
import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import { connectToMongoDB } from "./config/db.js";

import packagesRoutes from "./routes/packages.routes.js";
import bookingsRoutes from "./routes/bookings.routes.js";
import usersRoutes from "./routes/users.routes.js";

dotenv.config();

const app = express();

app.use(
    cors({
        origin: "http://localhost:3000",
        credentials: true,
    })
);

app.use(express.json());

// Health check API
app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Agaricas Cloud Kitchen Server is running!",
    });
});

// Packages API
app.use("/api/packages", packagesRoutes);

// Bookings API
app.use("/api/bookings", bookingsRoutes);

// Users API - Admin only
app.use("/api/users", usersRoutes);

// Root route
app.get("/", (req, res) => {
    res.send("Agaricas Cloud Kitchen Server is running!");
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

startServer();


