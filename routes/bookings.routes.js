
import express from "express";
import { ObjectId } from "mongodb";
import { getDB } from "../config/db.js";

import { verifyToken } from "../middleware/verify-token.js";
import { verifyRole } from "../middleware/verify-role.js";

const router = express.Router();

const isValidEmail = (value) =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

// Submit a booking request - authenticated users only
router.post("/", verifyToken, async (req, res) => {
    try {
        const {
            name,
            email,
            phone,
            eventDate,
            location,
            specialRequirements = "",
            packageId,
            guests,
        } = req.body;

        const numericGuests = Number(guests);

        if (
            !name?.trim() ||
            !email?.trim() ||
            !phone?.trim() ||
            !eventDate ||
            !location?.trim() ||
            !packageId?.trim()
        ) {
            return res.status(400).json({
                success: false,
                message:
                    "Name, email, phone, event date, location and package are required",
            });
        }

        if (!isValidEmail(email.trim())) {
            return res.status(400).json({
                success: false,
                message: "Invalid email address",
            });
        }

        if (!Number.isInteger(numericGuests) || numericGuests < 1 || numericGuests > 100000) {
            return res.status(400).json({
                success: false,
                message: "Guest count must be between 1 and 100000",
            });
        }

        const parsedDate = new Date(eventDate);

        if (Number.isNaN(parsedDate.getTime())) {
            return res.status(400).json({
                success: false,
                message: "Invalid event date",
            });
        }

        const db = getDB();

        // Resolve the package so name and pricing come from the database,
        // not from the client
        const packageQuery = ObjectId.isValid(packageId)
            ? { $or: [{ _id: new ObjectId(packageId) }, { slug: packageId }] }
            : { slug: packageId };

        const packageData = await db
            .collection("packages")
            .findOne(packageQuery);

        if (!packageData) {
            return res.status(404).json({
                success: false,
                message: "Package not found",
            });
        }

        const now = new Date();

        const booking = {
            userId: req.user.id,
            userEmail: req.user.email,
            name: name.trim(),
            email: email.trim(),
            phone: phone.trim(),
            eventDate: parsedDate,
            location: location.trim(),
            specialRequirements: String(specialRequirements).trim(),
            packageId: packageData._id,
            packageSlug: packageData.slug || packageId,
            packageName: packageData.name,
            guests: numericGuests,
            estimatedTotal: packageData.price * numericGuests,
            status: "pending",
            createdAt: now,
            updatedAt: now,
        };

        const result = await db
            .collection("bookings")
            .insertOne(booking);

        res.status(201).json({
            success: true,
            message: "Booking request submitted",
            data: {
                _id: result.insertedId,
                ...booking,
            },
        });
    } catch (error) {
        console.error("Create booking error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to submit booking",
        });
    }
});

// Current user's bookings
router.get("/my", verifyToken, async (req, res) => {
    try {
        const db = getDB();

        const bookings = await db
            .collection("bookings")
            .find({ userId: req.user.id })
            .sort({ createdAt: -1 })
            .toArray();

        res.status(200).json({
            success: true,
            data: bookings,
        });
    } catch (error) {
        console.error("Fetch bookings error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch bookings",
        });
    }
});

// All bookings - Admin and Catering Manager only
router.get(
    "/",
    verifyToken,
    verifyRole("admin", "catering_manager"),
    async (req, res) => {
        try {
            const { status } = req.query;

            const filter = {};

            if (status && ["pending", "confirmed", "rejected", "completed"].includes(status)) {
                filter.status = status;
            }

            const db = getDB();

            const bookings = await db
                .collection("bookings")
                .find(filter)
                .sort({ createdAt: -1 })
                .limit(100)
                .toArray();

            res.status(200).json({
                success: true,
                data: bookings,
            });
        } catch (error) {
            console.error("Fetch all bookings error:", error);

            res.status(500).json({
                success: false,
                message: "Failed to fetch bookings",
            });
        }
    }
);

export default router;
