
import express from "express";
import { ObjectId } from "mongodb";
import { getDB } from "../config/db.js";

import { verifyToken } from "../middleware/verify-token.js";
import { verifyRole } from "../middleware/verify-role.js";

const router = express.Router();

const isValidEmail = (value) =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

// Allowed booking status transitions
const statusTransitions = {
    pending: ["confirmed", "rejected", "cancelled"],
    confirmed: ["preparing"],
    preparing: ["in_progress"],
    in_progress: ["completed"],
    completed: [],
    rejected: [],
    cancelled: [],
};

const validStatuses = Object.keys(statusTransitions);

// Create a booking request
router.post(
    "/",
    verifyToken,
    verifyRole("customer"),
    async (req, res) => {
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
                    message: "All required booking fields must be provided",
                });
            }

            if (!isValidEmail(email.trim())) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid email address",
                });
            }

            if (
                !Number.isInteger(numericGuests) ||
                numericGuests < 1 ||
                numericGuests > 100000
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid guest count",
                });
            }

            const parsedDate = new Date(`${eventDate}T00:00:00.000Z`);

            if (
                Number.isNaN(parsedDate.getTime()) ||
                parsedDate.toISOString().slice(0, 10) !== eventDate
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid event date",
                });
            }

            const today = new Date();
            today.setUTCHours(0, 0, 0, 0);

            if (parsedDate < today) {
                return res.status(400).json({
                    success: false,
                    message: "Event date cannot be in the past",
                });
            }

            const db = getDB();

            // Find the package using its ID or slug
            const packageQuery = ObjectId.isValid(packageId)
                ? {
                    $or: [
                        { _id: new ObjectId(packageId) },
                        { slug: packageId },
                    ],
                }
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

            if (packageData.isActive === false) {
                return res.status(400).json({
                    success: false,
                    message: "This package is currently unavailable",
                });
            }

            if (
                numericGuests < packageData.minGuests ||
                numericGuests > packageData.maxGuests
            ) {
                return res.status(400).json({
                    success: false,
                    message: `Guest count must be between ${packageData.minGuests} and ${packageData.maxGuests}`,
                });
            }

            const price = Number(packageData.price);

            if (!Number.isFinite(price) || price < 0) {
                return res.status(400).json({
                    success: false,
                    message: "Package pricing is currently unavailable",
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
                specialRequirements: String(
                    specialRequirements
                ).trim(),

                packageId: packageData._id,
                packageSlug: packageData.slug || packageId,
                packageName: packageData.name,

                pricePerPerson: price,
                guests: numericGuests,
                estimatedTotal: price * numericGuests,

                status: "pending",
                paymentStatus: "unpaid",

                createdAt: now,
                updatedAt: now,
            };

            const result = await db
                .collection("bookings")
                .insertOne(booking);

            return res.status(201).json({
                success: true,
                message: "Booking request submitted",
                data: {
                    _id: result.insertedId,
                    ...booking,
                },
            });
        } catch (error) {
            console.error("Create booking error:", error);

            return res.status(500).json({
                success: false,
                message: "Failed to submit booking",
            });
        }
    }
);

// Get current customer's bookings
router.get("/my", verifyToken, async (req, res) => {
    try {
        const db = getDB();

        const bookings = await db
            .collection("bookings")
            .find({ userId: req.user.id })
            .sort({ createdAt: -1 })
            .toArray();

        return res.status(200).json({
            success: true,
            data: bookings,
        });
    } catch (error) {
        console.error("Fetch my bookings error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch bookings",
        });
    }
});

// Get all bookings - Admin and Managers
router.get(
    "/",
    verifyToken,
    verifyRole("admin", "manager", "catering_manager"),
    async (req, res) => {
        try {
            const { status } = req.query;

            const filter = {};

            if (status) {
                if (!validStatuses.includes(status)) {
                    return res.status(400).json({
                        success: false,
                        message: "Invalid booking status",
                    });
                }

                filter.status = status;
            }

            const db = getDB();

            const bookings = await db
                .collection("bookings")
                .find(filter)
                .sort({ createdAt: -1 })
                .limit(100)
                .toArray();

            return res.status(200).json({
                success: true,
                data: bookings,
            });
        } catch (error) {
            console.error("Fetch all bookings error:", error);

            return res.status(500).json({
                success: false,
                message: "Failed to fetch bookings",
            });
        }
    }
);

// Update booking status - Admin and Managers
router.patch(
    "/:id/status",
    verifyToken,
    verifyRole("admin", "manager", "catering_manager"),
    async (req, res) => {
        try {
            const { id } = req.params;
            const { status } = req.body;

            if (!ObjectId.isValid(id)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid booking ID",
                });
            }

            if (!validStatuses.includes(status)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid booking status",
                });
            }

            const db = getDB();
            const bookingsCollection = db.collection("bookings");

            const booking = await bookingsCollection.findOne({
                _id: new ObjectId(id),
            });

            if (!booking) {
                return res.status(404).json({
                    success: false,
                    message: "Booking not found",
                });
            }

            const allowedNextStatuses =
                statusTransitions[booking.status] || [];

            if (!allowedNextStatuses.includes(status)) {
                return res.status(400).json({
                    success: false,
                    message: `Cannot change booking status from ${booking.status} to ${status}`,
                });
            }

            const now = new Date();

            await bookingsCollection.updateOne(
                { _id: new ObjectId(id) },
                {
                    $set: {
                        status,
                        updatedAt: now,
                        statusUpdatedAt: now,
                        updatedBy: req.user.id,
                    },
                }
            );

            const updatedBooking = await bookingsCollection.findOne({
                _id: new ObjectId(id),
            });

            return res.status(200).json({
                success: true,
                message: "Booking status updated successfully",
                data: updatedBooking,
            });
        } catch (error) {
            console.error("Update booking status error:", error);

            return res.status(500).json({
                success: false,
                message: "Failed to update booking status",
            });
        }
    }
);

// Cancel a pending booking - owning Customer only
router.patch("/:id/cancel", verifyToken, async (req, res) => {
    try {
        const { id } = req.params;

        if (!ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid booking ID",
            });
        }

        const db = getDB();
        const bookingsCollection = db.collection("bookings");

        const booking = await bookingsCollection.findOne({
            _id: new ObjectId(id),
            userId: req.user.id,
        });

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: "Booking not found",
            });
        }

        if (booking.status !== "pending") {
            return res.status(400).json({
                success: false,
                message: "Only pending bookings can be cancelled",
            });
        }

        const now = new Date();

        await bookingsCollection.updateOne(
            { _id: new ObjectId(id), userId: req.user.id },
            {
                $set: {
                    status: "cancelled",
                    updatedAt: now,
                    statusUpdatedAt: now,
                    updatedBy: req.user.id,
                },
            }
        );

        const updatedBooking = await bookingsCollection.findOne({
            _id: new ObjectId(id),
        });

        return res.status(200).json({
            success: true,
            message: "Booking cancelled successfully",
            data: updatedBooking,
        });
    } catch (error) {
        console.error("Cancel booking error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to cancel booking",
        });
    }
});

export default router;
