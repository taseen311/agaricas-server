
import express from "express";
import { ObjectId } from "mongodb";
import { getDB } from "../config/db.js";

import { verifyToken } from "../middleware/verify-token.js";
import { verifyRole } from "../middleware/verify-role.js";

const router = express.Router();

const allowedFields = [
    "name",
    "slug",
    "category",
    "description",
    "price",
    "minGuests",
    "maxGuests",
    "image",
    "tag",
    "features",
    "menuItems",
    "isFeatured",
    "isActive",
];

// Build a URL-friendly slug from a package name
const slugify = (value) =>
    String(value)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

// Escape special regex characters
const escapeRegex = (value) => {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

// Get all packages with search, filter, sort and pagination
router.get("/", async (req, res) => {
    try {
        const db = getDB();

        const {
            search,
            category,
            minPrice,
            maxPrice,
            featured,
            sort = "newest",
        } = req.query;

        // Pagination
        const page = Number(req.query.page) || 1;
        const limit = Number(req.query.limit) || 6;

        if (
            !Number.isInteger(page) ||
            page < 1 ||
            !Number.isInteger(limit) ||
            limit < 1 ||
            limit > 50
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid page or limit. Limit must be between 1 and 50.",
            });
        }

        // Build MongoDB filter
        const filter = {};

        // Search by package name, description or category
        if (search?.trim()) {
            const searchRegex = new RegExp(
                escapeRegex(search.trim()),
                "i"
            );

            filter.$or = [
                { name: searchRegex },
                { description: searchRegex },
                { category: searchRegex },
            ];
        }

        // Filter by category
        if (category?.trim()) {
            filter.category = new RegExp(
                `^${escapeRegex(category.trim())}$`,
                "i"
            );
        }

        // Filter featured packages
        if (featured === "true") {
            filter.isFeatured = true;
        }

        // Filter by minimum price
        if (minPrice !== undefined) {
            const min = Number(minPrice);

            if (!Number.isFinite(min) || min < 0) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid minimum price",
                });
            }

            filter.price = {
                ...filter.price,
                $gte: min,
            };
        }

        // Filter by maximum price
        if (maxPrice !== undefined) {
            const max = Number(maxPrice);

            if (!Number.isFinite(max) || max < 0) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid maximum price",
                });
            }

            filter.price = {
                ...filter.price,
                $lte: max,
            };
        }

        if (
            minPrice !== undefined &&
            maxPrice !== undefined &&
            Number(minPrice) > Number(maxPrice)
        ) {
            return res.status(400).json({
                success: false,
                message: "Minimum price cannot exceed maximum price",
            });
        }

        // Sorting options
        const sortOptions = {
            newest: { createdAt: -1, _id: -1 },
            price_asc: { price: 1, _id: 1 },
            price_desc: { price: -1, _id: -1 },
            name_asc: { name: 1, _id: 1 },
        };

        if (!sortOptions[sort]) {
            return res.status(400).json({
                success: false,
                message: "Invalid sort option",
            });
        }

        // Count matching packages
        const totalPackages = await db
            .collection("packages")
            .countDocuments(filter);

        const totalPages = Math.ceil(totalPackages / limit);

        // Calculate documents to skip
        const skip = (page - 1) * limit;

        // Fetch packages
        const packages = await db
            .collection("packages")
            .find(filter)
            .sort(sortOptions[sort])
            .skip(skip)
            .limit(limit)
            .toArray();

        res.status(200).json({
            success: true,
            data: packages,
            pagination: {
                currentPage: page,
                limit,
                totalPackages,
                totalPages,
                hasNextPage: page < totalPages,
                hasPreviousPage: page > 1,
            },
        });
    } catch (error) {
        console.error("Fetch packages error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch packages",
        });
    }
});

// Get single package by slug or ObjectId
router.get("/:id", async (req, res) => {
    try {
        const { id } = req.params;

        const db = getDB();

        const query = ObjectId.isValid(id)
            ? { $or: [{ _id: new ObjectId(id) }, { slug: id }] }
            : { slug: id };

        const packageData = await db.collection("packages").findOne(query);

        if (!packageData) {
            return res.status(404).json({
                success: false,
                message: "Package not found",
            });
        }

        res.status(200).json({
            success: true,
            data: packageData,
        });
    } catch (error) {
        console.error("Get package error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch package",
        });
    }
});

// Create package - Admin and Catering Manager only
router.post(
    "/",
    verifyToken,
    verifyRole("admin", "catering_manager"),
    async (req, res) => {
        try {
            const { name, category, price } = req.body;

            const numericPrice = Number(price);

            if (
                !name?.trim() ||
                !category?.trim() ||
                price === undefined ||
                !Number.isFinite(numericPrice) ||
                numericPrice <= 0
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Name, category and valid price are required",
                });
            }

            const packageData = {};

            allowedFields.forEach((field) => {
                if (req.body[field] !== undefined) {
                    packageData[field] = req.body[field];
                }
            });

            packageData.price = numericPrice;

            if (!packageData.slug) {
                packageData.slug = slugify(packageData.name);
            }

            packageData.createdAt = new Date();
            packageData.updatedAt = new Date();

            const db = getDB();

            const result = await db
                .collection("packages")
                .insertOne(packageData);

            res.status(201).json({
                success: true,
                message: "Package created successfully",
                data: {
                    _id: result.insertedId,
                    ...packageData,
                },
            });
        } catch (error) {
            console.error("Create package error:", error);

            res.status(500).json({
                success: false,
                message: "Failed to create package",
            });
        }
    }
);

// Update package - Admin and Catering Manager only
router.put(
    "/:id",
    verifyToken,
    verifyRole("admin", "catering_manager"),
    async (req, res) => {
        try {
            const { id } = req.params;

            if (!ObjectId.isValid(id)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid package ID",
                });
            }

            const updateData = {};

            allowedFields.forEach((field) => {
                if (req.body[field] !== undefined) {
                    updateData[field] = req.body[field];
                }
            });

            if (Object.keys(updateData).length === 0) {
                return res.status(400).json({
                    success: false,
                    message: "No valid fields provided for update",
                });
            }

            if (updateData.price !== undefined) {
                const numericPrice = Number(updateData.price);

                if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
                    return res.status(400).json({
                        success: false,
                        message: "Price must be a valid positive number",
                    });
                }

                updateData.price = numericPrice;
            }

            updateData.updatedAt = new Date();

            const db = getDB();

            const result = await db.collection("packages").updateOne(
                { _id: new ObjectId(id) },
                { $set: updateData }
            );

            if (result.matchedCount === 0) {
                return res.status(404).json({
                    success: false,
                    message: "Package not found",
                });
            }

            res.status(200).json({
                success: true,
                message: "Package updated successfully",
            });
        } catch (error) {
            console.error("Update package error:", error);

            res.status(500).json({
                success: false,
                message: "Failed to update package",
            });
        }
    }
);

// Delete package - Admin and Catering Manager only
router.delete(
    "/:id",
    verifyToken,
    verifyRole("admin", "catering_manager"),
    async (req, res) => {
        try {
            const { id } = req.params;

            if (!ObjectId.isValid(id)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid package ID",
                });
            }

            const db = getDB();

            // Prevent deleting packages that have existing booking records
            const existingBookingCount = await db
                .collection("bookings")
                .countDocuments({ packageId: new ObjectId(id) });

            if (existingBookingCount > 0) {
                return res.status(409).json({
                    success: false,
                    message:
                        "This package cannot be deleted because it has existing booking records. Set it to inactive instead.",
                });
            }

            const result = await db.collection("packages").deleteOne({
                _id: new ObjectId(id),
            });

            if (result.deletedCount === 0) {
                return res.status(404).json({
                    success: false,
                    message: "Package not found",
                });
            }

            res.status(200).json({
                success: true,
                message: "Package deleted successfully",
            });
        } catch (error) {
            console.error("Delete package error:", error);

            res.status(500).json({
                success: false,
                message: "Failed to delete package",
            });
        }
    }
);

export default router;


