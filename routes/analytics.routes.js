import express from "express";
import { getDB } from "../config/db.js";
import { verifyToken } from "../middleware/verify-token.js";
import { verifyRole } from "../middleware/verify-role.js";

const router = express.Router();

// GET /api/analytics/admin — MongoDB aggregation pipelines for Admin Dashboard
router.get(
    "/admin",
    verifyToken,
    verifyRole("admin"),
    async (req, res) => {
        try {
            const db = getDB();
            const bookingsCol = db.collection("bookings");
            const packagesCol = db.collection("packages");
            const usersCol = db.collection("user");
            const transactionsCol = db.collection("transactions");

            const [
                totalCustomers,
                totalManagers,
                totalPackages,
                totalBookings,
                statusDistribution,
                revenueSummary,
                awaitingPaymentAgg,
                monthlyRevenue,
                popularPackages,
                managerBookings,
            ] = await Promise.all([
                usersCol.countDocuments({ role: "customer" }),
                usersCol.countDocuments({
                    role: { $in: ["catering_manager", "manager"] },
                }),
                packagesCol.countDocuments({}),
                bookingsCol.countDocuments({}),
                bookingsCol
                    .aggregate([
                        {
                            $group: {
                                _id: "$status",
                                count: { $sum: 1 },
                                totalAmount: {
                                    $sum: { $ifNull: ["$estimatedTotal", 0] },
                                },
                            },
                        },
                        { $sort: { count: -1 } },
                    ])
                    .toArray(),
                transactionsCol
                    .aggregate([
                        {
                            $group: {
                                _id: "$status",
                                count: { $sum: 1 },
                                totalAmount: {
                                    $sum: { $ifNull: ["$amount", 0] },
                                },
                            },
                        },
                    ])
                    .toArray(),
                bookingsCol
                    .aggregate([
                        {
                            $match: {
                                status: "completed",
                                paymentStatus: { $ne: "paid" },
                            },
                        },
                        {
                            $group: {
                                _id: null,
                                count: { $sum: 1 },
                                pendingAmount: {
                                    $sum: { $ifNull: ["$estimatedTotal", 0] },
                                },
                            },
                        },
                    ])
                    .toArray(),
                transactionsCol
                    .aggregate([
                        { $match: { status: "success" } },
                        {
                            $group: {
                                _id: {
                                    year: { $year: "$createdAt" },
                                    month: { $month: "$createdAt" },
                                },
                                revenue: {
                                    $sum: { $ifNull: ["$amount", 0] },
                                },
                                transactions: { $sum: 1 },
                            },
                        },
                        { $sort: { "_id.year": 1, "_id.month": 1 } },
                        { $limit: 12 },
                    ])
                    .toArray(),
                bookingsCol
                    .aggregate([
                        {
                            $group: {
                                _id: "$packageSlug",
                                packageName: { $first: "$packageName" },
                                bookings: { $sum: 1 },
                                totalGuests: {
                                    $sum: { $ifNull: ["$guests", 0] },
                                },
                                totalValue: {
                                    $sum: { $ifNull: ["$estimatedTotal", 0] },
                                },
                            },
                        },
                        { $sort: { bookings: -1 } },
                        { $limit: 5 },
                    ])
                    .toArray(),
                bookingsCol
                    .aggregate([
                        {
                            $group: {
                                _id: { $ifNull: ["$updatedBy", "unassigned"] },
                                totalBookings: { $sum: 1 },
                                completedEvents: {
                                    $sum: {
                                        $cond: [
                                            { $eq: ["$status", "completed"] },
                                            1,
                                            0,
                                        ],
                                    },
                                },
                                totalValue: {
                                    $sum: { $ifNull: ["$estimatedTotal", 0] },
                                },
                            },
                        },
                        { $sort: { totalBookings: -1 } },
                        { $limit: 10 },
                    ])
                    .toArray(),
            ]);

            const completedEntry = statusDistribution.find(
                (s) => s._id === "completed"
            );
            const paidTx = revenueSummary.find((t) => t._id === "success");

            return res.status(200).json({
                success: true,
                data: {
                    totals: {
                        customers: totalCustomers,
                        managers: totalManagers,
                        packages: totalPackages,
                        bookings: totalBookings,
                        completedEvents: completedEntry?.count || 0,
                        revenueReceived: paidTx?.totalAmount || 0,
                        successfulTransactions: paidTx?.count || 0,
                        awaitingPaymentCount: awaitingPaymentAgg[0]?.count || 0,
                        awaitingPaymentAmount:
                            awaitingPaymentAgg[0]?.pendingAmount || 0,
                    },
                    statusDistribution: statusDistribution.map((item) => ({
                        status: item._id || "unknown",
                        count: item.count,
                        totalAmount: item.totalAmount,
                    })),
                    monthlyRevenue: monthlyRevenue.map((item) => ({
                        month: `${item._id.year}-${String(item._id.month).padStart(2, "0")}`,
                        revenue: item.revenue,
                        transactions: item.transactions,
                    })),
                    popularPackages: popularPackages.map((item) => ({
                        slug: item._id || "unknown",
                        name: item.packageName || "Package",
                        bookings: item.bookings,
                        totalGuests: item.totalGuests,
                        totalValue: item.totalValue,
                    })),
                    managerBookings,
                },
            });
        } catch (error) {
            console.error("Admin analytics error:", error);
            return res.status(500).json({
                success: false,
                message: "Failed to load admin analytics",
            });
        }
    }
);

// GET /api/analytics/manager — MongoDB aggregation pipelines for Manager Dashboard
router.get(
    "/manager",
    verifyToken,
    verifyRole("admin", "manager", "catering_manager"),
    async (req, res) => {
        try {
            const db = getDB();
            const bookingsCol = db.collection("bookings");
            const packagesCol = db.collection("packages");
            const transactionsCol = db.collection("transactions");

            const [
                totalPackages,
                statusDistribution,
                awaitingPaymentAgg,
                paidTxAgg,
                monthlyRevenue,
                popularPackages,
            ] = await Promise.all([
                packagesCol.countDocuments({}),
                bookingsCol
                    .aggregate([
                        {
                            $group: {
                                _id: "$status",
                                count: { $sum: 1 },
                                totalAmount: {
                                    $sum: { $ifNull: ["$estimatedTotal", 0] },
                                },
                            },
                        },
                    ])
                    .toArray(),
                bookingsCol
                    .aggregate([
                        {
                            $match: {
                                status: "completed",
                                paymentStatus: { $ne: "paid" },
                            },
                        },
                        {
                            $group: {
                                _id: null,
                                count: { $sum: 1 },
                                pendingAmount: {
                                    $sum: { $ifNull: ["$estimatedTotal", 0] },
                                },
                            },
                        },
                    ])
                    .toArray(),
                transactionsCol
                    .aggregate([
                        { $match: { status: "success" } },
                        {
                            $group: {
                                _id: null,
                                totalRevenue: {
                                    $sum: { $ifNull: ["$amount", 0] },
                                },
                                count: { $sum: 1 },
                            },
                        },
                    ])
                    .toArray(),
                transactionsCol
                    .aggregate([
                        { $match: { status: "success" } },
                        {
                            $group: {
                                _id: {
                                    year: { $year: "$createdAt" },
                                    month: { $month: "$createdAt" },
                                },
                                revenue: {
                                    $sum: { $ifNull: ["$amount", 0] },
                                },
                                transactions: { $sum: 1 },
                            },
                        },
                        { $sort: { "_id.year": 1, "_id.month": 1 } },
                        { $limit: 12 },
                    ])
                    .toArray(),
                bookingsCol
                    .aggregate([
                        {
                            $group: {
                                _id: "$packageSlug",
                                packageName: { $first: "$packageName" },
                                bookings: { $sum: 1 },
                                totalGuests: {
                                    $sum: { $ifNull: ["$guests", 0] },
                                },
                            },
                        },
                        { $sort: { bookings: -1 } },
                        { $limit: 5 },
                    ])
                    .toArray(),
            ]);

            const countByStatus = Object.fromEntries(
                statusDistribution.map((s) => [s._id, s.count])
            );
            const totalBookings = statusDistribution.reduce(
                (sum, s) => sum + s.count,
                0
            );

            return res.status(200).json({
                success: true,
                data: {
                    totals: {
                        packages: totalPackages,
                        bookings: totalBookings,
                        pending: countByStatus.pending || 0,
                        confirmed: countByStatus.confirmed || 0,
                        completed: countByStatus.completed || 0,
                        awaitingPaymentCount: awaitingPaymentAgg[0]?.count || 0,
                        awaitingPaymentAmount:
                            awaitingPaymentAgg[0]?.pendingAmount || 0,
                        revenueReceived: paidTxAgg[0]?.totalRevenue || 0,
                        successfulTransactions: paidTxAgg[0]?.count || 0,
                    },
                    statusDistribution: statusDistribution.map((item) => ({
                        status: item._id || "unknown",
                        count: item.count,
                        totalAmount: item.totalAmount,
                    })),
                    monthlyRevenue: monthlyRevenue.map((item) => ({
                        month: `${item._id.year}-${String(item._id.month).padStart(2, "0")}`,
                        revenue: item.revenue,
                        transactions: item.transactions,
                    })),
                    popularPackages: popularPackages.map((item) => ({
                        slug: item._id || "unknown",
                        name: item.packageName || "Package",
                        bookings: item.bookings,
                        totalGuests: item.totalGuests,
                    })),
                },
            });
        } catch (error) {
            console.error("Manager analytics error:", error);
            return res.status(500).json({
                success: false,
                message: "Failed to load manager analytics",
            });
        }
    }
);

// GET /api/analytics/customer — MongoDB aggregation for Customer Dashboard
router.get("/customer", verifyToken, async (req, res) => {
    try {
        const db = getDB();
        const bookingsCol = db.collection("bookings");

        const [statusAgg, paidAgg] = await Promise.all([
            bookingsCol
                .aggregate([
                    { $match: { userId: req.user.id } },
                    {
                        $group: {
                            _id: "$status",
                            count: { $sum: 1 },
                        },
                    },
                ])
                .toArray(),
            bookingsCol
                .aggregate([
                    {
                        $match: {
                            userId: req.user.id,
                            paymentStatus: "paid",
                        },
                    },
                    {
                        $group: {
                            _id: null,
                            totalPaid: {
                                $sum: { $ifNull: ["$estimatedTotal", 0] },
                            },
                        },
                    },
                ])
                .toArray(),
        ]);

        const countByStatus = Object.fromEntries(
            statusAgg.map((s) => [s._id, s.count])
        );
        const totalBookings = statusAgg.reduce((sum, s) => sum + s.count, 0);

        return res.status(200).json({
            success: true,
            data: {
                totalBookings,
                pending: countByStatus.pending || 0,
                confirmed: countByStatus.confirmed || 0,
                completed: countByStatus.completed || 0,
                totalAmountPaid: paidAgg[0]?.totalPaid || 0,
            },
        });
    } catch (error) {
        console.error("Customer analytics error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load customer analytics",
        });
    }
});

export default router;
