
import express from "express";
import { ObjectId } from "mongodb";

import { getDB } from "../config/db.js";
import { verifyToken } from "../middleware/verify-token.js";
import { verifyRole } from "../middleware/verify-role.js";

const router = express.Router();

const allowedRoles = ["customer", "catering_manager"];

// Find a Better Auth user by MongoDB ID
function getUserIdQuery(id) {
    if (ObjectId.isValid(id)) {
        return {
            $or: [
                { _id: new ObjectId(id) },
                { _id: id },
            ],
        };
    }

    return { _id: id };
}

// Get all users - Admin only
router.get(
    "/",
    verifyToken,
    verifyRole("admin"),
    async (req, res) => {
        try {
            const db = getDB();

            const page = Math.max(1, Number(req.query.page) || 1);
            const limit = Math.min(
                100,
                Math.max(1, Number(req.query.limit) || 20)
            );

            const search = String(req.query.search || "").trim();
            const role = String(req.query.role || "").trim();

            const filter = {};

            if (role) {
                if (!["admin", ...allowedRoles].includes(role)) {
                    return res.status(400).json({
                        success: false,
                        message: "Invalid user role",
                    });
                }

                filter.role = role;
            }

            if (search) {
                const safeSearch = search.replace(
                    /[.*+?^${}()|[\]\\]/g,
                    "\\$&"
                );

                filter.$or = [
                    { name: { $regex: safeSearch, $options: "i" } },
                    { email: { $regex: safeSearch, $options: "i" } },
                ];
            }

            const usersCollection = db.collection("user");

            const totalUsers = await usersCollection.countDocuments(filter);

            const users = await usersCollection
                .find(filter)
                .project({
                    name: 1,
                    email: 1,
                    image: 1,
                    role: 1,
                    emailVerified: 1,
                    createdAt: 1,
                })
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .toArray();

            const safeUsers = users.map((user) => ({
                id: String(user._id),
                name: user.name || "",
                email: user.email || "",
                image: user.image || "",
                role: user.role || "customer",
                emailVerified: Boolean(user.emailVerified),
                createdAt: user.createdAt || null,
            }));

            return res.status(200).json({
                success: true,
                data: safeUsers,
                pagination: {
                    totalUsers,
                    currentPage: page,
                    totalPages: Math.ceil(totalUsers / limit),
                    limit,
                },
            });
        } catch (error) {
            console.error("Fetch users error:", error);

            return res.status(500).json({
                success: false,
                message: "Failed to fetch users",
            });
        }
    }
);

// Update a user's role - Admin only
router.patch(
    "/:id/role",
    verifyToken,
    verifyRole("admin"),
    async (req, res) => {
        try {
            const { id } = req.params;
            const { role } = req.body;

            if (!id?.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "User ID is required",
                });
            }

            // Admin role cannot be assigned through this endpoint
            if (!allowedRoles.includes(role)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid role. Only customer and catering_manager are allowed.",
                });
            }

            const db = getDB();
            const usersCollection = db.collection("user");

            const user = await usersCollection.findOne(
                getUserIdQuery(id)
            );

            if (!user) {
                return res.status(404).json({
                    success: false,
                    message: "User not found",
                });
            }

            if (user.role === "admin") {
                return res.status(403).json({
                    success: false,
                    message: "Admin role cannot be changed through this endpoint",
                });
            }

            const now = new Date();

            await usersCollection.updateOne(
                { _id: user._id },
                {
                    $set: {
                        role,
                        updatedAt: now,
                    },
                }
            );

            return res.status(200).json({
                success: true,
                message:
                    role === "catering_manager"
                        ? "User approved as Catering Manager"
                        : "User role changed to Customer",
                data: {
                    id: String(user._id),
                    name: user.name || "",
                    email: user.email || "",
                    role,
                },
            });
        } catch (error) {
            console.error("Update user role error:", error);

            return res.status(500).json({
                success: false,
                message: "Failed to update user role",
            });
        }
    }
);

export default router;
